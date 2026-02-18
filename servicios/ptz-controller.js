// =========================================================
// MÓDULO: PTZ-CONTROLLER.JS (Actualizado - ES Modules)
// Descripción: Control PTZ real con protocolo ONVIF
// Ubicación: /servicios/ptz-controller.js
// =========================================================

import onvif from 'node-onvif'

// =========================================================
// CACHÉ DE DISPOSITIVOS ONVIF
// =========================================================

const deviceCache = new Map()

export async function getOnvifDevice(camara) {
    const puertoFinal = camara.puerto_ptz || camara.puerto || 8899
    const cacheKey = `${camara.ip}:${puertoFinal}`
    
    if (deviceCache.has(cacheKey)) {
        return deviceCache.get(cacheKey)
    }
    
    try {
        const device = new onvif.OnvifDevice({
            xaddr: `http://${camara.ip}:${puertoFinal}/onvif/device_service`,
            user: camara.usuario,
            pass: camara.password
        })
        
        await device.init()
        
        console.log(`[PTZ] ✅ Dispositivo ONVIF conectado: ${camara.nombre || camara.ip} en puerto ${puertoFinal}`)
        deviceCache.set(cacheKey, device)
        return device
        
    } catch (error) {
        console.error(`[PTZ] ❌ Error conectando ONVIF a ${camara.ip} en puerto ${puertoFinal}:`, error.message)
        throw new Error(`No se pudo conectar a la cámara PTZ: ${error.message}`)
    }
}

export async function descubrirCamaras(timeout = 5000) {
    console.log('[PTZ] 🔍 Buscando cámaras ONVIF en la red...')
    
    try {
        const devices = await onvif.startProbe(timeout)
        
        console.log(`[PTZ] ✅ Se encontraron ${devices.length} dispositivos ONVIF`)
        
        return devices.map(device => ({
            nombre: device.urn,
            ip: device.address,
            puerto: device.port || 80,
            xaddr: device.xaddrs[0],
            scopes: device.scopes
        }))
        
    } catch (error) {
        console.error('[PTZ] ❌ Error en descubrimiento:', error.message)
        return []
    }
}

// =========================================================
// FUNCIONES DE MOVIMIENTO PTZ
// =========================================================

export async function moverPTZ(camara, direccion, velocidad = 50, duracion = 500) {
    const device = await getOnvifDevice(camara)
    
    const vel = velocidad / 100
    
    const movimientos = {
        'arriba': { x: 0, y: vel, zoom: 0 },
        'abajo': { x: 0, y: -vel, zoom: 0 },
        'izquierda': { x: -vel, y: 0, zoom: 0 },
        'derecha': { x: vel, y: 0, zoom: 0 },
        'arriba-izquierda': { x: -vel * 0.7, y: vel * 0.7, zoom: 0 },
        'arriba-derecha': { x: vel * 0.7, y: vel * 0.7, zoom: 0 },
        'abajo-izquierda': { x: -vel * 0.7, y: -vel * 0.7, zoom: 0 },
        'abajo-derecha': { x: vel * 0.7, y: -vel * 0.7, zoom: 0 }
    }
    
    const vector = movimientos[direccion]
    
    if (!vector) {
        throw new Error(`Dirección inválida: ${direccion}`)
    }
    
    try {
        await device.ptzMove({
            x: vector.x,
            y: vector.y,
            zoom: vector.zoom,
            timeout: 1
        })
        
        setTimeout(async () => {
            try {
                await device.ptzStop()
            } catch (err) {
                console.error('[PTZ] Error deteniendo movimiento:', err.message)
            }
        }, duracion)
        
        console.log(`[PTZ] ↗️  Moviendo ${camara.nombre} hacia ${direccion} a ${velocidad}%`)
        
        return { exito: true, mensaje: 'Movimiento iniciado' }
        
    } catch (error) {
        console.error(`[PTZ] ❌ Error en movimiento:`, error.message)
        throw new Error(`Error ejecutando movimiento PTZ: ${error.message}`)
    }
}

export async function detenerPTZ(camara) {
    try {
        const device = await getOnvifDevice(camara)
        await device.ptzStop()
        console.log(`[PTZ] ⏹️  Movimiento detenido: ${camara.nombre}`)
        return { exito: true, mensaje: 'Movimiento detenido' }
    } catch (error) {
        console.error('[PTZ] Error deteniendo:', error.message)
        throw error
    }
}

// =========================================================
// FUNCIONES DE ZOOM
// =========================================================

export async function controlarZoom(camara, tipo, velocidad = 50, duracion = 500) {
    const device = await getOnvifDevice(camara)
    const vel = (velocidad / 100) * (tipo === 'in' ? 1 : -1)
    
    try {
        await device.ptzMove({
            x: 0,
            y: 0,
            zoom: vel,
            timeout: 1
        })
        
        setTimeout(async () => {
            try {
                await device.ptzStop()
            } catch (err) {
                console.error('[PTZ] Error deteniendo zoom:', err.message)
            }
        }, duracion)
        
        console.log(`[PTZ] 🔍 Zoom ${tipo} en ${camara.nombre} a ${velocidad}%`)
        
        return { exito: true, mensaje: `Zoom ${tipo} iniciado` }
        
    } catch (error) {
        console.error('[PTZ] Error en zoom:', error.message)
        throw new Error(`Error ejecutando zoom: ${error.message}`)
    }
}

// =========================================================
// PRESETS PTZ
// =========================================================

