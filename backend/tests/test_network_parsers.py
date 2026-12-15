from pathlib import Path

from fastapi.testclient import TestClient

from app import config
from app.database import init_db
from app.main import app
from app.services.latency import compute_latency_stats, parse_ping_samples
from app.services.oui_db import is_randomized_mac, lookup_vendor
from app.services.scanner import compute_scan_subnet, parse_arp_table, sync_scanned_devices
from app.services.wifi_info import normalize_mac, parse_ipconfig, parse_netsh_wlan


def test_parse_netsh_wlan_spanish():
    sample = """
    Hay 1 interfaz en el sistema:

        Nombre                   : Wi-Fi
        Descripción              : Intel(R) Wi-Fi 6 AX201 160MHz
        GUID                     : 1234-5678
        Dirección física         : ac-fd-ce-11-22-33
        Estado                   : conectado
        SSID                     : MiCasa_5G
        AP BSSID                 : 14:cc:20:aa:bb:cc
        Tipo de radio            : 802.11ax
        Autenticación            : WPA2-Personal
        Cifrado                  : CCMP
        Banda                    : 5 GHz
        Canal                    : 149
        Velocidad de recepción (Mbps)  : 866.7
        Velocidad de transmisión (Mbps): 780
        Señal                    : 88%
    """
    parsed = parse_netsh_wlan(sample)
    assert parsed["connected"] is True
    assert parsed["interface_name"] == "Wi-Fi"
    assert parsed["ssid"] == "MiCasa_5G"
    assert parsed["bssid"] == "14:CC:20:AA:BB:CC"
    assert parsed["signal_percent"] == 88
    assert parsed["band"] == "5 GHz"
    assert parsed["channel"] == 149
    assert parsed["receive_rate_mbps"] == 866.7
    assert parsed["transmit_rate_mbps"] == 780.0
    assert parsed["local_mac"] == "AC:FD:CE:11:22:33"


def test_parse_ipconfig_english_and_spanish():
    sample = """
Wireless LAN adapter Wi-Fi:

   Connection-specific DNS Suffix  . : home
   Physical Address. . . . . . . . . : AC-FD-CE-11-22-33
   IPv4 Address. . . . . . . . . . . : 192.168.1.45(Preferred)
   Subnet Mask . . . . . . . . . . . : 255.255.255.0
   Default Gateway . . . . . . . . . : 192.168.1.1
   DNS Servers . . . . . . . . . . . : 1.1.1.1
                                       8.8.8.8
    """
    parsed = parse_ipconfig(sample, "Wi-Fi")
    assert parsed["local_ip"] == "192.168.1.45"
    assert parsed["subnet_mask"] == "255.255.255.0"
    assert parsed["gateway_ip"] == "192.168.1.1"
    assert parsed["dns_servers"] == ["1.1.1.1", "8.8.8.8"]


def test_parse_ping_and_latency_stats():
    sample = """
Haciendo ping a 1.1.1.1 con 32 bytes de datos:
Respuesta desde 1.1.1.1: bytes=32 tiempo=14ms TTL=57
Respuesta desde 1.1.1.1: bytes=32 tiempo=18ms TTL=57
Tiempo de espera agotado para esta solicitud.
Respuesta desde 1.1.1.1: bytes=32 tiempo=12ms TTL=57
    """
    samples = parse_ping_samples(sample, expected_count=4)
    assert samples == [14.0, 18.0, None, 12.0]

    stats = compute_latency_stats("1.1.1.1", "Internet", samples)
    assert stats.reachable is True
    assert stats.packet_loss_percent == 25.0
    assert stats.min_ms == 12.0
    assert stats.max_ms == 18.0
    assert stats.jitter_ms == 5.0


def test_parse_arp_table_filters_broadcast_and_multicast():
    subnet = compute_scan_subnet("192.168.1.45", "255.255.255.0")
    arp_out = """
Interfaz: 192.168.1.45 --- 0x9
  Dirección de Internet          Dirección física      Tipo
  192.168.1.1           14-cc-20-aa-bb-cc     dinámico
  192.168.1.50          a4-83-e7-11-22-33     dinámico
  192.168.1.255         ff-ff-ff-ff-ff-ff     estático
  224.0.0.22            01-00-5e-00-00-16     estático
  10.0.0.5              00-11-22-33-44-55     dinámico
    """
    entries = parse_arp_table(arp_out, subnet=subnet)
    assert entries == [
        ("192.168.1.1", "14:CC:20:AA:BB:CC"),
        ("192.168.1.50", "A4:83:E7:11:22:33"),
    ]


def test_oui_and_randomized_mac():
    assert lookup_vendor("14:CC:20:AA:BB:CC") == "TP-Link"
    assert is_randomized_mac("DA:11:22:33:44:55") is True
    assert lookup_vendor("DA:11:22:33:44:55") == "MAC Privada / Aleatoria"
    assert normalize_mac("ac-fd-ce-11-22-33") == "AC:FD:CE:11:22:33"


def test_sync_scanned_devices_and_api(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test.db"
    init_db(db_file)
    monkeypatch.setattr(config, "DB_PATH", db_file)
    monkeypatch.setattr("app.routers.network.DB_PATH", db_file)

    discovered = [
        {
            "mac": "14:CC:20:AA:BB:CC",
            "ip": "192.168.1.1",
            "hostname": "router.lan",
            "vendor": "TP-Link",
            "is_gateway": True,
            "is_self": False,
        },
        {
            "mac": "AA:BB:CC:11:22:33",
            "ip": "192.168.1.99",
            "hostname": "unknown-phone",
            "vendor": "Desconocido",
            "is_gateway": False,
            "is_self": False,
        },
    ]

    devices, new_count = sync_scanned_devices(discovered, db_path=db_file)
    assert new_count == 2
    assert len(devices) == 2

    client = TestClient(app)
    res = client.get("/api/devices")
    assert res.status_code == 200
    data = res.json()
    assert data[0]["mac"] == "AA:BB:CC:11:22:33"
    assert data[0]["status"] == "unknown"

    patch_res = client.patch(
        "/api/devices/AA:BB:CC:11:22:33",
        json={"alias": "Celular Invitado", "status": "trusted"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["alias"] == "Celular Invitado"
    assert patch_res.json()["status"] == "trusted"

    events_res = client.get("/api/events")
    assert events_res.status_code == 200
    event_types = [e["event_type"] for e in events_res.json()]
    assert "new_unknown_device" in event_types
    assert "device_trusted" in event_types
