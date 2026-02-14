// =========================================================
// SCRIPT DE DIAGNÓSTICO: Verificar Segmentos de Buffer
// Versión: Auto-detect (Windows/Linux)
// Ejecutar: node diagnostico-buffer.js
// =========================================================

const fs = require('fs');
const path = require('path');

console.log('='.repeat(60));
console.log('🔍 DIAGNÓSTICO DE BUFFER DE CÁMARAS');
console.log('='.repeat(60));
console.log('');

// ⚙️ AUTO-DETECCIÓN DE RUTA
// Intenta encontrar la carpeta 'grabaciones' en varias ubicaciones posibles

const posiblesRutas = [
    // Ruta relativa desde donde se ejecuta el script
    path.join(process.cwd(), 'grabaciones'),
    path.join(process.cwd(), '..', 'grabaciones'),
    path.join(process.cwd(), '..', '..', 'grabaciones'),
    
    // Ruta desde donde está el script
    path.join(__dirname, 'grabaciones'),
    path.join(__dirname, '..', 'grabaciones'),
    path.join(__dirname, '..', '..', 'grabaciones'),
    
    // Ruta específica (cambia esto si es necesario)
    'D:\\15 TECNOLOGO\\3- FACE 3 EJECUCION\\AP7\\GA-8\\GA8-220501096-AA1-EV01\\administracion\\grabaciones',
];

console.log('🔍 Buscando carpeta de grabaciones...');
console.log('');

let rutaGrabaciones = null;

for (const ruta of posiblesRutas) {
    console.log(`   Probando: ${ruta}`);
    if (fs.existsSync(ruta)) {
        rutaGrabaciones = ruta;
        console.log(`   ✅ ¡Encontrada!`);
        break;
    } else {
        console.log(`   ❌ No existe`);
    }
}

console.log('');

if (!rutaGrabaciones) {
    console.log('❌ ERROR: No se pudo encontrar la carpeta de grabaciones');
    console.log('');
    console.log('📍 Información de rutas:');
    console.log(`   • Directorio actual (cwd): ${process.cwd()}`);
    console.log(`   • Ubicación del script: ${__dirname}`);
    console.log('');
    console.log('💡 SOLUCIÓN:');
    console.log('   1. Ejecuta el script desde la carpeta raíz del proyecto');
    console.log('   2. O edita la línea 30 del script con tu ruta exacta:');
    console.log('      const rutaGrabaciones = "TU_RUTA_AQUI";');
    console.log('');
    console.log('   Ejemplo Windows:');
    console.log('      "D:\\\\MiProyecto\\\\administracion\\\\grabaciones"');
    console.log('   O con barras normales:');
    console.log('      "D:/MiProyecto/administracion/grabaciones"');
    console.log('');
    process.exit(1);
}

console.log('━'.repeat(60));
console.log(`📁 Carpeta encontrada: ${rutaGrabaciones}`);
console.log('━'.repeat(60));
console.log('');

// Listar todas las carpetas y archivos
let contenido;
try {
    contenido = fs.readdirSync(rutaGrabaciones);
} catch (error) {
    console.log('❌ ERROR al leer la carpeta:', error.message);
    process.exit(1);
}

console.log(`📂 Contenido total: ${contenido.length} items`);
contenido.forEach(item => {
    const rutaItem = path.join(rutaGrabaciones, item);
    const stats = fs.statSync(rutaItem);
    const tipo = stats.isDirectory() ? '📁' : '📄';
    console.log(`   ${tipo} ${item}`);
});
console.log('');

// Filtrar carpetas de buffer
const carpetasBuffer = contenido.filter(c => {
    const rutaCompleta = path.join(rutaGrabaciones, c);
    const esDirectorio = fs.statSync(rutaCompleta).isDirectory();
    return esDirectorio && c.startsWith('buffer_cam_');
});

if (carpetasBuffer.length === 0) {
    console.log('⚠️  No se encontraron carpetas de buffer (buffer_cam_*)');
    console.log('');
    console.log('💡 Esto puede significar:');
    console.log('   • Las cámaras aún no se han iniciado');
    console.log('   • El stream-manager no está creando las carpetas');
    console.log('   • Las carpetas tienen un nombre diferente');
    console.log('');
    console.log('🔍 Pasos siguientes:');
    console.log('   1. Verifica que el servidor esté corriendo (puerto 3003)');
    console.log('   2. Inicia al menos una cámara desde el panel');
    console.log('   3. Espera 30 segundos y vuelve a ejecutar este script');
    console.log('   4. Revisa los logs del servidor para errores de FFmpeg');
    console.log('');
    process.exit(0);
}

console.log(`✅ Carpetas de buffer encontradas: ${carpetasBuffer.length}`);
console.log('');

