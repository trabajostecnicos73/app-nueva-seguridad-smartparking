import React, { useState, useEffect } from "react";
import { HashRouter as Router, Routes, Route, Navigate } from "react-router-dom";

// Importación de tus archivos subidos
import Bienvenida from "./componentes/Bienvenida";
import Login from "./componentes/Login";
import DashboardSeguridad from "./componentes/DashboardSeguridad";
import ListaAlertas from "./componentes/ListaAlertas";

function App() {
  // Estado para saber si el usuario inició sesión
  const [usuario, setUsuario] = useState(null);

  // Al cargar, verificamos si hay una sesión guardada
  useEffect(() => {
    const sesionGuardada = localStorage.getItem("user_seguridad");
    if (sesionGuardada) {
      setUsuario(JSON.parse(sesionGuardada));
    }
  }, []);

  const handleLoginSuccess = (datosUsuario) => {
    setUsuario(datosUsuario);
    localStorage.setItem("user_seguridad", JSON.stringify(datosUsuario));
  };

  const handleLogout = () => {
    setUsuario(null);
    localStorage.removeItem("user_seguridad");
  };

  return (
    <Router>
      <Routes>
        {/* 1. Pantalla de Bienvenida */}
        <Route path="/" element={<Bienvenida />} />

        {/* 2. Login: Le pasamos la función para actualizar el estado */}
        <Route 
          path="/login" 
          element={
            usuario ? <Navigate to="/monitor" /> : <Login onLoginSuccess={handleLoginSuccess} />
          } 
        />

        {/* 3. Panel de Monitoreo: Protegido (solo si hay usuario) */}
        <Route 
          path="/monitor" 
          element={
            usuario ? (
              <div className="layout-seguridad">
                {/* Aquí podrías poner un Sidebar o Header si quieres */}
                <div className="main-view">
                  <DashboardSeguridad 
                    user={usuario} 
                    onLogout={handleLogout} 
                    onLoginSuccess={handleLoginSuccess} 
                  />
                  <aside className="sidebar-alertas">
                    <ListaAlertas />
                  </aside>
                </div>
              </div>
            ) : (
              <Navigate to="/login" />
            )
          } 
        />
      </Routes>
    </Router>
  );
}

export default App;