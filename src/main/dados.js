// Fichas (uma por CNPJ) e roteiros editáveis, em %APPDATA%\Cadastro Rápido.
const fs = require('node:fs')
const path = require('node:path')
const { TELAS } = require('../robo/passos')
const { soDigitos } = require('../leitura/util')

function gravarAtomico(caminho, conteudo) {
  fs.mkdirSync(path.dirname(caminho), { recursive: true })
  const tmp = `${caminho}.tmp`
  fs.writeFileSync(tmp, conteudo, 'utf8')
  fs.renameSync(tmp, caminho)
}

function validarRoteiro(r) {
  if (!r || typeof r !== 'object' || !TELAS.includes(r.tela) || !Array.isArray(r.passos) || !r.janela) {
    throw new Error('Roteiro inválido: precisa de tela, janela e passos')
  }
  return r
}

function criarDados(pasta, pastaPadrao) {
  const pastaFichas = path.join(pasta, 'fichas')
  const pastaRoteiros = path.join(pasta, 'roteiros')

  return {
    // Devolve o nome do arquivo: <14 dígitos do CNPJ>.json. Com CNPJ incompleto (sendo digitado)
    // ou sem CNPJ, mantém o arquivo atual; sem nenhum, cria sem-cnpj-<hora>.json. Troca de nome apaga o antigo.
    salvarFicha(ficha) {
      const cnpj = soDigitos(ficha.empresa && ficha.empresa.cnpj)
      const atual = ficha.arquivo && /^(\d{14}|sem-cnpj-\d+)\.json$/.test(path.basename(ficha.arquivo)) ? path.basename(ficha.arquivo) : ''
      const arquivo = cnpj.length === 14 ? `${cnpj}.json` : (atual || `sem-cnpj-${Date.now()}.json`)
      gravarAtomico(path.join(pastaFichas, arquivo), JSON.stringify({ ...ficha, arquivo }, null, 1))
      if (atual && atual !== arquivo) fs.rmSync(path.join(pastaFichas, atual), { force: true })
      return arquivo
    },
    listarFichas() {
      if (!fs.existsSync(pastaFichas)) return []
      return fs.readdirSync(pastaFichas).filter((a) => a.endsWith('.json')).map((arquivo) => {
        const c = path.join(pastaFichas, arquivo)
        let razaoSocial = ''
        try { razaoSocial = JSON.parse(fs.readFileSync(c, 'utf8')).empresa.razaoSocial || '' } catch { /* ficha corrompida: lista mesmo assim */ }
        return { arquivo, razaoSocial, atualizado: fs.statSync(c).mtimeMs }
      }).sort((a, b) => b.atualizado - a.atualizado)
    },
    abrirFicha(arquivo) {
      return JSON.parse(fs.readFileSync(path.join(pastaFichas, path.basename(arquivo)), 'utf8'))
    },
    roteiro(tela) {
      const copia = path.join(pastaRoteiros, `${tela}.json`)
      if (!fs.existsSync(copia)) gravarAtomico(copia, fs.readFileSync(path.join(pastaPadrao, `${tela}.json`), 'utf8'))
      return JSON.parse(fs.readFileSync(copia, 'utf8'))
    },
    importarRoteiro(caminho) {
      const r = validarRoteiro(JSON.parse(fs.readFileSync(caminho, 'utf8')))
      gravarAtomico(path.join(pastaRoteiros, `${r.tela}.json`), JSON.stringify(r, null, 2))
      return r.tela
    },
    exportarRoteiros(destino) {
      fs.mkdirSync(destino, { recursive: true })
      for (const tela of TELAS) fs.writeFileSync(path.join(destino, `${tela}.json`), JSON.stringify(this.roteiro(tela), null, 2))
    },
  }
}

module.exports = { criarDados }
