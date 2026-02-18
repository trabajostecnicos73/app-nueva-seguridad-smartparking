// =========================================================
// MÓDULO: DATABASE.JS (Actualizado - ES Modules + better-sqlite3)
// Descripción: Gestión de SQLite con sincronización proactiva y bcrypt
// Ubicación: /servicios/database.js
// =========================================================

import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import bcrypt from 'bcrypt'
import { app } from 'electron'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// =========================================================
// CONFIGURACIÓN DE LA BASE DE DATOS
// =========================================================

let db = null

/**
 * Inicializa la conexión a la base de datos SQLite
 */
export function inicializarDB(customDbPath = null) {
    const dbPath = customDbPath || (app.isPackaged
        ? path.join(app.getPath('userData'), 'seguridad_local.sqlite')
        : path.join(__dirname, '..', 'seguridad_local.sqlite'))
    
    console.log("[DB] 📁 Ruta BD:", dbPath)
    
    db = new Database(dbPath)
    db.pragma('foreign_keys = ON')
    
    console.log("[DB] ✅ Base de datos conectada correctamente (Modo Local-First).")
    
    return db
}

// =========================================================
// CREACIÓN DE TABLAS Y SEMILLAS
// =========================================================

export function crearTablas() {
    // Usuarios
    db.exec(`CREATE TABLE IF NOT EXISTS usuarios_permitidos (
        id TEXT PRIMARY KEY,
        usuario TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        nombre TEXT,
        rol TEXT DEFAULT 'guardia',
        ultimo_login DATETIME,
        fecha_sincronizacion DATETIME DEFAULT CURRENT_TIMESTAMP
    )`)
    
    crearUsuarioPorDefecto()

    // Cámaras
    db.exec(`CREATE TABLE IF NOT EXISTS camaras (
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
    )`)

    // Eventos/Logs
    db.exec(`CREATE TABLE IF NOT EXISTS eventos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tipo_evento TEXT,
        descripcion TEXT,
        camara_id TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        foto_path TEXT,
        video_path TEXT,
        estado_sincro INTEGER DEFAULT 0
    )`)

    // Reportes (Capturas manuales)
    db.exec(`CREATE TABLE IF NOT EXISTS reportes (
        id TEXT PRIMARY KEY,
        camara_id TEXT,
        tipo TEXT,
        descripcion TEXT,
        archivo_url TEXT,
        fecha DATETIME DEFAULT CURRENT_TIMESTAMP,
        estado_sincro INTEGER DEFAULT 0
    )`)

    // Presets
    db.exec(`CREATE TABLE IF NOT EXISTS ptz_presets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        camara_id TEXT,
        nombre TEXT,
        pan REAL,
        tilt REAL,
        zoom REAL,
        FOREIGN KEY(camara_id) REFERENCES camaras(id) ON DELETE CASCADE
    )`)
    
    console.log("[DB] 📦 Todas las tablas verificadas.")
}

/**
 * Crea un usuario de rescate si no hay nadie registrado
 */
async function crearUsuarioPorDefecto() {
    const row = db.prepare("SELECT count(*) as count FROM usuarios_permitidos").get()
    
    if (row.count === 0) {
        console.log("[DB] ⚠️ No hay usuarios. Creando Admin Local de rescate.")
        const hash = await bcrypt.hash('admin123', 10)
        const sql = `INSERT INTO usuarios_permitidos (id, usuario, password, nombre, rol) VALUES (?, ?, ?, ?, ?)`
        db.prepare(sql).run('admin-local-id', 'admin', hash, 'Administrador Local', 'admin')
    }
}

// =========================================================
// GESTIÓN DE USUARIOS (LOGIN OFFLINE CON BCRYPT)
// =========================================================

/**
 * Busca un usuario localmente para login y valida con bcrypt
 */
export async function buscarUsuarioLocal(usuario, password) {
    try {
        const row = db.prepare(`SELECT * FROM usuarios_permitidos WHERE usuario = ?`).get(usuario)
        
        if (!row) {
            console.log(`[DB] ⚠️ Usuario no encontrado en caché: ${usuario}`)
            return null
        }
        
        const match = await bcrypt.compare(password, row.password)
        
        if (match) {
            console.log(`[DB] ✅ Autenticación local exitosa: ${usuario}`)
            db.prepare("UPDATE usuarios_permitidos SET ultimo_login = CURRENT_TIMESTAMP WHERE id = ?").run(row.id)
            return row
        } else {
            console.log(`[DB] ❌ Contraseña incorrecta para: ${usuario}`)
            return null
        }
    } catch (error) {
        console.error("[DB] Error validando bcrypt:", error)
        throw error
    }
}

/**
 * Guarda/Actualiza un usuario que viene del servidor central
 */
export function guardarUsuarioCache(usuarioData) {
    const { id, usuario, password, nombre, rol } = usuarioData
    
    console.log(`[DB] 💾 Guardando usuario en caché: ${usuario} (${rol})`)
    
    const sql = `
        INSERT INTO usuarios_permitidos (id, usuario, password, nombre, rol, fecha_sincronizacion)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(usuario) DO UPDATE SET
        id = excluded.id,
        password = excluded.password,
        nombre = excluded.nombre,
        rol = excluded.rol,
        fecha_sincronizacion = CURRENT_TIMESTAMP
    `
    
    try {
        db.prepare(sql).run(id, usuario, password, nombre, rol)
        console.log(`[DB] ✅ Usuario cacheado correctamente: ${usuario}`)
    } catch (err) {
        console.error("[DB] ❌ Error guardando usuario en caché:", err)
        throw err
    }
}

