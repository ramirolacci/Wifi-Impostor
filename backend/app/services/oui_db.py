from typing import Optional

# Common consumer electronics, networking, and IoT OUI prefixes (first 3 octets)
OUI_PREFIXES: dict[str, str] = {
    "00:0C:29": "VMware",
    "00:1A:11": "Google",
    "00:1B:63": "Apple",
    "00:1D:D8": "Microsoft",
    "00:25:9C": "Cisco-Linksys",
    "00:50:56": "VMware",
    "04:D9:F5": "ASUS",
    "08:00:27": "VirtualBox",
    "0C:80:63": "TP-Link",
    "10:FE:ED": "TP-Link",
    "14:CC:20": "TP-Link",
    "18:D6:C7": "TP-Link",
    "1C:3B:F3": "TP-Link",
    "20:3D:66": "Xiaomi",
    "24:0A:C4": "Espressif (IoT)",
    "28:6C:07": "Xiaomi",
    "2C:F0:5D": "Micro-Star (MSI)",
    "30:AE:A4": "Espressif (IoT)",
    "34:CE:00": "Xiaomi",
    "38:F9:D3": "Apple",
    "3C:5A:B4": "Google",
    "40:B0:76": "ASUS",
    "44:65:0D": "Amazon",
    "48:2C:A0": "Xiaomi",
    "4C:ED:FB": "ASUS",
    "50:C7:BF": "TP-Link",
    "54:60:09": "Google",
    "58:D9:D5": "Tenda",
    "5C:CF:7F": "Espressif (IoT)",
    "60:01:94": "Espressif (IoT)",
    "64:16:66": "Nest / Google",
    "68:FF:7B": "TP-Link",
    "6C:2B:59": "Dell",
    "70:4F:57": "TP-Link",
    "74:DA:38": "Edimax",
    "78:11:DC": "Xiaomi",
    "7C:2E:BD": "Google",
    "80:7D:3A": "Espressif (IoT)",
    "84:D8:1B": "TP-Link",
    "88:36:6C": "efm / Router",
    "8C:85:90": "Apple",
    "90:9F:33": "D-Link",
    "94:83:C4": "GL.iNet",
    "98:DA:C4": "TP-Link",
    "9C:9D:7E": "Xiaomi",
    "A0:F3:C1": "TP-Link",
    "A4:77:33": "Google",
    "A8:5E:45": "ASUS",
    "AC:84:C6": "TP-Link",
    "B0:BE:76": "TP-Link",
    "B4:2E:99": "Giga-Byte",
    "B8:27:EB": "Raspberry Pi",
    "BC:DD:C2": "Espressif (IoT)",
    "C0:25:E9": "TP-Link",
    "C4:41:1E": "Belkin",
    "C8:3A:35": "Tenda",
    "CC:50:E3": "Espressif (IoT)",
    "D0:73:D5": "LIFX",
    "D4:6E:0E": "TP-Link",
    "D8:0D:17": "TP-Link",
    "DC:A6:32": "Raspberry Pi",
    "E0:50:8B": "Zhejiang Dahua",
    "E4:5F:01": "Raspberry Pi",
    "E8:48:B8": "TP-Link",
    "EC:08:6B": "TP-Link",
    "F0:9F:C2": "Ubiquiti",
    "F4:F5:D8": "Google",
    "F8:1A:67": "TP-Link",
    "FC:EC:DA": "Ubiquiti",
    "00:1E:C2": "Apple",
    "3C:06:30": "Apple",
    "F0:18:98": "Apple",
    "A4:83:E7": "Apple",
    "28:CF:E9": "Apple",
    "00:16:32": "Samsung",
    "34:23:BA": "Samsung",
    "50:01:BB": "Samsung",
    "84:25:DB": "Samsung",
    "94:35:0A": "Samsung",
    "BC:14:85": "Samsung",
    "CC:07:AB": "Samsung",
    "00:E0:FC": "Huawei",
    "20:08:ED": "Huawei",
    "48:46:FB": "Huawei",
    "70:72:3C": "Huawei",
    "88:28:B3": "Huawei",
    "D4:6A:6A": "Huawei",
    "00:1B:21": "Intel",
    "3C:97:0E": "Intel",
    "80:86:F2": "Intel",
    "AC:FD:CE": "Intel",
    "00:E0:4C": "Realtek",
    "52:54:00": "QEMU / KVM",
}


def is_randomized_mac(mac: str) -> bool:
    """Return True if the MAC has the locally-administered bit (LAA) set."""
    parts = mac.split(":")
    if not parts or len(parts[0]) != 2:
        return False
    return parts[0][1].upper() in {"2", "6", "A", "E"}


def lookup_vendor(mac: Optional[str]) -> str:
    if not mac:
        return "Desconocido"
    prefix = mac.upper()[:8]
    if prefix in OUI_PREFIXES:
        return OUI_PREFIXES[prefix]
    if is_randomized_mac(mac):
        return "MAC Privada / Aleatoria"
    return "Desconocido"
