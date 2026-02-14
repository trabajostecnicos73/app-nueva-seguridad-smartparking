// =========================================================
// MÓDULO: DATABASE.CJS (FINAL - FASE 5)
// Descripción: Gestión de SQLite con sincronización proactiva y bcrypt
// Ubicación: /servicios/database.cjs
// =========================================================

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');

// =========================================================
// CONFIGURACIÓN DE LA BASE DE DATOS
// =========================================================

let db = null;
const DB_PATH = './seguridad_local.sqlite';

/**
 * Inicializa la conexión a la base de datos SQLite
 */
function inicializarDB() {
    db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
            console.error("[DB] ❌ Error al conectar:", err.message);
        } else {
            console.log("[DB] ✅ Base de datos conectada correctamente (Modo Local-First).");
            // Activar claves foráneas
            db.run("PRAGMA foreign_keys = ON");
        }
    });
    return db;
}

// =========================================================
// CREACIÓN DE TABLAS Y SEMILLAS
// =========================================================

function crearTablas() {
    db.serialize(() => {
        // Usuarios
        db.run(`CREATE TABLE IF NOT EXISTS usuarios_permitidos (
            id TEXT PRIMARY KEY,
            usuario TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            nombre TEXT,
            rol TEXT DEFAULT 'guardia',
            ultimo_login DATETIME,
            fecha_sincronizacion DATETIME DEFAULT CURRENT_TIMESTAMP
        )`, (err) => {
            if (!err) crearUsuarioPorDefecto();
        });

        // Cámaras
        db.run(`CREATE TABLE IF NOT EXISTS camaras (
            id TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            ip TEXT NOT NULL,
            puerto_rtsp TEXT DEFAULT '554',
            puerto_onvif TEXT DEFAULT '8899', 
            usuario TEXT,
            password TEXT,
            tipo TEXT DEFAULT 'fija',
            ruta_stream TEXT DEFAULT '/Streaming/Channels/101',
            ws_port INTEGER,
            posicion_grid INTEGER,
            estado TEXT DEFAULT 'inactiva'
        )`);

        // Eventos/Logs
        db.run(`CREATE TABLE IF NOT EXISTS eventos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tipo_evento TEXT,
            descripcion TEXT,
            camara_id TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            foto_path TEXT,
            video_path TEXT,
            estado_sincro INTEGER DEFAULT 0
        )`);

        // Reportes (Capturas manuales)
        db.run(`CREATE TABLE IF NOT EXISTS reportes (
            id TEXT PRIMARY KEY,
            camara_id TEXT,
            tipo TEXT,
            descripcion TEXT,
            archivo_url TEXT,
            fecha DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Presets
        db.run(`CREATE TABLE IF NOT EXISTS ptz_presets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            camara_id TEXT,
            nombre TEXT,
            pan REAL,
            tilt REAL,
            zoom REAL,
            FOREIGN KEY(camara_id) REFERENCES camaras(id) ON DELETE CASCADE
        )`);

        // columna estado_sincro a eventos si no existe
        db.run(`ALTER TABLE reportes ADD COLUMN estado_sincro INTEGER DEFAULT 0`, (err) => {
        if (err) { /* La columna ya existe, ignorar error */ }
        });
        
        console.log("[DB] 📦 Todas las tablas verificadas.");
    });
}

/**
 * Crea un usuario de rescate si no hay nadie registrado
 */
function crearUsuarioPorDefecto() {
    db.get("SELECT count(*) as count FROM usuarios_permitidos", [], async (err, row) => {
        if (!err && row.count === 0) {
            console.log("[DB] ⚠️ No hay usuarios. Creando Admin Local de rescate.");
            const hash = await bcrypt.hash('admin123', 10);
            const sql = `INSERT INTO usuarios_permitidos (id, usuario, password, nombre, rol) VALUES (?, ?, ?, ?, ?)`;
            db.run(sql, ['admin-local-id', 'admin', hash, 'Administrador Local', 'admin']); 
        }
    });
}

// =========================================================
// GESTIÓN DE USUARIOS (LOGIN OFFLINE CON BCRYPT)
// =========================================================

/**
 * Busca un usuario localmente para login y valida con bcrypt
 * @param {string} usuario - Nombre de usuario
 * @param {string} password - Contraseña en texto plano
 * @param {Function} callback - Callback(err, user)
 */
function buscarUsuarioLocal(usuario, password, callback) {
    const sql = `SELECT * FROM usuarios_permitidos WHERE usuario = ?`;
    
    db.get(sql, [usuario], async (err, row) => {
        if (err) {
            console.error("[DB] Error auth:", err);
            return callback(err, null);
        }
        
        if (!row) {
            console.log(`[DB] ⚠️ Usuario no encontrado en caché: ${usuario}`);
            return callback(null, null);
        }
        
        try {
            // Validar contraseña con bcrypt
            const match = await bcrypt.compare(password, row.password);
            
            if (match) {
                console.log(`[DB] ✅ Autenticación local exitosa: ${usuario}`);
                
                // Actualizar último login
                db.run("UPDATE usuarios_permitidos SET ultimo_login = CURRENT_TIMESTAMP WHERE id = ?", [row.id]);
                
                callback(null, row);
            } else {
                console.log(`[DB] ❌ Contraseña incorrecta para: ${usuario}`);
                callback(null, null);
            }
        } catch (error) {
            console.error("[DB] Error validando bcrypt:", error);
            callback(error, null);
        }
    });
}

/**
 * Guarda/Actualiza un usuario que viene del servidor central (sincronización individual)
 * @param {Object} usuarioData - Objeto con los datos del usuario
 * @param {string} usuarioData.id - ID del usuario
 * @param {string} usuarioData.usuario - Nombre de usuario
 * @param {string} usuarioData.password - Contraseña hasheada (bcrypt)
 * @param {string} usuarioData.nombre - Nombre completo
 * @param {string} usuarioData.rol - Rol del usuario
 * @param {Function} callback - Función callback opcional
 */
function guardarUsuarioCache(usuarioData, callback) {
    const { id, usuario, password, nombre, rol } = usuarioData;
    
    console.log(`[DB] 💾 Guardando usuario en caché: ${usuario} (${rol})`);
    
    const sql = `
        INSERT INTO usuarios_permitidos (id, usuario, password, nombre, rol, fecha_sincronizacion)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(usuario) DO UPDATE SET
        id = excluded.id,
        password = excluded.password,
        nombre = excluded.nombre,
        rol = excluded.rol,
        fecha_sincronizacion = CURRENT_TIMESTAMP
    `;
    
    db.run(sql, [id, usuario, password, nombre, rol], (err) => {
        if (err) {
            console.error("[DB] ❌ Error guardando usuario en caché:", err);
        } else {
            console.log(`[DB] ✅ Usuario cacheado correctamente: ${usuario}`);
        }
        if (callback) callback(err);
    });
}

/**
 * Sincroniza múltiples usuarios desde el servidor central (sincronización masiva)
 * @param {Array} usuarios - Array de objetos usuario desde Control
 * @param {Function} callback - Callback(err, cantidadSincronizada)
 */
function sincronizarUsuariosDesdeControl(usuarios, callback) {
    if (!usuarios || usuarios.length === 0) {
        console.log("[DB] ⚠️ No hay usuarios para sincronizar");
        return callback(null, 0);
    }
    
    console.log(`[DB] 🔄 Iniciando sincronización de ${usuarios.length} usuario(s)...`);
    
    let completados = 0;
    let errores = 0;
    
    db.serialize(() => {
        db.run("BEGIN TRANSACTION");
        
        usuarios.forEach((user) => {
            const sql = `
                INSERT INTO usuarios_permitidos (id, usuario, password, nombre, rol, fecha_sincronizacion)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(usuario) DO UPDATE SET
                id = excluded.id,
                password = excluded.password,
                nombre = excluded.nombre,
                rol = excluded.rol,
                fecha_sincronizacion = CURRENT_TIMESTAMP
            `;
            
            db.run(sql, [user.id, user.usuario, user.password, user.nombre, user.rol], (err) => {
                if (err) {
                    console.error(`[DB] ❌ Error sincronizando ${user.usuario}:`, err);
                    errores++;
                } else {
                    completados++;
                }
            });
        });
        
        db.run("COMMIT", (err) => {
            if (err) {
                console.error("[DB] ❌ Error en commit de sincronización:", err);
                return callback(err, 0);
            }
            
            console.log(`[DB] ✅ Sincronización completada: ${completados} exitoso(s), ${errores} error(es)`);
            callback(null, completados);
        });
    });
}

/**
 * Obtiene todos los usuarios sincronizados
 */
function obtenerUsuariosSincronizados(callback) {
    db.all("SELECT id, usuario, nombre, rol, ultimo_login, fecha_sincronizacion FROM usuarios_permitidos ORDER BY nombre", [], callback);
}

// =========================================================
// GESTIÓN DE CÁMARAS
// =========================================================

function obtenerTodasLasCamaras(callback) {
    db.all(`SELECT * FROM camaras ORDER BY posicion_grid ASC`, [], callback);
}

function obtenerCamarasActivas(callback) {
    db.all(`SELECT * FROM camaras WHERE estado != 'vacia'`, [], callback);
}

function insertarCamara(camara, callback) {
    const { id, nombre, ip, puerto_rtsp, puerto_onvif, usuario, password, tipo, ruta_stream, ws_port, posicion_grid } = camara;
    const sql = `INSERT INTO camaras (id, nombre, ip, puerto_rtsp, puerto_onvif, usuario, password, tipo, ruta_stream, ws_port, posicion_grid, estado) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'inactiva')`;
    db.run(sql, [id, nombre, ip, puerto_rtsp, puerto_onvif || '80', usuario, password, tipo, ruta_stream, ws_port, posicion_grid], callback);
}

function actualizarCamara(camara, callback) {
    const { id, nombre, ip, puerto_rtsp, puerto_onvif, usuario, password, tipo, ruta_stream, ws_port, posicion_grid } = camara;
    const sql = `UPDATE camaras SET 
                 nombre=?, ip=?, puerto_rtsp=?, puerto_onvif=?, usuario=?, password=?, tipo=?, ruta_stream=?, ws_port=?, posicion_grid=?
                 WHERE id=?`;
    db.run(sql, [nombre, ip, puerto_rtsp, puerto_onvif || '80', usuario, password, tipo, ruta_stream, ws_port, posicion_grid, id], callback);
}

function eliminarCamara(id, callback) {
    db.run(`DELETE FROM camaras WHERE id = ?`, [id], callback);
}

function actualizarEstadoCamara(id, estado) {
    db.run(`UPDATE camaras SET estado = ? WHERE id = ?`, [estado, id]);
}

// =========================================================
// GESTIÓN DE EVENTOS
// =========================================================

function insertarEvento(evento, callback) {
    const { tipo, descripcion, camara_id, foto_path, video_path } = evento;
    db.run(`INSERT INTO eventos (tipo_evento, descripcion, camara_id, foto_path, video_path) VALUES (?, ?, ?, ?, ?)`,
        [tipo, descripcion, camara_id, foto_path, video_path], function(err) {
            callback(err, this ? this.lastID : null);
        });
}

function obtenerEventos(callback) {
    db.all(`SELECT * FROM eventos ORDER BY timestamp DESC LIMIT 50`, [], callback);
}

function obtenerEventosPendientes(callback) {
    db.all(`SELECT * FROM eventos WHERE estado_sincro = 0`, [], callback);
}

function marcarEventoSincronizado(id) {
    db.run(`UPDATE eventos SET estado_sincro = 1 WHERE id = ?`, [id]);
}

function insertarReporte(reporte, callback) {
    const query = `
        INSERT INTO reportes (id, camara_id, tipo, descripcion, archivo_url, fecha)
        VALUES (?, ?, ?, ?, ?, ?)
    `;
    db.run(query, [
        reporte.id, 
        reporte.camara_id, 
        reporte.tipo, 
        reporte.descripcion, 
        reporte.archivo_url, 
        reporte.fecha
    ], callback);
}

function obtenerTodosLosReportes(callback) {
    db.all("SELECT * FROM reportes ORDER BY fecha DESC", callback);
}

// Función para obtener lo que falta por enviar
function obtenerReportesPendientes(callback) {
    db.all(`SELECT * FROM reportes WHERE estado_sincro = 0`, [], callback);
}

// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
    inicializarDB,
    crearTablas,
    cerrarDB: () => db ? db.close() : null,
    
    // Usuarios
    buscarUsuarioLocal,
    guardarUsuarioCache,
    sincronizarUsuariosDesdeControl,
    obtenerUsuariosSincronizados,
    
    // Cámaras
    obtenerTodasLasCamaras,
    obtenerCamarasActivas,
    insertarCamara,
    actualizarCamara,
    eliminarCamara,
    actualizarEstadoCamara,
    
    // Eventos
    insertarEvento,
    obtenerEventos,
    obtenerEventosPendientes,
    marcarEventoSincronizado,

    // Reportes
    insertarReporte,
    obtenerReportesPendientes,
    marcarEventoSincronizado,
    obtenerTodosLosReportes
};
