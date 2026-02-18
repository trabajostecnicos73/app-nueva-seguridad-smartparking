const { contextBridge } = require('electron')

// Exponer funciones seguras al renderer si se necesitan en el futuro
contextBridge.exposeInMainWorld('electronAPI', {
  // Aquí se pueden agregar funciones IPC si se necesitan
})

console.log('✅ Preload script cargado correctamente')