/**
 * Sincroniza múltiples usuarios desde el servidor central
 */
export function sincronizarUsuariosDesdeControl(usuarios) {
    if (!usuarios || usuarios.length === 0) {
        console.log("[DB] ⚠️ No hay usuarios para sincronizar")
        return 0
    }
    
    console.log(`[DB] 🔄 Iniciando sincronización de ${usuarios.length} usuario(s)...`)
    
    const sql = `
        INSERT INTO usuarios_permitidos (id, usuario, password, nombre, rol, fecha_sincronizacion)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(usuario) DO UPDATE SET
        id = excluded.id,
        password = excluded.password,
        nombre = excluded.nombre,
        rol = excluded.rol,
        fecha_sincronizacion = CURRENT_TIMESTAMP
    `
    
    const stmt = db.prepare(sql)
    const insertMany = db.transaction((users) => {
        for (const user of users) {
            stmt.run(user.id, user.usuario, user.password, user.nombre, user.rol)
        }
    })
    
    try {
        insertMany(usuarios)
        console.log(`[DB] ✅ Sincronización completada: ${usuarios.length} usuario(s)`)
        return usuarios.length
    } catch (err) {
        console.error("[DB] ❌ Error en sincronización:", err)
        return 0
    }
}

/**
 * Obtiene todos los usuarios sincronizados
 */
export function obtenerUsuariosSincronizados() {
    return db.prepare("SELECT id, usuario, nombre, rol, ultimo_login, fecha_sincronizacion FROM usuarios_permitidos ORDER BY nombre").all()
}

// =========================================================
// GESTIÓN DE CÁMARAS
// =========================================================

export function obtenerTodasLasCamaras() {
    return db.prepare(`SELECT * FROM camaras ORDER BY posicion_grid ASC`).all()
}

export function obtenerCamarasActivas() {
    return db.prepare(`SELECT * FROM camaras WHERE estado != 'vacia'`).all()
}

export function insertarCamara(camara) {
    const { id, nombre, ip, puerto_rtsp, puerto_onvif, usuario, password, tipo, ruta_stream, ws_port, posicion_grid } = camara
    const sql = `INSERT INTO camaras (id, nombre, ip, puerto_rtsp, puerto_onvif, usuario, password, tipo, ruta_stream, ws_port, posicion_grid, estado) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'inactiva')`
    return db.prepare(sql).run(id, nombre, ip, puerto_rtsp, puerto_onvif || '80', usuario, password, tipo, ruta_stream, ws_port, posicion_grid)
}

export function actualizarCamara(camara) {
    const { id, nombre, ip, puerto_rtsp, puerto_onvif, usuario, password, tipo, ruta_stream, ws_port, posicion_grid } = camara
    const sql = `UPDATE camaras SET 
                 nombre=?, ip=?, puerto_rtsp=?, puerto_onvif=?, usuario=?, password=?, tipo=?, ruta_stream=?, ws_port=?, posicion_grid=?
                 WHERE id=?`
    return db.prepare(sql).run(nombre, ip, puerto_rtsp, puerto_onvif || '80', usuario, password, tipo, ruta_stream, ws_port, posicion_grid, id)
}

export function eliminarCamara(id) {
    return db.prepare(`DELETE FROM camaras WHERE id = ?`).run(id)
}

export function actualizarEstadoCamara(id, estado) {
    return db.prepare(`UPDATE camaras SET estado = ? WHERE id = ?`).run(estado, id)
}

// =========================================================
// GESTIÓN DE EVENTOS
// =========================================================

export function insertarEvento(evento) {
    const { tipo, descripcion, camara_id, foto_path, video_path } = evento
    const result = db.prepare(`INSERT INTO eventos (tipo_evento, descripcion, camara_id, foto_path, video_path) VALUES (?, ?, ?, ?, ?)`)
        .run(tipo, descripcion, camara_id, foto_path, video_path)
    return result.lastInsertRowid
}

export function obtenerEventos() {
    return db.prepare(`SELECT * FROM eventos ORDER BY timestamp DESC LIMIT 50`).all()
}

export function obtenerEventosPendientes() {
    return db.prepare(`SELECT * FROM eventos WHERE estado_sincro = 0`).all()
}

export function marcarEventoSincronizado(id) {
    return db.prepare(`UPDATE eventos SET estado_sincro = 1 WHERE id = ?`).run(id)
}

export function insertarReporte(reporte) {
    const query = `
        INSERT INTO reportes (id, camara_id, tipo, descripcion, archivo_url, fecha)
        VALUES (?, ?, ?, ?, ?, ?)
    `
    return db.prepare(query).run(
        reporte.id, 
        reporte.camara_id, 
        reporte.tipo, 
        reporte.descripcion, 
        reporte.archivo_url, 
        reporte.fecha
    )
}

export function obtenerTodosLosReportes() {
    return db.prepare("SELECT * FROM reportes ORDER BY fecha DESC").all()
}

export function obtenerReportesPendientes() {
    return db.prepare(`SELECT * FROM reportes WHERE estado_sincro = 0`).all()
}

export function cerrarDB() {
    if (db) db.close()
}
