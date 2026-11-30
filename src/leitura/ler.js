// Vários arquivos → ficha. Separa o cartão CNPJ do contrato pelo texto.
const path = require('node:path')
const { extrairTexto } = require('./texto')
const { lerContrato } = require('./contrato')
const { lerCartao, ehCartao } = require('./cartao')
const { montarFicha } = require('./ficha')

async function lerArquivos(caminhos, { tessdata }) {
  const erros = []
  const contratoTextos = []
  let palavras = null
  let cartao = null
  for (const c of caminhos) {
    try {
      const r = await extrairTexto(c, { tessdata })
      if (ehCartao(r.texto)) {
        cartao = lerCartao(r.texto)
        continue
      }
      contratoTextos.push(r.texto)
      if (r.palavras) palavras = (palavras || []).concat(r.palavras)
    } catch (e) {
      erros.push(`Não abriu ${path.basename(c)}: ${e.message}`)
    }
  }
  const contrato = contratoTextos.length ? lerContrato(contratoTextos.join('\n')) : null
  const ficha = montarFicha({ contrato, cartao, palavrasOcr: palavras })
  ficha.fontes = { contrato, cartao, palavras }
  return { ficha, erros }
}

// Cartão vindo da Receita (BrasilAPI) depois da leitura: junta só o que vem do cartão,
// sem mexer no que o usuário já corrigiu (sócios, quadro, responsável, apelido).
function remontarComCartao(ficha, cartao) {
  const fontes = ficha.fontes || { contrato: null, palavras: null }
  const referencia = montarFicha({ contrato: fontes.contrato, cartao, palavrasOcr: fontes.palavras })
  if (!ficha.empresa) {
    referencia.fontes = { ...fontes, cartao }
    return referencia
  }
  const nova = structuredClone(ficha)
  const e = nova.empresa
  const r = referencia.empresa
  e.cnaes = r.cnaes
  e.naturezaJuridica = r.naturezaJuridica
  for (const campo of ['cnpj', 'razaoSocial', 'nomeFantasia', 'inicioAtividades', 'apelido']) if (!e[campo]) e[campo] = r[campo]
  if (!e.endereco || !e.endereco.logradouro) e.endereco = r.endereco
  nova.avisos = referencia.avisos
  nova.fontes = { ...fontes, cartao }
  return nova
}

module.exports = { lerArquivos, remontarComCartao }
