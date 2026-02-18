// =========================================================
// MÓDULO: API-SERVER.JS (Actualizado - ES Modules)
// Descripción: Servidor con sincronización proactiva de usuarios
// Ubicación: /servicios/api-server.js
// =========================================================

import express from 'express'
import cors from 'cors'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import bcrypt from 'bcrypt'
import ffmpeg from 'fluent-ffmpeg'
import axios from 'axios'
import FormData from 'form-data'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { app as electronApp } from 'electron'

// Importar controlador PTZ
import * as ptzController from './ptz-controller.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const server = express()
const PORT_API = 3003

server.use(cors())
server.use(express.json())

let db = null
let streamManager = null
let database = null
let rutaGrabacionesGlobal = null

const IP_CENTRAL = "127.0.0.1" 
const URL_LOGIN_CENTRAL = `http://${IP_CENTRAL}:3001/api/auth/login`
const URL_SYNC_USUARIOS = `http://${IP_CENTRAL}:3001/api/admin/usuarios-seguridad`

// Intervalo de sincronización (30 minutos)
const INTERVALO_SINCRONIZACION = 30 * 60 * 1000
let intervalSincronizacion = null

// =========================================================
// MOTOR DE SINCRONIZACIÓN PROACTIVA
// =========================================================

async function sincronizarUsuariosDesdeControl() {
    try {
        console.log(`[SYNC] 🔄 Iniciando sincronización de usuarios desde Control...`);
        
        const respuesta = await axios.get(URL_SYNC_USUARIOS, { timeout: 5000 });
        
        // CORRECCIÓN CLAVE: Extraer los usuarios ya sea que vengan en .usuarios o sea el array directo
        const data = respuesta.data;
        const usuarios = Array.isArray(data) ? data : (data && data.usuarios ? data.usuarios : null);
        
        if (usuarios && Array.isArray(usuarios)) {
            console.log(`[SYNC] 📥 Recibidos ${usuarios.length} usuario(s) de seguridad`);
            
            if (usuarios.length === 0) {
                console.log(`[SYNC] ⚠️ No hay usuarios de seguridad en Control`);
                return;
            }
            
            // Ejecutar la inserción en la base de datos local
            const cantidad = database.sincronizarUsuariosDesdeControl(usuarios);
            console.log(`[SYNC] ✅ Sincronización exitosa: ${cantidad} usuario(s) actualizado(s)`);
        } else {
            console.log(`[SYNC] ⚠️ El formato de respuesta no es válido. Se esperaba un array o { usuarios: [] }. Recibido:`, data);
        }
    } catch (error) {
        console.log(`[SYNC] ⚠️ Control no disponible para sincronización: ${error.message}`);
        console.log(`[SYNC] 💾 Usando caché local existente`);
    }
}
async function sincronizarAlertasConCentral() {
    const reportes = database.obtenerReportesPendientes()
    if (!reportes || reportes.length === 0) return

    for (const reporte of reportes) {
        try {
            const form = new FormData()
            form.append('id', reporte.id)
            form.append('camara_id', reporte.camara_id)
            form.append('tipo', reporte.tipo)
            form.append('descripcion', reporte.descripcion)
            form.append('fecha', reporte.fecha)
            
            // CORRECCIÓN: Usar ruta correcta de capturas
            const rutaCapturas = rutaGrabacionesGlobal 
                ? path.join(path.dirname(rutaGrabacionesGlobal), 'capturas')
                : path.join(__dirname, '..', 'capturas')
            const nombreArchivo = path.basename(reporte.archivo_url)
            const rutaFoto = path.join(rutaCapturas, nombreArchivo)
            
            if (fs.existsSync(rutaFoto)) {
                form.append('foto', fs.createReadStream(rutaFoto))
            }

            const response = await axios.post(`http://${IP_CENTRAL}:3001/api/central/recibir-alerta`, form, {
                headers: form.getHeaders()
            })

            if (response.data.status === "OK") {
                database.marcarEventoSincronizado(reporte.id)
            }
        } catch (err) {
            console.error(`[SYNC] Error enviando reporte ${reporte.id}:`, err.message)
        }
    }
}

// Ejecutar cada 30 segundos
setInterval(sincronizarAlertasConCentral, 30000)

