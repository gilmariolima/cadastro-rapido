// Variações reais de redação e de OCR que a leitura precisa aguentar (dados fictícios).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { lerContrato, lerEndereco } = require('../src/leitura/contrato')
const { montarFicha, AVISOS } = require('../src/leitura/ficha')

const BELTRANO = 'BELTRANO EXEMPLO, brasileiro, solteiro, maior, natural de Caucaia-CE, nascido em 10/01/1980, comerciante, portador da cédula de identidade n.º 7654321 SSP/CE, inscrito no CPF sob o n.º 111.444.777-35, residente e domiciliado na Rua A n.º 1, bairro Centro, CEP 61.600-000, em Caucaia-CE;'
const SANDRA = 'SANDRA EXEMPLO, brasileira, casada, maior, natural de Sobral-CE, nascida em 01/03/1975, empresaria, portadora da cédula de identidade n.º 99887766 SSP/CE, inscrita no CPF sob o n.º 529.982.247-25, residente e domiciliada na Rua B n.º 2, bairro Meireles, CEP 60.160-000, em Fortaleza-CE;'
const CAPITAL = 'Terceira: O capital social é de R$ 10.000,00, dividido em 10.000 quotas de R$ 1,00 cada uma, totalmente subscritas e integralizadas, assim distribuídas:\nBELTRANO EXEMPLO R$ 6.000,00 6.000\nSANDRA EXEMPLO R$ 4.000,00 4.000\nTotal R$ 10.000,00 10.000\n'
const contrato = (adm, extra = '') => `CONTRATO SOCIAL\nEXEMPLO LTDA\n\n${SANDRA}\n\n${BELTRANO}\n\nPrimeira: A sociedade terá sede na Rua do Comércio n.º 300, bairro Centro, CEP 60.030-000, em Fortaleza-CE.\n${CAPITAL}\n${adm}\n${extra}\nFortaleza - CE, 20 de janeiro de 2025`

test('"pela Sócia Administradora" com S maiúsculo não escolhe pela inicial', () => {
  const c = lerContrato(contrato('Quarta: A administração da sociedade será exercida pela Sócia Administradora BELTRANA INEXISTENTE.'))
  assert.equal(c.administradorCpf, '')
  const c2 = lerContrato(contrato('Quarta: A administração da sociedade será exercida pelo Sócio BELTRANO EXEMPLO.'))
  assert.equal(c2.administradorCpf, '11144477735')
})

test('outras redações de administração, inclusive sem acento', () => {
  for (const frase of [
    'Quarta: A administração da sociedade caberá ao sócio BELTRANO EXEMPLO.',
    'Quarta: A sociedade será administrada pelo sócio BELTRANO EXEMPLO, isoladamente.',
    'Quarta: A administracao da sociedade sera exercida isoladamente pelo socio BELTRANO EXEMPLO.',
  ]) assert.equal(lerContrato(contrato(frase)).administradorCpf, '11144477735', frase)
})

test('sem administrador reconhecido com 2 sócios gera aviso', () => {
  const f = montarFicha({ contrato: lerContrato(contrato('Quarta: Os sócios decidirão em reunião.')), cartao: null })
  assert.equal(f.responsavelLegal.socio, null)
  assert.ok(f.avisos.some((a) => a.mensagem === AVISOS.semAdministrador))
})

test('nome quebrado em duas linhas continua inteiro', () => {
  const t = contrato('Quarta: A administração será exercida pelo sócio BELTRANO EXEMPLO.')
    .replace('SANDRA EXEMPLO, brasileira', "CICLANA D'ÁVILA\nCONCEIÇÃO DA SILVA, brasileira")
    .replace('BELTRANO EXEMPLO, brasileiro', 'BELTRANO\nEXEMPLO, brasileiro')
  const nomes = lerContrato(t).socios.map((s) => s.nome)
  assert.deepEqual(nomes, ["CICLANA D'ÁVILA CONCEIÇÃO DA SILVA", 'BELTRANO EXEMPLO'])
})

