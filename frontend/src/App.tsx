import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  Copy,
  ExternalLink,
  Moon,
  Pencil,
  Radar,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  ShieldOff,
  Sun,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api } from "./api/client";
import { ConfirmDeleteModal } from "./components/ConfirmDeleteModal";
import { LatencyChart, LatencyPoint } from "./components/LatencyChart";
import { RouterBlockModal } from "./components/RouterBlockModal";
import {
  Device,
  LatencyResponse,
  NetworkEvent,
  WifiOverview,
} from "./types/network";

type FilterTab = "all" | "unknown" | "trusted" | "online";
type ThemeMode = "light" | "dark";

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
  const [deleteTarget, setDeleteTarget] = useState<Device | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("wifi-impostor-theme");
    return saved === "light" ? "light" : "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("wifi-impostor-theme", theme);
  }, [theme]);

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
        `${result.online_count} activos • ${result.duration_ms} ms • ${result.scanned_subnet || "LAN"}`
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

  const handleConfirmDelete = async (mac: string) => {
    await api.deleteDevice(mac);
    setDevices((prev) => prev.filter((d) => d.mac !== mac));
    setDeleteTarget(null);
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
          <div className="brand-mark">
            <Radar size={20} />
          </div>
          <div>
            <h1>WiFi Impostor</h1>
            <p className="subtitle">Telemetría Wi-Fi, latencia y detección de dispositivos</p>
          </div>
        </div>

        <div className="topbar-actions">
          <div className={`status-indicator ${unknownOnlineCount > 0 ? "is-alert" : "is-safe"}`}>
            <span className="dot-pulse" />
            <span>
              {unknownOnlineCount > 0
                ? `${unknownOnlineCount} ${unknownOnlineCount === 1 ? "desconocido activo" : "desconocidos activos"}`
                : `Red verificada • ${onlineCount} activos`}
            </span>
          </div>

          <button
            className="theme-switch"
            data-mode={theme}
            onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
            title={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
            aria-label={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
          >
            <span className="theme-switch-thumb" />
            <span className="theme-switch-icon sun">
              <Sun size={13} />
            </span>
            <span className="theme-switch-icon moon">
              <Moon size={13} />
            </span>
          </button>

          <button className="btn btn-primary" onClick={handleScan} disabled={scanning}>
            <RefreshCw size={15} className={scanning ? "spin" : ""} />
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

      {/* KPI Strip */}
      <section className="kpi-strip">
        <div className="kpi-tile">
          <span className="kpi-label">
            Red Wi-Fi
            {overview?.connected ? (
              <Wifi size={14} className="text-ok" />
            ) : (
              <WifiOff size={14} className="text-danger" />
            )}
          </span>
          <span className="kpi-value">{overview?.ssid || "Sin conexión"}</span>
          <span className="kpi-sub">
            {overview?.band || "—"} • Canal {overview?.channel ?? "—"} • Señal{" "}
            {overview?.signal_percent ?? 0}%
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">
            Latencia Router
            <Activity size={14} className="text-ok" />
          </span>
          <span className="kpi-value">
            {latency?.gateway?.avg_ms != null ? `${latency.gateway.avg_ms} ms` : "—"}
          </span>
          <span className="kpi-sub">
            Jitter {latency?.gateway?.jitter_ms ?? "—"} ms • Pérdida{" "}
            {latency?.gateway?.packet_loss_percent ?? "—"}%
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">
            Latencia Internet
            <Activity size={14} className="text-cobalt" />
          </span>
          <span className="kpi-value accent">
            {latency?.internet?.avg_ms != null ? `${latency.internet.avg_ms} ms` : "—"}
          </span>
          <span className="kpi-sub">
            Jitter {latency?.internet?.jitter_ms ?? "—"} ms • Pérdida{" "}
            {latency?.internet?.packet_loss_percent ?? "—"}%
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">
            Dispositivos
            <Server size={14} className="text-silver" />
          </span>
          <span className={`kpi-value ${unknownOnlineCount > 0 ? "warn" : ""}`}>
            {onlineCount} <span className="muted-sm">en línea</span>
          </span>
          <span className="kpi-sub">
            {unknownOnlineCount} desconocidos • {devices.length} registrados
          </span>
        </div>
      </section>

      <main className="dashboard-grid">
        {/* Network Technical Specs */}
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <Wifi size={16} className="text-cobalt" />
              <h2>Interfaz y Enlace</h2>
            </div>
            {overview?.gateway_ip && (
              <a
                href={`http://${overview.gateway_ip}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <ExternalLink size={13} />
                Panel Router
              </a>
            )}
          </div>

          {overview ? (
            <>
              <div className="signal-meter">
                <div className="signal-meter-top">
                  <span className="muted-sm">Intensidad de señal ({overview.radio_type || "Wi-Fi"})</span>
                  <strong className="mono text-silver">{overview.signal_percent ?? 0}%</strong>
                </div>
                <div className="signal-bar">
                  <div
                    className="signal-fill"
                    style={{ width: `${Math.min(100, overview.signal_percent ?? 0)}%` }}
                  />
                </div>
              </div>

              <div className="spec-list">
                <div className="spec-cell">
                  <span className="spec-label">IP Local</span>
                  <code className="spec-val">{overview.local_ip || "—"}</code>
                </div>
                <div className="spec-cell">
                  <span className="spec-label">Router (Gateway)</span>
                  <code className="spec-val">{overview.gateway_ip || "—"}</code>
                </div>
                <div className="spec-cell">
                  <span className="spec-label">IP Pública</span>
                  <code className="spec-val">{overview.public_ip || "No disponible"}</code>
                </div>
                <div className="spec-cell">
                  <span className="spec-label">Enlace RX / TX</span>
                  <code className="spec-val">
                    {overview.receive_rate_mbps ?? "—"} / {overview.transmit_rate_mbps ?? "—"} Mbps
                  </code>
                </div>
                <div className="spec-cell">
                  <span className="spec-label">Seguridad</span>
                  <span className="spec-val">
                    {overview.authentication || "—"} ({overview.cipher || "—"})
                  </span>
                </div>
                <div className="spec-cell">
                  <span className="spec-label">DNS</span>
                  <code className="spec-val">
                    {overview.dns_servers.length ? overview.dns_servers.join(", ") : "—"}
                  </code>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">Cargando telemetría...</div>
          )}
        </section>

        {/* Latency Chart */}
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <Activity size={16} className="text-cobalt" />
              <h2>Latencia en Tiempo Real</h2>
            </div>
            <span className="muted-xs mono">Muestreo cada 5s</span>
          </div>
          <LatencyChart history={latencyHistory} />
        </section>

        {/* Devices Table */}
        <section className="card card-full">
          <div className="card-header wrap">
            <div className="card-title">
              <Server size={16} className="text-cobalt" />
              <h2>Dispositivos en la Red</h2>
              {lastScanInfo && <span className="muted-xs mono">({lastScanInfo})</span>}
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
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Buscar IP, MAC, fabricante o alias..."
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
                          <span
                            className={`online-dot ${d.is_online ? "on" : "off"}`}
                            title={d.is_online ? "En línea" : "Desconectado"}
                          />
                          {d.is_gateway ? (
                            <span className="status-text info">Router</span>
                          ) : d.is_self ? (
                            <span className="status-text info">Este equipo</span>
                          ) : d.status === "trusted" ? (
                            <span className="status-text safe">Conocido</span>
                          ) : (
                            <span className="status-text unknown">Desconocido</span>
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
                            <button
                              className="icon-btn text-ok"
                              onClick={() => handleSaveAlias(d.mac)}
                              title="Guardar"
                            >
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
                        <code className="mono">{d.ip || "—"}</code>
                      </td>

                      <td>
                        <div className="mac-cell">
                          <code className="mono">{d.mac}</code>
                          <button
                            className="icon-btn"
                            onClick={() => handleCopyMac(d.mac)}
                            title="Copiar MAC"
                          >
                            {copiedMac === d.mac ? (
                              <Check size={13} className="text-ok" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </div>
                      </td>

                      <td>{d.vendor || "Desconocido"}</td>

                      <td className="muted-sm mono">{formatRelativeTime(d.last_seen)}</td>

                      <td>
                        <div className="row-actions">
                          <button
                            className="btn btn-xs btn-neutral btn-icon-solid"
                            onClick={() => {
                              setEditingMac(d.mac);
                              setAliasDraft(d.alias || "");
                            }}
                            title="Renombrar dispositivo"
                          >
                            <Pencil size={13} />
                          </button>

                          {!d.is_gateway && !d.is_self && (
                            <button
                              className={`btn btn-xs ${d.status === "trusted" ? "btn-warn" : "btn-safe"}`}
                              onClick={() => handleToggleTrust(d)}
                            >
                              {d.status === "trusted" ? (
                                <>
                                  <ShieldOff size={12} />
                                  Desconfiar
                                </>
                              ) : (
                                <>
                                  <ShieldCheck size={12} />
                                  Confiar
                                </>
                              )}
                            </button>
                          )}

                          {d.status === "unknown" && !d.is_gateway && !d.is_self && (
                            <button
                              className="btn btn-xs btn-danger"
                              onClick={() => setBlockTarget(d)}
                              title="Cómo bloquear en tu router"
                            >
                              <Ban size={12} />
                              Bloquear
                            </button>
                          )}

                          {!d.is_online && !d.is_gateway && !d.is_self && (
                            <button
                              className="btn btn-xs btn-secondary btn-icon-solid"
                              onClick={() => setDeleteTarget(d)}
                              title="Eliminar del historial"
                            >
                              <Trash2 size={13} />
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
              <AlertTriangle size={16} className="text-amber" />
              <h2>Historial de Alertas y Eventos</h2>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="empty-state">No hay eventos registrados todavía.</div>
          ) : (
            <ul className="events-list">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className={`event-item ${ev.event_type === "new_unknown_device" ? "is-warn" : ""}`}
                >
                  <span
                    className={`event-kind mono ${
                      ev.event_type === "new_unknown_device" ? "kind-warn" : "kind-info"
                    }`}
                  >
                    {ev.event_type === "new_unknown_device" ? "NUEVO" : "ESTADO"}
                  </span>
                  <span className="event-msg">{ev.message}</span>
                  <span className="muted-xs mono">{formatRelativeTime(ev.created_at)}</span>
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

      <ConfirmDeleteModal
        device={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
