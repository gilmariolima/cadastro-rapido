// Junta contrato + cartão numa ficha única, no formato das telas do Domínio, com as conferências.
const { cpfValido, cnpjValido } = require('./util')

const AVISOS = {
  cnpjDiferente: 'CNPJ do contrato diferente do cartão',
  cnpjInvalido: 'CNPJ inválido',
  somaQuotas: 'Soma das quotas diferente do total',
  capital: 'Quotas × valor da quota diferente do capital',
  participacoes: 'Participações não somam 100%',
  sedeDiferente: 'Sede do contrato diferente do endereço da Receita — vale o contrato',
  foraDoPadrao: 'Contrato fora do padrão: preencha à mão',
  cnaeNaoConfirmado: 'CNAE principal não confirmado: confira no cartão CNPJ',
  integralizacao: 'Integralização do capital não encontrada no contrato: confira',
  semAdministrador: 'Administrador não encontrado no contrato: escolha o responsável legal',
}

const ENDERECO_VAZIO = { logradouro: '', numero: '', complemento: '', bairro: '', municipio: '', uf: '', cep: '' }

function apelido(nomeFantasia, razaoSocial) {
  const base = nomeFantasia || String(razaoSocial ?? '').replace(/\s+(LTDA|ME|EPP|EIRELI|S\/?A)\.?$/i, '')
  return base.slice(0, 20).trim()
}

const arred2 = (n) => Math.round(n * 100) / 100

// Menor confiança entre as palavras do valor que aparecem na lista do OCR.
function confiancaDosCampos(ficha, palavrasOcr) {
  if (!palavrasOcr || !palavrasOcr.length) return {}
  const mapa = new Map()
  for (const { palavra, confianca } of palavrasOcr) {
    const p = String(palavra).toUpperCase()
    mapa.set(p, Math.min(mapa.get(p) ?? 100, confianca))
  }
  const resultado = {}
  const visitar = (obj, caminho) => {
    for (const [k, v] of Object.entries(obj)) {
      const c = caminho ? `${caminho}.${k}` : k
      if (v && typeof v === 'object') visitar(v, c)
      else if (typeof v === 'string' && v) {
        const notas = v.toUpperCase().split(/\s+/).map((p) => mapa.get(p)).filter((x) => x !== undefined)
        if (notas.length) resultado[c] = Math.min(...notas)
      }
    }
  }
  visitar({ empresa: ficha.empresa, socios: ficha.socios }, '')
  return resultado
}

