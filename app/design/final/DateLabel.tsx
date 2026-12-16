import { dataValida } from '../../engines/contabilita-ditta/riepilogo'
import { displayItalianDate } from './presentation'
export default function DateLabel({ value }: { value: unknown }) {
  const text = displayItalianDate(value)
  return typeof value === 'string' && dataValida(value) ? <time dateTime={value}>{text}</time> : <span>{text}</span>
}
