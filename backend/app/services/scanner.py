import asyncio
import ipaddress
import re
import socket
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.config import DB_PATH, SCAN_CONCURRENCY, SCAN_PING_TIMEOUT_MS
from app.database import get_connection
from app.models import DeviceOut, ScanResult
from app.services.oui_db import lookup_vendor
from app.services.wifi_info import get_wifi_overview, normalize_mac

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

_ARP_LINE_RE = re.compile(
    r"^\s*(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-fA-F]{2}(?:[:-][0-9a-fA-F]{2}){5})\s+(\S+)",
    re.MULTILINE,
)


def compute_scan_subnet(local_ip: Optional[str], subnet_mask: Optional[str]) -> Optional[ipaddress.IPv4Network]:
    """Determine IPv4 subnet to scan, capped to /24 for large masks to keep scans fast."""
    if not local_ip:
        return None
    try:
        if subnet_mask:
            net = ipaddress.IPv4Network(f"{local_ip}/{subnet_mask}", strict=False)
            if net.prefixlen < 24:
                return ipaddress.IPv4Network(f"{local_ip}/24", strict=False)
            return net
        return ipaddress.IPv4Network(f"{local_ip}/24", strict=False)
    except ValueError:
        return None


def parse_arp_table(
    output: str, subnet: Optional[ipaddress.IPv4Network] = None
) -> list[tuple[str, str]]:
    """Parse `arp -a` output into a list of (ip, normalized_mac) tuples."""
    found: dict[str, str] = {}
    for ip_str, mac_raw, _arp_type in _ARP_LINE_RE.findall(output):
        mac = normalize_mac(mac_raw)
        if not mac or mac == "FF:FF:FF:FF:FF:FF":
            continue
        try:
            ip_obj = ipaddress.IPv4Address(ip_str)
        except ValueError:
            continue
        if ip_obj.is_multicast or ip_obj.is_unspecified or ip_str == "255.255.255.255":
            continue
        if subnet is not None:
            if ip_obj not in subnet or ip_obj == subnet.broadcast_address:
                continue
        found[mac] = ip_str
    return [(ip, mac) for mac, ip in found.items()]


def _ping_host_sync(ip: str) -> None:
    subprocess.run(
        ["ping", "-n", "1", "-w", str(SCAN_PING_TIMEOUT_MS), ip],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        timeout=2,
        creationflags=CREATE_NO_WINDOW,
    )


