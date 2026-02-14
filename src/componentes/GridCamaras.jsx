import React, { useState, useEffect } from "react";
import CamaraCard from "./CamaraCard";
import CamaraExpandida from "./CamaraExpandida";
import styles from "../estilos/seguridad.module.css";

// --- 1. IMPORTACIÓN DE ICONOS ---
import { MdSync, MdViewQuilt } from "react-icons/md";

export default function GridCamaras({ onEditarCamara }) {
  const [camaras, setCamaras] = useState([]);
  const [camaraExpandida, setCamaraExpandida] = useState(null);
  const [loading, setLoading] = useState(true);

  // --- 2. CARGA DE CONFIGURACIÓN ---
  const cargarCamaras = async () => {
    try {
      const res = await fetch("http://localhost:3003/api/camaras");
      const data = await res.json();
      
      // Crear array de 16 posiciones (1-16)
      const gridCompleto = Array.from({ length: 16 }, (_, i) => {
        const posicion = i + 1;
        const camaraEnPosicion = data.find(cam => cam.posicion_grid === posicion);
        
        return camaraEnPosicion || {
          id: null,
          posicion_grid: posicion,
          nombre: `Cámara ${posicion}`,
          estado: 'vacia',
          tipo: null
        };
      });
      
      setCamaras(gridCompleto);
      setLoading(false);
    } catch (error) {
      console.error("Error cargando cámaras:", error);
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarCamaras();
    const intervalo = setInterval(cargarCamaras, 30000);
    return () => clearInterval(intervalo);
  }, []);

  // --- 3. LÓGICA DE INTERCAMBIO (SWAP) Y EXPANSIÓN ---
  const handleDobleClick = (camaraSeleccionada) => {
    // PASO 2: BLOQUEO PARA CANALES VACÍOS
    if (camaraSeleccionada.estado === 'vacia') return;
    

    // Si la cámara es la posición 1 (Principal), la expandimos directamente
    if (camaraSeleccionada.posicion_grid === 1) {
      setCamaraExpandida(camaraSeleccionada);
    } else {
      // LÓGICA SWAP: Intercambiar con la posición 1
      const nuevaLista = [...camaras];
      
      // Buscamos los índices en el array local
      const idxSeleccionada = nuevaLista.findIndex(c => c.posicion_grid === camaraSeleccionada.posicion_grid);
      const idxPrincipal = nuevaLista.findIndex(c => c.posicion_grid === 1);

      // Intercambiamos los objetos en el estado local para el efecto visual inmediato
      const temp = { ...nuevaLista[idxPrincipal], posicion_grid: camaraSeleccionada.posicion_grid };
      nuevaLista[idxPrincipal] = { ...nuevaLista[idxSeleccionada], posicion_grid: 1 };
      nuevaLista[idxSeleccionada] = temp;

      setCamaras(nuevaLista);
      
      // Nota: Aquí se podría disparar un fetch al backend para guardar la nueva 
      // posición permanentemente si fuera necesario.
    }
  };

  const handleCerrarExpandida = () => {
    setCamaraExpandida(null);
  };

  // --- 4. RENDERIZADO DE CARGA ---
  if (loading) {
    return (
      <div className={styles.gridCargando}>
        <MdSync className={styles.iconoCargandoAnim} size={40} />
        <p>Cargando sistema de cámaras...</p>
      </div>
    );
  }

  // --- 5. RENDERIZADO PRINCIPAL ---
  return (
    <>
      {/* Indicador de Layout activo */}
      <div className={styles.gridHeaderInfo}>
        <MdViewQuilt /> <span>Vista Mosaico con Prioridad</span>
      </div>

      <div className={styles.gridCamaras}>
        {camaras.map((camara) => (
          <div 
            key={camara.posicion_grid} 
            className={camara.posicion_grid === 1 ? styles.camaraPrincipalWrapper : styles.camaraPequenaWrapper}
          >
            <CamaraCard
              camara={camara}
              onDobleClick={handleDobleClick}
              onActualizar={cargarCamaras}
              onEditar={onEditarCamara}
            />
          </div>
        ))}
      </div>

      {/* MODAL DE CÁMARA EXPANDIDA (TIMELINE) */}
      {camaraExpandida && (
        <CamaraExpandida
          camara={camaraExpandida}
          onCerrar={handleCerrarExpandida}
        />
      )}
    </>
  );
}