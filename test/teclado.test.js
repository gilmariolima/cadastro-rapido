// Teste real de teclado: abre uma janelinha "Sócio teste", digita nela e confere o que chegou. Só Windows.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarTeclado } = require('../src/main/teclado')

const formulario = (saida) => `
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Frente {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
}
'@
$f = New-Object Windows.Forms.Form
$f.Text = 'Sócio teste'; $f.TopMost = $true; $f.Width = 400; $f.Height = 150
$a = New-Object Windows.Forms.TextBox; $a.Width = 300
$b = New-Object Windows.Forms.TextBox; $b.Top = 40; $b.Width = 300
$f.Controls.Add($a); $f.Controls.Add($b)
$a.Add_Leave({ [IO.File]::WriteAllText('${saida.replace(/\\/g, '\\\\')}', $a.Text, [Text.Encoding]::UTF8) })
$f.Add_Shown({
  [Frente]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [Frente]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  [Frente]::SetForegroundWindow($f.Handle) | Out-Null; $f.Activate(); $a.Focus() | Out-Null
  [Console]::Out.WriteLine('pronto'); [Console]::Out.Flush()
})
$t = New-Object Windows.Forms.Timer; $t.Interval = 20000; $t.Add_Tick({ $f.Close() }); $t.Start()
[Windows.Forms.Application]::Run($f)
`

// Puxa o foco da tela: só roda quando pedido (TESTE_TECLADO=1 npm test), com ninguém usando o PC.
const rodar = process.platform === 'win32' && process.env.TESTE_TECLADO === '1'

test('digita acentos e apóstrofo numa janela de verdade', { skip: !rodar && 'defina TESTE_TECLADO=1', timeout: 60000 }, async () => {
  const saida = path.join(os.tmpdir(), `cadastro-rapido-teste-${process.pid}.txt`)
  fs.rmSync(saida, { force: true })
  const script = path.join(os.tmpdir(), `cadastro-rapido-form-${process.pid}.ps1`)
  fs.writeFileSync(script, '﻿' + formulario(saida), 'utf8')
  const form = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-STA', '-File', script])
  await new Promise((ok) => form.stdout.on('data', (d) => { if (String(d).includes('pronto')) ok() }))
  await new Promise((ok) => setTimeout(ok, 500))

  const teclado = criarTeclado()
  try {
    assert.match((await teclado.janela()).titulo, /Sócio teste/)
    await teclado.enviar({ texto: "CONCEIÇÃO D'ÁVILA" })
    await teclado.enviar({ tecla: 'Tab' })
    for (let i = 0; i < 50 && !fs.existsSync(saida); i++) await new Promise((ok) => setTimeout(ok, 100))
    assert.equal(fs.readFileSync(saida, 'utf8').replace(/^﻿/, ''), "CONCEIÇÃO D'ÁVILA")
  } finally {
    teclado.fechar()
    form.kill()
    fs.rmSync(script, { force: true })
    fs.rmSync(saida, { force: true })
  }
})