def _read_arp_sync() -> str:
    res = subprocess.run(
        ["arp", "-a"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=5,
        creationflags=CREATE_NO_WINDOW,
    )
    return res.stdout


def _resolve_hostname_sync(ip: str) -> Optional[str]:
    try:
        host, _, _ = socket.gethostbyaddr(ip)
        return host
    except Exception:
        return None


async def _ping_sweep(subnet: ipaddress.IPv4Network, local_ip: Optional[str]) -> None:
    sem = asyncio.Semaphore(SCAN_CONCURRENCY)

    async def _probe(ip_str: str) -> None:
        async with sem:
            await asyncio.to_thread(_ping_host_sync, ip_str)

    hosts = [str(ip) for ip in subnet.hosts() if str(ip) != local_ip]
    await asyncio.gather(*(_probe(h) for h in hosts), return_exceptions=True)


def _row_to_device(row) -> DeviceOut:
    return DeviceOut(
        mac=row["mac"],
        ip=row["ip"],
        hostname=row["hostname"],
        vendor=row["vendor"],
        alias=row["alias"],
        status=row["status"],
        is_online=bool(row["is_online"]),
        is_gateway=bool(row["is_gateway"]),
        is_self=bool(row["is_self"]),
        first_seen=row["first_seen"],
        last_seen=row["last_seen"],
    )


def sync_scanned_devices(
    discovered: list[dict],
    db_path: Path = DB_PATH,
) -> tuple[list[DeviceOut], int]:
    """Persist discovered devices into SQLite and emit intruder events for new MACs."""
    now = datetime.now(timezone.utc).isoformat()
    new_devices_found = 0

    with get_connection(db_path) as conn:
        conn.execute("UPDATE devices SET is_online = 0;")

        for item in discovered:
            mac = item["mac"]
            ip = item.get("ip")
            hostname = item.get("hostname")
            vendor = item.get("vendor") or lookup_vendor(mac)
            is_gateway = 1 if item.get("is_gateway") else 0
            is_self = 1 if item.get("is_self") else 0

            existing = conn.execute(
                "SELECT mac, status, alias, hostname FROM devices WHERE mac = ?;", (mac,)
            ).fetchone()

            if existing is None:
                new_devices_found += 1
                default_status = "trusted" if (is_gateway or is_self) else "unknown"
                default_alias = (
                    "Router (Gateway)"
                    if is_gateway
                    else ("Este equipo" if is_self else None)
                )
                conn.execute(
                    """
                    INSERT INTO devices (
                        mac, ip, hostname, vendor, alias, status,
                        is_online, is_gateway, is_self, first_seen, last_seen
                    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?);
                    """,
                    (
                        mac,
                        ip,
                        hostname,
                        vendor,
                        default_alias,
                        default_status,
                        is_gateway,
                        is_self,
                        now,
                        now,
                    ),
                )
                if default_status == "unknown":
                    conn.execute(
                        """
                        INSERT INTO events (mac, ip, event_type, message, created_at)
                        VALUES (?, ?, 'new_unknown_device', ?, ?);
                        """,
                        (
                            mac,
                            ip,
                            f"Nuevo dispositivo desconocido detectado: {ip or 'sin IP'} ({mac} - {vendor})",
                            now,
                        ),
                    )
            else:
                conn.execute(
                    """
                    UPDATE devices
                    SET ip = ?,
                        hostname = COALESCE(?, hostname),
                        vendor = ?,
                        is_online = 1,
                        is_gateway = ?,
                        is_self = ?,
                        last_seen = ?
                    WHERE mac = ?;
                    """,
                    (ip, hostname, vendor, is_gateway, is_self, now, mac),
                )

        rows = conn.execute(
            """
            SELECT * FROM devices
            ORDER BY is_online DESC,
                     CASE status WHEN 'unknown' THEN 0 ELSE 1 END,
                     is_gateway DESC,
                     is_self DESC,
                     last_seen DESC;
            """
        ).fetchall()

    return [_row_to_device(r) for r in rows], new_devices_found


async def run_network_scan(db_path: Path = DB_PATH) -> ScanResult:
    """Run a full LAN discovery scan and update the SQLite device inventory."""
    started = time.perf_counter()
    overview = await get_wifi_overview(include_public_ip=False)
    subnet = compute_scan_subnet(overview.local_ip, overview.subnet_mask)

    if subnet is not None:
        await _ping_sweep(subnet, overview.local_ip)

    arp_out = await asyncio.to_thread(_read_arp_sync)
    arp_entries = parse_arp_table(arp_out, subnet=subnet)

    # Resolve hostnames concurrently for discovered IPs
    ips = [ip for ip, _ in arp_entries]
    hostnames = await asyncio.gather(
        *(asyncio.to_thread(_resolve_hostname_sync, ip) for ip in ips),
        return_exceptions=True,
    )

    discovered: list[dict] = []
    seen_macs: set[str] = set()

    for (ip, mac), host in zip(arp_entries, hostnames):
        seen_macs.add(mac)
        resolved_host = host if isinstance(host, str) else None
        discovered.append(
            {
                "mac": mac,
                "ip": ip,
                "hostname": resolved_host,
                "vendor": lookup_vendor(mac),
                "is_gateway": ip == overview.gateway_ip,
                "is_self": ip == overview.local_ip or mac == overview.local_mac,
            }
        )

    # Ensure local machine itself is always included
    if overview.local_mac and overview.local_mac not in seen_macs:
        discovered.append(
            {
                "mac": overview.local_mac,
                "ip": overview.local_ip,
                "hostname": socket.gethostname(),
                "vendor": lookup_vendor(overview.local_mac),
                "is_gateway": False,
                "is_self": True,
            }
        )

    devices, new_found = sync_scanned_devices(discovered, db_path=db_path)
    online_count = sum(1 for d in devices if d.is_online)
    unknown_online = sum(1 for d in devices if d.is_online and d.status == "unknown")
    duration_ms = int((time.perf_counter() - started) * 1000)

    return ScanResult(
        scanned_subnet=str(subnet) if subnet else None,
        online_count=online_count,
        unknown_online_count=unknown_online,
        new_devices_found=new_found,
        duration_ms=duration_ms,
        devices=devices,
    )
