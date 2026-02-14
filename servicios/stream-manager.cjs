// =========================================================
// MÓDULO: STREAM-MANAGER.CJS (CORREGIDO FINAL)
// Descripción: Gestión de streams RTSP -> WebSocket (JSMpeg)
// Ubicación: /servicios/stream-manager.cjs
// =========================================================

const Stream = require('node-rtsp-stream');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

// =========================================================
// ESTADO INTERNO
// =========================================================

// Almacena las instancias de los streams activos
// Map<puerto_ws, StreamInstance>
const activeStreams = new Map();

let db = null; // Referencia a la BD

// =========================================================
// CONFIGURACIÓN DE CARPETAS
// =========================================================

const folderCapturas = path.join(__dirname, '..', 'capturas');
const folderGrabaciones = path.join(__dirname, '..', 'grabaciones');

function inicializarCarpetas() {
    if (!fs.existsSync(folderCapturas)) fs.mkdirSync(folderCapturas, { recursive: true });
    if (!fs.existsSync(folderGrabaciones)) fs.mkdirSync(folderGrabaciones, { recursive: true });
}

// =========================================================
// LÓGICA DE STREAMS
// =========================================================

/**
 * Inicia un stream RTSP y lo convierte a WebSocket
 * @param {Object} camara - Objeto con datos de la cámara (ip, usuario, ruta, etc.)
 */
// servicios/stream-manager.cjs

/**
 * Inicia el stream y activa la grabación en bucle de 5 minutos
 */

function construirUrlRtsp(camara) {
    const puertoRtsp = camara.puerto_rtsp || "554";
    let ruta = camara.ruta_stream || camara.ruta || ""; // Soporte para ambos nombres de campo
    
    if (!ruta.startsWith('/')) ruta = '/' + ruta;

    if (camara.usuario && camara.password) {
        return `rtsp://${camara.usuario}:${camara.password}@${camara.ip}:${puertoRtsp}${ruta}`;
    } else {
        return `rtsp://${camara.ip}:${puertoRtsp}${ruta}`;
    }
}

function iniciarStream(camara) {
    if (!camara.ws_port) return;

    // 1. Preparar carpeta de grabación
    const pathBuffer = path.join(folderGrabaciones, `buffer_cam_${camara.id}`);
    if (!fs.existsSync(pathBuffer)) fs.mkdirSync(pathBuffer, { recursive: true });

    const streamUrl = construirUrlRtsp(camara);
    const outputGrabacion = path.join(pathBuffer, 'seg_%d.mp4');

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
        });

        const { spawn } = require('child_process');
        const grabacionProcess = spawn('ffmpeg', [
            '-rtsp_transport', 'tcp',
            '-i', streamUrl,
            '-c:v', 'copy',        
            '-an',                 
            '-f', 'segment',
            '-segment_time', '60',
            '-segment_wrap', '5',
            '-segment_format', 'mp4', // <--- CAMBIADO A MP4
            // --- FLAGS CRÍTICAS PARA REPRODUCCIÓN WEB ---
            '-movflags', 'frag_keyframe+empty_moov+default_base_moof', 
            '-reset_timestamps', '1',
            '-y',                  
            outputGrabacion
        ]);

        grabacionProcess.on('close', (code) => {
            console.log(`[STREAM] ⏺️ Proceso de grabación terminado (Code: ${code})`);
        });

        activeStreams.set(camara.ws_port, stream);
        console.log(`[STREAM] ✅ Sistema dual activo para ${camara.nombre} (Vivo + MP4)`);

    } catch (error) {
        console.error(`[STREAM] ❌ Error general: ${error.message}`);
    }
}

/**
 * Detiene un stream específico
 */
function detenerStream(wsPort) {
    if (activeStreams.has(wsPort)) {
        const stream = activeStreams.get(wsPort);
        try {
            stream.stop();
        } catch (e) {
            console.error(`[STREAM] Error deteniendo stream en ${wsPort}:`, e.message);
        }
        activeStreams.delete(wsPort);
    }
}

/**
 * Detiene todos los streams (al cerrar la app)
 */
function detenerTodosLosStreams() {
    activeStreams.forEach((_, port) => detenerStream(port));
}

function obtenerEstadoStreams() {
    return {
        totalStreams: activeStreams.size,
        puertosActivos: Array.from(activeStreams.keys())
    };
}

// =========================================================
// MÉTODOS DE COMPATIBILIDAD (Evitan crashes en main.cjs)
// =========================================================

function limpiarBufferAlInicio() {
    // Función placeholder para evitar el error en main.cjs
    console.log("[STREAM] 🧹 Limpieza de buffer omitida (Modo Lite)");
}

// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
    inicializarCarpetas,
    iniciarStream,
    detenerStream,
    detenerTodosLosStreams,
    obtenerEstadoStreams,
    
    // Métodos de compatibilidad
    limpiarBufferAlInicio, // <--- ¡AQUÍ ESTÁ LA SOLUCIÓN!
    setDatabase: (dbInstance) => { db = dbInstance; },
    detenerTodasLasGrabaciones: () => {}, 
    iniciarGrabacionBuffer: () => {},
    detenerGrabacionBuffer: () => {}
};