test('a palavra consolidação no fim não esconde o contrato', () => {
  const t = contrato('Quarta: A administração será exercida pelo sócio BELTRANO EXEMPLO.',
    'E por estarem assim justos, assinam a presente alteração e consolidação contratual.')
  assert.equal(lerContrato(t).socios.length, 2)
})

test('CONSOLIDACAO sem acento (OCR) ainda separa o texto vigente', () => {
  const antigo = 'FULANO ANTIGO, brasileiro, solteiro, nascido em 01/01/1970, comerciante, portador da cédula de identidade n.º 1 SSP/CE, inscrito no CPF sob o n.º 390.533.447-05, residente e domiciliado na Rua X n.º 9, bairro Y, CEP 60.000-000, em Fortaleza-CE, retira-se da sociedade.'
  const t = `PRIMEIRA ALTERAÇÃO\n${antigo}\n\nCONSOLIDACAO DO CONTRATO SOCIAL\n${contrato('Quarta: A administração será exercida pelo sócio BELTRANO EXEMPLO.')}`
  assert.deepEqual(lerContrato(t).socios.map((s) => s.nome), ['SANDRA EXEMPLO', 'BELTRANO EXEMPLO'])
})

test('sede sem a palavra bairro não engole o resto do texto', () => {
  const t = contrato('Quarta: A administração será exercida pelo sócio BELTRANO EXEMPLO.', 'Sexta: A filial fica na Rua Z n.º 5, bairro Outro, CEP 60.999-000, em Fortaleza-CE.')
    .replace('terá sede na Rua do Comércio n.º 300, bairro Centro, CEP 60.030-000', 'terá sede na Rua do Comércio, n.º 300, Centro, CEP 60.030-000')
  const sede = lerContrato(t).sede
  assert.equal(sede.logradouro, 'Rua do Comércio')
  assert.equal(sede.numero, '300')
  assert.equal(sede.bairro, 'Centro')
  assert.equal(sede.complemento, '')
  assert.equal(sede.cep, '60030000')
})

test('variações do CPF', () => {
  for (const forma of ['inscrito no CPF/ME sob o n.º 111.444.777-35', 'CPF: 111.444.777-35', 'inscrito no CPF sob n.º 111.444.777-35', 'CPF n. 111.444.777-35', 'CPF/MF n.º 111 444 777-35']) {
    const t = contrato('Quarta: A administração será exercida pelo sócio BELTRANO EXEMPLO.').replace('inscrito no CPF sob o n.º 111.444.777-35', forma)
    const c = lerContrato(t)
    assert.equal(c.socios[1].cpf, '11144477735', forma)
    assert.equal(c.capital.quotas['11144477735'], 6000, forma)
  }
})

test('tabela de quotas em outras ordens e quotas por extenso', () => {
  const base = contrato('Quarta: A administração será exercida pelo sócio BELTRANO EXEMPLO.')
  const quotasPrimeiro = base.replace('BELTRANO EXEMPLO R$ 6.000,00 6.000', 'BELTRANO EXEMPLO 6.000 R$ 6.000,00').replace('SANDRA EXEMPLO R$ 4.000,00 4.000', 'SANDRA EXEMPLO 4.000 R$ 4.000,00')
  assert.deepEqual(lerContrato(quotasPrimeiro).capital.quotas, { '52998224725': 4000, '11144477735': 6000 })
  const subscreve = base.replace(/BELTRANO EXEMPLO R\$[^\n]*\n/, '').replace(/SANDRA EXEMPLO R\$[^\n]*\n/, '')
    .replace('assim distribuídas:', 'assim distribuídas: o sócio BELTRANO EXEMPLO subscreve 6.000 quotas e a sócia SANDRA EXEMPLO subscreve 4.000 quotas.')
  assert.deepEqual(lerContrato(subscreve).capital.quotas, { '52998224725': 4000, '11144477735': 6000 })
})