// Analizar cada carpeta
carpetasBuffer.forEach((carpeta, index) => {
    console.log(`${'━'.repeat(60)}`);
    console.log(`📹 CÁMARA ${index + 1}: ${carpeta}`);
    console.log(`${'━'.repeat(60)}`);
    
    const rutaCarpeta = path.join(rutaGrabaciones, carpeta);
    let archivos;
    
    try {
        archivos = fs.readdirSync(rutaCarpeta);
    } catch (error) {
        console.log(`  ❌ Error leyendo carpeta: ${error.message}`);
        console.log('');
        return;
    }
    
    // Filtrar solo archivos .ts
    const segmentos = archivos.filter(f => f.endsWith('.ts'));
    
    if (segmentos.length === 0) {
        console.log('  ⚠️  Sin segmentos .ts encontrados');
        console.log('');
        console.log('  💡 Posibles causas:');
        console.log('     • La cámara se inició hace menos de 1 minuto');
        console.log('     • FFmpeg no está grabando (revisa logs del servidor)');
        console.log('     • Error en la configuración RTSP de la cámara');
        console.log('     • El proceso de grabación se detuvo');
        console.log('');
        
        // Mostrar otros archivos si existen
        if (archivos.length > 0) {
            console.log('  📂 Otros archivos en la carpeta:');
            archivos.forEach(archivo => {
                const stats = fs.statSync(path.join(rutaCarpeta, archivo));
                const tamano = (stats.size / 1024).toFixed(1);
                console.log(`     • ${archivo} (${tamano} KB)`);
            });
            console.log('');
        }
    } else {
        console.log(`  ✅ Segmentos encontrados: ${segmentos.length}/5 esperados`);
        console.log('');
        
        // Ordenar segmentos numéricamente
        segmentos.sort((a, b) => {
            const numA = parseInt(a.match(/seg_(\d+)/)?.[1] || '0');
            const numB = parseInt(b.match(/seg_(\d+)/)?.[1] || '0');
            return numA - numB;
        });
        
        let totalTamano = 0;
        
        segmentos.forEach(seg => {
            const rutaArchivo = path.join(rutaCarpeta, seg);
            const stats = fs.statSync(rutaArchivo);
            const tamanoMB = (stats.size / (1024 * 1024)).toFixed(2);
            const tamanoKB = (stats.size / 1024).toFixed(0);
            const fechaMod = stats.mtime.toLocaleString('es-CO', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false
            });
            
            totalTamano += stats.size;
            
            // Validaciones
            const esMuyPequeno = stats.size < 100000; // Menos de 100KB
            const esReciente = (Date.now() - stats.mtime.getTime()) < 120000; // Menos de 2 min
            
            let alerta = '';
            if (esMuyPequeno) alerta = ' ⚠️ MUY PEQUEÑO';
            if (esReciente) alerta += ' 🆕 RECIENTE';
            
            console.log(`     📹 ${seg}${alerta}`);
            console.log(`        ├─ Tamaño: ${tamanoMB} MB (${tamanoKB} KB)`);
            console.log(`        ├─ Modificado: ${fechaMod}`);
            
            // Validar acceso
            try {
                fs.accessSync(rutaArchivo, fs.constants.R_OK);
                console.log(`        └─ Estado: ✅ Lectura OK`);
            } catch (err) {
                console.log(`        └─ Estado: ❌ Sin permisos de lectura`);
            }
            console.log('');
        });
        
        console.log(`  📊 Tamaño total de esta cámara: ${(totalTamano / (1024 * 1024)).toFixed(2)} MB`);
    }
    
    console.log('');
});

console.log('='.repeat(60));
console.log('📊 RESUMEN GENERAL');
console.log('='.repeat(60));

let totalSegmentos = 0;
let totalTamanoGlobal = 0;

carpetasBuffer.forEach(carpeta => {
    const rutaCarpeta = path.join(rutaGrabaciones, carpeta);
    const archivos = fs.readdirSync(rutaCarpeta);
    const segmentos = archivos.filter(f => f.endsWith('.ts'));
    
    segmentos.forEach(seg => {
        const stats = fs.statSync(path.join(rutaCarpeta, seg));
        totalTamanoGlobal += stats.size;
    });
    
    totalSegmentos += segmentos.length;
});

console.log(`📹 Cámaras con buffer: ${carpetasBuffer.length}`);
console.log(`📼 Total de segmentos: ${totalSegmentos}`);
console.log(`💾 Espacio usado: ${(totalTamanoGlobal / (1024 * 1024)).toFixed(2)} MB`);
console.log('');

console.log('='.repeat(60));
console.log('💡 GUÍA RÁPIDA DEL SISTEMA');
console.log('='.repeat(60));
console.log('');
console.log('⏱️  DURACIÓN Y ESTRUCTURA:');
console.log('   • Cada segmento = 60 segundos (1 minuto)');
console.log('   • Buffer total = 5 minutos (seg_0 a seg_4)');
console.log('   • Los segmentos se sobrescriben en bucle circular');
console.log('   • Tamaño esperado por segmento: 1-3 MB (depende de la calidad)');
console.log('');
console.log('🎯 MAPEO DEL SLIDER EN LA INTERFAZ:');
console.log('   •   0-19% → seg_0 (hace 5-4 minutos)');
console.log('   •  20-39% → seg_1 (hace 4-3 minutos)');
console.log('   •  40-59% → seg_2 (hace 3-2 minutos)');
console.log('   •  60-79% → seg_3 (hace 2-1 minutos)');
console.log('   •  80-97% → seg_4 (hace 1-0 minutos)');
console.log('   • 98-100% → VIVO (transmisión en tiempo real)');
console.log('');
console.log('⚡ TIPS IMPORTANTES:');
console.log('   ✓ Si recién iniciaste la cámara, espera al menos 1 minuto');
console.log('   ✓ Para buffer completo de 5 min, espera 5 minutos desde el inicio');
console.log('   ✓ Archivos < 1 MB pueden estar incompletos o corruptos');
console.log('   ✓ Si no hay segmentos, revisa logs de FFmpeg en el servidor');
console.log('   ✓ El servidor debe estar corriendo en puerto 3003');
console.log('');
console.log('🔧 TROUBLESHOOTING:');
console.log('   • "Segmento X no disponible" → Espera 1 minuto más');
console.log('   • Sin archivos .ts → Verifica configuración RTSP de la cámara');
console.log('   • Archivos muy pequeños → Problemas de conexión o codec');
console.log('   • No reproduce → Verifica Content-Type en api-server.cjs');
console.log('');
console.log('='.repeat(60));
console.log('✅ Diagnóstico completado');
console.log('');
