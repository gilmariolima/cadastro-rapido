// Estados do preenchimento: parado → esperando F9 → digitando → parado.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { criarPreenchimento } = require('../src/main/preenchimento')

function atalhosFalsos() {
  const ativos = new Map()
  return {
    ativos,
    registrar(tecla, fn) { ativos.set(tecla, fn); return true },
    soltar(tecla) { ativos.delete(tecla) },
    apertar(tecla) { const fn = ativos.get(tecla); if (fn) fn() },
  }
}

const pedido = (nome) => ({ comandos: [{ texto: nome }], campos: [nome], aMao: [], janela: 'Sócio' })

test('F9 executa o pedido e solta os atalhos no fim', async () => {
  const a = atalhosFalsos()
  const p = criarPreenchimento({ atalhos: a, executar: async () => ({ ok: true }) })
  const r = p.pedir(pedido('A'))
  assert.ok(a.ativos.has('F9'))
  a.apertar('F9')
  assert.deepEqual(await r, { ok: true, aMao: [], janela: 'Sócio' })
  assert.equal(a.ativos.size, 0)
  assert.equal(p.estado(), 'parado')
})

test('cancelar o pedido em espera solta o F9', async () => {
  const a = atalhosFalsos()
  const p = criarPreenchimento({ atalhos: a, executar: async () => ({ ok: true }) })
  const r = p.pedir(pedido('A'))
  p.cancelar('cancelado')
  assert.equal((await r).motivo, 'cancelado')
  assert.equal(a.ativos.size, 0)
})

test('novo pedido durante a digitação é recusado e não tira o Esc da digitação', async () => {
  const a = atalhosFalsos()
  let terminar
  const p = criarPreenchimento({ atalhos: a, executar: () => new Promise((ok) => { terminar = ok }) })
  const r1 = p.pedir(pedido('A'))
  a.apertar('F9')
  assert.equal(p.estado(), 'digitando')
  assert.ok(a.ativos.has('Escape'))
  const r2 = await p.pedir(pedido('B'))
  assert.equal(r2.motivo, 'ocupado')
  assert.ok(a.ativos.has('Escape'), 'o Esc da digitação continua valendo')
  p.cancelar('cancelado') // cancelar não mexe na digitação em andamento
  assert.ok(a.ativos.has('Escape'))
  terminar({ ok: true })
  assert.equal((await r1).ok, true)
  assert.equal(a.ativos.size, 0)
})

test('Esc durante a digitação avisa o executor', async () => {
  const a = atalhosFalsos()
  let parado
  const p = criarPreenchimento({
    atalhos: a,
    executar: async (_cmds, op) => { parado = op.parado; a.apertar('Escape'); return op.parado() ? { ok: false, motivo: 'esc', indice: 0 } : { ok: true } },
  })
  const r = p.pedir(pedido('A'))
  a.apertar('F9')
  const res = await r
  assert.equal(res.motivo, 'esc')
  assert.equal(res.campo, 'A')
  assert.equal(parado(), true)
})

test('pedido substituído por outro em espera', async () => {
  const a = atalhosFalsos()
  const p = criarPreenchimento({ atalhos: a, executar: async () => ({ ok: true }) })
  const r1 = p.pedir(pedido('A'))
  const r2 = p.pedir(pedido('B'))
  assert.equal((await r1).motivo, 'substituido')
  a.apertar('F9')
  assert.equal((await r2).ok, true)
})

test('erro do executor vira resultado e solta os atalhos', async () => {
  const a = atalhosFalsos()
  const p = criarPreenchimento({ atalhos: a, executar: async () => { throw new Error('O auxiliar de teclado não respondeu') } })
  const r = p.pedir(pedido('A'))
  a.apertar('F9')
  const res = await r
  assert.equal(res.motivo, 'erro')
  assert.match(res.mensagem, /não respondeu/)
  assert.equal(a.ativos.size, 0)
})
