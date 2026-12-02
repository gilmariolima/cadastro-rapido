/* global api */
'use strict'

const NOMES_TELA = { socio: 'Sócios', empresa: 'Empresas (aba Empresa)', responsavel: 'Empresas (aba Responsável Legal)', quadro: 'Empresas (aba Quadro Societário)' }

// Campos de cada bloco: [caminho relativo, rótulo, opções]
const CAMPOS_SOCIO = [
  ['cpf', 'CPF'], ['nome', 'Nome', { largo: true }],
  ['sexo', 'Sexo', { opcoes: [['F', 'Feminino'], ['M', 'Masculino']] }],
  ['nascimento', 'Nascimento'], ['estadoCivil', 'Estado civil', { opcoes: ['Casado', 'Solteiro', 'Divorciado', 'Viúvo', 'Separado'].map((v) => [v, v]) }],
  ['regimeBens', 'Regime de bens', { opcional: true }], ['nacionalidade', 'Nacionalidade'],
  ['naturalidade.cidade', 'Naturalidade'], ['naturalidade.uf', 'UF natural.'], ['profissao', 'Profissão'],
  ['rg.numero', 'RG'], ['rg.orgao', 'Órgão emissor'], ['rg.uf', 'UF do RG'], ['rg.emissao', 'Emissão do RG'],
  ['endereco.logradouro', 'Endereço', { largo: true }], ['endereco.numero', 'Número'],
  ['endereco.complemento', 'Complemento', { opcional: true }], ['endereco.bairro', 'Bairro'],
  ['endereco.municipio', 'Cidade'], ['endereco.uf', 'UF'], ['endereco.cep', 'CEP'],
  ['fone', 'Telefone'], ['email', 'E-mail'], ['pai', 'Nome do pai', { largo: true }], ['mae', 'Nome da mãe', { largo: true }],
]
const CAMPOS_EMPRESA = [
  ['cnpj', 'CNPJ'], ['razaoSocial', 'Razão social', { largo: true }], ['nomeFantasia', 'Nome fantasia', { opcional: true }],
  ['apelido', 'Apelido'], ['naturezaJuridica.codigo', 'Natureza jurídica'], ['naturezaJuridica.descricao', 'Descrição da natureza', { largo: true }],
  ['endereco.logradouro', 'Endereço da sede', { largo: true }], ['endereco.numero', 'Número'],
  ['endereco.complemento', 'Complemento', { opcional: true }], ['endereco.bairro', 'Bairro'],
  ['endereco.municipio', 'Município'], ['endereco.uf', 'UF'], ['endereco.cep', 'CEP'],
  ['inicioAtividades', 'Início das atividades'], ['cnaes.principal', 'CNAE principal'],
  ['cnaes.secundarias', 'CNAEs secundários', { largo: true, lista: true, opcional: true }],
]
const NUMERICOS = new Set(['capitalTotal', 'valorQuota', 'quotas', 'integralizadas', 'aIntegralizar', 'participacao'])

let ficha = null
let erros = []
let salvarTimer = null
let esperandoF9 = false

// A ficha mudou enquanto o robô esperava o F9: cancela, para não digitar valor velho.
function fichaMudou() {
  if (!esperandoF9) return
  api.cancelar()
  status('Pedido cancelado: a ficha mudou. Clique em Preencher de novo.', 'erro')
}
const $ = (id) => document.getElementById(id)

// ---------- caminhos ----------
function pegar(obj, caminho) {
  return caminho.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
}
function definir(obj, caminho, valor) {
  const partes = caminho.split('.')
  const ultimo = partes.pop()
  const alvo = partes.reduce((o, k) => (o[k] ??= {}), obj)
  alvo[ultimo] = valor
}
const paraTela = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : Array.isArray(v) ? v.join(', ') : (v ?? ''))
function daTela(texto, { numero, lista }) {
  if (lista) return texto.split(/[,;]\s*/).map((s) => s.trim()).filter(Boolean)
  if (numero) {
    const t = texto.trim().replace(/\./g, '').replace(',', '.')
    return t === '' || Number.isNaN(Number(t)) ? texto.trim() : Number(t)
  }
  return texto
}

