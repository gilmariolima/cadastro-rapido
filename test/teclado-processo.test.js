// Auxiliar de teclado sem digitar nada: falhas de processo, prazos e a resposta de "janela".
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarTeclado } = require('../src/main/teclado')

const windows = process.platform !== 'win32' && 'só Windows'

test('janela devolve título e processo da janela da frente', { skip: windows, timeout: 30000 }, async () => {
  const t = criarTeclado()
  try {
    const j = await t.janela()
    assert.equal(typeof j.titulo, 'string')
    assert.match(j.processo, /\.exe$/i)
  } finally { t.fechar() }
})

test('script que não existe falha sem travar', { skip: windows, timeout: 30000 }, async () => {
  const t = criarTeclado({ script: path.join(os.tmpdir(), 'nao-existe-cadastro-rapido.ps1') })
  await assert.rejects(t.janela(), /auxiliar de teclado/i)
  t.fechar()
})

test('auxiliar que não responde estoura o prazo e é encerrado', { skip: windows, timeout: 30000 }, async () => {
  const lento = path.join(os.tmpdir(), `cadastro-rapido-lento-${process.pid}.ps1`)
  fs.writeFileSync(lento, 'Start-Sleep -Seconds 60\n')
  const t = criarTeclado({ script: lento, prazoInicio: 1500 })
  const inicio = Date.now()
  try {
    await assert.rejects(t.janela(), /não respondeu/)
    assert.ok(Date.now() - inicio < 10000)
  } finally {
    t.fechar()
    fs.rmSync(lento, { force: true })
  }
})

test('comando que não responde estoura o prazo', { skip: windows, timeout: 30000 }, async () => {
  // Responde "pronto" e depois nunca mais responde.
  const mudo = path.join(os.tmpdir(), `cadastro-rapido-mudo-${process.pid}.ps1`)
  fs.writeFileSync(mudo, '[Console]::Out.WriteLine(\'{"pronto":true}\'); [Console]::Out.Flush(); Start-Sleep -Seconds 60\n')
  const t = criarTeclado({ script: mudo, prazoComando: 1000 })
  try {
    await assert.rejects(t.enviar({ texto: 'x' }), /não respondeu/)
  } finally {
    t.fechar()
    fs.rmSync(mudo, { force: true })
  }
})
