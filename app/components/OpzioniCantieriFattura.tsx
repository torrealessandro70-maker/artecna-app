import { gruppoHome, gruppiHome, type ClassificazioneCantiere } from '../engines/economia/classificazioneCantieri'

type Cantiere = ClassificazioneCantiere & { id?: string; nome?: string }
const ordineNomi = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

// Le assegnazioni usano l'ID. Anteprima e riferimento documentale usano il nome.
export function opzioniCantieriFattura(cantieri: readonly Cantiere[], valore: 'id' | 'nome') {
  const inCorso: Cantiere[] = []
  const altri: Cantiere[] = []
  for (const c of cantieri) {
    if (gruppoHome(c) === 'in_corso') inCorso.push(c)
    else altri.push(c)
  }
  const perNome = (a: Cantiere, b: Cantiere) => ordineNomi.compare(a.nome?.trim() || '', b.nome?.trim() || '')
  return [
    { titolo: gruppiHome.in_corso, voci: inCorso },
    { titolo: 'Altri cantieri', voci: altri },
  ].filter(g => g.voci.length > 0).map(({ titolo, voci }) => (
    <optgroup key={titolo} label={titolo}>
      {voci.sort(perNome).map(c => <option key={c.id || c.nome} value={c[valore]}>{c.nome}</option>)}
    </optgroup>
  ))
}
