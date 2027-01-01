import { useContext } from 'react'
import { QuotePersonali } from '../hooks/useQuotePersonali'

const euro = (cent: number) => (cent / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })

export default function ScontoFatturaAperta({ fatturaId }: { fatturaId: string }) {
  const sconti = useContext(QuotePersonali)?.indice?.sconti
  if (!sconti?.size) return null
  const id = fatturaId.toLowerCase()
  let righe = 0, prima = 0, dopo = 0
  for (const s of sconti.values()) {
    if (s.fattura_id !== id) continue
    righe++
    prima += Math.round(s.originale * 100)
    dopo += Math.round(s.corretto * 100)
  }
  if (!righe || !Number.isSafeInteger(prima) || !Number.isSafeInteger(dopo)) return null
  return <p role="note" style={{ background: 'var(--ao-soft)', padding: 12, borderRadius: 8, lineHeight: 1.5 }}>
    <strong>Sconto già compreso in fattura</strong> · {righe === 1 ? '1 riga' : righe + ' righe'} ·{' '}
    {euro(prima)} − {euro(prima - dopo)} = <strong>{euro(dopo)}</strong> al netto IVA
  </p>
}
