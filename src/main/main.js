// Processo principal: janela, leitura, fichas, roteiros e o robô (F9 / Esc).
const { app, BrowserWindow, ipcMain, globalShortcut, dialog } = require('electron')
const path = require('node:path')
const { lerArquivos, remontarComCartao } = require('../leitura/ler')
const { deBrasilApi } = require('../leitura/cartao')
const { soDigitos } = require('../leitura/util')
const { montarComandos, dadosDaTela } = require('../robo/passos')
const { executar } = require('../robo/robo')
const { criarTeclado } = require('./teclado')
const { criarDados } = require('./dados')

const raiz = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', '..')
const tessdata = path.join(raiz, 'tessdata')
const scriptTeclado = app.isPackaged ? path.join(process.resourcesPath, 'teclado.ps1') : path.join(__dirname, 'teclado.ps1')

let janela = null
let dados = null
let teclado = null
let pedido = null // preenchimento esperando o F9

const avisar = (canal, msg) => { if (janela && !janela.isDestroyed()) janela.webContents.send(canal, msg) }

function soltarAtalhos() {
  globalShortcut.unregister('F9')
  globalShortcut.unregister('Escape')
}

function cancelarPedido(motivo) {
  if (!pedido) return
  soltarAtalhos()
  const p = pedido
  pedido = null
  p.resolver({ ok: false, motivo })
}

async function aoApertarF9() {
  if (!pedido) return
  const p = pedido
  globalShortcut.unregister('F9')
  let parado = false
  globalShortcut.register('Escape', () => { parado = true })
  if (!teclado) teclado = criarTeclado({ script: scriptTeclado })
  let r
  try {
    r = await executar(p.comandos, { teclado, janelaEsperada: p.janela, parado: () => parado })
  } catch (e) {
    r = { ok: false, motivo: 'erro', mensagem: e.message }
  }
  soltarAtalhos()
  pedido = null
  if (!r.ok && r.indice !== undefined) r.campo = p.campos[r.indice] || ''
  p.resolver({ ...r, aMao: p.aMao, janela: p.janela })
}

function registrarIpc() {
  ipcMain.handle('ler', async (_e, caminhos) => {
    const r = await lerArquivos(caminhos, { tessdata })
    r.ficha.arquivo = dados.salvarFicha(r.ficha)
    return r
  })

  ipcMain.handle('buscarCnpj', async (_e, cnpj, ficha) => {
    const d = soDigitos(cnpj)
    if (d.length !== 14) throw new Error('CNPJ precisa ter 14 dígitos')
    const resposta = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${d}`, { signal: AbortSignal.timeout(15000) })
    if (!resposta.ok) throw new Error(resposta.status === 404 ? 'CNPJ não encontrado na Receita' : `A consulta falhou (${resposta.status})`)
    const nova = remontarComCartao(ficha || {}, deBrasilApi(await resposta.json()))
    nova.arquivo = dados.salvarFicha(nova)
    return nova
  })

  ipcMain.handle('salvar', (_e, ficha) => dados.salvarFicha(ficha))
  ipcMain.handle('listar', () => dados.listarFichas())
  ipcMain.handle('abrir', (_e, arquivo) => dados.abrirFicha(arquivo))

  ipcMain.handle('preencher', (_e, { tela, indiceSocio, ficha, calibrar, pausa }) => {
    cancelarPedido('substituido')
    const roteiro = { ...dados.roteiro(tela), pausa: Math.min(1000, Math.max(50, Number(pausa) || 150)) }
    const { comandos, campos, aMao } = montarComandos(roteiro, dadosDaTela(ficha, tela, indiceSocio), { calibrar })
    return new Promise((resolver) => {
      pedido = { comandos, campos, aMao, janela: roteiro.janela, resolver }
      if (!globalShortcut.register('F9', aoApertarF9)) {
        pedido = null
        resolver({ ok: false, motivo: 'atalho' })
        return
      }
      avisar('aguardando', { tela, comeco: roteiro.comeco || 'primeiro campo', janela: roteiro.janela })
    })
  })

  ipcMain.handle('cancelar', () => cancelarPedido('cancelado'))

  ipcMain.handle('importarRoteiro', async () => {
    const r = await dialog.showOpenDialog(janela, { title: 'Importar roteiro', filters: [{ name: 'Roteiro', extensions: ['json'] }], properties: ['openFile', 'multiSelections'] })
    if (r.canceled) return []
    return r.filePaths.map((c) => dados.importarRoteiro(c))
  })

  ipcMain.handle('exportarRoteiros', async () => {
    const r = await dialog.showOpenDialog(janela, { title: 'Pasta para salvar os roteiros', properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled) return null
    dados.exportarRoteiros(r.filePaths[0])
    return r.filePaths[0]
  })
}

app.whenReady().then(() => {
  dados = criarDados(app.getPath('userData'), path.join(raiz, 'roteiros'))
  registrarIpc()
  janela = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'Cadastro Rápido',
    autoHideMenuBar: true,
    backgroundColor: '#f4f5f7',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
  })
  janela.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'))
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  if (teclado) teclado.fechar()
})

app.on('window-all-closed', () => app.quit())
