const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { extrairTexto, extrairVarios } = require('../src/leitura/texto')
const { lerContrato } = require('../src/leitura/contrato')

const fx = (nome) => path.join(__dirname, 'fixtures', nome)
const tessdata = path.join(__dirname, '..', 'tessdata')

test('PDF com texto', async () => {
  const r = await extrairTexto(fx('contrato.pdf'), { tessdata })
  assert.equal(r.palavras, null)
  assert.equal(lerContrato(r.texto).socios[0].cpf, '52998224725')
})

test('Word (.docx)', async () => {
  const r = await extrairTexto(fx('contrato.docx'), { tessdata })
  assert.equal(r.palavras, null)
  const c = lerContrato(r.texto)
  assert.equal(c.socios[0].cpf, '52998224725')
  assert.equal(c.dataContrato, '18/11/2026')
})

test('foto com OCR local', { timeout: 120000 }, async () => {
  const r = await extrairTexto(fx('contrato.png'), { tessdata })
  assert.match(r.texto, /FULANA DE TAL EXEMPLO/)
  assert.ok(Array.isArray(r.palavras) && r.palavras.length > 20)
  assert.equal(typeof r.palavras[0].confianca, 'number')
  const [s] = lerContrato(r.texto).socios
  assert.equal(s.cpf, '52998224725')
  assert.equal(s.nome, 'FULANA DE TAL EXEMPLO')
})

test('PDF escaneado (sem texto) vai para o OCR', { timeout: 120000 }, async () => {
  const r = await extrairTexto(fx('contrato-escaneado.pdf'), { tessdata })
  assert.ok(Array.isArray(r.palavras) && r.palavras.length > 20)
  assert.equal(lerContrato(r.texto).socios[0].cpf, '52998224725')
})

test('PDF escaneado com carimbo de texto da Junta também vai para o OCR', { timeout: 120000 }, async () => {
  const r = await extrairTexto(fx('contrato-escaneado-carimbo.pdf'), { tessdata })
  assert.match(r.texto, /Certifico o registro/) // o texto do carimbo continua
  assert.equal(lerContrato(r.texto).socios[0].cpf, '52998224725')
})

test('PDF com texto de verdade não passa pelo OCR', async () => {
  const r = await extrairTexto(fx('contrato.pdf'), { tessdata })
  assert.equal(r.palavras, null)
})

test('vários arquivos são lidos em sequência', async () => {
  const r = await extrairVarios([fx('contrato.docx'), fx('contrato.pdf')], { tessdata })
  assert.ok(r.texto.indexOf('FULANA') < r.texto.lastIndexOf('FULANA'))
})

test('arquivo de tipo desconhecido lança erro claro', async () => {
  await assert.rejects(extrairTexto(fx('cartao.txt').replace('.txt', '.xyz'), { tessdata }), /Tipo de arquivo não suportado/)
})

test('cartão CNPJ em PDF (texto + brasão) não é tratado como carimbo', () => {
  const { pareceDocumento } = require('../src/leitura/texto')
  const fs = require('node:fs')
  assert.equal(pareceDocumento(fs.readFileSync(fx('cartao-novo.txt'), 'utf8')), true)
  assert.equal(pareceDocumento('Junta Comercial do Estado do Ceará. Certifico o registro em 01/02/2025 sob o número 0000000.'), false)
})
