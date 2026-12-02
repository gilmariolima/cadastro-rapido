// Leitura do contrato social no padrão da Junta Comercial.
const { normalizar, soDigitos, dataExtensoParaBr } = require('./util')

const ESTADO_CIVIL = { casad: 'Casado', solteir: 'Solteiro', divorciad: 'Divorciado', viúv: 'Viúvo', viuv: 'Viúvo', separad: 'Separado' }
const PROFISSOES = {
  empresaria: 'Empresária', empresario: 'Empresário', comerciaria: 'Comerciária', comerciario: 'Comerciário',
  comerciante: 'Comerciante', contadora: 'Contadora', contador: 'Contador', administradora: 'Administradora',
  administrador: 'Administrador', autonoma: 'Autônoma', autonomo: 'Autônomo', medica: 'Médica', medico: 'Médico',
}
const LOGRADOURO = '(?:Rua|R\\.|Avenida|Av\\.?|Travessa|Tv\\.|Rodovia|Alameda|Praça|Estrada|Vila|Largo|Quadra)'

// Tira o acento sem mudar o tamanho do texto (os índices continuam valendo no original).
function semAcentoMesmoTamanho(s) {
  return [...String(s ?? '')].map((c) => (c.length === 1 ? c.normalize('NFD')[0] : c)).join('')
}

