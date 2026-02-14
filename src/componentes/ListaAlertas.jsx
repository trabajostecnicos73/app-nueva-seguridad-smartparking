import React, { useState, useEffect } from "react";
import styles from "../estilos/seguridad.module.css";

export default function ListaAlertas() {
  const [alertas, setAlertas] = useState([]);
  const [alertaSeleccionada, setAlertaSeleccionada] = useState(null);

  const cargarEventos = () => {
    fetch("http://localhost:3003/api/reportes")
      .then((res) => res.json())
      .then((data) => setAlertas(data))
      .catch((err) => console.error("Error cargando alertas:", err));
  };

  useEffect(() => {
    cargarEventos();
    const intervalo = setInterval(cargarEventos, 10000);
    return () => clearInterval(intervalo);
  }, []);

  return (
    <>
      <div className={styles.scrollAlertas}>
        {alertas.length === 0 ? (
          <p className={styles.vacioText}>Sin eventos detectados</p>
        ) : (
          alertas.map((alerta) => (
            <div
              key={alerta.id}
              className={styles.itemAlerta}
              onClick={() => setAlertaSeleccionada(alerta)}
              style={{ cursor: "pointer" }}
            >
              <div className={styles.iconoAlerta}>⚠️</div>
              <div className={styles.alertaCuerpo}>
                <span className={styles.alertaTipo}>{alerta.tipo_evento}</span>
                <span className={styles.alertaDetalle}>
                  Cámara: {alerta.camara_id}
                </span>
                <span className={styles.alertaHora}>
                  {new Date(alerta.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div
                className={
                  alerta.estado_sincro === 1 ? styles.syncOk : styles.syncWait
                }
              ></div>
            </div>
          ))
        )}
      </div>

      {/* MODAL DE EVIDENCIA FOTOGRÁFICA */}
      {alertaSeleccionada && (
        <div
          className={styles.modalEvidencia}
          onClick={() => setAlertaSeleccionada(null)}
        >
          <div
            className={styles.contenidoEvidencia}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.headerEvidencia}>
              <h4>EVIDENCIA: {alertaSeleccionada.tipo_evento}</h4>
              <button onClick={() => setAlertaSeleccionada(null)}>X</button>
            </div>

            {alertaSeleccionada.archivo_url ? (
              <img
                src={`http://localhost:3003${alertaSeleccionada.archivo_url}`}
                alt="Captura de seguridad"
                className={styles.fotoAlerta}
              />
            ) : (
              <div className={styles.sinFoto}>Imagen no disponible</div>
            )}

            <div className={styles.footerEvidencia}>
              <p>
                <strong>ID:</strong> {alertaSeleccionada.id}
              </p>
              <p>
                <strong>Fecha:</strong>{" "}
                {new Date(alertaSeleccionada.timestamp).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
