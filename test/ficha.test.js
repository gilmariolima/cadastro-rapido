const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { lerContrato } = require('../src/leitura/contrato')
const { lerCartao } = require('../src/leitura/cartao')
const { montarFicha, AVISOS } = require('../src/leitura/ficha')

const fixture = (nome) => fs.readFileSync(path.join(__dirname, 'fixtures', nome), 'utf8')
const contrato1 = () => lerContrato(fixture('contrato-1-socia.txt'))
const contrato2 = () => lerContrato(fixture('contrato-2-socios.txt'))
const cartao = () => lerCartao(fixture('cartao.txt'))
const mensagens = (f) => f.avisos.map((a) => a.mensagem)

test('ficha com contrato de 1 sócia e cartão', () => {
  const f = montarFicha({ contrato: contrato1(), cartao: cartao() })
  assert.equal(f.empresa.cnpj, '11222333000181')
  assert.equal(f.empresa.apelido, 'EXEMPLO RESTAURANTE')
  assert.equal(f.empresa.endereco.logradouro, 'Rua Nova')
  assert.equal(f.empresa.cnaes.principal, '5611-2/01')
  assert.deepEqual(f.empresa.cnaes.secundarias, ['5620-1/04', '5611-2/03'])
  assert.equal(f.empresa.naturezaJuridica.codigo, '206-2')
  assert.equal(f.empresa.inicioAtividades, '01/04/2024')
  assert.equal(f.socios[0].endereco.municipio, 'Fortaleza')
  assert.equal(f.socios[0].endereco.uf, 'CE')
  assert.equal(f.responsavelLegal.socio, 0)
  assert.equal(f.responsavelLegal.qualificacao, 'ADMINISTRADOR')
  assert.equal(f.responsavelLegal.cargo, 'Sócia Administradora')
  assert.equal(f.quadro.data, '18/11/2026')
  assert.equal(f.quadro.capitalTotal, 10000)
  assert.equal(f.quadro.valorQuota, 1)
  assert.deepEqual(f.quadro.linhas[0], { socio: 0, quotas: 10000, integralizadas: 10000, aIntegralizar: 0, participacao: 100 })
  assert.ok(mensagens(f).includes(AVISOS.sedeDiferente))
  assert.ok(!mensagens(f).includes(AVISOS.cnaeNaoConfirmado))
})

test('ficha só com cartão avisa contrato fora do padrão', () => {
  const f = montarFicha({ contrato: null, cartao: cartao() })
  assert.deepEqual(f.socios, [])
  assert.equal(f.empresa.endereco.logradouro, 'R CORONEL ANTIGO')
  assert.ok(mensagens(f).includes(AVISOS.foraDoPadrao))
})

test('ficha com 2 sócios: participações e administrador', () => {
  const f = montarFicha({ contrato: contrato2(), cartao: null })
  assert.deepEqual(f.quadro.linhas.map((l) => l.participacao), [60, 40])
  assert.equal(f.responsavelLegal.socio, 0)
  assert.equal(f.responsavelLegal.cargo, 'Sócio Administrador')
  assert.equal(f.empresa.cnaes.principal, '4721-1/02')
  assert.ok(mensagens(f).includes(AVISOS.cnaeNaoConfirmado))
  assert.ok(!mensagens(f).includes(AVISOS.somaQuotas))
})

test('conferências avisam CPF inválido e soma de quotas errada', () => {
  const c = contrato2()
  c.socios[0].cpf = '11144477700'
  c.capital.quotas = { '11144477700': 6000, '52998224725': 3000 }
  const f = montarFicha({ contrato: c, cartao: null })
  assert.ok(mensagens(f).includes('CPF inválido: BELTRANO EXEMPLO'))
  assert.ok(mensagens(f).includes(AVISOS.somaQuotas))
  assert.ok(mensagens(f).includes(AVISOS.participacoes))
})

test('capital sem integralização definida deixa campos vazios e avisa', () => {
  const c = contrato1()
  c.capital.integralizado = null
  const f = montarFicha({ contrato: c, cartao: cartao() })
  assert.equal(f.quadro.linhas[0].integralizadas, '')
  assert.ok(mensagens(f).includes(AVISOS.integralizacao))
})

test('CNPJ do contrato diferente do cartão', () => {
  const c = contrato1()
  c.cnpj = '54628567000136'
  const f = montarFicha({ contrato: c, cartao: cartao() })
  assert.ok(mensagens(f).includes(AVISOS.cnpjDiferente))
})

test('confiança do OCR vai para o campo', () => {
  const palavrasOcr = [{ palavra: 'FULANA', confianca: 95 }, { palavra: 'EXEMPLO', confianca: 60 }]
  const f = montarFicha({ contrato: contrato1(), cartao: null, palavrasOcr })
  assert.equal(f.confianca['socios.0.nome'], 60)
  assert.deepEqual(montarFicha({ contrato: contrato1(), cartao: null }).confianca, {})
})

test('sem nada, ficha vazia sem lançar', () => {
  const f = montarFicha({ contrato: null, cartao: null })
  assert.deepEqual(f.socios, [])
  assert.equal(f.responsavelLegal.socio, null)
  assert.deepEqual(f.quadro.linhas, [])
})
