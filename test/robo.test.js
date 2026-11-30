const { test } = require('node:test')
const assert = require('node:assert/strict')
const { executar } = require('../src/robo/robo')

function tecladoFalso(titulos) {
  const enviados = []
  let i = 0
  return {
    enviados,
    async enviar(cmd) { enviados.push(cmd) },
    async janela() { return titulos[Math.min(i++, titulos.length - 1)] },
  }
}

const comandos = [{ texto: 'A' }, { pausa: 1 }, { tecla: 'Tab' }, { texto: 'B' }, { pausa: 1 }, { tecla: 'Tab' }, { texto: 'C' }]

test('digita tudo quando a janela é a certa', async () => {
  const t = tecladoFalso(['Sócio (X)'])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: true })
  assert.deepEqual(t.enviados.map((c) => c.texto || c.tecla), ['A', 'Tab', 'B', 'Tab', 'C'])
})

test('não digita nada se a janela da frente não é a esperada', async () => {
  const t = tecladoFalso(['Bloco de notas'])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: false, motivo: 'janela', indice: 0 })
  assert.equal(t.enviados.length, 0)
})

test('para quando o foco sai do Domínio no meio', async () => {
  // 1ª conferência (antes de tudo) e 2ª (antes do texto A) ok; 3ª (antes do texto B) já é outra janela.
  const t = tecladoFalso(['Sócio (X)', 'Sócio (X)', 'Bloco de notas'])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: false, motivo: 'janela', indice: 3 })
  assert.deepEqual(t.enviados.map((c) => c.texto || c.tecla), ['A', 'Tab'])
})

test('Esc para a digitação', async () => {
  const t = tecladoFalso(['Sócio (X)'])
  let n = 0
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => n++ >= 1 })
  assert.equal(r.ok, false)
  assert.equal(r.motivo, 'esc')
  assert.equal(t.enviados.length, 1)
})
