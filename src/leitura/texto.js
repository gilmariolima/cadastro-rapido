// Arquivo → texto. PDF com texto direto; PDF escaneado e fotos pelo OCR local (sem internet).
const fs = require('node:fs')
const path = require('node:path')

const MINIMO_POR_PAGINA = 50

async function pdfjs() {
  return import('pdfjs-dist/legacy/build/pdf.mjs')
}

// Tons de cinza + contraste esticado: ajuda o OCR em foto de celular.
async function prepararImagem(origem) {
  const { createCanvas, loadImage } = require('@napi-rs/canvas')
  const img = await loadImage(origem)
  const canvas = createCanvas(img.width, img.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const dados = ctx.getImageData(0, 0, img.width, img.height)
  const px = dados.data
  let min = 255
  let max = 0
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.round(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114)
    px[i] = g
    if (g < min) min = g
    if (g > max) max = g
  }
  const faixa = Math.max(1, max - min)
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.round(((px[i] - min) / faixa) * 255)
    px[i] = px[i + 1] = px[i + 2] = g
  }
  ctx.putImageData(dados, 0, 0)
  return canvas.toBuffer('image/png')
}

function criarOcr(tessdata) {
  let worker = null
  return {
    async ler(imagem) {
      if (!worker) {
        const { createWorker } = require('tesseract.js')
        worker = await createWorker('por', 1, { langPath: tessdata, cacheMethod: 'none', gzip: false })
      }
      const { data } = await worker.recognize(imagem, {}, { text: true, blocks: true })
      const palavras = []
      for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
        palavras.push({ palavra: w.text, confianca: Math.round(w.confidence) })
      }
      return { texto: data.text, palavras }
    },
    async fechar() {
      if (worker) await worker.terminate()
      worker = null
    },
  }
}

// Texto que parece documento de verdade (contrato, cartão CNPJ, QSA), e não só carimbo da Junta ou rodapé.
const MARCAS_DOCUMENTO = /CPF|cl[aá]usula|s[oó]ci[oa]|capital social|CADASTRO NACIONAL DA PESSOA/i
const pareceDocumento = (texto) => MARCAS_DOCUMENTO.test(texto)

async function temImagem(pagina, OPS) {
  const ops = await pagina.getOperatorList()
  return ops.fnArray.some((f) => f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject || f === OPS.paintImageMaskXObject)
}

async function lerPdf(caminho, ocr) {
  const { getDocument, OPS } = await pdfjs()
  const tarefa = getDocument({ data: new Uint8Array(fs.readFileSync(caminho)), isEvalSupported: false })
  const doc = await tarefa.promise
  const textos = []
  let palavras = null
  for (let n = 1; n <= doc.numPages; n++) {
    const pagina = await doc.getPage(n)
    const conteudo = await pagina.getTextContent()
    const texto = conteudo.items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('')
    const poucoTexto = texto.replace(/\s/g, '').length < MINIMO_POR_PAGINA
    // Escaneado com carimbo de texto: tem imagem e o texto não parece contrato.
    const soCarimbo = !poucoTexto && !pareceDocumento(texto) && (await temImagem(pagina, OPS))
    if (!poucoTexto && !soCarimbo) {
      textos.push(texto)
      continue
    }
    // Página escaneada: desenha e manda para o OCR (o texto que já havia, como o carimbo, continua).
    const viewport = pagina.getViewport({ scale: 2.5 })
    const { canvas, context } = doc.canvasFactory.create(viewport.width, viewport.height)
    await pagina.render({ canvas, canvasContext: context, viewport }).promise
    const r = await ocr.ler(await prepararImagem(canvas.toBuffer('image/png')))
    textos.push(soCarimbo ? `${texto}\n${r.texto}` : r.texto)
    palavras = (palavras || []).concat(r.palavras)
  }
  await tarefa.destroy()
  return { texto: textos.join('\n'), palavras }
}

async function lerUm(caminho, ocr) {
  const ext = path.extname(caminho).toLowerCase()
  if (ext === '.pdf') return lerPdf(caminho, ocr)
  if (ext === '.docx') {
    const mammoth = require('mammoth')
    const { value } = await mammoth.extractRawText({ path: caminho })
    return { texto: value, palavras: null }
  }
  if (['.jpg', '.jpeg', '.png'].includes(ext)) return ocr.ler(await prepararImagem(fs.readFileSync(caminho)))
  if (ext === '.txt') return { texto: fs.readFileSync(caminho, 'utf8'), palavras: null }
  throw new Error(`Tipo de arquivo não suportado: ${path.basename(caminho)}`)
}

async function extrairTexto(caminho, { tessdata }) {
  const ocr = criarOcr(tessdata)
  try {
    return await lerUm(caminho, ocr)
  } finally {
    await ocr.fechar()
  }
}

// Vários arquivos (páginas fotografadas, por exemplo) lidos em sequência, num único texto.
async function extrairVarios(caminhos, { tessdata }) {
  const ocr = criarOcr(tessdata)
  try {
    const textos = []
    let palavras = null
    for (const c of caminhos) {
      const r = await lerUm(c, ocr)
      textos.push(r.texto)
      if (r.palavras) palavras = (palavras || []).concat(r.palavras)
    }
    return { texto: textos.join('\n'), palavras }
  } finally {
    await ocr.fechar()
  }
}

module.exports = { extrairTexto, extrairVarios, prepararImagem, pareceDocumento }
