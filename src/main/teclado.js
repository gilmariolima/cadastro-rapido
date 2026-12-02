// Processo PowerShell que digita com SendInput. Um comando por vez, com prazo; recriado se morrer ou travar.
const { spawn } = require('node:child_process')
const path = require('node:path')
const readline = require('node:readline')

function criarTeclado({ script = path.join(__dirname, 'teclado.ps1'), prazoInicio = 15000, prazoComando = 5000 } = {}) {
  let proc = null
  let pronto = null
  let fila = []

  function derrubar(motivo) {
    const p = proc
    proc = null
    for (const pedido of fila) pedido.erro(new Error(motivo))
    fila = []
    if (p) { try { p.kill() } catch { /* já morreu */ } }
  }

  function iniciar() {
    const atual = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true })
    proc = atual
    atual.stdin.setDefaultEncoding('utf8')
    atual.stdin.on('error', () => { if (proc === atual) derrubar('O auxiliar de teclado fechou') })
    pronto = new Promise((ok, erro) => {
      const prazo = setTimeout(() => {
        erro(new Error('O auxiliar de teclado não respondeu ao iniciar'))
        if (proc === atual) derrubar('O auxiliar de teclado não respondeu ao iniciar')
      }, prazoInicio)
      const linhas = readline.createInterface({ input: atual.stdout })
      linhas.on('line', (linha) => {
        let r
        try { r = JSON.parse(linha) } catch { return }
        if (r.pronto) { clearTimeout(prazo); return ok() }
        const pedido = fila.shift()
        if (!pedido) return
        if (r.erro) pedido.erro(new Error(r.erro))
        else pedido.ok(r)
      })
      const fim = (msg) => {
        clearTimeout(prazo)
        erro(new Error(msg))
        if (proc === atual) derrubar(msg)
      }
      atual.on('error', (e) => fim(`O auxiliar de teclado não abriu: ${e.message}`))
      atual.on('exit', () => fim('O auxiliar de teclado fechou'))
    })
    pronto.catch(() => {}) // quem pede trata; evita rejeição solta
  }

  async function pedir(cmd) {
    if (!proc) iniciar()
    await pronto
    if (!proc) throw new Error('O auxiliar de teclado fechou')
    return new Promise((ok, erro) => {
      const prazo = setTimeout(() => {
        derrubar('O auxiliar de teclado não respondeu')
      }, prazoComando)
      fila.push({
        ok: (r) => { clearTimeout(prazo); ok(r) },
        erro: (e) => { clearTimeout(prazo); erro(e) },
      })
      proc.stdin.write(JSON.stringify(cmd) + '\n')
    })
  }

  return {
    async enviar(cmd) { await pedir(cmd) },
    async janela() {
      const r = await pedir({ janela: true })
      return { titulo: r.titulo || '', processo: r.processo || '', titulos: [].concat(r.titulos || []).map(String) }
    },
    fechar() {
      if (proc) { try { proc.stdin.end() } catch { /* já fechado */ } }
      derrubar('O auxiliar de teclado foi fechado')
    },
  }
}

module.exports = { criarTeclado }
