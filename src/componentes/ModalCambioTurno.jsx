// src/componentes/ModalCambioTurno.jsx
import React, { useState } from 'react';

const ModalCambioTurno = ({ isOpen, onClose, onConfirm }) => {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm(usuario, password);
    setUsuario('');
    setPassword('');
  };

  return (
    <div style={modalOverlayStyle}>
      <div style={modalContentStyle}>
        <h3>🔄 Relevo de Turno</h3>
        <p>Ingrese credenciales del nuevo guarda</p>
        <form onSubmit={handleSubmit}>
          <input 
            type="text" 
            placeholder="Nuevo Usuario" 
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            style={inputStyle} 
            required 
          />
          <input 
            type="password" 
            placeholder="Contraseña" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={inputStyle} 
            required 
          />
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" style={btnConfirmStyle}>Confirmar Relevo</button>
            <button type="button" onClick={onClose} style={btnCancelStyle}>Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Estilos rápidos en línea para el modal
const modalOverlayStyle = { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 };
const modalContentStyle = { background: '#1e293b', padding: '30px', borderRadius: '12px', width: '300px', textAlign: 'center', color: 'white' };
const inputStyle = { width: '100%', padding: '10px', marginBottom: '15px', borderRadius: '5px', border: '1px solid #334155', background: '#0f172a', color: 'white' };
const btnConfirmStyle = { flex: 1, padding: '10px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' };
const btnCancelStyle = { flex: 1, padding: '10px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' };

export default ModalCambioTurno;