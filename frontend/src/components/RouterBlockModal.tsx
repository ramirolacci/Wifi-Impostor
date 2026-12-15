import React, { useState } from "react";
import { Check, Copy, ExternalLink, ShieldAlert, X } from "lucide-react";
import { Device } from "../types/network";

interface Props {
  device: Device | null;
  gatewayIp: string | null;
  onClose: () => void;
}

export const RouterBlockModal: React.FC<Props> = ({ device, gatewayIp, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!device) return null;

  const routerUrl = gatewayIp ? `http://${gatewayIp}` : "http://192.168.1.1";

  const handleCopyMac = async () => {
    try {
      await navigator.clipboard.writeText(device.mac);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard is unavailable
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <ShieldAlert size={20} className="text-danger" />
            <h3>Bloquear dispositivo en el Router</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          La forma segura y permanente de expulsar un intruso es bloquear su dirección{" "}
          <strong>MAC</strong> desde el control de acceso de tu router.
        </p>

        <div className="modal-device-box">
          <div>
            <span className="spec-label">Dirección MAC a bloquear</span>
            <code className="mac-highlight">{device.mac}</code>
          </div>
          <button className="btn btn-secondary" onClick={handleCopyMac}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copiada" : "Copiar MAC"}
          </button>
        </div>

        <ol className="modal-steps">
          <li>Copiá la dirección MAC de arriba.</li>
          <li>
            Abrí el panel de administración de tu router (<code>{routerUrl}</code>) e iniciá sesión.
          </li>
          <li>
            Buscá la sección <strong>Seguridad</strong>, <strong>Control de Acceso</strong> o{" "}
            <strong>Filtrado MAC (Lista Negra)</strong>.
          </li>
          <li>Agregá la MAC copiada para bloquear su acceso y guardá los cambios.</li>
          <li>Como refuerzo adicional, considerá cambiar la contraseña de tu Wi-Fi.</li>
        </ol>

        <div className="modal-actions">
          <button className="btn btn-neutral" onClick={onClose}>
            Cerrar
          </button>
          <a
            href={routerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            <ExternalLink size={15} />
            Abrir panel del router ({gatewayIp || "192.168.1.1"})
          </a>
        </div>
      </div>
    </div>
  );
};