function montarFicha({ contrato = null, cartao = null, palavrasOcr = null } = {}) {
  const avisos = []
  const avisar = (campo, mensagem) => avisos.push({ campo, mensagem })

  const sedeContrato = contrato && contrato.sede && contrato.sede.logradouro ? contrato.sede : null
  const endereco = { ...ENDERECO_VAZIO, ...(sedeContrato || (cartao && cartao.endereco) || {}) }
  const cnaesContrato = contrato ? contrato.cnaes : []
  const principal = (cartao && cartao.cnaePrincipal) || cnaesContrato[0] || ''
  if (!cartao && principal) avisar('empresa.cnaes.principal', AVISOS.cnaeNaoConfirmado)

  const razaoSocial = (cartao && cartao.razaoSocial) || (contrato && contrato.razaoSocial) || ''
  const nomeFantasia = (cartao && cartao.nomeFantasia) || ''
  const empresa = {
    cnpj: (cartao && cartao.cnpj) || (contrato && contrato.cnpj) || '',
    razaoSocial,
    nomeFantasia,
    apelido: apelido(nomeFantasia, razaoSocial),
    naturezaJuridica: (cartao && cartao.naturezaJuridica) || { codigo: '', descricao: '' },
    endereco,
    inicioAtividades: (contrato && contrato.inicioAtividades) || (cartao && cartao.abertura) || '',
    cnaes: {
      principal,
      secundarias: cartao ? [...cartao.cnaesSecundarios] : cnaesContrato.filter((c) => c !== principal),
    },
  }

  const socios = (contrato ? contrato.socios : []).map((s) => ({
    ...s,
    endereco: {
      ...s.endereco,
      municipio: s.endereco.municipio || endereco.municipio,
      uf: s.endereco.uf || endereco.uf,
    },
  }))

  // Conferências
  if (!socios.length) avisar('socios', AVISOS.foraDoPadrao)
  for (const s of socios) if (!cpfValido(s.cpf)) avisar('socios', `CPF inválido: ${s.nome}`)
  if (empresa.cnpj && !cnpjValido(empresa.cnpj)) avisar('empresa.cnpj', AVISOS.cnpjInvalido)
  if (contrato && cartao && contrato.cnpj && cartao.cnpj && contrato.cnpj !== cartao.cnpj) avisar('empresa.cnpj', AVISOS.cnpjDiferente)
  if (sedeContrato && cartao && cartao.endereco.cep && sedeContrato.cep !== cartao.endereco.cep) avisar('empresa.endereco', AVISOS.sedeDiferente)

  // Responsável legal = administrador; sem administrador e com 1 sócio, ele mesmo.
  let indiceAdm = socios.findIndex((s) => contrato && contrato.administradorCpf && s.cpf === contrato.administradorCpf)
  if (indiceAdm < 0 && socios.length === 1) indiceAdm = 0
  if (indiceAdm < 0 && socios.length > 1) avisar('responsavelLegal', AVISOS.semAdministrador)
  const adm = indiceAdm >= 0 ? socios[indiceAdm] : null
  const responsavelLegal = {
    socio: adm ? indiceAdm : null,
    qualificacao: 'ADMINISTRADOR',
    cargo: adm && adm.sexo === 'F' ? 'Sócia Administradora' : 'Sócio Administrador',
  }

  // Quadro societário
  const capital = contrato ? contrato.capital : { total: null, valorQuota: null, totalQuotas: null, quotas: {}, integralizado: null }
  const quotasDe = (s) => capital.quotas[s.cpf] ?? (socios.length === 1 ? capital.totalQuotas : null)
  const somaQuotas = socios.reduce((t, s) => t + (quotasDe(s) || 0), 0)
  const totalQuotas = capital.totalQuotas ?? somaQuotas
  if (capital.integralizado !== true && socios.length) avisar('quadro', AVISOS.integralizacao)
  const linhas = socios.map((s, i) => {
    const quotas = quotasDe(s)
    const integral = capital.integralizado === true && quotas !== null
    return {
      socio: i,
      quotas: quotas ?? '',
      integralizadas: integral ? quotas : '',
      aIntegralizar: integral ? 0 : '',
      participacao: quotas !== null && totalQuotas ? arred2((quotas / totalQuotas) * 100) : '',
    }
  })
  if (linhas.length && capital.totalQuotas !== null && somaQuotas !== capital.totalQuotas) avisar('quadro', AVISOS.somaQuotas)
  if (capital.total !== null && capital.totalQuotas !== null && capital.valorQuota !== null &&
    arred2(capital.totalQuotas * capital.valorQuota) !== capital.total) avisar('quadro', AVISOS.capital)
  const somaPart = arred2(linhas.reduce((t, l) => t + (Number(l.participacao) || 0), 0))
  if (linhas.length && somaPart !== 100) avisar('quadro', AVISOS.participacoes)

  const ficha = {
    empresa,
    socios,
    responsavelLegal,
    quadro: {
      data: (contrato && contrato.dataContrato) || '',
      capitalTotal: capital.total ?? '',
      valorQuota: capital.valorQuota ?? '',
      linhas,
    },
    avisos,
    confianca: {},
  }
  ficha.confianca = confiancaDosCampos(ficha, palavrasOcr)
  return ficha
}

module.exports = { montarFicha, AVISOS, apelido }
