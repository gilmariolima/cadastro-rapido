// Utilitários de texto usados por toda a leitura.

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

function soDigitos(s) {
  return String(s ?? '').replace(/\D/g, '')
}

// Espaços unificados, hifenização de fim de linha desfeita e "n.º" numa forma só.
function normalizar(texto) {
  return String(texto ?? '')
    .replace(/\r/g, '')
    .replace(/(\p{L})-\n\s*(\p{Ll})/gu, '$1$2')
    .replace(/\bn\s*(?:\.\s*[º°o]|[º°])(?=\s|\d|$)\.?/giu, 'n.º')
    .replace(/[ \t\n ]+/g, ' ')
    .trim()
}

function digitoMod11(numeros, pesos) {
  const soma = numeros.reduce((s, n, i) => s + n * pesos[i], 0)
  const resto = soma % 11
  return resto < 2 ? 0 : 11 - resto
}

function cpfValido(cpf) {
  const d = soDigitos(cpf)
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const n = [...d].map(Number)
  const d1 = digitoMod11(n.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const d2 = digitoMod11(n.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return d1 === n[9] && d2 === n[10]
}

function cnpjValido(cnpj) {
  const d = soDigitos(cnpj)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const n = [...d].map(Number)
  const d1 = digitoMod11(n.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const d2 = digitoMod11(n.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return d1 === n[12] && d2 === n[13]
}

// "18 de novembro de 2026" ou "1º de abril de 2024" → "dd/mm/aaaa"; "" se não achar.
function dataExtensoParaBr(texto) {
  const m = String(texto ?? '').match(/(\d{1,2})\s*[º°o]?\s+de\s+(\p{L}+)\s+de\s+(\d{4})/iu)
  if (!m) return ''
  const mes = MESES.indexOf(m[2].toLowerCase()) + 1
  if (!mes) return ''
  return `${m[1].padStart(2, '0')}/${String(mes).padStart(2, '0')}/${m[3]}`
}

// "R$ 10.000,00" → 10000
function valorParaNumero(s) {
  const limpo = String(s ?? '').replace(/[^\d,]/g, '').replace(',', '.')
  return limpo ? Number(limpo) : null
}

// 10000 → "10000,00"
function numeroParaDominio(n) {
  if (n === null || n === undefined || n === '') return ''
  return Number(n).toFixed(2).replace('.', ',')
}

module.exports = { MESES, soDigitos, normalizar, cpfValido, cnpjValido, dataExtensoParaBr, valorParaNumero, numeroParaDominio }
