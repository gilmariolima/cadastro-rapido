const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { lerArquivos, remontarComCartao } = require('../src/leitura/ler')
const { lerCartao } = require('../src/leitura/cartao')

const fx = (n) => path.join(__dirname, 'fixtures', n)
const tessdata = path.join(__dirname, '..', 'tessdata')

test('separa cartão de contrato e monta a ficha com as fontes', async () => {
  const { ficha, erros } = await lerArquivos([fx('cartao.txt'), fx('contrato.pdf')], { tessdata })
  assert.deepEqual(erros, [])
  assert.equal(ficha.empresa.cnaes.principal, '5611-2/01')
  assert.equal(ficha.socios[0].cpf, '52998224725')
  assert.ok(ficha.fontes.contrato && ficha.fontes.cartao)
})

test('arquivo que não abre vira erro e os outros continuam', async () => {
  const { ficha, erros } = await lerArquivos([fx('nao-existe.pdf'), fx('contrato.docx')], { tessdata })
  assert.equal(erros.length, 1)
  assert.match(erros[0], /nao-existe\.pdf/)
  assert.equal(ficha.socios[0].cpf, '52998224725')
})

test('remontar com o cartão da Receita mantém o contrato e o arquivo', async () => {
  const { ficha } = await lerArquivos([fx('contrato.docx')], { tessdata })
  ficha.arquivo = 'sem-cnpj-1.json'
  const cartao = lerCartao(require('node:fs').readFileSync(fx('cartao.txt'), 'utf8'))
  const nova = remontarComCartao(ficha, cartao)
  assert.equal(nova.empresa.naturezaJuridica.codigo, '206-2')
  assert.equal(nova.socios[0].cpf, '52998224725')
  assert.equal(nova.arquivo, 'sem-cnpj-1.json')
})
