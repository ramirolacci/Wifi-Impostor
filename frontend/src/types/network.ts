export type DeviceStatus = "trusted" | "unknown";

export interface WifiOverview {
  connected: boolean;
  interface_name: string | null;
  ssid: string | null;
  bssid: string | null;
  signal_percent: number | null;
  radio_type: string | null;
  band: string | null;
  channel: number | null;
  receive_rate_mbps: number | null;
  transmit_rate_mbps: number | null;
  authentication: string | null;
  cipher: string | null;
  local_ip: string | null;
  subnet_mask: string | null;
  gateway_ip: string | null;
  dns_servers: string[];
  local_mac: string | null;
  public_ip: string | null;
}

export interface LatencyTargetStats {
  target: string;
  label: string;
  reachable: boolean;
  avg_ms: number | null;
  min_ms: number | null;
  max_ms: number | null;
  jitter_ms: number | null;
  packet_loss_percent: number;
  samples_ms: (number | null)[];
}

export interface LatencyResponse {
  timestamp: string;
  gateway: LatencyTargetStats | null;
  internet: LatencyTargetStats | null;
}

export interface Device {
  mac: string;
  ip: string | null;
  hostname: string | null;
  vendor: string | null;
  alias: string | null;
  status: DeviceStatus;
  is_online: boolean;
  is_gateway: boolean;
  is_self: boolean;
  first_seen: string;
  last_seen: string;
}

export interface ScanResult {
  scanned_subnet: string | null;
  online_count: number;
  unknown_online_count: number;
  new_devices_found: number;
  duration_ms: number;
  devices: Device[];
}

export interface NetworkEvent {
  id: number;
  mac: string;
  ip: string | null;
  event_type: string;
  message: string;
  created_at: string;
}
