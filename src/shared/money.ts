import { en as labels } from './en'
export function scaled(s: string, places: number) {
  if (!new RegExp('^\\d{1,12}(?:\\.\\d{1,' + places + '})?$').test(s))
    throw Error(labels.badDecimal)
  const [whole, fraction = ''] = s.split('.')
  return Number(whole + fraction.padEnd(places, '0'))
}
export const paise = (value: string) => scaled(value, 2)
export function decimal(n: number) {
  const s = Math.abs(n).toString().padStart(3, '0')
  return (n < 0 ? '-' : '') + s.slice(0, -2) + '.' + s.slice(-2)
}
export function money(n: number) {
  return '₹' + decimal(n)
}
