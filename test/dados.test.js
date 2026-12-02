const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarDados } = require('../src/main/dados')

const padrao = path.join(__dirname, '..', 'roteiros')
let pasta
beforeEach(() => { pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cadastro-rapido-')) })

const ficha = (cnpj, razao) => ({ empresa: { cnpj, razaoSocial: razao }, socios: [] })

test('salvar e listar fichas, sem duplicar o mesmo CNPJ', () => {
  const d = criarDados(pasta, padrao)
  d.salvarFicha(ficha('11222333000181', 'EXEMPLO LTDA'))
  d.salvarFicha(ficha('11222333000181', 'EXEMPLO RESTAURANTE LTDA'))
  const lista = d.listarFichas()
  assert.equal(lista.length, 1)
  assert.equal(lista[0].razaoSocial, 'EXEMPLO RESTAURANTE LTDA')
  assert.equal(d.abrirFicha(lista[0].arquivo).empresa.cnpj, '11222333000181')
})

test('ficha sem CNPJ ganha nome próprio e devolve o arquivo', () => {
  const d = criarDados(pasta, padrao)
  const arquivo = d.salvarFicha(ficha('', ''))
  assert.match(arquivo, /^sem-cnpj-\d+\.json$/)
  assert.equal(d.salvarFicha({ ...ficha('', ''), arquivo }), arquivo)
  assert.equal(d.listarFichas().length, 1)
})

test('CNPJ com pontuação ou incompleto não cria pasta nem arquivo solto', () => {
  const d = criarDados(pasta, padrao)
  const a1 = d.salvarFicha(ficha('12.345.678/0001-90', 'PONTUADA LTDA'))
  assert.equal(a1, '12345678000190.json')
  // CNPJ sendo digitado: mantém o arquivo atual em vez de criar 1234.json
  const a2 = d.salvarFicha({ ...ficha('1234', 'PONTUADA LTDA'), arquivo: a1 })
  assert.equal(a2, a1)
  assert.equal(d.listarFichas().length, 1)
  assert.ok(!fs.existsSync(path.join(pasta, 'fichas', '12.345.678')))
})

test('ficha que ganha CNPJ troca de arquivo e apaga o antigo', () => {
  const d = criarDados(pasta, padrao)
  const antigo = d.salvarFicha(ficha('', 'SEM CNPJ LTDA'))
  const novo = d.salvarFicha({ ...ficha('11222333000181', 'SEM CNPJ LTDA'), arquivo: antigo })
  assert.equal(novo, '11222333000181.json')
  assert.deepEqual(d.listarFichas().map((f) => f.arquivo), ['11222333000181.json'])
})

test('roteiro sem cópia usa o padrão e grava a cópia editável', () => {
  const d = criarDados(pasta, padrao)
  assert.equal(d.roteiro('socio').tela, 'socio')
  assert.ok(fs.existsSync(path.join(pasta, 'roteiros', 'socio.json')))
})

test('importar roteiro inválido lança erro e o válido substitui', () => {
  const d = criarDados(pasta, padrao)
  const ruim = path.join(pasta, 'ruim.json')
  fs.writeFileSync(ruim, JSON.stringify({ tela: 'socio' }))
  assert.throws(() => d.importarRoteiro(ruim), /Roteiro inválido/)
  const bom = path.join(pasta, 'bom.json')
  fs.writeFileSync(bom, JSON.stringify({ tela: 'socio', janela: 'Sócio', pausa: 200, passos: [{ campo: 'cpf' }] }))
  d.importarRoteiro(bom)
  assert.equal(d.roteiro('socio').pausa, 200)
})

test('exportar copia os 4 roteiros para a pasta escolhida', () => {
  const d = criarDados(pasta, padrao)
  const destino = path.join(pasta, 'exportados')
  d.exportarRoteiros(destino)
  assert.deepEqual(fs.readdirSync(destino).sort(), ['empresa.json', 'quadro.json', 'responsavel.json', 'socio.json'])
})

test('roteiro padrão mais novo substitui a cópia antiga; o importado continua valendo', () => {
  const d = criarDados(pasta, padrao)
  const copia = path.join(pasta, 'roteiros', 'socio.json')
  fs.mkdirSync(path.dirname(copia), { recursive: true })
  fs.writeFileSync(copia, JSON.stringify({ tela: 'socio', janela: 'Sócio', pausa: 999, passos: [] }))
  assert.notEqual(d.roteiro('socio').pausa, 999)
  const bom = path.join(pasta, 'bom.json')
  fs.writeFileSync(bom, JSON.stringify({ tela: 'socio', janela: 'Sócio', pausa: 200, passos: [{ campo: 'cpf' }] }))
  d.importarRoteiro(bom)
  assert.equal(criarDados(pasta, padrao).roteiro('socio').pausa, 200)
})
