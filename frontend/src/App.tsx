import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  RefreshCw,
  Router,
  Search,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api } from "./api/client";
import { LatencyChart, LatencyPoint } from "./components/LatencyChart";
import { RouterBlockModal } from "./components/RouterBlockModal";
import {
  Device,
  LatencyResponse,
  NetworkEvent,
  WifiOverview,
} from "./types/network";

type FilterTab = "all" | "unknown" | "trusted" | "online";

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function App() {
  const [overview, setOverview] = useState<WifiOverview | null>(null);
  const [latency, setLatency] = useState<LatencyResponse | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<LatencyPoint[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [events, setEvents] = useState<NetworkEvent[]>([]);

  const [scanning, setScanning] = useState(false);
  const [lastScanInfo, setLastScanInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [editingMac, setEditingMac] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");
  const [copiedMac, setCopiedMac] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<Device | null>(null);

  const loadStaticData = useCallback(async () => {
    try {
      const [ov, devs, evs] = await Promise.all([
        api.getOverview(true),
        api.getDevices(),
        api.getEvents(),
      ]);
      setOverview(ov);
      setDevices(devs);
      setEvents(evs);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error conectando con el backend local");
    }
  }, []);

  const pollLatency = useCallback(async () => {
    try {
      const lat = await api.getLatency();
      setLatency(lat);
      const timeLabel = new Date(lat.timestamp).toLocaleTimeString("es-AR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setLatencyHistory((prev) => [
        ...prev.slice(-19),
        {
          timeLabel,
          gatewayMs: lat.gateway?.avg_ms ?? null,
          internetMs: lat.internet?.avg_ms ?? null,
        },
      ]);
    } catch {
      // Keep previous latency state on transient errors
    }
  }, []);

  const handleScan = useCallback(async () => {
    setScanning(true);
    setErrorMsg(null);
    try {
      const result = await api.scanDevices();
      setDevices(result.devices);
      setLastScanInfo(
        `${result.online_count} en línea • ${result.duration_ms} ms (${result.scanned_subnet || "red local"})`
      );
      const [ov, evs] = await Promise.all([api.getOverview(true), api.getEvents()]);
      setOverview(ov);
      setEvents(evs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al escanear la red");
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    loadStaticData();
    pollLatency();
    handleScan();

    const latTimer = setInterval(pollLatency, 5000);
    const ovTimer = setInterval(() => api.getOverview(false).then(setOverview).catch(() => {}), 10000);

    return () => {
      clearInterval(latTimer);
      clearInterval(ovTimer);
    };
  }, [loadStaticData, pollLatency, handleScan]);

  const handleToggleTrust = async (device: Device) => {
    const nextStatus = device.status === "trusted" ? "unknown" : "trusted";
    const updated = await api.updateDevice(device.mac, { status: nextStatus });
    setDevices((prev) => prev.map((d) => (d.mac === updated.mac ? updated : d)));
    api.getEvents().then(setEvents).catch(() => {});
  };

  const handleSaveAlias = async (mac: string) => {
    const updated = await api.updateDevice(mac, { alias: aliasDraft });
    setDevices((prev) => prev.map((d) => (d.mac === updated.mac ? updated : d)));
    setEditingMac(null);
  };

  const handleDelete = async (mac: string) => {
    await api.deleteDevice(mac);
    setDevices((prev) => prev.filter((d) => d.mac !== mac));
  };

  const handleCopyMac = async (mac: string) => {
    try {
      await navigator.clipboard.writeText(mac);
      setCopiedMac(mac);
      setTimeout(() => setCopiedMac(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const unknownOnlineCount = useMemo(
    () => devices.filter((d) => d.is_online && d.status === "unknown").length,
    [devices]
  );
  const onlineCount = useMemo(() => devices.filter((d) => d.is_online).length, [devices]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (filter === "unknown" && d.status !== "unknown") return false;
      if (filter === "trusted" && d.status !== "trusted") return false;
      if (filter === "online" && !d.is_online) return false;
      if (!q) return true;
      return (
        (d.ip && d.ip.toLowerCase().includes(q)) ||
        d.mac.toLowerCase().includes(q) ||
        (d.vendor && d.vendor.toLowerCase().includes(q)) ||
        (d.hostname && d.hostname.toLowerCase().includes(q)) ||
        (d.alias && d.alias.toLowerCase().includes(q))
      );
    });
  }, [devices, filter, search]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Wifi size={22} />
          </div>
          <div>
            <h1>WiFi Impostor</h1>
            <p className="subtitle">Monitor de red local, latencia y detección de intrusos</p>
          </div>
        </div>

        <div className="topbar-actions">
          <div className={`status-pill ${unknownOnlineCount > 0 ? "pill-alert" : "pill-safe"}`}>
            {unknownOnlineCount > 0 ? (
              <>
                <AlertTriangle size={16} />
                <span>
                  {unknownOnlineCount}{" "}
                  {unknownOnlineCount === 1 ? "dispositivo desconocido" : "dispositivos desconocidos"}
                </span>
              </>
            ) : (
              <>
                <ShieldCheck size={16} />
                <span>Red segura • {onlineCount} en línea</span>
              </>
            )}
          </div>

          <button className="btn btn-primary" onClick={handleScan} disabled={scanning}>
            <RefreshCw size={16} className={scanning ? "spin" : ""} />
            {scanning ? "Escaneando..." : "Escanear red"}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="error-banner">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <main className="dashboard-grid">
        {/* Wi-Fi Overview Card */}
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              {overview?.connected ? <Wifi size={18} className="text-accent" /> : <WifiOff size={18} className="text-danger" />}
              <h2>Tu Red Wi-Fi</h2>
            </div>
            {overview?.gateway_ip && (
              <a
                href={`http://${overview.gateway_ip}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <ExternalLink size={14} />
                Panel Router
              </a>
            )}
          </div>

          {overview ? (
            <div className="wifi-details">
              <div className="ssid-banner">
                <div>
                  <span className="label">Red conectada (SSID)</span>
                  <div className="ssid-name">{overview.ssid || "Sin conexión Wi-Fi"}</div>
                  <div className="muted-sm">
                    {overview.band || "—"} • Canal {overview.channel ?? "—"} • {overview.radio_type || "—"}
                  </div>
                </div>
                <div className="signal-box">
                  <span className="signal-value">{overview.signal_percent ?? 0}%</span>
                  <div className="signal-bar">
                    <div
                      className="signal-fill"
                      style={{ width: `${Math.min(100, overview.signal_percent ?? 0)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <span className="label">IP Local</span>
                  <code>{overview.local_ip || "—"}</code>
                </div>
                <div className="kv-item">
                  <span className="label">Puerta de Enlace (Router)</span>
                  <code>{overview.gateway_ip || "—"}</code>
                </div>
                <div className="kv-item">
                  <span className="label">IP Pública</span>
                  <code>{overview.public_ip || "—"}</code>
                </div>
                <div className="kv-item">
                  <span className="label">Velocidad RX / TX</span>
                  <code>
                    {overview.receive_rate_mbps ?? "—"} / {overview.transmit_rate_mbps ?? "—"} Mbps
                  </code>
                </div>
                <div className="kv-item">
                  <span className="label">Seguridad</span>
                  <span>
                    {overview.authentication || "—"} ({overview.cipher || "—"})
                  </span>
                </div>
                <div className="kv-item">
                  <span className="label">Servidores DNS</span>
                  <code>{overview.dns_servers.length ? overview.dns_servers.join(", ") : "—"}</code>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-state">Cargando telemetría Wi-Fi...</div>
          )}
        </section>

        {/* Latency Card */}
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <Activity size={18} className="text-accent" />
              <h2>Latencia y Salud de Conexión</h2>
            </div>
            <span className="muted-sm">Actualiza cada 5s</span>
          </div>

          <div className="latency-metrics">
            <div className="metric-box">
              <span className="label">Ping al Router</span>
              <strong className="metric-val text-green">
                {latency?.gateway?.avg_ms != null ? `${latency.gateway.avg_ms} ms` : "—"}
              </strong>
              <span className="muted-xs">
                Jitter: {latency?.gateway?.jitter_ms ?? "—"} ms • Pérdida:{" "}
                {latency?.gateway?.packet_loss_percent ?? "—"}%
              </span>
            </div>

            <div className="metric-box">
              <span className="label">Ping a Internet (1.1.1.1)</span>
              <strong className="metric-val text-accent">
                {latency?.internet?.avg_ms != null ? `${latency.internet.avg_ms} ms` : "—"}
              </strong>
              <span className="muted-xs">
                Jitter: {latency?.internet?.jitter_ms ?? "—"} ms • Pérdida:{" "}
                {latency?.internet?.packet_loss_percent ?? "—"}%
              </span>
            </div>
          </div>

          <LatencyChart history={latencyHistory} />
        </section>

        {/* Devices Table */}
        <section className="card card-full">
          <div className="card-header wrap">
            <div className="card-title">
              <Router size={18} className="text-accent" />
              <h2>Dispositivos en tu Red</h2>
              {lastScanInfo && <span className="muted-sm">({lastScanInfo})</span>}
            </div>

            <div className="toolbar">
              <div className="tabs">
                {(
                  [
                    ["all", `Todos (${devices.length})`],
                    ["unknown", `Desconocidos (${devices.filter((d) => d.status === "unknown").length})`],
                    ["trusted", `Conocidos (${devices.filter((d) => d.status === "trusted").length})`],
                    ["online", `En línea (${onlineCount})`],
                  ] as [FilterTab, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    className={`tab-btn ${filter === key ? "active" : ""}`}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="search-box">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Buscar IP, MAC, fabricante o nombre..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="table-wrap">
            <table className="devices-table">
              <thead>
                <tr>
                  <th>Estado</th>
                  <th>Dispositivo / Alias</th>
                  <th>IP</th>
                  <th>Dirección MAC</th>
                  <th>Fabricante</th>
                  <th>Última vez visto</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredDevices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      No hay dispositivos que coincidan con el filtro actual.
                    </td>
                  </tr>
                ) : (
                  filteredDevices.map((d) => (
                    <tr key={d.mac} className={d.status === "unknown" && d.is_online ? "row-alert" : ""}>
                      <td>
                        <div className="status-cell">
                          <span className={`online-dot ${d.is_online ? "on" : "off"}`} title={d.is_online ? "En línea" : "Desconectado"} />
                          {d.is_gateway ? (
                            <span className="badge badge-info">Router</span>
                          ) : d.is_self ? (
                            <span className="badge badge-info">Este equipo</span>
                          ) : d.status === "trusted" ? (
                            <span className="badge badge-safe">Conocido</span>
                          ) : (
                            <span className="badge badge-danger">Desconocido</span>
                          )}
                        </div>
                      </td>

                      <td>
                        {editingMac === d.mac ? (
                          <div className="alias-edit">
                            <input
                              type="text"
                              value={aliasDraft}
                              onChange={(e) => setAliasDraft(e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && handleSaveAlias(d.mac)}
                              placeholder="Nombre del equipo..."
                              autoFocus
                            />
                            <button className="icon-btn text-green" onClick={() => handleSaveAlias(d.mac)} title="Guardar">
                              <Check size={15} />
                            </button>
                          </div>
                        ) : (
                          <div className="device-name-cell">
                            <strong>{d.alias || d.hostname || "Equipo sin nombre"}</strong>
                            {d.alias && d.hostname && <span className="muted-xs">{d.hostname}</span>}
                          </div>
                        )}
                      </td>

                      <td>
                        <code>{d.ip || "—"}</code>
                      </td>

                      <td>
                        <div className="mac-cell">
                          <code>{d.mac}</code>
                          <button
                            className="icon-btn"
                            onClick={() => handleCopyMac(d.mac)}
                            title="Copiar MAC"
                          >
                            {copiedMac === d.mac ? <Check size={13} className="text-green" /> : <Copy size={13} />}
                          </button>
                        </div>
                      </td>

                      <td>{d.vendor || "Desconocido"}</td>

                      <td className="muted-sm">{formatRelativeTime(d.last_seen)}</td>

                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-btn"
                            onClick={() => {
                              setEditingMac(d.mac);
                              setAliasDraft(d.alias || "");
                            }}
                            title="Renombrar dispositivo"
                          >
                            <Edit3 size={15} />
                          </button>

                          {!d.is_gateway && !d.is_self && (
                            <button
                              className={`btn btn-xs ${d.status === "trusted" ? "btn-ghost" : "btn-safe"}`}
                              onClick={() => handleToggleTrust(d)}
                            >
                              {d.status === "trusted" ? "Marcar desconocido" : "Confiar"}
                            </button>
                          )}

                          {d.status === "unknown" && !d.is_gateway && !d.is_self && (
                            <button
                              className="btn btn-xs btn-danger"
                              onClick={() => setBlockTarget(d)}
                              title="Cómo bloquear en tu router"
                            >
                              <Ban size={13} />
                              Bloquear
                            </button>
                          )}

                          {!d.is_online && !d.is_gateway && !d.is_self && (
                            <button
                              className="icon-btn text-danger"
                              onClick={() => handleDelete(d.mac)}
                              title="Eliminar del historial"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Events Log */}
        <section className="card card-full">
          <div className="card-header">
            <div className="card-title">
              <AlertTriangle size={18} className="text-warn" />
              <h2>Historial de Alertas y Eventos</h2>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="empty-state">No hay eventos registrados todavía.</div>
          ) : (
            <ul className="events-list">
              {events.map((ev) => (
                <li key={ev.id} className="event-item">
                  <span className={`event-tag ${ev.event_type === "new_unknown_device" ? "tag-warn" : "tag-info"}`}>
                    {ev.event_type === "new_unknown_device" ? "INTRUSO / NUEVO" : "ESTADO"}
                  </span>
                  <span className="event-msg">{ev.message}</span>
                  <span className="muted-xs">{formatRelativeTime(ev.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <RouterBlockModal
        device={blockTarget}
        gatewayIp={overview?.gateway_ip || null}
        onClose={() => setBlockTarget(null)}
      />
    </div>
  );
}
