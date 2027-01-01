import type { ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { centesimi } from '../engines/contabilita-ditta/riepilogo'
import type { ArchivioIva } from '../engines/contabilita-ditta/prospettoIva'
import type { saldoCassa } from './saldoCassa'
import { seleziona, type Modello } from './contratti'
import { usciteAziendali } from './indicatoriDirezionali'

export function leggiEuro(valore: string, conSegno = false): number | null {
  const v = valore.trim()
  if (!conSegno && v.startsWith('-')) return null
  if (/^[+-]?\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(v)) return centesimi(v.replace(/\./g, '').replace(',', '.'))
  return /^[+-]?\d+(?:[.,]\d{1,2})?$/.test(v) ? centesimi(v.replace(',', '.')) : null
}

// TUIR art. 11, c. 1 e legge 199/2025 art. 1 c. 3. Solo periodo d'imposta 2026.
// Calcolo in centesimi con arrotondamento finale per la simulazione.
export function irpef2026(imponibile: number): number | null {
  if (!Number.isSafeInteger(imponibile) || imponibile < 0) return null
  const primo = BigInt(Math.min(imponibile, 2800000))
  const secondo = BigInt(Math.min(Math.max(0, imponibile - 2800000), 2200000))
  const terzo = BigInt(Math.max(0, imponibile - 5000000))
  return Number((primo * BigInt(23) + secondo * BigInt(33) + terzo * BigInt(43) + BigInt(50)) / BigInt(100))
}

// Ipotesi gestionale isolata. La dichiarazione e gli acconti extra non entrano nella base.
export function calcolaScenario(lordo: number | null, detrazioni: number | null) {
  const imponibile = lordo !== null && Number.isSafeInteger(lordo) ? Math.max(0, lordo) : null
  const lorda = imponibile === null ? null : irpef2026(imponibile)
  const netta = lorda !== null && detrazioni !== null && Number.isSafeInteger(detrazioni) && detrazioni >= 0
    ? Math.max(0, lorda - detrazioni) : null
  const utile = netto(lordo, netta)
  return { imponibile, lorda, netta, utile }
}

function netto(a: number | null, b: number | null) {
  if (a === null || b === null || !Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return null
  return Number.isSafeInteger(a - b) ? a - b : null
}

type Cassa = ReturnType<typeof saldoCassa>
export type Esclusioni = ReadonlyMap<string, { lordo: number; iva: number | null; sospese: number; righe: number }>
const nessuna: Esclusioni = new Map()

// Gli importi del registro sono per documento. Per un pagamento parziale si
// ripartisce il cumulativo una volta sola, senza riaprire o riscrivere il debito.
function proporzione(importo: number, parte: number, totale: number) {
  const base = BigInt(totale)
  return Number((BigInt(importo) * BigInt(parte) + base / BigInt(2)) / base)
}

function ripartoPagato(d: Modello, esclusioni: Esclusioni) {
  const perFattura = new Map<string, number>()
  let escluso = 0, sospeso = 0, parziali = 0
  for (const r of d.fornitori?.righe ?? []) {
    const id = String(r.fattura.id)
    const q = esclusioni.get(id)
    if (!r.pagato || !q) continue
    if (perFattura.has(id) || !r.totale || ![r.pagato,r.totale,q.lordo,q.sospese].every(Number.isSafeInteger) ||
        r.pagato < 0 || r.pagato > r.totale || q.lordo < 0 || q.lordo > r.totale ||
        q.sospese < 0 || q.sospese > q.lordo) return null
    const somma = proporzione(q.lordo, r.pagato, r.totale)
    perFattura.set(id, somma)
    escluso += somma
    sospeso += proporzione(q.sospese, r.pagato, r.totale)
    if (r.pagato < r.totale) parziali++
    if (!Number.isSafeInteger(escluso)) return null
  }
  return { escluso, sospeso, parziali, perFattura }
}
type Spesa = NonNullable<NonNullable<ExtraM1['spese']>['archivio']>['spese'][number]

// Dei versamenti con imposte miste o crediti non si presume alcuna ripartizione.
export function suddividiSpesa(s: Spesa, versato: number) {
  const f = s.documentale?.f24
  if (!f) {
    if (s.categoria === 'IRPEF' || s.categoria === 'IVA') return { escluso: versato, incerto: 0 }
    return { escluso: 0, incerto: s.categoria === 'F24' ? versato : 0 }
  }
  const tipi = f.componenti.filter(c => c.debito > 0).map(c => {
    const sezione = String(c.sezione ?? '').trim().toUpperCase()
    const codice = String(c.codice ?? '').trim()
    if (['INPS', 'INAIL'].includes(sezione)) return 'spesa'
    if (sezione === 'ERARIO') {
      if (/^(4001|4033|4034|600[1-9]|601[0-3]|603[1-5]|6099)$/.test(codice)) return 'imposta'
      if (codice === '1001') return 'spesa'
    }
    return 'incerto'
  })
  if (tipi.length && tipi.every(t => t === 'imposta')) return { escluso: versato, incerto: 0 }
  if (tipi.length && tipi.every(t => t === 'spesa')) return { escluso: 0, incerto: 0 }
  return { escluso: 0, incerto: versato }
}

// Margine gestionale su incassi e uscite note. I rimborsi sono già detratti nel
// prospetto delle fatture. Gli acconti IRPEF non sono detrazioni d'imposta.
export function baseRisultato(d: Modello, extra: ExtraM1, c: Cassa, iva: ArchivioIva | null,
  esclusioni: Esclusioni | null = nessuna) {
  const spese = extra.spese?.archivio?.spese
  if (!d.gestione || !c || !spese || c.personale === null || c.fornitori === null || c.spesePagate === null) return null
  const riparto = esclusioni && ripartoPagato(d, esclusioni)
  if (!riparto || !esclusioni || riparto.escluso > c.fornitori) return null
  const fornitori = c.fornitori - riparto.escluso
  const indice = new Map(spese.map(s => [s.id, s]))
  let imposte = 0, incerto = 0
  for (const r of seleziona(d, usciteAziendali).righe) {
    const s = indice.get(r.id)
    if (!s || r.importo === null) return null
    const voce = suddividiSpesa(s, r.importo)
    imposte += voce.escluso
    incerto += voce.incerto
  }
  const speseNette = c.spesePagate - imposte - incerto
  const uscite = c.personale + fornitori + speseNette
  const margine = netto(d.gestione.incassato, uscite)
  if (speseNette < 0 || margine === null) return null
  return { personale: c.personale, fornitori, riparto, speseNette, imposte, incerto,
    margine, uscite, ...ivaSulleQuote(d, iva, esclusioni) }
}

// Si stima la quota IVA soltanto sulle singole fatture incluse nel margine.
// In particolare l'IVA di un fornitore ancora da pagare non aumenta l'utile.
export function ivaSulleQuote(d: Modello, iva: ArchivioIva | null, esclusioni: Esclusioni = nessuna) {
  const assente = { ivaDocumento: null, ivaLimitata: true, ivaEsclusa: null }
  if (!d.gestione || !iva) return assente
  const indice = new Map(iva.documenti.map(r => [r.fonte + ':' + r.id, r]))
  const totali = new Map(d.gestione.documenti.map(r => [r.fonte + ':' + r.id, r.importo]))
  let ivaLimitata = false
  function quota(chiave: string, importo: number | null, totale?: number | null) {
    const doc = indice.get(chiave)
    if (!doc || doc.iva === null || !Number.isSafeInteger(doc.iva) ||
        !totale || !Number.isSafeInteger(totale) || importo === null || !Number.isSafeInteger(importo) ||
        Math.sign(importo) !== Math.sign(totale) || Math.abs(importo) > Math.abs(totale) ||
        Math.abs(doc.iva) > Math.abs(totale) || (doc.iva && Math.sign(doc.iva) !== Math.sign(totale))) return null
    if (doc.limitato || importo !== totale) ivaLimitata = true
    const base = BigInt(Math.abs(totale))
    return Math.sign(doc.iva) * Number((BigInt(Math.abs(doc.iva)) * BigInt(Math.abs(importo)) + base / BigInt(2)) / base)
  }
  let differenza = 0, ivaEsclusa = 0
  for (const r of d.gestione.righe) {
    if (r.fonte === 'acconti_cantiere') continue
    const chiave = r.fonte + ':' + r.id
    const n = quota(chiave, r.importo, totali.get(chiave))
    if (n === null) return assente
    differenza += n
    if (!Number.isSafeInteger(differenza)) return assente
  }
  for (const r of d.fornitori.righe) {
    if (!r.pagato) continue
    const chiave = 'fatture_fornitori:' + r.fattura.id
    let n = quota(chiave, r.pagato, r.totale)
    const esclusa = esclusioni.get(String(r.fattura.id))
    if (esclusa) {
      const intera = indice.get(chiave)?.iva
      if (n === null || intera == null || !r.totale || r.totale <= 0 || esclusa.iva === null ||
          !Number.isSafeInteger(esclusa.iva) || esclusa.iva < 0 || esclusa.iva > intera) return assente
      // L'IVA aziendale residua mantiene la propria aliquota anche con più
      // aliquote nella stessa fattura. Il prospetto documentale resta integrale.
      const aziendale = proporzione(intera - esclusa.iva, r.pagato, r.totale)
      ivaEsclusa += n - aziendale
      n = aziendale
      if (!Number.isSafeInteger(ivaEsclusa)) return assente
    }
    if (n === null) { ivaLimitata = true; continue }
    differenza -= n
    if (!Number.isSafeInteger(differenza)) return assente
  }
  return { ivaDocumento: differenza, ivaLimitata, ivaEsclusa }
}

export function utileRettificato(base: ReturnType<typeof baseRisultato>, costiMisti: number | null,
  iva: number | null, rettifica: number | null) {
  if (!base || costiMisti === null || costiMisti < 0 || costiMisti > base.incerto || rettifica === null) return null
  return netto(netto(netto(base.margine, costiMisti), iva), -rettifica)
}
