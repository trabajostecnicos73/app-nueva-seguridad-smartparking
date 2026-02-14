import React, { useEffect, useRef, useState } from "react";
import JSMpeg from "jsmpeg-player";
import ControlesPTZ from "./ControlesPTZ";
import styles from "../estilos/seguridad.module.css";

// --- 1. IMPORTACIÓN DE ICONOS DE REACT-ICONS ---
import {
  MdClose,
  MdRadioButtonChecked,
  MdHistory,
  MdCameraAlt,
  MdGamepad,
  MdSettingsBackupRestore,
  MdFullscreen,
  MdFullscreenExit,
  MdWarning,
} from "react-icons/md";
import { IoMdVideocam } from "react-icons/io";

/**
 * COMPONENTE: CamaraExpandida
 * Implementa visualización en vivo, playback de clips y exportación de evidencia.
 */
export default function CamaraExpandida({ camara, onCerrar }) {
  // --- 2. REFERENCIAS PARA DOM Y PLAYERS ---
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const playerRef = useRef(null);

  // --- 3. ESTADOS DE INTERFAZ Y REPRODUCCIÓN ---
  const [esLive, setEsLive] = useState(true);
  const [capturando, setCapturando] = useState(false);
  const [mostrarPTZ, setMostrarPTZ] = useState(false);
  const [esFullscreen, setEsFullscreen] = useState(false);
  const [errorBuffer, setErrorBuffer] = useState(false);

  // --- 4. EFECTO: CONTROL DEL STREAM JSMPEG (VIVO) ---
  useEffect(() => {
    let montado = true;
    let intentoReconexion = null;

    if (esLive && camara.ws_port && canvasRef.current) {
      try {
        const wsUrl = `ws://localhost:${camara.ws_port}`;

        // Configurar el canvas con willReadFrequently ANTES de JSMpeg
        canvasRef.current.getContext("2d", { willReadFrequently: true });

        playerRef.current = new JSMpeg.Player(wsUrl, {
          canvas: canvasRef.current,
          autoplay: true,
          audio: false,
          disableGl: true,
          preserveDrawingBuffer: true,
          onSourceEstablished: () => {
            console.log(`[JSMpeg] Stream conectado: ${camara.nombre}`);
          },
          onSourceCompleted: () => {
            if (montado && esLive) {
              intentoReconexion = setTimeout(() => {
                console.log(`[JSMpeg] Reintentando conexión: ${camara.nombre}`);
              }, 3000);
            }
          },
        });
      } catch (e) {
        console.error("Error al inicializar JSMpeg:", e);
      }
    }

    return () => {
      montado = false;
      if (intentoReconexion) clearTimeout(intentoReconexion);
      if (playerRef.current) {
        try {
          playerRef.current.stop();
          if (playerRef.current.source?.socket)
            playerRef.current.source.socket.close();
          playerRef.current.destroy();
        } catch (err) {
          console.debug("Cleanup finalizado.");
        }
      }
      playerRef.current = null;
    };
  }, [esLive, camara.ws_port, camara.nombre, esFullscreen]);

  // --- 5. EFECTO: MANEJO DE TECLA ESCAPE Y SCROLL ---
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", handleEsc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleEsc);
      document.body.style.overflow = "unset";
    };
  }, [onCerrar]);

  // --- 6. ACCIÓN: CAPTURA DE SNAPSHOT MANUAL ---
  const handleCaptura = async () => {
    if (capturando) return;
    setCapturando(true);
    try {
      await fetch(`http://localhost:3003/api/camaras/${camara.id}/capturar`, {
        method: "POST",
      });
      setTimeout(() => setCapturando(false), 800);
    } catch (err) {
      setCapturando(false);
      alert("No se pudo guardar la captura.");
    }
  };

  return (
    <div
      className={
        esFullscreen ? styles.camaraExpandidaOverlay : styles.camaraMidOverlay
      }
      onClick={onCerrar}
    >
      <div
        className={`${esFullscreen ? styles.camaraExpandidaContenedor : styles.camaraMidContenedor} ${capturando ? styles.flashCaptura : ""}`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={() => setEsFullscreen(!esFullscreen)}
      >
        {/* CABECERA */}
        <div className={styles.expandidaHeader}>
          <div className={styles.expandidaInfo}>
            <span className={styles.expandidaNumero}>
              #{camara.posicion_grid}
            </span>
            <h3 className={styles.expandidaNombre}>{camara.nombre}</h3>
            <span className={esLive ? styles.badgeLive : styles.badgePlayback}>
              {esLive ? (
                <>
                  <MdRadioButtonChecked /> EN VIVO
                </>
              ) : (
                <>
                  <MdHistory /> PLAYBACK
                </>
              )}
            </span>
          </div>

          <div className={styles.expandidaControles}>
            <button
              className={styles.btnExpandidoControl}
              onClick={() => setEsFullscreen(!esFullscreen)}
            >
              {esFullscreen ? (
                <MdFullscreenExit size={22} />
              ) : (
                <MdFullscreen size={22} />
              )}
            </button>
            {camara.tipo === "ptz" && (
              <button
                className={`${styles.btnExpandidoControl} ${mostrarPTZ ? styles.btnActivo : ""}`}
                onClick={() => setMostrarPTZ(!mostrarPTZ)}
              >
                <MdGamepad size={20} />
              </button>
            )}
            <button
              className={styles.btnExpandidoControl}
              onClick={handleCaptura}
              disabled={capturando}
            >
              <MdCameraAlt size={20} />
            </button>
            <button className={styles.btnCerrarExpandido} onClick={onCerrar}>
              <MdClose size={24} />
            </button>
          </div>
        </div>

        {/* ÁREA DE VIDEO (VIVO O BUFFER) */}
        <div className={styles.expandidaVideoArea}>
          <canvas
            ref={canvasRef}
            className={styles.expandidaCanvas}
            style={{ display: esLive ? "block" : "none" }}
          ></canvas>

          {!esLive && (
            <video
              ref={videoRef}
              className={styles.expandidaCanvas}
              autoPlay
              playsInline
              muted
              controls={false}
              onError={() => setErrorBuffer(true)}
            />
          )}

          {errorBuffer && !esLive && (
            <div className={styles.bufferError}>
              <MdWarning size={32} />
              <p>Vista previa no disponible</p>
              <small>Use el botón de descarga para ver el MP4 completo.</small>
            </div>
          )}
        </div>

        {/* SECCIÓN DE CLIPS CON ESTILOS MEJORADOS */}
        <div
          style={{
            background: "#111",
            padding: "15px",
            borderTop: "1px solid #333",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "12px",
            }}
          >
            <h4
              style={{
                color: "#eee",
                margin: 0,
                fontSize: "13px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <MdHistory size={18} /> LÍNEA DE TIEMPO (ÚLTIMOS 5 MINUTOS)
            </h4>
            <button
              onClick={() =>
                window.open(
                  `http://localhost:3003/api/camaras/${camara.id}/exportar-evidencia`,
                )
              }
              className={styles.btnExportarEvidencia}
              style={{
                background: "#c62828",
                color: "white",
                border: "none",
                padding: "6px 12px",
                borderRadius: "4px",
                cursor: "pointer",
                fontWeight: "bold",
                fontSize: "11px",
                display: "flex",
                alignItems: "center",
                gap: "5px",
              }}
            >
              <MdCameraAlt /> EXPORTAR MP4
            </button>
          </div>

          <div
            style={{
              display: "flex",
              gap: "8px",
              overflowX: "auto",
              padding: "5px 0",
            }}
          >
            {[0, 1, 2, 3, 4].map((n) => {
              // Calculamos el texto de "hace X min" para que sea más claro
              const minAtras = 5 - n;
              const esClipActivo =
                !esLive && videoRef.current?.src.includes(`seg_${n}.mp4`);

              return (
                <button
                  key={n}
                  style={{
                    padding: "10px",
                    background: esClipActivo ? "#444" : "#222", // Resaltado si está activo
                    color: "#fff",
                    border: esClipActivo
                      ? "1px solid #f44336"
                      : "1px solid #444",
                    borderRadius: "6px",
                    minWidth: "95px",
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    setEsLive(false);
                    setErrorBuffer(false);

                    if (videoRef.current) {
                      videoRef.current.pause();

                      // 2. Construimos la URL con un "timestamp" para forzar al navegador a descargar el archivo real
                      const videoUrl = `http://localhost:3003/grabaciones/buffer_cam_${camara.id}/seg_${n}.mp4?t=${Date.now()}`;

                      videoRef.current.src = videoUrl;
                      videoRef.current.load();

                      const playPromise = videoRef.current.play();
                      if (playPromise !== undefined) {
                        playPromise.catch((error) => {
                          console.warn("Fallo reproducción automática:", error);
                          setErrorBuffer(true);
                        });
                      }
                    }
                  }}
                >
                  <div style={{ fontWeight: "bold" }}>T - {minAtras} min</div>
                  <div style={{ fontSize: "9px", opacity: 0.7 }}>Clip {n}</div>
                </button>
              );
            })}

            {/* BOTÓN VOLVER AL VIVO DESTACADO */}
            <button
              onClick={() => {
                setEsLive(true);
                setErrorBuffer(false);
              }}
              style={{
                padding: "10px 20px",
                background: esLive ? "#2e7d32" : "#1b5e20",
                border: esLive ? "1px solid #4caf50" : "none",
                borderRadius: "6px",
                color: "#fff",
                fontWeight: "bold",
                cursor: "pointer",
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <MdRadioButtonChecked
                className={esLive ? styles.animarPulse : ""}
              />
              VIVO
            </button>
          </div>
        </div>

        {/* PANEL PTZ (SOLO SI SE ACTIVA) */}
        {mostrarPTZ && camara?.id && camara.tipo === "ptz" && (
          <div className={styles.ptzPanel}>
            <ControlesPTZ camaraId={camara.id} />
          </div>
        )}
      </div>
    </div>
  );
}
