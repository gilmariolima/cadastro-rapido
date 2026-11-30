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

// Cartão vindo da Receita (BrasilAPI) depois da leitura: refaz a ficha com o mesmo contrato.
function remontarComCartao(ficha, cartao) {
  const fontes = ficha.fontes || { contrato: null, palavras: null }
  const nova = montarFicha({ contrato: fontes.contrato, cartao, palavrasOcr: fontes.palavras })
  nova.fontes = { ...fontes, cartao }
  if (ficha.arquivo) nova.arquivo = ficha.arquivo
  return nova
}

module.exports = { lerArquivos, remontarComCartao }