// ---------- status e avisos ----------
function status(texto, tipo = '') {
  const s = $('status')
  s.textContent = texto
  s.className = `status ${tipo}`
  s.title = texto
}

function mostrarAvisos() {
  const caixa = $('avisos')
  caixa.replaceChildren()
  const linhas = [...erros.map((e) => ({ mensagem: e, erro: true })), ...((ficha && ficha.avisos) || [])]
  if (!ficha && !linhas.length) {
    caixa.append(Object.assign(document.createElement('p'), { className: 'vazio', textContent: 'Nenhuma ficha aberta.' }))
    return
  }
  if (!linhas.length) {
    caixa.append(Object.assign(document.createElement('p'), { className: 'vazio', textContent: 'Nenhum aviso. Os campos em amarelo estão vazios ou foram lidos com dúvida.' }))
    return
  }
  for (const l of linhas) caixa.append(Object.assign(document.createElement('p'), { className: l.erro ? 'erro' : '', textContent: `• ${l.mensagem}` }))
}

// ---------- ficha ----------
function precisaConferir(caminho, valor, opcional) {
  const nota = ficha.confianca && ficha.confianca[caminho]
  if (nota !== undefined && nota < 70) return true
  return !opcional && (valor === '' || valor === null || valor === undefined || (Array.isArray(valor) && !valor.length))
}

function salvarDepois() {
  clearTimeout(salvarTimer)
  salvarTimer = setTimeout(async () => {
    ficha.arquivo = await api.salvar(ficha)
    carregarRecentes()
  }, 500)
}

function criarCampo(base, [rel, rotulo, op = {}]) {
  const caminho = base ? `${base}.${rel}` : rel
  const valor = pegar(ficha, caminho)
  const caixa = document.createElement('div')
  caixa.className = `campo${op.largo ? ' largo' : ''}`
  const id = `c-${caminho.replace(/\./g, '-')}`
  const label = Object.assign(document.createElement('label'), { htmlFor: id, textContent: rotulo })
  let entrada
  if (op.opcoes) {
    entrada = document.createElement('select')
    entrada.append(new Option('', ''))
    for (const [v, t] of op.opcoes) entrada.append(new Option(t, v))
    entrada.value = valor ?? ''
  } else {
    entrada = document.createElement('input')
    entrada.value = paraTela(valor)
  }
  entrada.id = id
  const numero = NUMERICOS.has(rel.split('.').pop())
  const atualizar = () => {
    const novo = op.opcoes ? entrada.value : daTela(entrada.value, { numero, lista: op.lista })
    definir(ficha, caminho, novo)
    fichaMudou()
    if (ficha.confianca) delete ficha.confianca[caminho]
    caixa.classList.toggle('conferir', precisaConferir(caminho, novo, op.opcional))
    salvarDepois()
  }
  entrada.addEventListener(op.opcoes ? 'change' : 'input', atualizar)
  caixa.classList.toggle('conferir', precisaConferir(caminho, valor, op.opcional))
  caixa.append(label, entrada)
  return caixa
}

function criarBloco(titulo, subtitulo, tela, indiceSocio) {
  const bloco = document.createElement('section')
  bloco.className = 'bloco'
  const cab = document.createElement('header')
  const h2 = Object.assign(document.createElement('h2'), { textContent: titulo })
  if (subtitulo) h2.append(Object.assign(document.createElement('small'), { textContent: subtitulo }))
  const botao = Object.assign(document.createElement('button'), { type: 'button', className: 'principal', textContent: 'Preencher' })
  botao.addEventListener('click', () => preencher(tela, indiceSocio))
  cab.append(h2, botao)
  bloco.append(cab)
  return bloco
}

function grade(base, campos) {
  const g = document.createElement('div')
  g.className = 'campos'
  for (const c of campos) g.append(criarCampo(base, c))
  return g
}

