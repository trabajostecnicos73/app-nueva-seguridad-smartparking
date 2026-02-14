import React, { useEffect, useRef, useState } from "react";
import JSMpeg from "jsmpeg-player";
import styles from "../estilos/seguridad.module.css";

// Recibe urlSocket (ws://localhost:9999), titulo y el ID de la cámara para la DB
export default function VisorCamara({ urlSocket, titulo, camaraId = "CAM-01" }) {
  const canvasRef = useRef(null);
  const playerRef = useRef(null);
  const [capturando, setCapturando] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;

    try {
      playerRef.current = new JSMpeg.Player(urlSocket, {
        canvas: canvasRef.current,
        autoplay: true,
        audio: false,
        disableGl: false,
      });
    } catch (e) {
      console.error("Error al iniciar JSMpeg:", e);
      setError(true);
    }

    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.stop();
          
          if (typeof playerRef.current.destroy === 'function') {
            playerRef.current.destroy();
          }
        } catch (err) {
          console.warn("JSMpeg ya estaba destruido o cerrado:", err);
        } finally {
          playerRef.current = null;
        }
      }
    };
  }, [urlSocket]);

  const dispararCaptura = async () => {
    if (capturando) return;
    
    setCapturando(true);
    try {
      const response = await fetch("http://localhost:3003/api/seguridad/alerta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          camara_id: camaraId,
          tipo_evento: "CAPTURA MANUAL / PÁNICO"
        }),
      });

      if (!response.ok) throw new Error("Error en servidor");
      
      setTimeout(() => setCapturando(false), 600);
    } catch (err) {
      console.error("Fallo al capturar:", err);
      setCapturando(false);
      alert("No se pudo guardar la captura manual.");
    }
  };

  return (
    <div className={`${styles.contenedorCamara} ${capturando ? styles.flashCaptura : ''}`}>
      <div className={styles.headerCamara}>
        <div className={styles.contenedorTitulo}>
          <span className={error ? styles.puntoMuerto : styles.puntoVivo}></span>
          <span className={styles.tituloCamara}>{titulo}</span>
        </div>
        
        <button 
          className={styles.btnPanico} 
          onClick={dispararCaptura}
          disabled={capturando}
        >
          {capturando ? "GUARDANDO..." : "📸 CAPTURA"}
        </button>
      </div>
      
      {error && (
        <div className={styles.errorOverlay}>
          ⚠️ ERROR DE CONEXIÓN CON CÁMARA
        </div>
      )}

      <div className={styles.contenedorVideo}>
        <canvas ref={canvasRef} className={styles.canvasVideo}></canvas>
      </div>
      
      <div className={styles.overlayInfo}>
        <span>HD - 20 FPS</span>
        <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
    </div>
  );
}