function iniciarSincronizacionPeriodica() {
    sincronizarUsuariosDesdeControl()
    sincronizarAlertasConCentral()

    intervalSincronizacion = setInterval(() => {
        console.log(`[SYNC] ⏰ Sincronización programada (cada 30 min)`)
        sincronizarUsuariosDesdeControl()
        sincronizarAlertasConCentral()
    }, INTERVALO_SINCRONIZACION)
    
    console.log(`[SYNC] ⏰ Sincronización automática configurada (cada 30 minutos)`)
}

function detenerSincronizacionPeriodica() {
    if (intervalSincronizacion) {
        clearInterval(intervalSincronizacion)
        console.log(`[SYNC] ⏹️ Sincronización automática detenida`)
    }
}

// =========================================================
// ENDPOINTS
// =========================================================

server.post('/api/auth/login', async (req, res) => {
    const { usuario, password } = req.body
    
    try {
        console.log(`[AUTH] 🔍 Intentando validar con Control (puerto 3001)...`)
        const respuesta = await axios.post(URL_LOGIN_CENTRAL, { usuario, password }, { timeout: 3000 })

        if (respuesta.data.success) {
            const user = respuesta.data.usuario
            console.log(`[AUTH] ✅ Validación exitosa en Control - Usuario: ${user.nombre}`)
            return res.json({ success: true, usuario: user, modo: 'online-sync' })
        }
    } catch (error) {
        console.log(`[AUTH] ⚠️ Control no disponible (${error.message}), intentando caché local...`)
    }

    try {
        const userLocal = await database.buscarUsuarioLocal(usuario, password)
        if (userLocal) {
            console.log(`[AUTH] ✅ Login exitoso con caché local - Usuario: ${userLocal.nombre}`)
            return res.json({ 
                success: true, 
                usuario: {
                    usuario: userLocal.usuario,
                    nombre: userLocal.nombre,
                    rol: userLocal.rol
                }, 
                modo: 'offline-cached' 
            })
        }
        console.log(`[AUTH] ❌ Credenciales no válidas en ningún sistema`)
        res.status(401).json({ success: false, error: "Credenciales no autorizadas en ningún sistema" })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

server.post('/api/auth/sincronizar', async (req, res) => {
    console.log(`[SYNC] 🔄 Sincronización manual solicitada`)
    await sincronizarUsuariosDesdeControl()
    res.json({ mensaje: "Sincronización ejecutada" })
})

server.get('/api/auth/usuarios-cache', (req, res) => {
    try {
        const rows = database.obtenerUsuariosSincronizados()
        res.json(rows || [])
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
})

server.get('/api/camaras', (req, res) => {
    try {
        const rows = database.obtenerTodasLasCamaras()
        const estadoStreams = streamManager ? streamManager.obtenerEstadoStreams() : { puertosActivos: [] }
        
        const camarasConEstado = rows.map(cam => {
            const estaTransmitiendo = estadoStreams.puertosActivos.includes(cam.ws_port)
            return {
                ...cam,
                estado: estaTransmitiendo ? 'activa' : cam.estado, 
                transmitiendo: estaTransmitiendo
            }
        })
        
        res.json(camarasConEstado)
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
})

server.post('/api/camaras', (req, res) => {
    const nuevaCamara = { ...req.body, id: uuidv4() }
    
    if (!nuevaCamara.ws_port) {
        nuevaCamara.ws_port = 9000 + parseInt(nuevaCamara.posicion_grid)
    }

    try {
        database.insertarCamara(nuevaCamara)
        
        if (streamManager) {
            streamManager.iniciarStream(nuevaCamara)
            database.actualizarEstadoCamara(nuevaCamara.id, 'activa')
            console.log(`[API] 📸 Cámara creada y activada: ${nuevaCamara.nombre}`)
        }
        res.json({ message: "Cámara agregada", id: nuevaCamara.id })
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
})

server.put('/api/camaras/:id', (req, res) => {
    const camaraActualizada = { ...req.body, id: req.params.id }
    
    if (streamManager) {
        streamManager.detenerStream(camaraActualizada.ws_port)
    }

    try {
        database.actualizarCamara(camaraActualizada)
        
        if (streamManager) {
            setTimeout(() => {
                streamManager.iniciarStream(camaraActualizada)
                database.actualizarEstadoCamara(camaraActualizada.id, 'activa')
            }, 1000)
        }
        res.json({ message: "Cámara actualizada" })
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
})

server.delete('/api/camaras/:id', (req, res) => {
    try {
        const rows = database.obtenerTodasLasCamaras()
        const camara = rows.find(c => c.id === req.params.id)
        if (camara && streamManager) {
            streamManager.detenerStream(camara.ws_port)
        }
        database.eliminarCamara(req.params.id)
        res.json({ message: "Cámara eliminada" })
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
})

server.post('/api/camaras/:id/ptz/mover', async (req, res) => {
    const { id } = req.params
    const { direccion, velocidad } = req.body

    try {
        const rows = database.obtenerTodasLasCamaras()
        const camara = rows.find(c => c.id === id)
        
        if (!camara) return res.status(404).json({ error: "Cámara no encontrada" })

        const camaraParaPTZ = {
            ...camara,
            puerto_ptz: camara.puerto_onvif || camara.puerto_ptz || 8899
        }

        if (direccion === 'zoom_in' || direccion === 'zoom_out') {
            const tipo = direccion === 'zoom_in' ? 'in' : 'out'
            await ptzController.controlarZoom(camaraParaPTZ, tipo, velocidad)
        } else {
            await ptzController.moverPTZ(camaraParaPTZ, direccion, velocidad)
        }
        
        res.json({ success: true })
    } catch (error) {
        console.error(`[PTZ] ❌ Error en movimiento: ${error.message}`)
        res.status(500).json({ error: error.message })
    }
})

server.post('/api/camaras/:id/ptz/detener', (req, res) => {
    res.json({ message: "Detenido" }) 
})

server.post('/api/camaras/:id/capturar', (req, res) => {
    const { id } = req.params

    try {
        const rows = database.obtenerTodasLasCamaras()
        const camara = rows.find(c => c.id === id)
        if (!camara) return res.status(404).json({ error: "Cámara no encontrada" })

        const nombreArchivo = `cap_${Date.now()}.jpg`
        const rutaCapturas = rutaGrabacionesGlobal 
            ? path.join(path.dirname(rutaGrabacionesGlobal), 'capturas')
            : path.join(__dirname, '..', 'capturas')
        const rutaDestino = path.join(rutaCapturas, nombreArchivo)
        
        console.log(`[API] 📸 Capturando en: ${rutaDestino}`)

        const streamUrl = `rtsp://${camara.usuario}:${camara.password}@${camara.ip}:${camara.puerto_rtsp}${camara.ruta_stream}`

        ffmpeg(streamUrl)
            .inputOptions(['-rtsp_transport tcp'])
            .outputOptions(['-frames:v 1', '-q:v 2'])
            .on('end', () => {
                const nuevoReporte = {
                    id: uuidv4(),
                    camara_id: id,
                    tipo: 'Captura Manual',
                    descripcion: `Foto tomada desde panel de control`,
                    archivo_url: `/capturas/${nombreArchivo}`,
                    fecha: new Date().toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T')
                }

                database.insertarReporte(nuevoReporte)
                res.json({ success: true, message: "Captura guardada", foto: nombreArchivo })
            })
            .on('error', (err) => {
                console.error("Error en FFmpeg captura:", err.message)
                res.status(500).json({ error: "No se pudo tomar la foto" })
            })
            .save(rutaDestino)
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
})

server.get('/api/reportes', (req, res) => {
    try {
        const rows = database.obtenerTodosLosReportes()
        res.json(rows || [])
    } catch (error) {
        console.error("Error en DB:", error.message)
        res.status(500).json({ error: "Error al obtener alertas" })
    }
})

server.get('/api/camaras/:id/exportar-evidencia', (req, res) => {
    const { id } = req.params
    const rutaBuffer = path.join(rutaGrabacionesGlobal || path.join(__dirname, '..', 'grabaciones'), `buffer_cam_${id}`)
    const rutaCapturas = rutaGrabacionesGlobal 
        ? path.join(path.dirname(rutaGrabacionesGlobal), 'capturas')
        : path.join(__dirname, '..', 'capturas')
    const archivoSalida = path.join(rutaCapturas, `evidencia_${id}_${Date.now()}.mp4`)
    const listaTxt = path.join(rutaBuffer, 'lista.txt')

    try {
        let contenidoLista = ""
        let archivosEncontrados = 0

        for (let i = 0; i <= 4; i++) {
            const file = path.join(rutaBuffer, `seg_${i}.mp4`)
            if (fs.existsSync(file)) {
                contenidoLista += `file '${file.replace(/\\/g, '/')}'\n`
                archivosEncontrados++
            }
        }

        if (archivosEncontrados === 0) {
            return res.status(404).send("No hay grabaciones MP4 disponibles todavía. Espera 1 minuto.")
        }

        fs.writeFileSync(listaTxt, contenidoLista, 'utf8')

        ffmpeg()
            .input(listaTxt)
            .inputOptions(['-f concat', '-safe 0'])
            .outputOptions(['-c copy', '-movflags +faststart'])
            .on('start', (commandLine) => {
                console.log('[FFMPEG] Uniendo clips: ' + commandLine)
            })
            .on('end', () => {
                console.log('[FFMPEG] Evidencia generada con éxito.')
                res.download(archivoSalida)
            })
            .on('error', (err) => {
                console.error("[FFMPEG] Error al unir clips:", err.message)
                res.status(500).send("Error al generar evidencia: " + err.message)
            })
            .save(archivoSalida)

    } catch (e) {
        console.error("[SERVER] Error en exportación:", e)
        res.status(500).send("Error interno del servidor")
    }
})

// Inicialización
export function setDependencias(dbInstance, streamMgr, dbModule, customGrabacionesPath = null) {
    db = dbInstance
    streamManager = streamMgr
    database = dbModule
    
    const rutaBase = electronApp.isPackaged 
        ? electronApp.getPath('userData') 
        : path.resolve(__dirname, '..')
    
    const rutaCapturas = customGrabacionesPath 
        ? path.join(path.dirname(customGrabacionesPath), 'capturas')
        : path.join(rutaBase, 'capturas')
    
    const rutaGrabaciones = customGrabacionesPath || path.join(rutaBase, 'grabaciones')
    
    rutaGrabacionesGlobal = rutaGrabaciones
    
    console.log(`[API] 📁 Ruta capturas: ${rutaCapturas}`)
    console.log(`[API] 📁 Ruta grabaciones: ${rutaGrabaciones}`)

    if (!fs.existsSync(rutaCapturas)) fs.mkdirSync(rutaCapturas, { recursive: true })
    if (!fs.existsSync(rutaGrabaciones)) fs.mkdirSync(rutaGrabaciones, { recursive: true })

    server.use('/capturas', express.static(rutaCapturas))

    server.use('/grabaciones', express.static(rutaGrabaciones, {
        setHeaders: (res, path) => {
            if (path.endsWith('.mp4')) {
                res.set('Content-Type', 'video/mp4')
                res.set('Accept-Ranges', 'bytes')
            }
        }
    }))
    
    console.log(`[API] 🟢 DVR habilitado en: ${rutaGrabaciones}`)
}

export function iniciarServidor(callback) {
    server.listen(PORT_API, '0.0.0.0', () => {
        console.log(`[API] ✅ Servidor LOCAL-FIRST en puerto ${PORT_API}`)
        console.log(`[API] 🔗 Conectado a Control en: ${URL_LOGIN_CENTRAL}`)
        
        iniciarSincronizacionPeriodica()
        
        if (database && streamManager) {
            const camaras = database.obtenerTodasLasCamaras()
            const activas = camaras.filter(c => c.estado !== 'vacia')
            console.log(`[API] 📡 Restaurando ${activas.length} cámaras...`)

            activas.forEach((camara, index) => {
                setTimeout(() => {
                    console.log(`[API] 📹 Iniciando stream ${index + 1}/${activas.length}: ${camara.nombre}`)
                    streamManager.iniciarStream(camara)
                    database.actualizarEstadoCamara(camara.id, 'activa')
                }, index * 2000)
            })
        }

        if (callback) callback()
    })
}

process.on('SIGINT', () => {
    console.log('\n[API] 🛑 Cerrando servidor...')
    detenerSincronizacionPeriodica()
    process.exit()
})

export { server }
