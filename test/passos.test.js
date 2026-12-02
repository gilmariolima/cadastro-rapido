const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { montarComandos, dadosDaTela, TELAS } = require('../src/robo/passos')
const { lerContrato } = require('../src/leitura/contrato')
const { lerCartao } = require('../src/leitura/cartao')
const { montarFicha } = require('../src/leitura/ficha')

const roteiroTeste = {
  tela: 'teste', janela: 'Sócio', pausa: 150,
  passos: [{ campo: 'nascimento', formato: 'data' }, { tecla: 'Tab' }, { pular: 'Município (F2)' }, { campo: 'nome' }],
}

test('monta texto, pausa, tecla e lista o que fica à mão', () => {
  const r = montarComandos(roteiroTeste, { nascimento: '26/08/1967', nome: "CICLANA D'ÁVILA CONCEIÇÃO" })
  assert.deepEqual(r.comandos, [
    { texto: '26081967' }, { pausa: 150 }, { tecla: 'Tab' },
    { texto: "CICLANA D'ÁVILA CONCEIÇÃO" }, { pausa: 150 },
  ])
  assert.deepEqual(r.aMao, ['Município (F2)'])
})

test('cada comando sabe de qual campo veio', () => {
  const r = montarComandos(roteiroTeste, { nascimento: '26/08/1967', nome: 'X' })
  assert.equal(r.campos.length, r.comandos.length)
  assert.equal(r.campos[0], 'nascimento')
  assert.equal(r.campos[3], 'nome')
})

test('modo calibrar digita números em sequência', () => {
  const r = montarComandos(roteiroTeste, { nascimento: '26/08/1967', nome: 'X' }, { calibrar: true })
  assert.deepEqual(r.comandos.filter((c) => 'texto' in c).map((c) => c.texto), ['1', '2'])
})

test('valor vazio não digita nada mas mantém o Tab', () => {
  const r = montarComandos(roteiroTeste, { nascimento: '', nome: 'X' })
  assert.deepEqual(r.comandos[0], { tecla: 'Tab' })
})

test('formatos: valor, inteiro, dígitos, sexo e fixo', () => {
  const roteiro = { tela: 't', janela: 'x', pausa: 50, passos: [
    { campo: 'v', formato: 'valor' }, { campo: 'q', formato: 'inteiro' },
    { campo: 'cpf', formato: 'digitos' }, { campo: 'sexo', formato: 'sexo' }, { fixo: '0,00' }, { atalho: 'Alt+I' },
  ] }
  const r = montarComandos(roteiro, { v: 10000, q: 10000, cpf: '529.982.247-25', sexo: 'F' })
  assert.deepEqual(r.comandos.filter((c) => 'texto' in c).map((c) => c.texto), ['10000,00', '10000', '52998224725', 'F', '0,00'])
  // depois do atalho vem uma pausa, para o Domínio abrir a linha nova
  assert.deepEqual(r.comandos.slice(-2), [{ atalho: 'Alt+I' }, { pausa: 50 }])
})

test('número inválido não vira "NaN": fica vazio e vai para preencher à mão', () => {
  const roteiro = { tela: 't', janela: 'x', pausa: 10, passos: [{ campo: 'v', formato: 'valor' }, { tecla: 'Tab' }, { campo: 'q', formato: 'inteiro' }] }
  const r = montarComandos(roteiro, { v: '50,5%', q: 'abc' })
  assert.ok(!r.comandos.some((c) => c.texto && /NaN/.test(c.texto)))
  assert.deepEqual(r.comandos, [{ tecla: 'Tab' }])
  assert.deepEqual(r.aMao, ['v', 'q'])
})

test('repetir percorre as linhas e resolve o CPF do sócio', () => {
  const roteiro = { tela: 'q', janela: 'Empresas', pausa: 10, passos: [
    { repetir: 'quadro.linhas', passos: [
      { campo: 'socio.cpf', formato: 'digitos' }, { tecla: 'Tab' },
      { campo: 'participacao', formato: 'valor' }, { tecla: 'Tab' },
      { campo: 'quadro.valorQuota', formato: 'valor' }, { tecla: 'Down' },
    ] },
  ] }
  const dados = {
    quadro: { valorQuota: 1, linhas: [{ socio: 0, participacao: 60 }, { socio: 1, participacao: 40 }] },
    socios: [{ cpf: '11144477735' }, { cpf: '52998224725' }],
  }
  const textos = montarComandos(roteiro, dados).comandos.filter((c) => 'texto' in c).map((c) => c.texto)
  assert.deepEqual(textos, ['11144477735', '60,00', '1,00', '52998224725', '40,00', '1,00'])
})

