from typing import Literal, Optional
from pydantic import BaseModel, Field


DeviceStatus = Literal["trusted", "unknown"]


class WifiOverview(BaseModel):
    connected: bool
    interface_name: Optional[str] = None
    ssid: Optional[str] = None
    bssid: Optional[str] = None
    signal_percent: Optional[int] = None
    radio_type: Optional[str] = None
    band: Optional[str] = None
    channel: Optional[int] = None
    receive_rate_mbps: Optional[float] = None
    transmit_rate_mbps: Optional[float] = None
    authentication: Optional[str] = None
    cipher: Optional[str] = None
    local_ip: Optional[str] = None
    subnet_mask: Optional[str] = None
    gateway_ip: Optional[str] = None
    dns_servers: list[str] = Field(default_factory=list)
    local_mac: Optional[str] = None
    public_ip: Optional[str] = None


class LatencyTargetStats(BaseModel):
    target: str
    label: str
    reachable: bool
    avg_ms: Optional[float] = None
    min_ms: Optional[float] = None
    max_ms: Optional[float] = None
    jitter_ms: Optional[float] = None
    packet_loss_percent: float = 100.0
    samples_ms: list[Optional[float]] = Field(default_factory=list)


class LatencyResponse(BaseModel):
    timestamp: str
    gateway: Optional[LatencyTargetStats] = None
    internet: Optional[LatencyTargetStats] = None


class DeviceOut(BaseModel):
    mac: str
    ip: Optional[str] = None
    hostname: Optional[str] = None
    vendor: Optional[str] = None
    alias: Optional[str] = None
    status: DeviceStatus = "unknown"
    is_online: bool = True
    is_gateway: bool = False
    is_self: bool = False
    first_seen: str
    last_seen: str


class DeviceUpdate(BaseModel):
    alias: Optional[str] = Field(default=None, max_length=64)
    status: Optional[DeviceStatus] = None


class ScanResult(BaseModel):
    scanned_subnet: Optional[str] = None
    online_count: int
    unknown_online_count: int
    new_devices_found: int
    duration_ms: int
    devices: list[DeviceOut]


class EventOut(BaseModel):
    id: int
    mac: str
    ip: Optional[str] = None
    event_type: str
    message: str
    created_at: str
