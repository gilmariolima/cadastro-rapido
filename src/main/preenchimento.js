// Estados do preenchimento num lugar só: parado → esperando (F9 preso) → digitando (Esc preso) → parado.
// Enquanto digita, novos pedidos são recusados; cancelar só desfaz o pedido em espera.
function criarPreenchimento({ atalhos, executar }) {
  let esperando = null
  let digitando = null

  function cancelar(motivo) {
    if (!esperando) return
    const p = esperando
    esperando = null
    atalhos.soltar('F9')
    p.resolver({ ok: false, motivo })
  }

  async function aoF9() {
    if (!esperando || digitando) return
    const p = esperando
    esperando = null
    digitando = p
    atalhos.soltar('F9')
    let parado = false
    atalhos.registrar('Escape', () => { parado = true })
    let r
    try {
      r = await executar(p.comandos, { janelaEsperada: p.janela, processoEsperado: p.processo || '', parado: () => parado })
    } catch (e) {
      r = { ok: false, motivo: 'erro', mensagem: e.message }
    }
    atalhos.soltar('Escape')
    digitando = null
    if (!r.ok && r.indice !== undefined) r.campo = p.campos[r.indice] || ''
    p.resolver({ ...r, aMao: p.aMao, janela: p.janela })
  }

  function pedir(pedido) {
    if (digitando) return Promise.resolve({ ok: false, motivo: 'ocupado' })
    cancelar('substituido')
    return new Promise((resolver) => {
      esperando = { ...pedido, resolver }
      if (!atalhos.registrar('F9', aoF9)) {
        esperando = null
        resolver({ ok: false, motivo: 'atalho' })
      }
    })
  }

  return {
    pedir,
    cancelar,
    estado: () => (digitando ? 'digitando' : esperando ? 'esperando' : 'parado'),
  }
}

module.exports = { criarPreenchimento }
