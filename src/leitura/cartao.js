// Leitura do comprovante de inscrição do CNPJ (cartão CNPJ) e da resposta da BrasilAPI.
const { normalizar, soDigitos } = require('./util')

// Rótulos do comprovante, na ordem em que aparecem.
const ROTULOS = [
  ['cnpj', 'NÚMERO DE INSCRIÇÃO'],
  ['titulo', 'COMPROVANTE DE INSCRIÇÃO E DE SITUAÇÃO CADASTRAL'],
  ['abertura', 'DATA DE ABERTURA'],
  ['inscricao', 'DATA DE INSCRIÇÃO NO CNPJ'], // layout novo do cartão
  ['razaoSocial', 'NOME EMPRESARIAL'],
  ['constituicao', 'DATA DE CONSTITUIÇÃO'],
  ['nomeFantasia', 'TÍTULO DO ESTABELECIMENTO (NOME DE FANTASIA)'],
  ['porte', 'PORTE'],
  ['principal', 'CÓDIGO E DESCRIÇÃO DA ATIVIDADE ECONÔMICA PRINCIPAL'],
  ['secundarias', 'CÓDIGO E DESCRIÇÃO DAS ATIVIDADES ECONÔMICAS SECUNDÁRIAS'],
  ['natureza', 'CÓDIGO E DESCRIÇÃO DA NATUREZA JURÍDICA'],
  ['logradouro', 'LOGRADOURO'],
  ['numero', 'NÚMERO'],
  ['complemento', 'COMPLEMENTO'],
  ['cep', 'CEP'],
  ['bairro', 'BAIRRO/DISTRITO'],
  ['municipio', 'MUNICÍPIO'],
  ['uf', 'UF'],
  ['email', 'ENDEREÇO ELETRÔNICO'],
  ['telefone', 'TELEFONE'],
  ['efr', 'ENTE FEDERATIVO RESPONSÁVEL (EFR)'],
  ['situacao', 'SITUAÇÃO CADASTRAL'],
]

function ehCartao(texto) {
  return /COMPROVANTE DE INSCRIÇÃO E DE SITUAÇÃO\s+CADASTRAL/i.test(String(texto ?? ''))
}

function escapar(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Procura cada rótulo a partir do anterior; o valor é o que fica entre um rótulo e o próximo achado.
function porRotulo(texto) {
  const achados = []
  let pos = 0
  for (const [chave, rotulo] of ROTULOS) {
    const re = new RegExp(`(?<![\\p{L}/])${escapar(rotulo).replace(/ /g, '\\s+')}(?![\\p{L}/])`, 'gu')
    re.lastIndex = pos
    const m = re.exec(texto)
    if (!m) continue
    achados.push({ chave, inicio: m.index, fim: m.index + m[0].length })
    pos = m.index + m[0].length
  }
  const valores = {}
  achados.forEach((a, i) => {
    const ate = i + 1 < achados.length ? achados[i + 1].inicio : texto.length
    const v = texto.slice(a.fim, ate).trim()
    valores[a.chave] = /^\*+$/.test(v) ? '' : v
  })
  return valores
}

// "56.11-2-01" ou 5611201 → "5611-2/01"
function formatarCnae(c) {
  const d = soDigitos(c)
  return d.length === 7 ? `${d.slice(0, 4)}-${d[4]}/${d.slice(5)}` : ''
}

function lerCartao(texto) {
  const v = porRotulo(normalizar(texto))
  const cnaes = (s) => (String(s ?? '').match(/\d{2}\.\d{2}-\d-\d{2}/g) || []).map(formatarCnae)
  const natureza = String(v.natureza ?? '').match(/(\d{3}-\d)\s*-\s*(.+)/)
  const cnpj = String(v.cnpj ?? '').match(/[\d./\-]{14,18}/)
  return {
    cnpj: cnpj ? soDigitos(cnpj[0]) : '',
    razaoSocial: v.razaoSocial || '',
    nomeFantasia: v.nomeFantasia || '',
    cnaePrincipal: cnaes(v.principal)[0] || '',
    cnaesSecundarios: cnaes(v.secundarias),
    naturezaJuridica: natureza ? { codigo: natureza[1], descricao: natureza[2].trim() } : { codigo: '', descricao: '' },
    endereco: {
      logradouro: v.logradouro || '',
      numero: v.numero || '',
      complemento: v.complemento || '',
      bairro: v.bairro || '',
      municipio: v.municipio || '',
      uf: (v.uf || '').slice(0, 2),
      cep: soDigitos(v.cep),
    },
    abertura: (String(v.abertura || v.inscricao || '').match(/\d{2}\/\d{2}\/\d{4}/) || [''])[0],
  }
}

// Resposta de https://brasilapi.com.br/api/cnpj/v1/{cnpj} no mesmo formato de lerCartao.
function deBrasilApi(j) {
  const nat = soDigitos(j.codigo_natureza_juridica)
  const tipo = String(j.descricao_tipo_de_logradouro ?? '').trim()
  const logr = String(j.logradouro ?? '').trim()
  const data = String(j.data_inicio_atividade ?? '').match(/(\d{4})-(\d{2})-(\d{2})/)
  return {
    cnpj: soDigitos(j.cnpj),
    razaoSocial: j.razao_social || '',
    nomeFantasia: j.nome_fantasia || '',
    cnaePrincipal: formatarCnae(j.cnae_fiscal),
    cnaesSecundarios: (j.cnaes_secundarios || []).map((c) => formatarCnae(c.codigo)).filter(Boolean),
    naturezaJuridica: nat.length === 4 ? { codigo: `${nat.slice(0, 3)}-${nat[3]}`, descricao: j.natureza_juridica || '' } : { codigo: '', descricao: '' },
    endereco: {
      logradouro: tipo && !logr.toUpperCase().startsWith(tipo.toUpperCase()) ? `${tipo} ${logr}` : logr,
      numero: j.numero || '',
      complemento: j.complemento || '',
      bairro: j.bairro || '',
      municipio: j.municipio || '',
      uf: j.uf || '',
      cep: soDigitos(j.cep),
    },
    abertura: data ? `${data[3]}/${data[2]}/${data[1]}` : '',
  }
}

module.exports = { lerCartao, deBrasilApi, ehCartao, formatarCnae }
