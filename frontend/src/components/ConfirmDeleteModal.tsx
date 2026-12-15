import React from "react";
import { Trash2, X } from "lucide-react";
import { Device } from "../types/network";

interface Props {
  device: Device | null;
  onCancel: () => void;
  onConfirm: (mac: string) => void;
}

export const ConfirmDeleteModal: React.FC<Props> = ({ device, onCancel, onConfirm }) => {
  if (!device) return null;

  const displayName = device.alias || device.hostname || "Equipo sin nombre";

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Trash2 size={18} className="text-danger" />
            <h3>Eliminar dispositivo del historial</h3>
          </div>
          <button className="icon-btn" onClick={onCancel} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          ¿Seguro que querés eliminar a <strong>{displayName}</strong> del historial guardado? Si vuelve a conectarse más adelante, será detectado nuevamente.
        </p>

        <div className="modal-device-box">
          <div>
            <span className="spec-label">IP / Dirección MAC</span>
            <code className="mac-highlight">
              {device.ip || "Sin IP"} • {device.mac}
            </code>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn btn-neutral" onClick={onCancel}>
            Cancelar
          </button>
          <button className="btn btn-danger" onClick={() => onConfirm(device.mac)}>
            <Trash2 size={15} />
            Sí, eliminar
          </button>
        </div>
      </div>
    </div>
  );
};
