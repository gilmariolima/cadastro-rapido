// Executa os comandos no teclado, conferindo antes de cada tecla se a janela da frente ainda é a do Domínio.
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

// Programas que nunca são o Domínio, mesmo com "Empresas" ou "Sócio" no título (pasta, aba, planilha).
const PROCESSOS_PROIBIDOS = new Set([
  'explorer.exe', 'chrome.exe', 'msedge.exe', 'firefox.exe', 'opera.exe', 'brave.exe', 'iexplore.exe',
  'winword.exe', 'excel.exe', 'outlook.exe', 'powerpnt.exe', 'teams.exe', 'ms-teams.exe', 'code.exe',
  'whatsapp.exe', 'cadastro rápido.exe', 'electron.exe',
])

async function executar(comandos, { teclado, janelaEsperada, processoEsperado = '', parado = () => false }) {
  const naJanela = async () => {
    const j = await teclado.janela()
    const titulo = String((j && j.titulo) ?? j ?? '')
    const processo = String((j && j.processo) || '').toLowerCase()
    if (!titulo.includes(janelaEsperada)) return false
    if (PROCESSOS_PROIBIDOS.has(processo)) return false
    if (processoEsperado && processo !== processoEsperado.toLowerCase()) return false
    return true
  }
  if (!(await naJanela())) return { ok: false, motivo: 'janela', indice: 0 }
  for (let i = 0; i < comandos.length; i++) {
    if (parado()) return { ok: false, motivo: 'esc', indice: i }
    const c = comandos[i]
    if ('pausa' in c) { await esperar(c.pausa); continue }
    if (!(await naJanela())) return { ok: false, motivo: 'janela', indice: i }
    await teclado.enviar(c)
  }
  return { ok: true }
}

module.exports = { executar, PROCESSOS_PROIBIDOS }
