// Executa os comandos no teclado, conferindo antes de cada texto se a janela da frente ainda é a do Domínio.
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function executar(comandos, { teclado, janelaEsperada, parado = () => false }) {
  const naJanela = async () => String(await teclado.janela()).includes(janelaEsperada)
  if (!(await naJanela())) return { ok: false, motivo: 'janela', indice: 0 }
  for (let i = 0; i < comandos.length; i++) {
    if (parado()) return { ok: false, motivo: 'esc', indice: i }
    const c = comandos[i]
    if ('pausa' in c) { await esperar(c.pausa); continue }
    if ('texto' in c && !(await naJanela())) return { ok: false, motivo: 'janela', indice: i }
    await teclado.enviar(c)
  }
  return { ok: true }
}

module.exports = { executar }