export async function guardarPreset(camara, nombre, token = null) {
    const device = await getOnvifDevice(camara)
    
    try {
        const presetToken = token || `preset_${Date.now()}`
        
        await device.services.ptz.setPreset({
            ProfileToken: device.getCurrentProfile().token,
            PresetName: nombre,
            PresetToken: presetToken
        })
        
        console.log(`[PTZ] 💾 Preset '${nombre}' guardado en ${camara.nombre}`)
        
        return { 
            exito: true, 
            mensaje: 'Preset guardado',
            token: presetToken 
        }
        
    } catch (error) {
        console.error('[PTZ] Error guardando preset:', error.message)
        throw new Error(`Error guardando preset: ${error.message}`)
    }
}

export async function irAPreset(camara, token) {
    const device = await getOnvifDevice(camara)
    
    try {
        await device.services.ptz.gotoPreset({
            ProfileToken: device.getCurrentProfile().token,
            PresetToken: token
        })
        
        console.log(`[PTZ] 📍 Moviendo ${camara.nombre} a preset ${token}`)
        
        return { exito: true, mensaje: 'Moviendo a preset' }
        
    } catch (error) {
        console.error('[PTZ] Error yendo a preset:', error.message)
        throw new Error(`Error yendo a preset: ${error.message}`)
    }
}

export async function obtenerPresets(camara) {
    const device = await getOnvifDevice(camara)
    
    try {
        const response = await device.services.ptz.getPresets({
            ProfileToken: device.getCurrentProfile().token
        })
        
        const presets = response.data.GetPresetsResponse.Preset || []
        
        return presets.map(preset => ({
            token: preset.$.token,
            nombre: preset.Name,
            panTilt: preset.PTZPosition?.PanTilt,
            zoom: preset.PTZPosition?.Zoom
        }))
        
    } catch (error) {
        console.error('[PTZ] Error obteniendo presets:', error.message)
        return []
    }
}

export async function eliminarPreset(camara, token) {
    const device = await getOnvifDevice(camara)
    
    try {
        await device.services.ptz.removePreset({
            ProfileToken: device.getCurrentProfile().token,
            PresetToken: token
        })
        
        console.log(`[PTZ] 🗑️  Preset ${token} eliminado de ${camara.nombre}`)
        
        return { exito: true, mensaje: 'Preset eliminado' }
        
    } catch (error) {
        console.error('[PTZ] Error eliminando preset:', error.message)
        throw new Error(`Error eliminando preset: ${error.message}`)
    }
}

// =========================================================
// POSICIÓN HOME
// =========================================================

export async function irHome(camara) {
    const device = await getOnvifDevice(camara)
    
    try {
        await device.services.ptz.gotoHomePosition({
            ProfileToken: device.getCurrentProfile().token
        })
        
        console.log(`[PTZ] 🏠 Moviendo ${camara.nombre} a posición HOME`)
        
        return { exito: true, mensaje: 'Moviendo a HOME' }
        
    } catch (error) {
        console.error('[PTZ] Error yendo a HOME:', error.message)
        throw new Error(`Error yendo a HOME: ${error.message}`)
    }
}

export async function establecerHome(camara) {
    const device = await getOnvifDevice(camara)
    
    try {
        await device.services.ptz.setHomePosition({
            ProfileToken: device.getCurrentProfile().token
        })
        
        console.log(`[PTZ] 🏠 Posición HOME establecida en ${camara.nombre}`)
        
        return { exito: true, mensaje: 'Posición HOME guardada' }
        
    } catch (error) {
        console.error('[PTZ] Error estableciendo HOME:', error.message)
        throw new Error(`Error estableciendo HOME: ${error.message}`)
    }
}

// =========================================================
// INFORMACIÓN DE LA CÁMARA
// =========================================================

export async function obtenerInformacionPTZ(camara) {
    const device = await getOnvifDevice(camara)
    
    try {
        const profile = device.getCurrentProfile()
        const capabilities = await device.services.ptz.getConfigurationOptions({
            ConfigurationToken: profile.PTZConfiguration.$.token
        })
        
        return {
            perfilActivo: profile.$.token,
            rangosPanTilt: capabilities.data.GetConfigurationOptionsResponse.PTZConfigurationOptions.Spaces.AbsolutePanTiltPositionSpace,
            rangosZoom: capabilities.data.GetConfigurationOptionsResponse.PTZConfigurationOptions.Spaces.AbsoluteZoomPositionSpace,
            velocidadesMaximas: capabilities.data.GetConfigurationOptionsResponse.PTZConfigurationOptions.Spaces.PanTiltSpeedSpace
        }
        
    } catch (error) {
        console.error('[PTZ] Error obteniendo info:', error.message)
        throw error
    }
}

export async function obtenerPosicionActual(camara) {
    const device = await getOnvifDevice(camara)
    
    try {
        const status = await device.services.ptz.getStatus({
            ProfileToken: device.getCurrentProfile().token
        })
        
        const position = status.data.GetStatusResponse.PTZStatus.Position
        
        return {
            pan: position.PanTilt.$.x,
            tilt: position.PanTilt.$.y,
            zoom: position.Zoom.$.x,
            movimiento: status.data.GetStatusResponse.PTZStatus.MoveStatus
        }
        
    } catch (error) {
        console.error('[PTZ] Error obteniendo posición:', error.message)
        throw error
    }
}

// =========================================================
// LIMPIEZA DE CACHÉ
// =========================================================

export function limpiarCache(camaraId) {
    for (const [key, device] of deviceCache.entries()) {
        if (key.includes(camaraId)) {
            deviceCache.delete(key)
            console.log(`[PTZ] 🧹 Cache limpiado para: ${key}`)
        }
    }
}

export function limpiarTodoCache() {
    deviceCache.clear()
    console.log('[PTZ] 🧹 Todo el cache ONVIF limpiado')
}
