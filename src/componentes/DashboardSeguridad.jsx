import React, { useState } from "react";
import GridCamaras from "./GridCamaras";
import ListaAlertas from "./ListaAlertas";
import ModalCambioTurno from "./ModalCambioTurno";
import ModalGestionarCamara from "./ModalGestionarCamara";
import styles from "../estilos/seguridad.module.css";

const DashboardSeguridad = ({ user, onLogout, onLoginSuccess }) => {
  const [modalTurnoAbierto, setModalTurnoAbierto] = useState(false);
  const [camaraParaEditar, setCamaraParaEditar] = useState(null);
  const [modalCamaraAbierto, setModalCamaraAbierto] = useState(false);
  const [actualizarGrid, setActualizarGrid] = useState(0);

  const ejecutarCambioTurno = async (nuevoUsuario, password) => {
  try {
    const res = await fetch("http://127.0.0.1:3003/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usuario: nuevoUsuario, password }),
    });

    const data = await res.json();

    if (res.ok) {
      // IMPORTANTE: data.usuario contiene el nombre, rol, etc.
      // Al ejecutar onLoginSuccess(data.usuario), App.jsx actualiza el estado global
      onLoginSuccess(data.usuario); 
      
      setModalTurnoAbierto(false);
      alert(`✅ Turno entregado con éxito a: ${data.usuario.nombre}`);
    } else {
      alert("Error: Credenciales inválidas.");
    }
  } catch (error) {
    alert("Error de conexión con el servidor local.");
  }
};

  const handleAbrirModalEdicion = (camara) => {
    setCamaraParaEditar(camara);
    setModalCamaraAbierto(true);
  };
  
  const handleAbrirModalNuevo = () => {
    setCamaraParaEditar(null);
    setModalCamaraAbierto(true);
  };

  const handleCerrarModalCamara = () => {
    setModalCamaraAbierto(false);
    setCamaraParaEditar(null); // Limpiar al cerrar
  };

  const handleCamaraGuardada = () => {
    // Forzar actualización del grid
    setActualizarGrid(prev => prev + 1);
  };

  return (
    <div className={styles.mainView}>
      {/* BLOQUE 1: IZQUIERDA - GRID DE 16 CÁMARAS */}
      <main className={styles.areaCamaras}>
        <GridCamaras key={actualizarGrid} onEditarCamara={handleAbrirModalEdicion} />
      </main>

      {/* BLOQUE 2: DERECHA - BARRA LATERAL */}
      <aside className={styles.sidebarAlertas}>
        <div className={styles.headerSidebar}>
          <p>Guarda de Turno:</p>
          <strong>{user.nombre}</strong>
        </div>
        
        <div className={styles.scrollAlertasContainer}>
          <div className={styles.seccionSidebar}>
            <h4 className={styles.tituloSeccion}>Cámaras</h4>
            <button 
              className={styles.btnConectarCamara}
              onClick={handleAbrirModalNuevo}
            >
              ➕ Nueva Cámara
            </button>
          </div>

          <div className={styles.separadorSidebar}></div>

          <div className={styles.seccionSidebar}>
            <h4 className={styles.tituloSeccion}>Actividad</h4>
            <ListaAlertas />
          </div>
        </div>

        <div className={styles.footerSidebar}>
          <button 
            className={styles.btnCambioTurno} 
            onClick={() => setModalTurnoAbierto(true)}
          >
            🔄 Cambio Turno
          </button>
          <button className={styles.btnSalir} onClick={onLogout}>
            Salir
          </button>
        </div>
      </aside>

      {/* MODALES */}
      <ModalCambioTurno 
        isOpen={modalTurnoAbierto} 
        onClose={() => setModalTurnoAbierto(false)} 
        onConfirm={ejecutarCambioTurno}
      />

      <ModalGestionarCamara
        isOpen={modalCamaraAbierto}
        camaraEditar={camaraParaEditar}
        onClose={handleCerrarModalCamara}
        onGuardado={handleCamaraGuardada}
      />
    </div>
  );
};

export default DashboardSeguridad;