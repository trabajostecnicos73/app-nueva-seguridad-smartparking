// =========================================================
// MÓDULO: API-SERVER.CJS (FINAL - FASE 5)
// Descripción: Servidor con sincronización proactiva de usuarios
// Ubicación: /servicios/api-server.cjs
// =========================================================

const express = require('express');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');
const ffmpeg = require('fluent-ffmpeg');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

// Importar controlador PTZ
const ptzController = require('./ptz-controller.cjs');

const server = express();
const PORT_API = 3003;

server.use(cors());
server.use(express.json());

let db = null;
let streamManager = null;
let database = null;

const IP_CENTRAL = "127.0.0.1"; 
const URL_LOGIN_CENTRAL = `http://${IP_CENTRAL}:3001/api/auth/login`;
const URL_SYNC_USUARIOS = `http://${IP_CENTRAL}:3001/api/admin/usuarios-seguridad`;

// Intervalo de sincronización (30 minutos)
const INTERVALO_SINCRONIZACION = 30 * 60 * 1000; // 30 minutos en milisegundos
let intervalSincronizacion = null;

// =========================================================
// MOTOR DE SINCRONIZACIÓN PROACTIVA
// =========================================================

/**
 * Sincroniza usuarios de seguridad desde el servidor Control
 */
async function sincronizarUsuariosDesdeControl() {
    try {
        console.log(`[SYNC] 🔄 Iniciando sincronización de usuarios desde Control...`);
        
        const respuesta = await axios.get(URL_SYNC_USUARIOS, { timeout: 5000 });
        
        if (respuesta.data && Array.isArray(respuesta.data)) {
            const usuarios = respuesta.data;
            console.log(`[SYNC] 📥 Recibidos ${usuarios.length} usuario(s) de seguridad`);
            
            if (usuarios.length === 0) {
                console.log(`[SYNC] ⚠️ No hay usuarios de seguridad en Control`);
                return;
            }
            
            // Guardar en la base de datos local usando la nueva función
            database.sincronizarUsuariosDesdeControl(usuarios, (err, cantidad) => {
                if (err) {
                    console.error(`[SYNC] ❌ Error guardando usuarios:`, err);
                } else {
                    console.log(`[SYNC] ✅ Sincronización exitosa: ${cantidad} usuario(s) actualizado(s)`);
                }
            });
        } else {
            console.log(`[SYNC] ⚠️ Respuesta vacía o inválida desde Control`);
        }
    } catch (error) {
        console.log(`[SYNC] ⚠️ Control no disponible para sincronización: ${error.message}`);
        console.log(`[SYNC] 💾 Usando caché local existente`);
    }
}

/** Sincroniza alertas pendientes con el servidor Central
 */

async function sincronizarAlertasConCentral() {
    database.obtenerReportesPendientes(async (err, reportes) => {
        if (err || !reportes || reportes.length === 0) return;

        for (const reporte of reportes) {
            try {
                const form = new FormData();
                form.append('id', reporte.id);
                form.append('camara_id', reporte.camara_id);
                form.append('tipo', reporte.tipo);
                form.append('descripcion', reporte.descripcion);
                form.append('fecha', reporte.fecha);
                
                // Ruta local de la foto en la App de Seguridad
                const rutaFoto = path.join(__dirname, '..', reporte.archivo_url); 
                if (fs.existsSync(rutaFoto)) {
                    form.append('foto', fs.createReadStream(rutaFoto));
                }

                const response = await axios.post(`http://${IP_CENTRAL}:3001/api/central/recibir-alerta`, form, {
                    headers: form.getHeaders()
                });

                if (response.data.status === "OK") {
                    // Usar tu función existente para marcar como sincronizado
                    db.run(`UPDATE reportes SET estado_sincro = 1 WHERE id = ?`, [reporte.id]);
                }
            } catch (error) {
                console.error(`[SYNC] Error enviando reporte ${reporte.id}:`, error.message);
            }
        }
    });
}

// Ejecutar cada 30 segundos
setInterval(sincronizarAlertasConCentral, 30000);

/**
 * Inicia la sincronización periódica de usuarios
 */
function iniciarSincronizacionPeriodica() {
    // Sincronizar inmediatamente al iniciar
    sincronizarUsuariosDesdeControl();
    
    // Configurar sincronización cada 30 minutos
    intervalSincronizacion = setInterval(() => {
        console.log(`[SYNC] ⏰ Sincronización programada (cada 30 min)`);
        sincronizarUsuariosDesdeControl();
    }, INTERVALO_SINCRONIZACION);
    
    console.log(`[SYNC] ⏰ Sincronización automática configurada (cada 30 minutos)`);
}

/**
 * Detiene la sincronización periódica
 */
