import React, { useEffect, useRef, useState } from "react";
import JSMpeg from "jsmpeg-player";
import styles from "../estilos/seguridad.module.css";
import {
  MdEdit,
  MdDelete,
  MdGamepad,
  MdCamera,
  MdFiberManualRecord,
  MdAdd,
  MdPause,
  MdWarning,
  MdCircle,
} from "react-icons/md";

export default function CamaraCard({
  camara,
  onDobleClick,
  onActualizar,
  onEditar,
}) {
  const canvasRef = useRef(null);
  const playerRef = useRef(null);
  const [error, setError] = useState(false);
  const [capturando, setCapturando] = useState(false);

  useEffect(() => {
    // Solo iniciar stream si la cámara está activa y tiene ws_port
    if (camara.estado === "activa" && camara.ws_port && canvasRef.current) {
      try {
        const wsUrl = `ws://localhost:${camara.ws_port}`;

        // Configurar el canvas con willReadFrequently ANTES de JSMpeg
        const ctx = canvasRef.current.getContext("2d", {
          willReadFrequently: true,
        });

        playerRef.current = new JSMpeg.Player(wsUrl, {
          canvas: canvasRef.current,
          autoplay: true,
          audio: false,
          disableGl: true, // CAMBIO: Deshabilitar WebGL para evitar errores de shader
          preserveDrawingBuffer: true, // Evita advertencias de GPU
          onSourceCompleted: () => {
            console.log(`Stream completado: ${camara.nombre}`);
          },
        });

        setError(false);
      } catch (e) {
        console.error(`Error iniciando JSMpeg para ${camara.nombre}:`, e);
        setError(true);
      }
    }

    // =====================================================
    // CLEANUP CORREGIDO - Previene error de WebSocket null
    // =====================================================
    return () => {
      const player = playerRef.current;
      if (!player) return;

      try {
        // 1. Detener el player (si tiene el método stop)
        if (typeof player.stop === "function") {
          player.stop();
        }

        // 2. Cerrar WebSocket de forma segura ANTES de destruir
        if (player.source?.socket) {
          // Solo cerrar si el socket existe y está abierto
          if (
            player.source.socket.readyState === WebSocket.OPEN ||
            player.source.socket.readyState === WebSocket.CONNECTING
          ) {
            player.source.socket.close();
          }
        }

        // 3. Destruir el player
        if (typeof player.destroy === "function") {
          player.destroy();
        }

        console.log(`[JSMpeg] Cleanup exitoso: ${camara.nombre}`);
      } catch (err) {
        // Este error es normal si el stream ya se cerró externamente
        console.debug(`[JSMpeg] Cleanup ya realizado: ${camara.nombre}`);
      } finally {
        playerRef.current = null;
      }
    };
  }, [camara.ws_port, camara.estado, camara.nombre]);

  const handleCaptura = async (e) => {
    e.stopPropagation(); // Evita que se abra el panel PTZ al capturar
    if (capturando || camara.estado !== "activa") return;

    setCapturando(true);
    try {
      // CORRECCIÓN: Apuntamos a la ruta exacta que creamos en api-server.cjs
      const response = await fetch(
        `http://localhost:3003/api/camaras/${camara.id}/capturar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // No hace falta enviar el body porque el ID ya va en la URL
        },
      );

      if (!response.ok) throw new Error("Error al capturar");

      const data = await response.json();
      console.log("📸 Foto guardada:", data.foto);

      // Mantenemos el efecto visual de carga un momento
      setTimeout(() => setCapturando(false), 1000);
    } catch (err) {
      console.error("Error en captura rápida:", err);
      setCapturando(false);
      alert(
        "No se pudo tomar la foto. Verifica que la cámara esté transmitiendo.",
      );
    }
  };

  const handleEliminar = async (e) => {
    e.stopPropagation();

    if (
      window.confirm(
        `¿Seguro que quieres eliminar la cámara "${camara.nombre}"?`,
      )
    ) {
      try {
        const response = await fetch(
          `http://localhost:3003/api/camaras/${camara.id}`,
          {
            method: "DELETE",
          },
        );

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Error al eliminar la cámara");
        }

        onActualizar();
      } catch (err) {
        console.error("Error eliminando cámara:", err);
        alert(`No se pudo eliminar la cámara: ${err.message}`);
      }
    }
  };

  const getEstadoClase = () => {
    switch (camara.estado) {
      case "activa":
        return styles.estadoActiva;
      case "inactiva":
        return styles.estadoInactiva;
      case "error":
        return styles.estadoError;
      default:
        return styles.estadoVacia;
    }
  };

  const getEstadoIcono = () => {
    switch (camara.estado) {
      case "activa":
        return <MdCircle color="#4ade80" size={12} />;
      case "inactiva":
        return <MdCircle color="#fbbf24" size={12} />;
      case "error":
        return <MdCircle color="#f87171" size={12} />;
      default:
        return <MdCircle color="#6b7280" size={12} />;
    }
  };

  return (
    <div
      className={`${styles.camaraCard} ${getEstadoClase()} ${capturando ? styles.flashCaptura : ""}`}
      onDoubleClick={() => onDobleClick(camara)}
      title={
        camara.estado === "vacia"
          ? "Doble click para configurar"
          : "Doble click para expandir"
      }
    >
      {/* Header de la cámara */}
      <div className={styles.camaraHeader}>
        <div className={styles.camaraInfo}>
          <span className={styles.camaraNumero}>#{camara.posicion_grid}</span>
          <span className={styles.cameraNombre}>{camara.nombre}</span>
        </div>

        <div className={styles.camaraControles}>
          {camara.estado !== "vacia" && (
            <>
              <button
                className={styles.btnIcono}
                onClick={(e) => {
                  e.stopPropagation();
                  onEditar(camara);
                }}
                title="Editar Cámara"
              >
                <MdEdit size={18} />
              </button>
              <button
                className={styles.btnIcono}
                onClick={handleEliminar}
                title="Eliminar Cámara"
              >
                <MdDelete size={18} />
              </button>
            </>
          )}

          {camara.tipo === "ptz" && camara.estado === "activa" && (
            <button
              className={styles.btnPTZ}
              onClick={(e) => {
                e.stopPropagation();
                // TODO: Abrir panel PTZ
              }}
              title="Controles PTZ"
            >
              <MdGamepad size={18} />
            </button>
          )}

          {camara.estado === "activa" && (
            <button
              className={styles.btnCapturaSmall}
              onClick={handleCaptura}
              disabled={capturando}
              title="Captura manual"
            >
              {capturando ? (
                <MdFiberManualRecord size={18} />
              ) : (
                <MdCamera size={18} />
              )}
            </button>
          )}

          <span className={styles.estadoIndicador} title={camara.estado}>
            {getEstadoIcono()}
          </span>
        </div>
      </div>

      {/* Área de video */}
      <div className={styles.camaraVideoArea}>
        {camara.estado === "vacia" ? (
          <div className={styles.camaraVacia} style={{ cursor: "default" }}>
            <div
              className={styles.iconoVacio}
              style={{ opacity: 0.1, marginBottom: "10px" }}
            >
              <MdCamera size={54} />
            </div>
            <p
              style={{
                letterSpacing: "2px",
                fontSize: "0.7rem",
                fontWeight: "bold",
                color: "#444",
                textTransform: "uppercase",
              }}
            >
              Canal Disponible
            </p>
            <span style={{ fontSize: "0.6rem", color: "#333" }}>
              Sin señal de video
            </span>
          </div>
        ) : camara.estado === "inactiva" ? (
          <div className={styles.camaraInactiva}>
            <div className={styles.iconoInactivo}>
              <MdPause size={48} />
            </div>
            <p>Cámara Desconectada</p>
            <span className={styles.textoAyuda}>
              Doble click para configurar
            </span>
          </div>
        ) : camara.estado === "error" ? (
          <div className={styles.camaraError}>
            <div className={styles.iconoError}>
              <MdWarning size={48} />
            </div>
            <p>Error de Conexión</p>
            <span className={styles.textoAyuda}>Verificar configuración</span>
          </div>
        ) : (
          <>
            <canvas ref={canvasRef} className={styles.camaraCanvas}></canvas>
            {error && (
              <div className={styles.errorOverlaySmall}>
                <MdWarning size={16} /> Error de Stream
              </div>
            )}
            <div className={styles.camaraOverlay}>
              <span className={styles.camaraFPS}>20 FPS</span>
              {camara.tipo === "ptz" && (
                <span className={styles.tipoBadge}>PTZ</span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
