import asyncio
import re
import subprocess
import urllib.request
from typing import Optional

from app.models import WifiOverview

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

_KEY_MAP = {
    "name": "interface_name",
    "nombre": "interface_name",
    "state": "state",
    "estado": "state",
    "ssid": "ssid",
    "bssid": "bssid",
    "ap bssid": "bssid",
    "signal": "signal",
    "señal": "signal",
    "radio type": "radio_type",
    "tipo de radio": "radio_type",
    "band": "band",
    "banda": "band",
    "channel": "channel",
    "canal": "channel",
    "receive rate (mbps)": "receive_rate",
    "velocidad de recepción (mbps)": "receive_rate",
    "transmit rate (mbps)": "transmit_rate",
    "velocidad de transmisión (mbps)": "transmit_rate",
    "authentication": "authentication",
    "autenticación": "authentication",
    "cipher": "cipher",
    "cifrado": "cipher",
    "physical address": "local_mac",
    "dirección física": "local_mac",
}


def normalize_mac(mac: Optional[str]) -> Optional[str]:
    if not mac:
        return None
    cleaned = re.sub(r"[^0-9a-fA-F]", "", mac)
    if len(cleaned) != 12:
        return mac.strip().upper()
    return ":".join(cleaned[i : i + 2].upper() for i in range(0, 12, 2))


def _infer_band_from_channel(channel: Optional[int], radio_type: Optional[str]) -> Optional[str]:
    if channel is not None:
        if 1 <= channel <= 14:
            return "2.4 GHz"
        if 32 <= channel <= 177:
            return "5 GHz"
        if channel > 177:
            return "6 GHz"
    if radio_type:
        rt = radio_type.lower()
        if "802.11b" in rt or "802.11g" in rt:
            return "2.4 GHz"
    return None


def _parse_float(value: Optional[str]) -> Optional[float]:
    if not value:
        return None
    match = re.search(r"(\d+(?:[.,]\d+)?)", value)
    if not match:
        return None
    return float(match.group(1).replace(",", "."))


def _parse_int(value: Optional[str]) -> Optional[int]:
    if not value:
        return None
    match = re.search(r"(\d+)", value)
    return int(match.group(1)) if match else None


def parse_netsh_wlan(output: str) -> dict:
    """Parse `netsh wlan show interfaces` output (English and Spanish Windows)."""
    parsed: dict = {}
    for raw_line in output.splitlines():
        line = raw_line.strip()
        if ":" not in line:
            continue
        key, val = line.split(":", 1)
        norm_key = _KEY_MAP.get(key.strip().lower())
        if not norm_key:
            continue
        val = val.strip()
        if norm_key == "ssid" and key.strip().lower() != "ssid":
            continue
        if norm_key not in parsed:
            parsed[norm_key] = val

    state = (parsed.get("state") or "").lower()
    connected = state in {"connected", "conectado"}

    channel = _parse_int(parsed.get("channel"))
    radio_type = parsed.get("radio_type")
    band = parsed.get("band") or _infer_band_from_channel(channel, radio_type)

    return {
        "connected": connected,
        "interface_name": parsed.get("interface_name"),
        "ssid": parsed.get("ssid"),
        "bssid": normalize_mac(parsed.get("bssid")),
        "signal_percent": _parse_int(parsed.get("signal")),
        "radio_type": radio_type,
        "band": band,
        "channel": channel,
        "receive_rate_mbps": _parse_float(parsed.get("receive_rate")),
        "transmit_rate_mbps": _parse_float(parsed.get("transmit_rate")),
        "authentication": parsed.get("authentication"),
        "cipher": parsed.get("cipher"),
        "local_mac": normalize_mac(parsed.get("local_mac")),
    }


