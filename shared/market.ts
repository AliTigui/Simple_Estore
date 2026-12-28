import market from './market.json'

export { market }

export function formatMoney(amount: number | string, lang: 'fr' | 'ar') {
  const number = new Intl.NumberFormat(market[`locale_${lang}`], { maximumFractionDigits: 2 }).format(Number(amount))
  return `${number} ${market[`currency_${lang}`]}`
}
