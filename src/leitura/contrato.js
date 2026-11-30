// Leitura do contrato social no padrão da Junta Comercial.
const { normalizar, soDigitos, dataExtensoParaBr } = require('./util')

const ESTADO_CIVIL = { casad: 'Casado', solteir: 'Solteiro', divorciad: 'Divorciado', viúv: 'Viúvo', viuv: 'Viúvo', separad: 'Separado' }
const PROFISSOES = {
  empresaria: 'Empresária', empresario: 'Empresário', comerciaria: 'Comerciária', comerciario: 'Comerciário',
  comerciante: 'Comerciante', contadora: 'Contadora', contador: 'Contador', administradora: 'Administradora',
  administrador: 'Administrador', autonoma: 'Autônoma', autonomo: 'Autônomo', medica: 'Médica', medico: 'Médico',
}
const LOGRADOURO = '(?:Rua|R\\.|Avenida|Av\\.?|Travessa|Tv\\.|Rodovia|Alameda|Praça|Estrada|Vila|Largo|Quadra)'

// Texto a partir da consolidação, quando houver (é o texto que vale hoje).
function trechoVigente(texto) {
  const i = texto.toUpperCase().lastIndexOf('CONSOLIDAÇÃO')
  return i >= 0 ? texto.slice(i) : texto
}

// Desfaz só a hifenização, preservando as quebras de linha (o nome não atravessa linhas).
function semHifenizacao(texto) {
  return String(texto ?? '').replace(/\r/g, '').replace(/(\p{L})-\n\s*(\p{Ll})/gu, '$1$2')
}

function capitalizar(s) {
  const t = String(s ?? '').trim()
  return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : ''
}

function semAcento(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

// "Rua das Flores n.º 100, apto 2, bairro Centro, CEP 60.000-100[, em Caucaia-CE]"
function lerEndereco(trecho) {
  const re = new RegExp(`(${LOGRADOURO}[^,]*?)\\s*,?\\s*n\\.º\\s*([^,\\s]+)\\s*,\\s*(?:(.*?)\\s*,\\s*)?bairro\\s+([^,]+?)\\s*,\\s*CEP\\s*([\\d.\\-]+)(?:\\s*,?\\s*(?:em|na cidade de)\\s+([^,.]+?)\\s*[-/]\\s*([A-Z]{2})\\b)?`, 'iu')
  const m = trecho.match(re)
  if (!m) return { logradouro: '', numero: '', complemento: '', bairro: '', municipio: '', uf: '', cep: '' }
  return {
    logradouro: m[1].trim(),
    numero: m[2].trim(),
    complemento: (m[3] || '').trim(),
    bairro: m[4].trim(),
    municipio: (m[6] || '').trim(),
    uf: (m[7] || '').toUpperCase(),
    cep: soDigitos(m[5]),
  }
}

function lerQualificacao(nome, bloco) {
  const b = normalizar(bloco)
  const feminino = /\b(brasileira|nascida|portadora|inscrita|domiciliada)\b/i.test(b)

  const civil = b.match(/\b(casad|solteir|divorciad|viúv|viuv|separad)[ao]\b/i)
  const regime = b.match(/regime d[ea] ([^,]*?bens)/i)
  const natural = b.match(/natural d[eao]\s+([^,]+?)\s*[-/]\s*([A-Z]{2})\b/)
  const nasc = b.match(/nascid[ao] em\s+(\d{2}\/\d{2}\/\d{4})/i)
  const nascExtenso = nasc ? null : b.match(/nascid[ao] em\s+([^,]+?\d{4})/i)
  const prof = b.match(/nascid[ao] em\s+[^,]+,\s*([^,]+?)\s*,/i)
  const rg = b.match(/identidade\s*(?:n\.º)?\s*([\dA-Z.\-]+)\s+([A-Z]{2,8})\s*[/-]\s*([A-Z]{2})\b/i)
  const cpf = b.match(/CPF(?:\/MF)?\s*(?:sob o\s*)?(?:n\.º)?\s*([\d.\-]{11,14})/i)
  const residencia = b.match(/residente[^]*$/i)
  const endereco = lerEndereco(residencia ? residencia[0] : '')
  if (residencia && /nesta capital/i.test(residencia[0].slice(0, 80))) endereco.municipio = ''

  const profissao = prof ? prof[1].trim() : ''
  return {
    cpf: cpf ? soDigitos(cpf[1]) : '',
    nome,
    sexo: feminino ? 'F' : 'M',
    nascimento: nasc ? nasc[1] : (nascExtenso ? dataExtensoParaBr(nascExtenso[1]) : ''),
    estadoCivil: civil ? ESTADO_CIVIL[civil[1].toLowerCase()] : '',
    regimeBens: regime ? capitalizar(regime[1]) : '',
    nacionalidade: /brasileira/i.test(b) ? 'Brasileira' : (/brasileiro/i.test(b) ? 'Brasileiro' : ''),
    naturalidade: natural ? { cidade: natural[1].trim(), uf: natural[2] } : { cidade: '', uf: '' },
    profissao: PROFISSOES[semAcento(profissao.toLowerCase())] || capitalizar(profissao),
    rg: rg ? { numero: rg[1].replace(/[.\-]/g, ''), orgao: rg[2].toUpperCase(), uf: rg[3].toUpperCase(), emissao: '' } : { numero: '', orgao: '', uf: '', emissao: '' },
    endereco,
    pai: '', mae: '', fone: '', email: '',
    administrador: false,
  }
}

// Cada "NOME EM MAIÚSCULAS, brasileira…" até o CEP da residência vira um sócio.
function lerSocios(texto) {
  const t = semHifenizacao(trechoVigente(String(texto ?? '')))
  const nomeRe = /([A-ZÀ-Ý][A-ZÀ-Ý'’]*(?:[ \t]+[A-ZÀ-Ý][A-ZÀ-Ý'’]*)+)\s*,\s*(?:brasileir|estrangeir|portugu|naturalizad)/g
  const socios = []
  const vistos = new Set()
  for (const m of t.matchAll(nomeRe)) {
    const inicio = m.index + m[0].indexOf(m[1])
    const resto = t.slice(inicio, inicio + 1500)
    // O bloco termina no CEP que vem depois de "residente".
    const r = normalizar(resto)
    const fim = r.search(/residente[^]*?CEP\s*[\d.\-]{8,10}(?:\s*,?\s*(?:em|na cidade de)\s+[^,.]+?\s*[-/]\s*[A-Z]{2}\b)?/i)
    let bloco = r
    if (fim >= 0) {
      const mm = r.slice(fim).match(/residente[^]*?CEP\s*[\d.\-]{8,10}(?:\s*,?\s*(?:em|na cidade de)\s+[^,.]+?\s*[-/]\s*[A-Z]{2}\b)?/i)
      bloco = r.slice(0, fim + mm[0].length)
    }
    const socio = lerQualificacao(m[1].replace(/\s+/g, ' ').trim(), bloco)
    const chave = socio.cpf || socio.nome
    if (vistos.has(chave)) continue
    vistos.add(chave)
    socios.push(socio)
  }
  return socios
}

module.exports = { lerSocios, trechoVigente, lerEndereco, capitalizar, semHifenizacao }
