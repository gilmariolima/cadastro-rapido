// Processo PowerShell que digita com SendInput. Um comando por vez; recriado se morrer.
const { spawn } = require('node:child_process')
const path = require('node:path')
const readline = require('node:readline')

function criarTeclado({ script = path.join(__dirname, 'teclado.ps1') } = {}) {
  let proc = null
  let pronto = null
  let fila = []

  function iniciar() {
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true })
    proc.stdin.setDefaultEncoding('utf8')
    const atual = proc
    pronto = new Promise((ok, erro) => {
      const linhas = readline.createInterface({ input: atual.stdout })
      linhas.on('line', (linha) => {
        let r
        try { r = JSON.parse(linha) } catch { return }
        if (r.pronto) return ok()
        const pedido = fila.shift()
        if (!pedido) return
        if (r.erro) pedido.erro(new Error(r.erro))
        else pedido.ok(r)
      })
      atual.on('exit', () => {
        if (proc === atual) proc = null
        for (const p of fila) p.erro(new Error('O auxiliar de teclado fechou'))
        fila = []
        erro(new Error('O auxiliar de teclado não iniciou'))
      })
    })
  }

  async function pedir(cmd) {
    if (!proc) iniciar()
    await pronto
    return new Promise((ok, erro) => {
      fila.push({ ok, erro })
      proc.stdin.write(JSON.stringify(cmd) + '\n')
    })
  }

  return {
    async enviar(cmd) { await pedir(cmd) },
    async janela() { return (await pedir({ janela: true })).titulo || '' },
    fechar() {
      if (proc) { proc.stdin.end(); proc.kill(); proc = null }
    },
  }
}

module.exports = { criarTeclado }
