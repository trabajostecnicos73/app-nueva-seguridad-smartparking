import { useNavigate } from "react-router-dom";
import styles from "../estilos/login.module.css";
import logo from "../assets/logo.png";
import { useState } from "react";

export default function Login({ onLoginSuccess }) {
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [cargando, setCargando] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const irAlSistema = async (e) => {
    e.preventDefault();
    setCargando(true);
    setErrorMsg("");

    try {
      // CAMBIO CRÍTICO: Apuntamos al backend LOCAL (3003)
      // Él se encarga de decidir si valida local u online.
      const res = await fetch("http://localhost:3003/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          usuario: usuario, 
          password: contrasena 
        }),
      });

      const data = await res.json();

      if (data.success || res.ok) {
        // Pasamos el usuario al componente padre (App.jsx)
        onLoginSuccess(data.usuario || data); 
        navigate("/monitor"); 
      } else {
        setErrorMsg(data.error || "Credenciales incorrectas");
      }
    } catch (error) {
      console.error("Error de conexión:", error);
      setErrorMsg("Error: No se pudo conectar con el Servicio de Seguridad Local (Puerto 3003).");
    } finally {
      setCargando(false);
    }
  };
  
  return (
    <div className={styles.loginContainer}>
      <img src={logo} alt="SmartParking Logo" className={styles.logo} />

      <form className={styles.form} onSubmit={irAlSistema}>
        <input
          type="text"
          placeholder="Usuario"
          className={styles.input}
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Contraseña"
          className={styles.input}
          value={contrasena}
          onChange={(e) => setContrasena(e.target.value)}
          required
        />

        {errorMsg && <div className={styles.errorMensaje}>{errorMsg}</div>}

        <button type="submit" className={styles.loginButton} disabled={cargando}>
          {cargando ? "Verificando..." : "Ingresar"}
        </button>
      </form>
    </div>
  );
}