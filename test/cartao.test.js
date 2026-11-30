const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { lerCartao, deBrasilApi, ehCartao } = require('../src/leitura/cartao')

const texto = fs.readFileSync(path.join(__dirname, 'fixtures', 'cartao.txt'), 'utf8')

test('lerCartao lê os campos do comprovante da Receita', () => {
  const c = lerCartao(texto)
  assert.equal(c.cnpj, '11222333000181')
  assert.equal(c.razaoSocial, 'EXEMPLO RESTAURANTE LTDA')
  assert.equal(c.nomeFantasia, '')
  assert.equal(c.cnaePrincipal, '5611-2/01')
  assert.deepEqual(c.cnaesSecundarios, ['5620-1/04', '5611-2/03'])
  assert.deepEqual(c.naturezaJuridica, { codigo: '206-2', descricao: 'Sociedade Empresária Limitada' })
  assert.equal(c.endereco.logradouro, 'R CORONEL ANTIGO')
  assert.equal(c.endereco.numero, '625')
  assert.equal(c.endereco.complemento, '')
  assert.equal(c.endereco.cep, '60813730')
  assert.equal(c.endereco.bairro, 'ENGENHEIRO LUCIANO CAVALCANTE')
  assert.equal(c.endereco.municipio, 'FORTALEZA')
  assert.equal(c.endereco.uf, 'CE')
  assert.equal(c.abertura, '08/04/2024')
})

test('lerCartao também funciona com o texto todo numa linha só', () => {
  const c = lerCartao(texto.replace(/\n/g, ' '))
  assert.equal(c.cnpj, '11222333000181')
  assert.equal(c.razaoSocial, 'EXEMPLO RESTAURANTE LTDA')
  assert.equal(c.endereco.municipio, 'FORTALEZA')
})

test('ehCartao reconhece o comprovante', () => {
  assert.equal(ehCartao(texto), true)
  assert.equal(ehCartao('CONTRATO SOCIAL'), false)
})

test('deBrasilApi mapeia a resposta da BrasilAPI', () => {
  const c = deBrasilApi({
    cnpj: '11222333000181', razao_social: 'EXEMPLO RESTAURANTE LTDA', nome_fantasia: '',
    cnae_fiscal: 5611201, cnaes_secundarios: [{ codigo: 5620104 }, { codigo: 5611203 }],
    codigo_natureza_juridica: 2062, natureza_juridica: 'Sociedade Empresária Limitada',
    descricao_tipo_de_logradouro: 'RUA', logradouro: 'CORONEL ANTIGO', numero: '625', complemento: '',
    bairro: 'ENGENHEIRO LUCIANO CAVALCANTE', municipio: 'FORTALEZA', uf: 'CE', cep: '60813730',
    data_inicio_atividade: '2024-04-08',
  })
  assert.equal(c.cnaePrincipal, '5611-2/01')
  assert.deepEqual(c.cnaesSecundarios, ['5620-1/04', '5611-2/03'])
  assert.deepEqual(c.naturezaJuridica, { codigo: '206-2', descricao: 'Sociedade Empresária Limitada' })
  assert.equal(c.endereco.logradouro, 'RUA CORONEL ANTIGO')
  assert.equal(c.abertura, '08/04/2024')
})
