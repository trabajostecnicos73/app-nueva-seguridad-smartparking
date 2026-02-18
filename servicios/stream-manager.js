// =========================================================
// MÓDULO: STREAM-MANAGER.JS (Actualizado - ES Modules)
// Descripción: Gestión de streams RTSP -> WebSocket (JSMpeg)
// Ubicación: /servicios/stream-manager.js
// =========================================================

import Stream from 'node-rtsp-stream'
import path from 'path'
import fs from 'fs'
import { v4 as uuidv4 } from 'uuid'
import { spawn } from 'child_process'
import { app } from 'electron'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// =========================================================
// ESTADO INTERNO
// =========================================================

// Almacena las instancias de los streams activos
// Map<puerto_ws, StreamInstance>
const activeStreams = new Map()

let db = null // Referencia a la BD

// =========================================================
// CONFIGURACIÓN DE CARPETAS
// =========================================================

let folderCapturas
let folderGrabaciones

export function inicializarCarpetas(customGrabacionesPath = null) {
    if (customGrabacionesPath) {
        folderGrabaciones = customGrabacionesPath
        folderCapturas = path.join(path.dirname(customGrabacionesPath), 'capturas')
    } else {
        const baseDir = app.isPackaged 
            ? app.getPath('userData') 
            : path.join(__dirname, '..')
        
        folderCapturas = path.join(baseDir, 'capturas')
        folderGrabaciones = path.join(baseDir, 'grabaciones')
    }
    
    console.log("[STREAM] 📁 Ruta capturas:", folderCapturas)
    console.log("[STREAM] 📁 Ruta grabaciones:", folderGrabaciones)
    
    if (!fs.existsSync(folderCapturas)) fs.mkdirSync(folderCapturas, { recursive: true })
    if (!fs.existsSync(folderGrabaciones)) fs.mkdirSync(folderGrabaciones, { recursive: true })
}

export function obtenerRutaGrabaciones() {
    return folderGrabaciones
}

export function obtenerRutaCapturas() {
    return folderCapturas
}

// =========================================================
// LÓGICA DE STREAMS
// =========================================================

function construirUrlRtsp(camara) {
    const puertoRtsp = camara.puerto_rtsp || "554"
    let ruta = camara.ruta_stream || camara.ruta || ""
    
    if (!ruta.startsWith('/')) ruta = '/' + ruta

    if (camara.usuario && camara.password) {
        return `rtsp://${camara.usuario}:${camara.password}@${camara.ip}:${puertoRtsp}${ruta}`
    } else {
        return `rtsp://${camara.ip}:${puertoRtsp}${ruta}`
    }
}

/**
 * Inicia un stream RTSP y lo convierte a WebSocket
 */
export function iniciarStream(camara) {
    if (!camara.ws_port) return

    // 1. Preparar carpeta de grabación
    const pathBuffer = path.join(folderGrabaciones, `buffer_cam_${camara.id}`)
    if (!fs.existsSync(pathBuffer)) fs.mkdirSync(pathBuffer, { recursive: true })

    const streamUrl = construirUrlRtsp(camara)
    const outputGrabacion = path.join(pathBuffer, 'seg_%d.mp4')

    try {
        const stream = new Stream({
            name: `cam-${camara.id}`,
            streamUrl: streamUrl,
            wsPort: parseInt(camara.ws_port),
            ffmpegOptions: {
                '-stats': '',
                '-r': '20',
                '-s': '640x360',
                '-codec:v': 'mpeg1video',
                '-b:v': '600k',
                '-an': '' 
            }
        })

        const grabacionProcess = spawn('ffmpeg', [
            '-rtsp_transport', 'tcp',
            '-i', streamUrl,
            '-c:v', 'copy',        
            '-an',                 
            '-f', 'segment',
            '-segment_time', '60',
            '-segment_wrap', '5',
            '-segment_format', 'mp4',
            '-movflags', 'frag_keyframe+empty_moov+default_base_moof', 
            '-reset_timestamps', '1',
            '-y',                  
            outputGrabacion
        ])

        grabacionProcess.on('close', (code) => {
            console.log(`[STREAM] ⏺️ Proceso de grabación terminado (Code: ${code})`)
        })

        activeStreams.set(camara.ws_port, stream)
        console.log(`[STREAM] ✅ Sistema dual activo para ${camara.nombre} (Vivo + MP4)`)

    } catch (error) {
        console.error(`[STREAM] ❌ Error general: ${error.message}`)
    }
}

/**
 * Detiene un stream específico
 */
export function detenerStream(wsPort) {
    if (activeStreams.has(wsPort)) {
        const stream = activeStreams.get(wsPort)
        try {
            stream.stop()
        } catch (e) {
            console.error(`[STREAM] Error deteniendo stream en ${wsPort}:`, e.message)
        }
        activeStreams.delete(wsPort)
    }
}

/**
 * Detiene todos los streams (al cerrar la app)
 */
export function detenerTodosLosStreams() {
    activeStreams.forEach((_, port) => detenerStream(port))
}

export function obtenerEstadoStreams() {
    return {
        totalStreams: activeStreams.size,
        puertosActivos: Array.from(activeStreams.keys())
    }
}

// =========================================================
// MÉTODOS DE COMPATIBILIDAD
// =========================================================

export function limpiarBufferAlInicio() {
    console.log("[STREAM] 🧹 Limpieza de buffer omitida (Modo Lite)")
}

export function setDatabase(dbInstance) {
    db = dbInstance
}

export function detenerTodasLasGrabaciones() {
    // Placeholder
}

export function iniciarGrabacionBuffer() {
    // Placeholder
}

export function detenerGrabacionBuffer() {
    // Placeholder
}
