const { test } = require('node:test')
const assert = require('node:assert/strict')
const { executar } = require('../src/robo/robo')

// janelas: lista de títulos (string) ou {titulo, processo}; repete a última.
function tecladoFalso(janelas) {
  const enviados = []
  let i = 0
  return {
    enviados,
    async enviar(cmd) { enviados.push(cmd) },
    async janela() {
      const j = janelas[Math.min(i++, janelas.length - 1)]
      return typeof j === 'string' ? { titulo: j, processo: 'contabil.exe' } : j
    },
  }
}

const comandos = [{ texto: 'A' }, { pausa: 1 }, { tecla: 'Tab' }, { texto: 'B' }, { pausa: 1 }, { tecla: 'Tab' }, { texto: 'C' }]
const nomes = (t) => t.enviados.map((c) => c.texto || c.tecla || c.atalho)

test('digita tudo quando a janela é a certa', async () => {
  const t = tecladoFalso(['Sócio (X)'])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: true })
  assert.deepEqual(nomes(t), ['A', 'Tab', 'B', 'Tab', 'C'])
})

test('não digita nada se a janela da frente não é a esperada', async () => {
  const t = tecladoFalso(['Bloco de notas'])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: false, motivo: 'janela', indice: 0, visto: 'Bloco de notas (contabil.exe)' })
  assert.equal(t.enviados.length, 0)
})

test('confere a janela antes de cada tecla, não só antes do texto', async () => {
  // 1ª conferência (antes de tudo) e 2ª (antes do A) ok; 3ª (antes do Tab) já é outra janela.
  const t = tecladoFalso(['Sócio (X)', 'Sócio (X)', 'Bloco de notas'])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: false, motivo: 'janela', indice: 2, visto: 'Bloco de notas (contabil.exe)' })
  assert.deepEqual(nomes(t), ['A'])
})

test('atalho também é conferido', async () => {
  const t = tecladoFalso(['Empresas', 'Chrome'])
  const r = await executar([{ atalho: 'Alt+I' }], { teclado: t, janelaEsperada: 'Empresas', parado: () => false })
  assert.equal(r.motivo, 'janela')
  assert.equal(t.enviados.length, 0)
})

test('pasta "Empresas" no Explorador ou aba do navegador não passa', async () => {
  for (const processo of ['explorer.exe', 'chrome.exe', 'msedge.exe', 'EXCEL.EXE']) {
    const t = tecladoFalso([{ titulo: 'Empresas', processo }])
    const r = await executar(comandos, { teclado: t, janelaEsperada: 'Empresas', parado: () => false })
    assert.equal(r.motivo, 'janela', processo)
    assert.equal(t.enviados.length, 0)
  }
})

test('roteiro calibrado pode exigir o processo do Domínio', async () => {
  const t = tecladoFalso([{ titulo: 'Empresas', processo: 'outro.exe' }])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Empresas', processoEsperado: 'contabil.exe', parado: () => false })
  assert.equal(r.motivo, 'janela')
  const t2 = tecladoFalso([{ titulo: 'Empresas', processo: 'Contabil.exe' }])
  assert.deepEqual(await executar(comandos, { teclado: t2, janelaEsperada: 'Empresas', processoEsperado: 'contabil.exe', parado: () => false }), { ok: true })
})

test('Esc para a digitação', async () => {
  const t = tecladoFalso(['Sócio (X)'])
  let n = 0
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => n++ >= 1 })
  assert.equal(r.ok, false)
  assert.equal(r.motivo, 'esc')
  assert.equal(t.enviados.length, 1)
})

test('janela de dentro do Domínio: aceita quando o título está na cadeia da janela com o cursor', async () => {
  const t = tecladoFalso([{ titulo: 'Domínio Escrita Fiscal', processo: 'contabil.exe', titulos: ['Sócio ()', 'Domínio Escrita Fiscal'] }])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: true })
  assert.deepEqual(nomes(t), ['A', 'Tab', 'B', 'Tab', 'C'])
})

test('ao parar pela janela, informa o título e o programa que estavam na frente', async () => {
  const t = tecladoFalso([{ titulo: 'Domínio Escrita Fiscal', processo: 'contabil.exe', titulos: ['Parâmetros', 'Domínio Escrita Fiscal'] }])
  const r = await executar(comandos, { teclado: t, janelaEsperada: 'Sócio', parado: () => false })
  assert.deepEqual(r, { ok: false, motivo: 'janela', indice: 0, visto: 'Parâmetros (contabil.exe)' })
})