function desenhar() {
  const area = $('ficha')
  const rolagem = area.scrollTop
  area.replaceChildren()
  mostrarAvisos()
  if (!ficha) {
    area.append(Object.assign(document.createElement('p'), { className: 'vazio-ficha', textContent: 'Solte os arquivos acima para montar a ficha.' }))
    return
  }

  ficha.socios.forEach((s, i) => {
    const b = criarBloco(`Sócio ${i + 1}`, s.nome, 'socio', i)
    b.append(grade(`socios.${i}`, CAMPOS_SOCIO))
    area.append(b)
  })
  if (!ficha.socios.length) area.append(Object.assign(document.createElement('p'), { className: 'vazio-ficha', textContent: 'Nenhum sócio encontrado no contrato.' }))

  const emp = criarBloco('Empresa', ficha.empresa.razaoSocial, 'empresa')
  emp.append(grade('empresa', CAMPOS_EMPRESA))
  area.append(emp)

  const resp = criarBloco('Responsável Legal', '', 'responsavel')
  const opcoesSocios = ficha.socios.map((s, i) => [String(i), s.nome || `Sócio ${i + 1}`])
  const g = grade('responsavelLegal', [['qualificacao', 'Qualificação'], ['cargo', 'Cargo']])
  const escolha = criarCampo('responsavelLegal', ['socio', 'Sócio', { opcoes: opcoesSocios }])
  escolha.querySelector('select').value = ficha.responsavelLegal.socio === null ? '' : String(ficha.responsavelLegal.socio)
  escolha.querySelector('select').addEventListener('change', (e) => {
    fichaMudou()
    ficha.responsavelLegal.socio = e.target.value === '' ? null : Number(e.target.value)
    salvarDepois()
  })
  g.prepend(escolha)
  resp.append(g)
  area.append(resp)

  const quadro = criarBloco('Quadro Societário', '', 'quadro')
  quadro.append(grade('quadro', [['data', 'Data'], ['capitalTotal', 'Capital social total'], ['valorQuota', 'Valor da quota']]))
  const tabela = document.createElement('table')
  tabela.className = 'tabela'
  tabela.innerHTML = '<thead><tr><th>Sócio</th><th>Quotas</th><th>Integralizadas</th><th>A integralizar</th><th>Participação %</th></tr></thead>'
  const corpo = document.createElement('tbody')
  ficha.quadro.linhas.forEach((l, i) => {
    const tr = document.createElement('tr')
    tr.append(Object.assign(document.createElement('td'), { textContent: (ficha.socios[l.socio] || {}).nome || '' }))
    for (const k of ['quotas', 'integralizadas', 'aIntegralizar', 'participacao']) {
      const td = document.createElement('td')
      const campo = criarCampo(`quadro.linhas.${i}`, [k, ''])
      campo.querySelector('label').remove()
      td.append(campo)
      tr.append(td)
    }
    corpo.append(tr)
  })
  tabela.append(corpo)
  quadro.append(tabela)
  area.append(quadro)
  area.scrollTop = rolagem
}

// ---------- ações ----------
async function lerCaminhos(caminhos) {
  if (!caminhos.length) return
  fichaMudou()
  status(`Lendo ${caminhos.length} arquivo(s)… fotos podem levar alguns segundos.`, 'esperando')
  try {
    const r = await api.ler(caminhos)
    ficha = r.ficha
    erros = r.erros
    $('cnpj').value = ficha.empresa.cnpj || ''
    desenhar()
    carregarRecentes()
    status('Ficha montada. Confira os campos em amarelo.', 'ok')
  } catch (e) {
    status(`Não consegui ler: ${e.message}`, 'erro')
  }
}

