const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('api', {
  caminhoDe: (arquivo) => webUtils.getPathForFile(arquivo),
  ler: (caminhos) => ipcRenderer.invoke('ler', caminhos),
  buscarCnpj: (cnpj, ficha) => ipcRenderer.invoke('buscarCnpj', cnpj, ficha),
  salvar: (ficha) => ipcRenderer.invoke('salvar', ficha),
  listar: () => ipcRenderer.invoke('listar'),
  abrir: (arquivo) => ipcRenderer.invoke('abrir', arquivo),
  preencher: (pedido) => ipcRenderer.invoke('preencher', pedido),
  cancelar: () => ipcRenderer.invoke('cancelar'),
  importarRoteiro: () => ipcRenderer.invoke('importarRoteiro'),
  exportarRoteiros: () => ipcRenderer.invoke('exportarRoteiros'),
  aoAguardar: (fn) => ipcRenderer.on('aguardando', (_e, info) => fn(info)),
})
