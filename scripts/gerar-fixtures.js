// Gera test/fixtures/contrato.pdf, contrato.png e contrato.docx a partir do contrato fictício.
// Uso: npx electron scripts/gerar-fixtures.js
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const JSZip = require('jszip')

const pasta = path.join(__dirname, '..', 'test', 'fixtures')
const texto = fs.readFileSync(path.join(pasta, 'contrato-1-socia.txt'), 'utf8')
const consolidacao = texto.slice(texto.indexOf('CONSOLIDAÇÃO'))

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const pagina = (conteudo, fonte) => `data:text/html;charset=utf-8,${encodeURIComponent(
  `<!doctype html><meta charset="utf-8"><body style="margin:40px;background:#fff;color:#000;font:${fonte} Arial,sans-serif;white-space:pre-wrap">${esc(conteudo)}</body>`)}`

// Foto: só o começo da consolidação (qualificação da sócia), em letra grande para o OCR.
// capturePage de janela escondida falha em alguns PCs (UnknownVizError); o canvas desenha direto.
function gerarPng() {
  const { createCanvas } = require('@napi-rs/canvas')
  const palavras = consolidacao.split('\n').slice(0, 8).join(' ').replace(/\s+/g, ' ').split(' ')
  const largura = 1400
  const canvas = createCanvas(largura, 900)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, largura, 900)
  ctx.fillStyle = '#000'
  ctx.font = '26px Arial'
  let linha = ''
  let y = 60
  for (const p of palavras) {
    const tentativa = linha ? `${linha} ${p}` : p
    if (ctx.measureText(tentativa).width > largura - 80) {
      ctx.fillText(linha, 40, y)
      y += 40
      linha = p
    } else linha = tentativa
  }
  ctx.fillText(linha, 40, y)
  fs.writeFileSync(path.join(pasta, 'contrato.png'), canvas.toBuffer('image/png'))
}

async function gerarDocx() {
  const paragrafos = texto.split('\n').map((l) => `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('')
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragrafos}</w:body></w:document>`)
  fs.writeFileSync(path.join(pasta, 'contrato.docx'), await zip.generateAsync({ type: 'nodebuffer' }))
}

app.whenReady().then(async () => {
  const pdfWin = new BrowserWindow({ show: false, width: 900, height: 1200 })
  await pdfWin.loadURL(pagina(texto, '13px/1.4'))
  fs.writeFileSync(path.join(pasta, 'contrato.pdf'), await pdfWin.webContents.printToPDF({ pageSize: 'A4' }))

  gerarPng()
  await gerarDocx()

  // PDF escaneado: só a imagem, sem camada de texto.
  const png = fs.readFileSync(path.join(pasta, 'contrato.png')).toString('base64')
  const scanWin = new BrowserWindow({ show: false, width: 900, height: 1200 })
  await scanWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(
    `<!doctype html><body style="margin:0"><img style="width:100%" src="data:image/png;base64,${png}">`)}`)
  fs.writeFileSync(path.join(pasta, 'contrato-escaneado.pdf'), await scanWin.webContents.printToPDF({ pageSize: 'A4' }))

  // Escaneado com carimbo de texto da Junta em cima (texto que não é o contrato).
  const carimbo = 'Junta Comercial do Estado do Ceará. Certifico o registro em 01/02/2025 sob o número 0000000 e protocolo 00/000000-0. Autenticação: 0000000000000000. Esta cópia foi autenticada digitalmente.'
  await scanWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(
    `<!doctype html><body style="margin:0;font:10px Arial"><p style="margin:4px">${carimbo}</p><img style="width:100%" src="data:image/png;base64,${png}">`)}`)
  fs.writeFileSync(path.join(pasta, 'contrato-escaneado-carimbo.pdf'), await scanWin.webContents.printToPDF({ pageSize: 'A4' }))
  console.log('fixtures geradas')
  app.quit()
})