def parse_ipconfig(output: str, interface_name: Optional[str] = None) -> dict:
    """Parse `ipconfig /all` output for IPv4, subnet mask, gateway, and DNS."""
    sections = re.split(r"\r?\n(?=\S)", output)
    target_section = None

    for section in sections:
        header = section.splitlines()[0] if section.splitlines() else ""
        if interface_name and interface_name.lower() in header.lower():
            target_section = section
            break

    if target_section is None:
        for section in sections:
            lower = section.lower()
            if ("wi-fi" in lower or "wireless" in lower or "inalámbrica" in lower) and (
                "ipv4" in lower or "default gateway" in lower or "puerta de enlace" in lower
            ):
                target_section = section
                break

    if not target_section:
        return {}

    lines = target_section.splitlines()
    local_ip = None
    subnet_mask = None
    gateway_ip = None
    dns_servers: list[str] = []
    local_mac = None
    reading_dns = False

    ipv4_re = re.compile(r"(\d{1,3}(?:\.\d{1,3}){3})")

    for line in lines[1:]:
        stripped = line.strip()
        if not stripped:
            reading_dns = False
            continue

        if ":" in line:
            reading_dns = False
            key, val = line.split(":", 1)
            k = key.lower()
            v = val.strip()
            if "ipv4" in k or "dirección ipv4" in k:
                m = ipv4_re.search(v)
                if m:
                    local_ip = m.group(1)
            elif "subnet mask" in k or "máscara de subred" in k:
                m = ipv4_re.search(v)
                if m:
                    subnet_mask = m.group(1)
            elif "default gateway" in k or "puerta de enlace predeterminada" in k:
                m = ipv4_re.search(v)
                if m:
                    gateway_ip = m.group(1)
            elif "dns servers" in k or "servidores dns" in k:
                reading_dns = True
                m = ipv4_re.search(v)
                if m:
                    dns_servers.append(m.group(1))
            elif "physical address" in k or "dirección física" in k:
                local_mac = normalize_mac(v)
        elif reading_dns:
            m = ipv4_re.search(stripped)
            if m:
                dns_servers.append(m.group(1))

    return {
        "local_ip": local_ip,
        "subnet_mask": subnet_mask,
        "gateway_ip": gateway_ip,
        "dns_servers": dns_servers,
        "local_mac": local_mac,
    }


def _run_command(cmd: list[str]) -> str:
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=5,
        creationflags=CREATE_NO_WINDOW,
    )
    return result.stdout


def _fetch_public_ip_sync() -> Optional[str]:
    try:
        with urllib.request.urlopen("https://api.ipify.org", timeout=1.5) as resp:
            ip = resp.read().decode("utf-8").strip()
            return ip if re.match(r"^\d{1,3}(?:\.\d{1,3}){3}$", ip) else None
    except Exception:
        return None


async def get_wifi_overview(include_public_ip: bool = True) -> WifiOverview:
    """Collect current Wi-Fi interface details and IP configuration."""
    wlan_out, ip_out = await asyncio.gather(
        asyncio.to_thread(_run_command, ["netsh", "wlan", "show", "interfaces"]),
        asyncio.to_thread(_run_command, ["ipconfig", "/all"]),
    )

    wlan_data = parse_netsh_wlan(wlan_out)
    ip_data = parse_ipconfig(ip_out, wlan_data.get("interface_name"))

    public_ip = None
    if include_public_ip and wlan_data.get("connected"):
        public_ip = await asyncio.to_thread(_fetch_public_ip_sync)

    return WifiOverview(
        connected=wlan_data.get("connected", False),
        interface_name=wlan_data.get("interface_name"),
        ssid=wlan_data.get("ssid"),
        bssid=wlan_data.get("bssid"),
        signal_percent=wlan_data.get("signal_percent"),
        radio_type=wlan_data.get("radio_type"),
        band=wlan_data.get("band"),
        channel=wlan_data.get("channel"),
        receive_rate_mbps=wlan_data.get("receive_rate_mbps"),
        transmit_rate_mbps=wlan_data.get("transmit_rate_mbps"),
        authentication=wlan_data.get("authentication"),
        cipher=wlan_data.get("cipher"),
        local_ip=ip_data.get("local_ip"),
        subnet_mask=ip_data.get("subnet_mask"),
        gateway_ip=ip_data.get("gateway_ip"),
        dns_servers=ip_data.get("dns_servers", []),
        local_mac=wlan_data.get("local_mac") or ip_data.get("local_mac"),
        public_ip=public_ip,
    )
