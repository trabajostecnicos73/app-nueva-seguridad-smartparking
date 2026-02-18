// =========================================================
// ARCHIVO PRINCIPAL: MAIN.JS (Actualizado - ES Modules)
// Descripción: Punto de entrada de la aplicación Electron
// Ubicación: /main.js (raíz del proyecto)
// =========================================================

import { app, BrowserWindow } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// =========================================================
// RUTAS PARA VERSIÓN COMPILADA
// =========================================================

const userDataPath = app.getPath('userData')
const grabacionesPath = path.join(userDataPath, 'grabaciones')
const dbPath = path.join(userDataPath, 'seguridad_local.sqlite')

console.log("[MAIN] 📁 Rutas configuradas:")
console.log("  - userData:", userDataPath)
console.log("  - grabaciones:", grabacionesPath)
console.log("  - database:", dbPath)

// =========================================================
// IMPORTAR MÓDULOS DE SERVICIOS
// =========================================================

import * as database from './servicios/database.js'
import * as streamManager from './servicios/stream-manager.js'
import * as apiServer from './servicios/api-server.js'

// =========================================================
// CONFIGURACIÓN DE ELECTRON
// =========================================================

app.disableHardwareAcceleration()

// =========================================================
// INICIALIZACIÓN DE SERVICIOS
// =========================================================

function inicializarServicios() {
    console.log("[MAIN] 🚀 Iniciando servicios...")
    
    // 1. Inicializar base de datos con ruta específica
    const db = database.inicializarDB(dbPath)
    database.crearTablas()
    
    // 2. Preparar sistema de archivos con ruta específica
    streamManager.inicializarCarpetas(grabacionesPath)
    streamManager.limpiarBufferAlInicio()
    
    // 3. Inyectar dependencias
    streamManager.setDatabase(db)
    apiServer.setDependencias(db, streamManager, database, grabacionesPath)
    
    // 4. Iniciar servidor API
    apiServer.iniciarServidor(() => {
        console.log("[MAIN] ✅ Todos los servicios iniciados correctamente.")
    })
}

// =========================================================
// GESTIÓN DE VENTANA ELECTRON
// =========================================================

function createWindow() {
    const win = new BrowserWindow({
        width: 1400,
        height: 900,
        backgroundColor: '#0f172a',
        show: false,
        webPreferences: { 
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false
        }
    })
    
    // Mostrar ventana solo cuando esté lista
    win.once('ready-to-show', () => {
        win.show()
    })
    
    const loadURL = () => {
        const url = app.isPackaged 
            ? `file://${path.join(__dirname, 'dist', 'index.html')}`
            : 'http://localhost:5175'
        
        win.loadURL(url).catch(() => {
            console.log("[ELECTRON] ⏳ Servidor frontend no listo, reintentando en 2 segundos...")
            setTimeout(loadURL, 2000)
        })
    }

    loadURL()

    win.webContents.on('render-process-gone', (event, detailed) => {
        console.warn(`[ELECTRON] ⚠️  Proceso de renderizado perdido: ${detailed.reason}`)
        if (detailed.reason === 'crashed') {
            win.reload()
        }
    })

    console.log("[ELECTRON] 🪟 Ventana principal creada.")
}

// =========================================================
// EVENTOS DEL CICLO DE VIDA DE ELECTRON
// =========================================================

app.whenReady().then(() => {
    console.log("[ELECTRON] ✅ Electron listo.")
    inicializarServicios()
    createWindow()
})

app.on('window-all-closed', () => {
    console.log("[MAIN] 🛑 Cerrando aplicación...")
    
    streamManager.detenerTodosLosStreams()
    streamManager.detenerTodasLasGrabaciones()
    database.cerrarDB()
    
    console.log("[MAIN] ✅ Recursos liberados correctamente.")
    
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
    }
})

// =========================================================
// MANEJO DE ERRORES GLOBALES
// =========================================================

process.on('uncaughtException', (error) => {
    console.error("[MAIN] ❌ Error no capturado:", error)
})

process.on('unhandledRejection', (reason, promise) => {
    console.error("[MAIN] ❌ Promise rechazada no manejada:", reason)
})

console.log("[MAIN] 📦 Aplicación cargada correctamente.")