test('os 4 roteiros padrão rodam com a ficha de exemplo', () => {
  const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8')
  const ficha = montarFicha({ contrato: lerContrato(fx('contrato-1-socia.txt')), cartao: lerCartao(fx('cartao.txt')) })
  for (const tela of TELAS) {
    const roteiro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'roteiros', `${tela}.json`), 'utf8'))
    assert.equal(roteiro.tela, tela)
    const r = montarComandos(roteiro, dadosDaTela(ficha, tela, 0))
    assert.ok(r.comandos.some((c) => 'texto' in c), `${tela} sem nada para digitar`)
  }
  const socio = montarComandos(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'roteiros', 'socio.json'), 'utf8')), dadosDaTela(ficha, 'socio', 0))
  const textos = socio.comandos.filter((c) => 'texto' in c).map((c) => c.texto)
  assert.ok(textos.includes('52998224725'))
  assert.ok(textos.includes('26081967'))
  assert.ok(textos.includes('F'))
})

test('listas do Domínio escolhem pela primeira letra: formato inicial', () => {
  const r = montarComandos({ passos: [{ campo: 'estadoCivil', formato: 'inicial' }] }, { estadoCivil: 'casado' })
  assert.deepEqual(r.comandos.filter((c) => 'texto' in c).map((c) => c.texto), ['C'])
})

test('roteiro do sócio: o País não é parada do Tab (o Domínio pula da UF para o CEP)', () => {
  const roteiro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'roteiros', 'socio.json'), 'utf8'))
  const i = roteiro.passos.findIndex((p) => p.campo === 'endereco.uf')
  assert.deepEqual(roteiro.passos.slice(i, i + 3), [{ campo: 'endereco.uf' }, { tecla: 'Tab' }, { campo: 'endereco.cep', formato: 'digitos' }])
  assert.equal(roteiro.passos.find((p) => p.campo === "estadoCivil").formato, "estadoCivil")
})

test('estado civil na ordem da lista do Domínio (Solteiro, Casado, Viúvo, Divorciado, Concubinato, Separado, União)', () => {
  const tecla = (v) => montarComandos({ passos: [{ campo: 'e', formato: 'estadoCivil' }] }, { e: v }).comandos.filter((c) => 'texto' in c).map((c) => c.texto).join('|')
  assert.equal(tecla('Solteiro'), 'S')
  assert.equal(tecla('Casado'), 'C')
  assert.equal(tecla('Viúvo'), 'V')
  assert.equal(tecla('Divorciado'), 'D')
  assert.equal(tecla('Separado'), 'SS')
  assert.equal(tecla('União estável'), 'U')
})

test('passo esperar vira uma pausa (o Domínio puxa o nome do sócio depois do Enter)', () => {
  const r = montarComandos({ pausa: 10, passos: [{ tecla: 'Enter' }, { esperar: 800 }, { tecla: 'Tab' }] }, {})
  assert.deepEqual(r.comandos, [{ tecla: 'Enter' }, { pausa: 800 }, { tecla: 'Tab' }])
})

test('roteiro do quadro segue o passo a passo do escritório', () => {
  const roteiro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'roteiros', 'quadro.json'), 'utf8'))
  const dados = { quadro: { data: '11/10/2023', capitalTotal: 5000, valorQuota: 1, linhas: [{ socio: 0, quotas: 5000, integralizadas: 5000, aIntegralizar: 0, participacao: 100 }] }, socios: [{ cpf: '11144477735' }] }
  const seq = montarComandos(roteiro, dados).comandos.filter((c) => !('pausa' in c)).map((c) => c.texto ?? c.tecla ?? c.atalho)
  assert.deepEqual(seq, ['11102023', 'Tab', '5000,00', 'Alt+I', '11144477735', 'Enter', '100,00', 'Tab', '5000', 'Tab', 'Tab', '1,00'])
})