function detenerSincronizacionPeriodica() {
    if (intervalSincronizacion) {
        clearInterval(intervalSincronizacion);
        console.log(`[SYNC] ⏹️ Sincronización automática detenida`);
    }
}

// =========================================================
// ENDPOINTS
// =========================================================

server.post('/api/auth/login', async (req, res) => {
    const { usuario, password } = req.body;
    
    try {
        // 1. INTENTO DE SINCRONIZACIÓN CON CONTROL (3001)
        console.log(`[AUTH] 🔍 Intentando validar con Control (puerto 3001)...`);
        const respuesta = await axios.post(URL_LOGIN_CENTRAL, { usuario, password }, { timeout: 3000 });

        if (respuesta.data.success) {
            const user = respuesta.data.usuario;
            console.log(`[AUTH] ✅ Validación exitosa en Control - Usuario: ${user.nombre}`);
            
            // Ya no necesitamos guardar individualmente porque la sincronización automática
            // ya descargó todos los usuarios de seguridad, pero lo dejamos por si acaso
            // es un usuario que acaba de ser creado
            
            return res.json({ success: true, usuario: user, modo: 'online-sync' });
        }
    } catch (error) {
        console.log(`[AUTH] ⚠️ Control no disponible (${error.message}), intentando caché local...`);
    }

    // 2. SI FALLA LO ANTERIOR, BUSCA EN LA CACHÉ LOCAL (CON BCRYPT)
    database.buscarUsuarioLocal(usuario, password, (err, userLocal) => {
        if (userLocal) {
            console.log(`[AUTH] ✅ Login exitoso con caché local - Usuario: ${userLocal.nombre}`);
            return res.json({ 
                success: true, 
                usuario: {
                    usuario: userLocal.usuario,
                    nombre: userLocal.nombre,
                    rol: userLocal.rol
                }, 
                modo: 'offline-cached' 
            });
        }
        console.log(`[AUTH] ❌ Credenciales no válidas en ningún sistema`);
        res.status(401).json({ success: false, error: "Credenciales no autorizadas en ningún sistema" });
    });
});

// NUEVO ENDPOINT: Forzar sincronización manual
server.post('/api/auth/sincronizar', async (req, res) => {
    console.log(`[SYNC] 🔄 Sincronización manual solicitada`);
    await sincronizarUsuariosDesdeControl();
    res.json({ mensaje: "Sincronización ejecutada" });
});

// NUEVO ENDPOINT: Ver usuarios sincronizados
server.get('/api/auth/usuarios-cache', (req, res) => {
    database.obtenerUsuariosSincronizados((err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows || []);
    });
});

server.get('/api/camaras', (req, res) => {
    database.obtenerTodasLasCamaras((err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // Mapear estado real basado en si el stream está corriendo
        const estadoStreams = streamManager ? streamManager.obtenerEstadoStreams() : { puertosActivos: [] };
        
        const camarasConEstado = rows.map(cam => {
            // SI el stream manager dice que está transmitiendo, forzamos estado 'activa' en la respuesta JSON
            const estaTransmitiendo = estadoStreams.puertosActivos.includes(cam.ws_port);
            return {
                ...cam,
                estado: estaTransmitiendo ? 'activa' : cam.estado, 
                transmitiendo: estaTransmitiendo
            };
        });
        
        res.json(camarasConEstado);
    });
});

server.post('/api/camaras', (req, res) => {
    const nuevaCamara = { ...req.body, id: uuidv4() };
    
    // Asignar puerto WS (9000 + grid)
    if (!nuevaCamara.ws_port) {
        nuevaCamara.ws_port = 9000 + parseInt(nuevaCamara.posicion_grid);
    }

    database.insertarCamara(nuevaCamara, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // CORRECCIÓN CRÍTICA: Iniciar stream y actualizar estado a ACTIVA
        if (streamManager) {
            streamManager.iniciarStream(nuevaCamara);
            
            // Forzar actualización en BD para que el frontend la vea verde
            database.actualizarEstadoCamara(nuevaCamara.id, 'activa');
            console.log(`[API] 📸 Cámara creada y activada: ${nuevaCamara.nombre}`);
        }
        res.json({ message: "Cámara agregada", id: nuevaCamara.id });
    });
});

server.put('/api/camaras/:id', (req, res) => {
    const camaraActualizada = { ...req.body, id: req.params.id };
    
    if (streamManager) {
        streamManager.detenerStream(camaraActualizada.ws_port);
    }

    database.actualizarCamara(camaraActualizada, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        
        if (streamManager) {
            setTimeout(() => {
                streamManager.iniciarStream(camaraActualizada);
                // CORRECCIÓN: Reactivar estado en BD
                database.actualizarEstadoCamara(camaraActualizada.id, 'activa');
            }, 1000);
        }
        res.json({ message: "Cámara actualizada" });
    });
});

