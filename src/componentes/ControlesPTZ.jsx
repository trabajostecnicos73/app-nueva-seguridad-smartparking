import React, { useState } from "react";
import styles from "../estilos/seguridad.module.css";
import {
  MdArrowUpward,
  MdArrowDownward,
  MdArrowBack,
  MdArrowForward,
  MdAdd,
  MdRemove,
  MdRadioButtonChecked, // Reemplazo para el centro del PAD
  MdCameraAlt
} from "react-icons/md";

/**
 * COMPONENTE: ControlesPTZ
 * Maneja el movimiento, zoom y velocidad de cámaras PTZ vía ONVIF.
 */
export default function ControlesPTZ({ camaraId }) {
  const [velocidad, setVelocidad] = useState(50);

  // 1. Función genérica para enviar comandos al backend
  const enviarComando = async (endpoint, payload = {}) => {
    if (!camaraId) return;
    try {
      await fetch(
        `http://localhost:3003/api/camaras/${camaraId}/ptz/${endpoint}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, velocidad: parseInt(velocidad) }),
        }
      );
    } catch (error) {
      console.error("[PTZ] Error de comunicación:", error);
    }
  };

  // 2. Funciones de acción
  const mover = (dir) => enviarComando("mover", { direccion: dir });
  const detener = () => enviarComando("detener");
  const manejarZoom = (tipo) => enviarComando("mover", { direccion: tipo === 'in' ? 'zoom_in' : 'zoom_out' });

  return (
    <div className={styles.ptzContainer}>
      <h4 className={styles.ptzTitulo}>Control Remoto</h4>

      {/* Cruz de Movimiento (Joypad) */}
      <div className={styles.ptzPad}>
        <div /> {/* Top-Left */}
        <button 
          onMouseDown={() => mover('arriba')} 
          onMouseUp={detener} 
          title="Arriba"
        >
          <MdArrowUpward />
        </button>
        <div /> {/* Top-Right */}

        <button 
          onMouseDown={() => mover('izquierda')} 
          onMouseUp={detener} 
          title="Izquierda"
        >
          <MdArrowBack />
        </button>
        
        <div className={styles.btnCentro}>
          <MdRadioButtonChecked size={14} color="#64748b" />
        </div>

        <button 
          onMouseDown={() => mover('derecha')} 
          onMouseUp={detener} 
          title="Derecha"
        >
          <MdArrowForward />
        </button>

        <div /> {/* Bottom-Left */}
        <button 
          onMouseDown={() => mover('abajo')} 
          onMouseUp={detener} 
          title="Abajo"
        >
          <MdArrowDownward />
        </button>
        <div /> {/* Bottom-Right */}
      </div>

      {/* Controles de Zoom */}
      <div className={styles.zoomGroup}>
        <button onClick={() => manejarZoom('in')} className={styles.btnZoom}>
          <MdAdd /> Zoom +
        </button>
        <button onClick={() => manejarZoom('out')} className={styles.btnZoom}>
          <MdRemove /> Zoom -
        </button>
      </div>

      {/* Control de Velocidad */}
      <div className={styles.velocidadGroup}>
        <div className={styles.velocidadHeader}>
          <span>Velocidad Motor</span>
          <span>{velocidad}%</span>
        </div>
        <input
          type="range"
          min="1"
          max="100"
          value={velocidad}
          onChange={(e) => setVelocidad(e.target.value)}
          className={styles.ptzSlider}
        />
      </div>
    </div>
  );
}
