const { test } = require('node:test')
const assert = require('node:assert/strict')
const u = require('../src/leitura/util')

test('cpfValido confere os dígitos verificadores', () => {
  assert.equal(u.cpfValido('529.982.247-25'), true)
  assert.equal(u.cpfValido('529.982.247-24'), false)
  assert.equal(u.cpfValido('111.111.111-11'), false)
})

test('cnpjValido confere os dígitos verificadores', () => {
  assert.equal(u.cnpjValido('11.222.333/0001-81'), true)
  assert.equal(u.cnpjValido('11.222.333/0001-80'), false)
})

test('dataExtensoParaBr converte data por extenso', () => {
  assert.equal(u.dataExtensoParaBr('01 de abril de 2024'), '01/04/2024')
  assert.equal(u.dataExtensoParaBr('1º de abril de 2024'), '01/04/2024')
  assert.equal(u.dataExtensoParaBr('18 de novembro de 2026'), '18/11/2026')
  assert.equal(u.dataExtensoParaBr('sem data'), '')
})

test('normalizar desfaz hifenização e unifica n.º', () => {
  assert.equal(u.normalizar('residente e domici-\nliada na Rua X nº 10'), 'residente e domiciliada na Rua X n.º 10')
  assert.equal(u.normalizar('Rua X n° 10,   bairro\n\nCentro'), 'Rua X n.º 10, bairro Centro')
  assert.equal(u.normalizar('Rua X n.o 10'), 'Rua X n.º 10')
})

test('valores entre texto e Domínio', () => {
  assert.equal(u.valorParaNumero('10.000,00'), 10000)
  assert.equal(u.valorParaNumero('R$ 1,00'), 1)
  assert.equal(u.numeroParaDominio(10000), '10000,00')
  assert.equal(u.numeroParaDominio(1), '1,00')
  assert.equal(u.soDigitos('60.813-730'), '60813730')
})