async function preencher(tela, indiceSocio = 0) {
  if (!ficha) return
  clearTimeout(salvarTimer)
  ficha.arquivo = await api.salvar(ficha)
  esperandoF9 = true
  document.body.classList.add('esperando')
  let r
  try {
    r = await api.preencher({ tela, indiceSocio, ficha, calibrar: $('calibrar').checked, pausa: Number($('pausa').value) })
  } finally {
    if (!r || r.motivo !== 'substituido') {
      esperandoF9 = false
      document.body.classList.remove('esperando')
    }
  }
  if (r.motivo === 'substituido' || r.motivo === 'cancelado') return
  if (r.motivo === 'ocupado') return status('O robô ainda está digitando. Espere terminar ou aperte Esc.', 'erro')
  const aMao = r.aMao && r.aMao.length ? ` Preencher à mão: ${r.aMao.join(', ')}.` : ''
  if (r.ok) return status(`Pronto. Confira e clique em Gravar no Domínio.${aMao}`, 'ok')
  if (r.motivo === 'janela') return status(`Parou: a janela da frente não é ${r.janela}${r.visto ? ` (estava: ${r.visto})` : ''}.${r.indice ? ` Parado no campo ${r.campo}.` : ''}`, 'erro')
  if (r.motivo === 'esc') return status(`Parado no campo ${r.campo}.`, 'erro')
  if (r.motivo === 'atalho') return status('O F9 está em uso por outro programa. Feche-o e tente de novo.', 'erro')
  status(`Erro no robô: ${r.mensagem || r.motivo}`, 'erro')
}

async function carregarRecentes() {
  const lista = await api.listar()
  const sel = $('recentes')
  sel.replaceChildren(new Option('—', ''))
  for (const f of lista) sel.append(new Option(f.razaoSocial || f.arquivo, f.arquivo))
  if (ficha && ficha.arquivo) sel.value = ficha.arquivo
}

// ---------- eventos ----------
api.aoAguardar((info) => {
  status(`Clique no campo ${info.comeco} da tela ${NOMES_TELA[info.tela]} no Domínio e aperte F9. Esc para parar.`, 'esperando')
})

const zona = $('soltar')
zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('sobre') })
zona.addEventListener('dragleave', () => zona.classList.remove('sobre'))
zona.addEventListener('drop', (e) => {
  e.preventDefault()
  zona.classList.remove('sobre')
  lerCaminhos([...e.dataTransfer.files].map((f) => api.caminhoDe(f)))
})
document.addEventListener('dragover', (e) => e.preventDefault())
document.addEventListener('drop', (e) => e.preventDefault())
$('escolher').addEventListener('click', () => $('arquivos').click())
$('arquivos').addEventListener('change', (e) => {
  lerCaminhos([...e.target.files].map((f) => api.caminhoDe(f)))
  e.target.value = ''
})

$('cancelar').addEventListener('click', () => {
  api.cancelar()
  status('Pedido cancelado.', '')
})

$('buscar').addEventListener('click', async () => {
  fichaMudou()
  status('Consultando a Receita…', 'esperando')
  try {
    ficha = await api.buscarCnpj($('cnpj').value, ficha)
    desenhar()
    carregarRecentes()
    status('Dados da Receita juntados à ficha.', 'ok')
  } catch (e) {
    status(`Não consegui consultar: ${String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 'erro')
  }
})

$('recentes').addEventListener('change', async (e) => {
  if (!e.target.value) return
  fichaMudou()
  ficha = await api.abrir(e.target.value)
  erros = []
  $('cnpj').value = ficha.empresa.cnpj || ''
  desenhar()
  status('Ficha aberta.', 'ok')
})

$('importar').addEventListener('click', async () => {
  try {
    const telas = await api.importarRoteiro()
    if (telas.length) status(`Roteiro importado: ${telas.map((t) => NOMES_TELA[t]).join(', ')}.`, 'ok')
  } catch (e) {
    status(String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'erro')
  }
})
$('exportar').addEventListener('click', async () => {
  const pasta = await api.exportarRoteiros()
  if (pasta) status(`Roteiros salvos em ${pasta}.`, 'ok')
})

$('pausa').addEventListener('change', (e) => {
  e.target.value = Math.min(1000, Math.max(50, Number(e.target.value) || 150))
})

desenhar()
carregarRecentes()
