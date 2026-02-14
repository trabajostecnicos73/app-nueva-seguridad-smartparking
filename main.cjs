// =========================================================
// ARCHIVO PRINCIPAL: MAIN.CJS
// Descripción: Punto de entrada de la aplicación Electron
// Ubicación: /main.cjs (raíz del proyecto)
// =========================================================

const { app, BrowserWindow } = require('electron');
const path = require('path');

// =========================================================
// IMPORTAR MÓDULOS DE SERVICIOS
// =========================================================

const database = require('./servicios/database.cjs');
const streamManager = require('./servicios/stream-manager.cjs');
const apiServer = require('./servicios/api-server.cjs');

// =========================================================
// CONFIGURACIÓN DE ELECTRON
// =========================================================

// Desactivar aceleración de hardware (mejora compatibilidad)
app.disableHardwareAcceleration();

// =========================================================
// INICIALIZACIÓN DE SERVICIOS
// =========================================================

/**
 * Inicializa todos los servicios backend de la aplicación
 * Se ejecuta antes de crear la ventana de Electron
 */
function inicializarServicios() {
    console.log("[MAIN] 🚀 Iniciando servicios...");
    
    // 1. Inicializar base de datos
    const db = database.inicializarDB();
    database.crearTablas();
    
    // 2. Preparar sistema de archivos
    streamManager.inicializarCarpetas();
    streamManager.limpiarBufferAlInicio();
    
    // 3. Inyectar dependencias
    streamManager.setDatabase(db);
    apiServer.setDependencias(db, streamManager, database);
    
    // 4. Iniciar servidor API
    apiServer.iniciarServidor(() => {
        console.log("[MAIN] ✅ Todos los servicios iniciados correctamente.");
    });
}

// =========================================================
// GESTIÓN DE VENTANA ELECTRON
// =========================================================

/**
 * Crea la ventana principal de Electron
 */
function createWindow() {
    const win = new BrowserWindow({
        width: 1400,
        height: 900,
        backgroundColor: '#0f172a',
        webPreferences: { 
            nodeIntegration: true, 
            contextIsolation: false, 
            offscreen: false
        }
    });
    
    /**
     * Función recursiva para cargar la URL del frontend
     * Reintenta cada 2 segundos si el servidor no está listo
     */
    const loadURL = () => {
        win.loadURL('http://localhost:5175').catch(() => {
            console.log("[ELECTRON] ⏳ Servidor frontend no listo, reintentando en 2 segundos...");
            setTimeout(loadURL, 2000);
        });
    };

    // Iniciar carga de la interfaz
    loadURL();

    // Manejar crash del proceso de renderizado
    win.webContents.on('render-process-gone', (event, detailed) => {
        console.warn(`[ELECTRON] ⚠️  Proceso de renderizado perdido: ${detailed.reason}`);
        if (detailed.reason === 'crashed') {
            win.reload();
        }
    });

    console.log("[ELECTRON] 🪟 Ventana principal creada.");
}

// =========================================================
// EVENTOS DEL CICLO DE VIDA DE ELECTRON
// =========================================================

/**
 * Evento: Cuando Electron está listo
 * Inicia todos los servicios y crea la ventana principal
 */
app.whenReady().then(() => {
    console.log("[ELECTRON] ✅ Electron listo.");
    
    // Inicializar servicios backend
    inicializarServicios();
    
    // Crear ventana principal
    createWindow();
});

/**
 * Evento: Cuando se cierran todas las ventanas
 * Limpia recursos y cierra la aplicación
 */
app.on('window-all-closed', () => {
    console.log("[MAIN] 🛑 Cerrando aplicación...");
    
    // Detener streams activos
    streamManager.detenerTodosLosStreams();
    
    // Detener grabaciones
    streamManager.detenerTodasLasGrabaciones();
    
    // Cerrar base de datos
    database.cerrarDB();
    
    console.log("[MAIN] ✅ Recursos liberados correctamente.");
    
    // En macOS, las apps no se cierran al cerrar todas las ventanas
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

/**
 * Evento: Cuando se activa la app (solo macOS)
 * Recrea la ventana si no existe ninguna
 */
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

// =========================================================
// MANEJO DE ERRORES GLOBALES
// =========================================================

process.on('uncaughtException', (error) => {
    console.error("[MAIN] ❌ Error no capturado:", error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error("[MAIN] ❌ Promise rechazada no manejada:", reason);
});

console.log("[MAIN] 📦 Aplicación cargada correctamente.");
