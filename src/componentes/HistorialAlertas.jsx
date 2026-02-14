import React, { useEffect, useState } from 'react';
import styles from '../estilos/seguridad.module.css';

export default function HistorialAlertas() {
    const [reportes, setReportes] = useState([]);

    useEffect(() => {
        fetch('http://localhost:3003/api/reportes')
            .then(res => res.json())
            .then(data => setReportes(data))
            .catch(err => console.error("Error cargando reportes:", err));
    }, []);

    return (
        <div className={styles.historialContainer}>
            <h2 className={styles.tituloSeccion}>📸 Historial de Alertas (Local)</h2>
            <div className={styles.gridAlertas}>
                {reportes.length === 0 ? (
                    <p>No hay capturas registradas todavía.</p>
                ) : (
                    reportes.map(rep => (
                        <div key={rep.id} className={styles.cardAlerta}>
                            <img 
                                src={`http://localhost:3003${rep.archivo_url}`} 
                                alt="Evidencia" 
                                className={styles.fotoAlerta} 
                            />
                            <div className={styles.infoAlerta}>
                                <strong>{rep.tipo}</strong>
                                <span>{new Date(rep.fecha).toLocaleString()}</span>
                                <p>{rep.descripcion}</p>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}