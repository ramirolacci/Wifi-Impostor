import {
  Device,
  DeviceStatus,
  LatencyResponse,
  NetworkEvent,
  ScanResult,
  WifiOverview,
} from "../types/network";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(detail || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: (includePublicIp = true) =>
    request<WifiOverview>(`/api/network/overview?include_public_ip=${includePublicIp}`),
  getLatency: () => request<LatencyResponse>("/api/network/latency"),
  getDevices: () => request<Device[]>("/api/devices"),
  scanDevices: () => request<ScanResult>("/api/devices/scan", { method: "POST" }),
  updateDevice: (mac: string, payload: { alias?: string; status?: DeviceStatus }) =>
    request<Device>(`/api/devices/${encodeURIComponent(mac)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteDevice: (mac: string) =>
    request<{ deleted: string }>(`/api/devices/${encodeURIComponent(mac)}`, {
      method: "DELETE",
    }),
  getEvents: () => request<NetworkEvent[]>("/api/events?limit=30"),
};