server.delete('/api/camaras/:id', (req, res) => {
    database.obtenerTodasLasCamaras((err, rows) => {
        const camara = rows.find(c => c.id === req.params.id);
        if (camara && streamManager) {
            streamManager.detenerStream(camara.ws_port);
        }
        database.eliminarCamara(req.params.id, (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "Cámara eliminada" });
        });
    });
});

// Endpoint PTZ
server.post('/api/camaras/:id/ptz/mover', async (req, res) => {
    const { id } = req.params;
    const { direccion, velocidad } = req.body;

    database.obtenerTodasLasCamaras(async (err, rows) => {
        if (err || !rows) return res.status(500).json({ error: "Error al consultar DB" });
        
        const camara = rows.find(c => c.id === id);
        if (!camara) return res.status(404).json({ error: "Cámara no encontrada" });

        // ESTA ES LA PARTE IMPORTANTE:
        // Unificamos el nombre del puerto para que el controlador lo entienda
        const camaraParaPTZ = {
            ...camara,
            puerto_ptz: camara.puerto_onvif || camara.puerto_ptz || 8899
        };

        try {
            // DETECTAR SI ES ZOOM O MOVIMIENTO
            if (direccion === 'zoom_in' || direccion === 'zoom_out') {
                const tipo = direccion === 'zoom_in' ? 'in' : 'out';
                await ptzController.controlarZoom(camaraParaPTZ, tipo, velocidad);
            } else {
                // Es un movimiento normal (arriba, abajo, etc.)
                await ptzController.moverPTZ(camaraParaPTZ, direccion, velocidad);
            }
            
            res.json({ success: true });
        } catch (error) {
            console.error(`[PTZ] ❌ Error en movimiento: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    });
});

server.post('/api/camaras/:id/ptz/detener', (req, res) => {
    // Implementación simplificada
    res.json({ message: "Detenido" }); 
});

//  ENDPOINT: CAPTURA DE FOTOGRAFÍA )

server.post('/api/camaras/:id/capturar', (req, res) => {
    const { id } = req.params;

    database.obtenerTodasLasCamaras((err, rows) => {
        const camara = rows.find(c => c.id === id);
        if (!camara) return res.status(404).json({ error: "Cámara no encontrada" });

        const nombreArchivo = `cap_${Date.now()}.jpg`;
        const rutaDestino = path.join(__dirname, '..', 'capturas', nombreArchivo);

        // Construir URL RTSP para la foto
        const streamUrl = `rtsp://${camara.usuario}:${camara.password}@${camara.ip}:${camara.puerto_rtsp}${camara.ruta_stream}`;

        // Comando FFmpeg para extraer 1 solo cuadro (frame)
        ffmpeg(streamUrl)
            .inputOptions(['-rtsp_transport tcp']) // Forzar TCP para estabilidad
            .outputOptions(['-frames:v 1', '-q:v 2']) // 1 cuadro, alta calidad
            .on('end', () => {
                // Registrar en la Base de Datos
                const nuevoReporte = {
                    id: uuidv4(),
                    camara_id: id,
                    tipo: 'Captura Manual',
                    descripcion: `Foto tomada desde panel de control`,
                    archivo_url: `/capturas/${nombreArchivo}`,
                    fecha: new Date().toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T')
                };

                database.insertarReporte(nuevoReporte, (err) => {
                    if (err) console.error("Error guardando reporte:", err);
                    res.json({ success: true, message: "Captura guardada", foto: nombreArchivo });
                });
            })
            .on('error', (err) => {
                console.error("Error en FFmpeg captura:", err.message);
                res.status(500).json({ error: "No se pudo tomar la foto" });
            })
            .save(rutaDestino);
    });
});

// ENDPOINT: OBTENER REPORTES
server.get('/api/reportes', (req, res) => {
    database.obtenerTodosLosReportes((err, rows) => {
        if (err) {
            console.error("Error en DB:", err.message);
            return res.status(500).json({ error: "Error al obtener alertas" });
        }
        res.json(rows || []); // Siempre devolvemos al menos un array vacío
    });
});

// Endpoint para exportar el buffer de 5 minutos como un solo MP4
server.get('/api/camaras/:id/exportar-evidencia', (req, res) => {
    const { id } = req.params;
    const rutaBuffer = path.join(__dirname, '..', 'grabaciones', `buffer_cam_${id}`);
    const archivoSalida = path.join(__dirname, '..', 'capturas', `evidencia_${id}_${Date.now()}.mp4`);
    const listaTxt = path.join(rutaBuffer, 'lista.txt');

    try {
        // 1. Crear lista de archivos .mp4 (solo los que existen)
        let contenidoLista = "";
        let archivosEncontrados = 0;

        for (let i = 0; i <= 4; i++) {
            // CAMBIADO A .mp4
            const file = path.join(rutaBuffer, `seg_${i}.mp4`); 
            if (require('fs').existsSync(file)) {
                // Importante: usar rutas con barras hacia adelante para FFmpeg
                contenidoLista += `file '${file.replace(/\\/g, '/')}'\n`;
                archivosEncontrados++;
            }
        }

        if (archivosEncontrados === 0) {
            return res.status(404).send("No hay grabaciones MP4 disponibles todavía. Espera 1 minuto.");
        }

        // 2. ESCRIBIR EL ARCHIVO FORZANDO UTF-8
        require('fs').writeFileSync(listaTxt, contenidoLista, 'utf8');

        // 3. Ejecutar FFmpeg con el protocolo concat
        ffmpeg()
            .input(listaTxt)
            .inputOptions(['-f concat', '-safe 0'])
            .outputOptions(['-c copy', '-movflags +faststart'])
            .on('start', (commandLine) => {
                console.log('[FFMPEG] Uniendo clips: ' + commandLine);
            })
            .on('end', () => {
                console.log('[FFMPEG] Evidencia generada con éxito.');
                res.download(archivoSalida);
            })
            .on('error', (err) => {
                console.error("[FFMPEG] Error al unir clips:", err.message);
                res.status(500).send("Error al generar evidencia: " + err.message);
            })
            .save(archivoSalida);

    } catch (e) {
        console.error("[SERVER] Error en exportación:", e);
        res.status(500).send("Error interno del servidor");
    }
});

// Inicialización
function setDependencias(dbInstance, streamMgr, dbModule) {
    db = dbInstance;
    streamManager = streamMgr;
    database = dbModule;
    
    // Rutas absolutas para evitar errores en Windows
    const rutaBase = path.resolve(__dirname, '..');
    const rutaCapturas = path.join(rutaBase, 'capturas');
    const rutaGrabaciones = path.join(rutaBase, 'grabaciones');

    // Crear carpetas si no existen
    if (!require('fs').existsSync(rutaCapturas)) require('fs').mkdirSync(rutaCapturas, { recursive: true });
    if (!require('fs').existsSync(rutaGrabaciones)) require('fs').mkdirSync(rutaGrabaciones, { recursive: true });

    // SERVIR FOTOS
    server.use('/capturas', express.static(rutaCapturas));

    // SERVIR VIDEOS (DVR) - Esto es lo que soluciona el error 404
    server.use('/grabaciones', express.static(rutaGrabaciones, {
    setHeaders: (res, path) => {
        if (path.endsWith('.mp4')) {
            res.set('Content-Type', 'video/mp4'); // Cambiar a video/mp4
            res.set('Accept-Ranges', 'bytes');
        }
    }
}));
    
    console.log(`[API] 🟢 DVR habilitado en: ${rutaGrabaciones}`);
}

function iniciarServidor(callback) {
    server.listen(PORT_API, '0.0.0.0', () => {
        console.log(`[API] ✅ Servidor LOCAL-FIRST en puerto ${PORT_API}`);
        console.log(`[API] 🔗 Conectado a Control en: ${URL_LOGIN_CENTRAL}`);
        
        // --- SINCRONIZACIÓN PROACTIVA DE USUARIOS ---
        iniciarSincronizacionPeriodica();
        // ----------------------------------------------
        
        // --- AUTO-INICIO ESCALONADO DE CÁMARAS ---
        if (database && streamManager) {
            database.obtenerTodasLasCamaras((err, camaras) => {
                if (err) return console.error("[API] ❌ Error en auto-inicio:", err);
                
                const activas = camaras.filter(c => c.estado !== 'vacia');
                console.log(`[API] 📡 Restaurando ${activas.length} cámaras...`);

                // Recorremos las cámaras con un retraso de 2 segundos entre cada una
                activas.forEach((camara, index) => {
                    setTimeout(() => {
                        console.log(`[API] 📹 Iniciando stream ${index + 1}/${activas.length}: ${camara.nombre}`);
                        
                        // 1. Iniciar el proceso FFmpeg
                        streamManager.iniciarStream(camara);
                        
                        // 2. Marcar como activa en la base de datos
                        database.actualizarEstadoCamara(camara.id, 'activa');
                        
                    }, index * 2000); // 0s para la primera, 2s para la segunda, 4s para la tercera...
                });
            });
        }
        // ------------------------------

        if (callback) callback();
    });
}

// Limpieza al cerrar
process.on('SIGINT', () => {
    console.log('\n[API] 🛑 Cerrando servidor...');
    detenerSincronizacionPeriodica();
    process.exit();
});

module.exports = { server, setDependencias, iniciarServidor };