// Texto a partir do título da consolidação, quando houver (é o texto que vale hoje).
// Só vale título no começo de linha, com ou sem acento; "consolidação" no meio de uma frase não conta.
function trechoVigente(texto) {
  const plano = semAcentoMesmoTamanho(texto)
  const titulos = [...plano.matchAll(/(?:^|\n)[ \t]*(CONSOLIDACAO)\b/g)]
  if (!titulos.length) return texto
  const ultimo = titulos[titulos.length - 1]
  return texto.slice(ultimo.index + ultimo[0].indexOf('CONSOLIDACAO'))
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
// O trecho entre o número e o CEP é curto (até 120 letras): não pula para outro endereço do texto.
// Sem a palavra "bairro", o bairro é o último pedaço antes do CEP.
// Depois do CEP: "bairro X" (opcional) e "em Cidade-UF" (opcional).
const BAIRRO_DEPOIS_CEP = '(?:\\s*,?\\s*bairro\\s+([^,;]+?)(?=\\s*[,;.]|\\s+(?:em|na cidade de)\\s|$))?'
const CIDADE_DEPOIS_CEP = '(?:\\s*,?\\s*(?:em|na cidade de)\\s+([^,.]+?)\\s*[-/]\\s*([A-Z]{2})\\b)?'
// CEP pode quebrar de linha depois do hífen ("60.125-" / "025").
const FIM_ENDERECO = `CEP\\s*(\\d{2}\\.?\\d{3}\\s*-?\\s*\\d{3})${BAIRRO_DEPOIS_CEP}${CIDADE_DEPOIS_CEP}`

function lerEndereco(trecho) {
  const re = new RegExp(`(${LOGRADOURO}[^,]*?)\\s*,?\\s*n\\.º\\s*([^,\\s]+)\\s*,\\s*([^]{0,120}?)\\s*,?\\s*${FIM_ENDERECO}`, 'iu')
  const m = trecho.match(re)
  if (!m) return { logradouro: '', numero: '', complemento: '', bairro: '', municipio: '', uf: '', cep: '' }
  const partes = m[3].split(',').map((p) => p.trim()).filter(Boolean)
  // Bairro depois do CEP: tudo entre o número e o CEP é complemento.
  if (m[5]) partes.push(`bairro ${m[5].trim()}`)
  let i = partes.findIndex((p) => /^bairro\s/i.test(p))
  if (i < 0) i = partes.length - 1
  return {
    logradouro: m[1].trim(),
    numero: m[2].trim(),
    complemento: partes.slice(0, Math.max(i, 0)).join(', '),
    bairro: i >= 0 ? partes[i].replace(/^bairro\s+/i, '') : '',
    municipio: (m[6] || '').trim(),
    uf: (m[7] || '').toUpperCase(),
    cep: soDigitos(m[4]),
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
  // A profissão vem logo depois do nascimento, ou depois da naturalidade quando ela vem em seguida.
  const prof = b.match(/nascid[ao] em\s+[^,]+,\s*(?:natural d[eao]\s+[^,]+,\s*)?([^,]+?)\s*,/i)
  const rg = b.match(/identidade\s*(?:n\.º)?\s*([\dA-Z.\-]+)\s+([A-Z]{2,8})\s*[/-]\s*([A-Z]{2})\b/i)
  const cpf = b.match(/CPF(?:\/M[EF])?\s*:?\s*(?:sob\s+(?:o\s+)?)?(?:n(?:\.º|º|°|\.)?\s*)?((?:\d[\s.\-]?){10}\d)/i)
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

// Linhas de título que podem grudar no começo do nome quando ele atravessa linha.
const TITULO = /^(?:CLÁUSULA|CLAUSULA|CONTRATO|CONSOLIDA|ALTERA|ADITIVO|INSTRUMENTO)|\b(?:LTDA|EIRELI|EPP|ME|S\/?A)\.?$/

function limparNome(bruto) {
  const linhas = bruto.split(/[ \t]*\n[ \t]*/)
  while (linhas.length > 1 && TITULO.test(linhas[0].trim())) linhas.shift()
  return linhas.join(' ').replace(/\s+/g, ' ').trim()
}

// Cada "NOME EM MAIÚSCULAS, brasileira…" até o CEP da residência vira um sócio.
function lerSocios(texto) {
  const t = semHifenizacao(trechoVigente(String(texto ?? '')))
  // O nome pode quebrar em uma linha (PDF justificado, OCR); título acima dele é descartado depois.
  const nomeRe = /([A-ZÀ-Ý][A-ZÀ-Ý'’]*(?:(?:[ \t]+|[ \t]*\n[ \t]*)[A-ZÀ-Ý][A-ZÀ-Ý'’]*)+)\s*,\s*(?:brasileir|estrangeir|portugu|naturalizad)/g
  const socios = []
  const vistos = new Set()
  for (const m of t.matchAll(nomeRe)) {
    const inicio = m.index + m[0].indexOf(m[1])
    const resto = t.slice(inicio, inicio + 1500)
    // O bloco termina no CEP que vem depois de "residente".
    const r = normalizar(resto)
    const mm = r.match(new RegExp(`residente[^]*?${FIM_ENDERECO}`, 'iu'))
    const bloco = mm ? r.slice(0, mm.index + mm[0].length) : r
    const socio = lerQualificacao(limparNome(m[1]), bloco)
    const chave = socio.cpf || socio.nome
    if (vistos.has(chave)) continue
    vistos.add(chave)
    socios.push(socio)
  }
  return socios
}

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
  const sede = n.match(/(?:com sede|terá (?:sua )?sede|tem (?:sua )?sede|sede da sociedade será)\s+(?:à|na|no|em)?\s*(.*)/i)
  return lerEndereco(sede ? sede[1] : '')
}

function lerCapital(n, socios) {
  const capital = { total: null, valorQuota: null, totalQuotas: null, quotas: {}, integralizado: null }
  // "é de R$ X, dividido em N quotas de R$ V" ou "de R$ X ... representado por N quotas no valor de R$ V".
  const m = n.match(/capital social (?:(?:é|será) )?de R\$\s*([\d.,]+)[^]*?(?:dividido|representado)\s+(?:em|por)\s*([\d.]+)[^]*?(?:quotas|cotas)\s+(?:de|no valor de)\s+R\$\s*([\d.,]+)/i)
  if (!m) return capital
  capital.total = Number(m[1].replace(/\./g, '').replace(',', '.'))
  capital.totalQuotas = Number(m[2].replace(/\./g, ''))
  capital.valorQuota = Number(m[3].replace(/\./g, '').replace(',', '.'))
  const clausula = n.slice(m.index, m.index + 600)
  if (/totalmente\s+(?:subscrit[oa]s?\s+e\s+)?integralizad/i.test(clausula)) capital.integralizado = true
  for (const s of socios) {
    if (!s.cpf) continue
    const nome = escaparRegex(s.nome)
    const formas = [
      new RegExp(`${nome}\\s+R\\$\\s*[\\d.,]+\\s+(\\d{1,3}(?:\\.\\d{3})*|\\d+)(?![\\d,])`), // NOME R$ valor quotas
      new RegExp(`${nome}\\s+(\\d{1,3}(?:\\.\\d{3})*|\\d+)\\s+(?:R\\$|quotas|cotas|[\\d.]+,\\d{2})`), // NOME quotas [R$] valor
      new RegExp(`${nome}\\s+\\d{1,3}(?:,\\d+)?\\s*%?\\s+(\\d{1,3}(?:\\.\\d{3})*|\\d+)\\s+R\\$`), // NOME % quotas R$ valor
      new RegExp(`${nome}[^.;]{0,40}?(?:subscreve|subscreveu|detém|possui|integraliza)\\D{0,20}?(\\d{1,3}(?:\\.\\d{3})*|\\d+)\\s*(?:\\([^)]*\\)\\s*)?(?:quotas|cotas)`),
    ]
    for (const re of formas) {
      const m2 = n.match(re)
      if (m2) { capital.quotas[s.cpf] = Number(m2[1].replace(/\./g, '')); break }
    }
  }
  return capital
}

// Procura, dentro de cada frase sobre administração, o nome exato de um dos sócios.
// Sem acento e sem diferença de maiúscula nas palavras-chave; o nome precisa bater inteiro.
function lerAdministrador(n, socios) {
  const plano = semAcentoMesmoTamanho(n)
  const minusculo = plano.toLowerCase()
  const chave = /administra(?:cao|da|do|dor|dora)\b|caber[aá] a|compete a/g
  for (const m of minusculo.matchAll(chave)) {
    const resto = plano.slice(m.index, m.index + 300)
    const fim = resto.search(/[.;](?=\s|$)/)
    const frase = fim >= 0 ? resto.slice(0, fim) : resto
    let melhor = null
    for (const s of socios) {
      const alvo = semAcentoMesmoTamanho(s.nome)
      const re = new RegExp(`(?<![A-Z'’])${escaparRegex(alvo)}(?![A-Z'’])`)
      const achou = frase.match(re)
      if (achou && (!melhor || achou.index < melhor.pos)) melhor = { pos: achou.index, cpf: s.cpf }
    }
    if (melhor) return melhor.cpf
  }
  return ''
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
