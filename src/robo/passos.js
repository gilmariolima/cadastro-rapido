// Ficha + roteiro → lista de comandos de teclado. Puro: não digita nada.
const { soDigitos, numeroParaDominio } = require('../leitura/util')

const TELAS = ['socio', 'empresa', 'responsavel', 'quadro']

function pegar(obj, caminho) {
  return String(caminho).split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj)
}

function formatar(valor, formato) {
  if (valor === null || valor === undefined || valor === '') return ''
  switch (formato) {
    case 'data': return soDigitos(valor)
    case 'digitos': return soDigitos(valor)
    case 'valor': return Number.isFinite(Number(valor)) ? numeroParaDominio(valor) : ''
    case 'inteiro': return Number.isFinite(Number(valor)) ? String(Math.round(Number(valor))) : ''
    // Listas do Domínio escolhem pela primeira letra de cada tecla: digitar a palavra inteira pula de opção.
    case 'sexo': return valor === 'F' || valor === 'M' ? valor : ''
    case 'inicial': return String(valor).trim().charAt(0).toUpperCase()
    // Lista do Domínio: Solteiro, Casado, Viúvo, Divorciado, Concubinato, Separado Judicialmente, União Estável.
    // A 2ª tecla S passa de Solteiro para Separado.
    case 'estadoCivil': return /^separad/i.test(String(valor).trim()) ? 'SS' : String(valor).trim().charAt(0).toUpperCase()
    default: return String(valor)
  }
}

function montarComandos(roteiro, dados, { calibrar = false } = {}) {
  const comandos = []
  const campos = []
  const aMao = []
  const pausa = roteiro.pausa ?? 150
  let contador = 0
  let campoAtual = ''

  const empurrar = (...cmds) => {
    for (const c of cmds) { comandos.push(c); campos.push(campoAtual) }
  }
  const digitar = (texto) => empurrar({ texto }, { pausa })

  const rodar = (passos, contexto) => {
    for (const p of passos) {
      if ('campo' in p) {
        contador++
        campoAtual = p.campo
        if (calibrar) { digitar(String(contador)); continue }
        let valor
        if (contexto && p.campo === 'socio.cpf') valor = pegar(dados, `socios.${contexto.socio}.cpf`)
        else if (contexto) valor = pegar(contexto, p.campo) ?? pegar(dados, p.campo)
        else valor = pegar(dados, p.campo)
        const texto = formatar(valor, p.formato)
        if (texto) digitar(texto)
        else if (valor !== null && valor !== undefined && valor !== '' && !aMao.includes(p.campo)) aMao.push(p.campo) // valor que não deu para formatar
      } else if ('fixo' in p) {
        digitar(String(p.fixo))
      } else if ('tecla' in p) {
        empurrar({ tecla: p.tecla })
      } else if ('atalho' in p) {
        empurrar({ atalho: p.atalho }, { pausa })
      } else if ('esperar' in p) {
        empurrar({ pausa: Number(p.esperar) || 0 })
      } else if ('pular' in p) {
        if (!aMao.includes(p.pular)) aMao.push(p.pular)
      } else if ('repetir' in p) {
        for (const linha of pegar(dados, p.repetir) || []) rodar(p.passos, linha)
      }
    }
  }

  rodar(roteiro.passos || [], null)
  return { comandos, campos, aMao }
}

// O pedaço da ficha que cada tela usa.
function dadosDaTela(ficha, tela, indiceSocio = 0) {
  switch (tela) {
    case 'socio': return ficha.socios[indiceSocio] || {}
    case 'empresa': return { empresa: ficha.empresa }
    case 'responsavel': return { socio: ficha.socios[ficha.responsavelLegal.socio] || {}, responsavel: ficha.responsavelLegal }
    case 'quadro': return { quadro: ficha.quadro, socios: ficha.socios }
    default: throw new Error(`Tela desconhecida: ${tela}`)
  }
}

module.exports = { montarComandos, dadosDaTela, TELAS, formatar }