test('bairro depois do CEP: o apartamento vai para o complemento', () => {
  const e = lerEndereco('residente e domiciliado na Rua Exemplo n.º 151, Apto 101, CEP 60.813-530, bairro Vila Teste, em Fortaleza-CE;')
  assert.equal(e.logradouro, 'Rua Exemplo')
  assert.equal(e.numero, '151')
  assert.equal(e.complemento, 'Apto 101')
  assert.equal(e.bairro, 'Vila Teste')
  assert.equal(e.cep, '60813530')
  assert.equal(e.municipio, 'Fortaleza')
  assert.equal(e.uf, 'CE')
})

// Contrato unipessoal no formato do escritório (tabela % / quotas / valor) e cartão do layout novo.
const fs = require('node:fs')
const pathFx = require('node:path')
const lerFx = (n) => fs.readFileSync(pathFx.join(__dirname, 'fixtures', n), 'utf8')

test('unipessoal: profissão depois da naturalidade e bairro depois do CEP no sócio', () => {
  const [s] = lerContrato(lerFx('contrato-unipessoal.txt')).socios
  assert.equal(s.cpf, '11144477735')
  assert.equal(s.profissao, 'Empresário')
  assert.equal(s.endereco.complemento, 'Apto 101')
  assert.equal(s.endereco.bairro, 'Vila Teste')
  assert.equal(s.endereco.municipio, 'Fortaleza')
})

test('unipessoal: capital "representado por ... quotas no valor de" e tabela % quotas valor', () => {
  const c = lerContrato(lerFx('contrato-unipessoal.txt'))
  assert.equal(c.capital.total, 50000)
  assert.equal(c.capital.totalQuotas, 50000)
  assert.equal(c.capital.valorQuota, 1)
  assert.equal(c.capital.integralizado, true)
  assert.equal(c.capital.quotas['11144477735'], 50000)
})

test('unipessoal + cartão novo: ficha sem avisos de quadro e com início das atividades', () => {
  const { lerCartao } = require('../src/leitura/cartao')
  const ficha = montarFicha({ contrato: lerContrato(lerFx('contrato-unipessoal.txt')), cartao: lerCartao(lerFx('cartao-novo.txt')) })
  assert.equal(ficha.empresa.razaoSocial, 'EXEMPLO PRODUCAO DE TESTES LTDA')
  assert.equal(ficha.empresa.inicioAtividades, '11/02/2026')
  assert.deepEqual(ficha.quadro.linhas[0], { socio: 0, quotas: 50000, integralizadas: 50000, aIntegralizar: 0, participacao: 100 })
  assert.deepEqual(ficha.avisos, [])
})

test('sede "tem sua sede na": endereço da empresa vem do contrato', () => {
  const c = lerContrato(lerFx('contrato-unipessoal.txt'))
  assert.equal(c.sede.logradouro, 'Rua Modelo')
  assert.equal(c.sede.bairro, 'Centro')
  assert.equal(c.sede.cep, '60000002')
})

test('"já totalmente subscrito e integralizado" conta como integralizado', () => {
  const capital = 'Terceira - O capital social é de R$ 5.000,00 (cinco mil reais) dividido em 5.000 (cinco mil) quotas de R$ 1,00 (um real) cada uma, já totalmente subscrito e integralizado neste ato em moeda corrente do país pelo sócio da seguinte forma:\nSócio No. de Cotas Valor\nBELTRANO EXEMPLO 5.000 5.000,00\nTotal 5.000 5.000,00\n'
  const c = lerContrato(`CONTRATO SOCIAL\nEXEMPLO LTDA\n\n${BELTRANO}\n\n${capital}\nFortaleza - CE, 20 de janeiro de 2025`)
  assert.equal(c.capital.total, 5000)
  assert.equal(c.capital.integralizado, true)
  assert.equal(c.capital.quotas['11144477735'], 5000)
})
