import React, { useState, useEffect } from "react";
import styles from "../estilos/seguridad.module.css";
import { MdCamera, MdRouter, MdSave, MdCancel } from "react-icons/md";

// 1. ESTADO INICIAL ACTUALIZADO (Con puertos por defecto correctos)
const initialFormData = {
  nombre: "Cámara Nueva",
  posicion_grid: 1,
  tipo: "fija",
  ip: "192.168.1.164",
  puerto_rtsp: "554",
  puerto_onvif: "8899",
  ruta: "/Streaming/Channels/101",
  usuario: "admin",
  password: "",
  ws_port: "9001" // Puerto WebSocket base
};

export default function ModalGestionarCamara({ isOpen, camaraEditar, onClose, onGuardado }) {
  const [formData, setFormData] = useState(initialFormData);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);

  // 2. EFECTO PARA CARGAR DATOS AL EDITAR
  useEffect(() => {
    if (isOpen) {
      if (camaraEditar) {
        setFormData({
          ...initialFormData,
          ...camaraEditar,
          puerto_rtsp: camaraEditar.puerto_rtsp || "554",
          puerto_onvif: camaraEditar.puerto_onvif || "8899",
          ws_port: camaraEditar.ws_port || "9001"
        });
      } else {
        setFormData(initialFormData);
      }
      setError(null);
    }
  }, [isOpen, camaraEditar]);

  const validarIP = (ip) => /^(\d{1,3}\.){3}\d{1,3}$/.test(ip);

  // 3. LÓGICA DE ENVÍO AL BACKEND
  const handleSubmit = async (e) => {
    e.preventDefault();
    setGuardando(true);
    setError(null);

    if (!validarIP(formData.ip)) {
      setError("La IP no tiene un formato válido (ej: 192.168.1.164)");
      setGuardando(false);
      return;
    }

    const url = camaraEditar
      ? `http://localhost:3003/api/camaras/${camaraEditar.id}`
      : `http://localhost:3003/api/camaras`;

    const method = camaraEditar ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "Error al guardar cámara");
      }

      onGuardado();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h3>{camaraEditar ? "✏️ Editar Cámara" : "➕ Nueva Cámara"}</h3>
        </div>

        <form onSubmit={handleSubmit} className={styles.formConfig}>
          
          {/* FILA 1: NOMBRE Y TIPO */}
          <div className={styles.formRow}>
            <div className={styles.formGroup}>
              <label htmlFor="nombre">Nombre de la Cámara *</label>
              <input
                id="nombre"
                value={formData.nombre}
                onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                required
                disabled={guardando}
              />
            </div>
            <div className={styles.formGroup}>
              <label htmlFor="tipo">Tipo de Cámara</label>
              <select
                id="tipo"
                value={formData.tipo}
                onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}
                disabled={guardando}
              >
                <option value="fija">📷 Fija</option>
                <option value="ptz">🕹️ PTZ (Móvil)</option>
              </select>
            </div>
          </div>

          {/* FILA 2: CONFIGURACIÓN DE RED (IP Y PUERTOS) */}
          <div className={styles.formRow}>
            <div className={styles.formGroup} style={{ flex: 2 }}>
              <label htmlFor="ip">Dirección IP *</label>
              <input
                id="ip"
                value={formData.ip}
                onChange={(e) => setFormData({ ...formData, ip: e.target.value })}
                required
                placeholder="192.168.x.x"
                disabled={guardando}
              />
            </div>
            
            <div className={styles.formGroup}>
              <label htmlFor="puerto_rtsp">P. RTSP</label>
              <input
                id="puerto_rtsp"
                value={formData.puerto_rtsp}
                onChange={(e) => setFormData({ ...formData, puerto_rtsp: e.target.value })}
                placeholder="554"
                disabled={guardando}
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="puerto_onvif">P. PTZ</label>
              <input
                id="puerto_onvif"
                value={formData.puerto_onvif}
                onChange={(e) => setFormData({ ...formData, puerto_onvif: e.target.value })}
                placeholder="8899"
                disabled={guardando}
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="ws_port" title="Puerto WebSocket para el video">P. Stream</label>
              <input
                id="ws_port"
                type="number"
                value={formData.ws_port}
                onChange={(e) => setFormData({ ...formData, ws_port: e.target.value })}
                placeholder="9001"
                style={{ borderColor: "#10b981", fontWeight: "bold" }}
                required
                disabled={guardando}
              />
            </div>
          </div>

          {/* FILA 3: CREDENCIALES */}
          <div className={styles.formRow}>
            <div className={styles.formGroup}>
              <label htmlFor="usuario">Usuario Cámara</label>
              <input
                id="usuario"
                value={formData.usuario}
                onChange={(e) => setFormData({ ...formData, usuario: e.target.value })}
                disabled={guardando}
              />
            </div>
            <div className={styles.formGroup}>
              <label htmlFor="password">Contraseña Cámara</label>
              <input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                disabled={guardando}
              />
            </div>
          </div>

          {/* FILA 4: RUTA RTSP */}
          <div className={styles.formGroup}>
            <label htmlFor="ruta">Ruta de Stream (RTSP)</label>
            <input
              id="ruta"
              value={formData.ruta}
              onChange={(e) => setFormData({ ...formData, ruta: e.target.value })}
              placeholder="/Streaming/Channels/101"
              disabled={guardando}
            />
            <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '5px' }}>
              * Nota: Recuerde usar puertos de Stream diferentes para cada cámara (9001, 9002, etc).
            </p>
          </div>

          {error && <div className={styles.errorMensaje}>⚠️ {error}</div>}

          {/* FOOTER: BOTONES ACCIÓN */}
          <div className={styles.modalFooter}>
            <button
              type="button"
              onClick={onClose}
              className={styles.btnCancelar}
              disabled={guardando}
            >
              <MdCancel /> Cancelar
            </button>
            <button
              type="submit"
              className={styles.btnGuardar}
              disabled={guardando}
            >
              <MdSave /> {guardando ? "Guardando..." : "Guardar Configuración"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}