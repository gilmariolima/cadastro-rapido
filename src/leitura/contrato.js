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

const NOME_MAIUSCULO = "[A-ZÀ-Ý][A-ZÀ-Ý'’]*(?:\\s+[A-ZÀ-Ý][A-ZÀ-Ý'’]*)*"
const DATA = '(\\d{2}\\/\\d{2}\\/\\d{4}|\\d{1,2}\\s*º?\\s+de\\s+\\p{L}+\\s+de\\s+\\d{4})'

function paraData(s) {
  return /\//.test(s) ? s : dataExtensoParaBr(s)
}

function escaparRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Linha só com o nome no cabeçalho; senão, a frase "denominação social … é" / "nome empresarial".
function lerRazaoSocial(trecho, n) {
  const linha = trecho.split('\n').map((l) => l.trim())
    .find((l) => /^[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9 .&'’\-/]*\b(LTDA|S\.?\/?A|EIRELI|EPP|ME)\.?$/.test(l))
  if (linha) return linha.replace(/\.$/, '')
  const frase = n.match(/(?:denominação social(?: da (?:empresa|sociedade))? é|nome empresarial)\s+([A-ZÀ-Ý0-9][A-ZÀ-Ý0-9 .&'’\-/]*?\b(?:LTDA|S\.?\/?A|EIRELI|EPP|ME))(?![A-Za-zÀ-ÿ])/u)
  return frase ? frase[1] : ''
}

function lerSede(n) {
  const estabelecida = n.match(/sede social estabelecida\s+(?:na|no|à|em)\s+(.*)/i)
  if (estabelecida) return lerEndereco(estabelecida[1])
  const sede = n.match(/(?:com sede|terá sede|tem sede|sede da sociedade será)\s+(?:à|na|no|em)?\s*(.*)/i)
  return lerEndereco(sede ? sede[1] : '')
}

function lerCapital(n, socios) {
  const capital = { total: null, valorQuota: null, totalQuotas: null, quotas: {}, integralizado: null }
  const m = n.match(/capital social (?:é|será) de R\$\s*([\d.,]+)[^]*?dividido em\s*([\d.]+)[^]*?(?:quotas|cotas)\s+de\s+R\$\s*([\d.,]+)/i)
  if (!m) return capital
  capital.total = Number(m[1].replace(/\./g, '').replace(',', '.'))
  capital.totalQuotas = Number(m[2].replace(/\./g, ''))
  capital.valorQuota = Number(m[3].replace(/\./g, '').replace(',', '.'))
  const clausula = n.slice(m.index, m.index + 600)
  if (/totalmente\s+(?:subscritas\s+e\s+)?integralizad/i.test(clausula)) capital.integralizado = true
  for (const s of socios) {
    const linha = n.match(new RegExp(`${escaparRegex(s.nome)}\\s+R\\$\\s*[\\d.,]+\\s+([\\d.]+)`))
    if (linha && s.cpf) capital.quotas[s.cpf] = Number(linha[1].replace(/\./g, ''))
  }
  return capital
}

function lerAdministrador(n, socios) {
  const m = n.match(new RegExp(`administração[^.]*?exercida\\s+(?:pel[ao]s?|por)\\s+(?:sóci[ao]s?\\s+)?(?:administrador[a]?\\s+)?(${NOME_MAIUSCULO})`, 'u'))
  if (!m) return ''
  const socio = socios.find((s) => s.nome === m[1] || m[1].startsWith(s.nome) || s.nome.startsWith(m[1]))
  return socio ? socio.cpf : ''
}

// Lê o contrato inteiro. Campo não achado = '', null ou [] — nunca lança.
function lerContrato(texto) {
  const bruto = String(texto ?? '')
  const vigente = semHifenizacao(trechoVigente(bruto))
  const n = normalizar(vigente)
  const socios = lerSocios(bruto)
  const cnpj = normalizar(bruto).match(/CNPJ[^\d]{0,30}([\d./\-]{14,18})/i)
  const inicio = n.match(new RegExp(`(?:in[ií]cio d[ae]s? (?:suas )?(?:operações|atividades)|iniciar[áa] (?:suas )?(?:operações|atividades))[^.]*?em\\s+${DATA}`, 'iu'))
  const assinaturas = [...n.matchAll(new RegExp(`[\\p{L} ]+?\\s*[-–]\\s*[A-Z]{2}\\s*,\\s*${DATA}`, 'gu'))]
  const administradorCpf = lerAdministrador(n, socios)
  for (const s of socios) s.administrador = !!administradorCpf && s.cpf === administradorCpf
  return {
    razaoSocial: lerRazaoSocial(vigente, n),
    cnpj: cnpj ? soDigitos(cnpj[1]) : '',
    socios,
    sede: lerSede(n),
    cnaes: [...new Set(n.match(/\b\d{4}-\d\/\d{2}\b/g) || [])],
    capital: lerCapital(n, socios),
    administradorCpf,
    inicioAtividades: inicio ? paraData(inicio[1]) : '',
    dataContrato: assinaturas.length ? paraData(assinaturas[assinaturas.length - 1][1]) : '',
  }
}

module.exports = { lerSocios, lerContrato, trechoVigente, lerEndereco, capitalizar, semHifenizacao }
