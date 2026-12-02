// Executa os comandos no teclado, conferindo antes de cada tecla se a janela da frente ainda é a do Domínio.
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

// Programas que nunca são o Domínio, mesmo com "Empresas" ou "Sócio" no título (pasta, aba, planilha).
const PROCESSOS_PROIBIDOS = new Set([
  'explorer.exe', 'chrome.exe', 'msedge.exe', 'firefox.exe', 'opera.exe', 'brave.exe', 'iexplore.exe',
  'winword.exe', 'excel.exe', 'outlook.exe', 'powerpnt.exe', 'teams.exe', 'ms-teams.exe', 'code.exe',
  'whatsapp.exe', 'cadastro rápido.exe', 'electron.exe',
])

async function executar(comandos, { teclado, janelaEsperada, processoEsperado = '', parado = () => false }) {
  let visto = ''
  // Vale o título da janela da frente ou o de qualquer janela entre ela e o campo com o cursor
  // (no Domínio, "Sócio ()" é uma janela de dentro da janela principal).
  const naJanela = async () => {
    const j = await teclado.janela()
    const titulo = String((j && j.titulo) ?? j ?? '')
    const titulos = [...((j && j.titulos) || []), titulo].map(String).filter(Boolean)
    const processo = String((j && j.processo) || '').toLowerCase()
    visto = `${titulos[0] || '(sem título)'}${processo ? ` (${processo})` : ''}`
    if (!titulos.some((t) => t.includes(janelaEsperada))) return false
    if (PROCESSOS_PROIBIDOS.has(processo)) return false
    if (processoEsperado && processo !== processoEsperado.toLowerCase()) return false
    return true
  }
  if (!(await naJanela())) return { ok: false, motivo: 'janela', indice: 0, visto }
  for (let i = 0; i < comandos.length; i++) {
    if (parado()) return { ok: false, motivo: 'esc', indice: i }
    const c = comandos[i]
    if ('pausa' in c) { await esperar(c.pausa); continue }
    if (!(await naJanela())) return { ok: false, motivo: 'janela', indice: i, visto }
    await teclado.enviar(c)
  }
  return { ok: true }
}

module.exports = { executar, PROCESSOS_PROIBIDOS }
