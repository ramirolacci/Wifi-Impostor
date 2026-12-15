from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from app.config import DB_PATH
from app.database import get_connection
from app.models import (
    DeviceOut,
    DeviceUpdate,
    EventOut,
    LatencyResponse,
    ScanResult,
    WifiOverview,
)
from app.services.latency import measure_network_latency
from app.services.scanner import _row_to_device, run_network_scan
from app.services.wifi_info import get_wifi_overview, normalize_mac

router = APIRouter(prefix="/api", tags=["network"])


@router.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/network/overview", response_model=WifiOverview)
async def network_overview(include_public_ip: bool = True) -> WifiOverview:
    return await get_wifi_overview(include_public_ip=include_public_ip)


@router.get("/network/latency", response_model=LatencyResponse)
async def network_latency() -> LatencyResponse:
    return await measure_network_latency()


@router.get("/devices", response_model=list[DeviceOut])
async def list_devices() -> list[DeviceOut]:
    with get_connection(DB_PATH) as conn:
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
    return [_row_to_device(r) for r in rows]


@router.post("/devices/scan", response_model=ScanResult)
async def scan_devices() -> ScanResult:
    return await run_network_scan(db_path=DB_PATH)


@router.patch("/devices/{mac}", response_model=DeviceOut)
async def update_device(mac: str, payload: DeviceUpdate) -> DeviceOut:
    norm_mac = normalize_mac(mac)
    if not norm_mac:
        raise HTTPException(status_code=400, detail="Dirección MAC inválida")

    with get_connection(DB_PATH) as conn:
        existing = conn.execute(
            "SELECT * FROM devices WHERE mac = ?;", (norm_mac,)
        ).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="Dispositivo no encontrado")

        new_alias = existing["alias"] if payload.alias is None else payload.alias.strip() or None
        new_status = existing["status"] if payload.status is None else payload.status

        conn.execute(
            "UPDATE devices SET alias = ?, status = ? WHERE mac = ?;",
            (new_alias, new_status, norm_mac),
        )

        if payload.status is not None and payload.status != existing["status"]:
            now = datetime.now(timezone.utc).isoformat()
            event_type = "device_trusted" if new_status == "trusted" else "device_untrusted"
            label = new_alias or existing["hostname"] or norm_mac
            msg = (
                f"Dispositivo marcado como confiable: {label} ({norm_mac})"
                if new_status == "trusted"
                else f"Dispositivo marcado como desconocido: {label} ({norm_mac})"
            )
            conn.execute(
                """
                INSERT INTO events (mac, ip, event_type, message, created_at)
                VALUES (?, ?, ?, ?, ?);
                """,
                (norm_mac, existing["ip"], event_type, msg, now),
            )

        updated = conn.execute(
            "SELECT * FROM devices WHERE mac = ?;", (norm_mac,)
        ).fetchone()
    return _row_to_device(updated)


@router.delete("/devices/{mac}")
async def delete_device(mac: str) -> dict[str, str]:
    norm_mac = normalize_mac(mac)
    if not norm_mac:
        raise HTTPException(status_code=400, detail="Dirección MAC inválida")

    with get_connection(DB_PATH) as conn:
        cur = conn.execute("DELETE FROM devices WHERE mac = ?;", (norm_mac,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Dispositivo no encontrado")
    return {"deleted": norm_mac}


@router.get("/events", response_model=list[EventOut])
async def list_events(limit: int = 50) -> list[EventOut]:
    safe_limit = max(1, min(limit, 200))
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT * FROM events ORDER BY id DESC LIMIT ?;", (safe_limit,)
        ).fetchall()
    return [
        EventOut(
            id=r["id"],
            mac=r["mac"],
            ip=r["ip"],
            event_type=r["event_type"],
            message=r["message"],
            created_at=r["created_at"],
        )
        for r in rows
    ]
