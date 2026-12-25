import type { MovimentoM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { dataValida, importoDocumentoFirmato, testo, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { HomeSnapshot } from '../home/data'
import { prospetto, type Archivio, type Cantiere, type indicizza } from '../home/registroBluenext'
import type { Modello } from './contratti'
import { incassiDashboard } from './incassiDashboard'

export type LetturaGestione = {
  docs: Awaited<ReturnType<typeof indicizza>>
  archivio: Archivio
  impresa: string
  cantieri: Cantiere[]
}
export type QuotaGestione = 'totale' | 'fatture' | 'extra' | 'documenti'
export type TotaliGestionali = ReturnType<typeof totaliGestionali>

function somma(righe: MovimentoM1[]) {
  let totale = 0
  for (const r of righe) {
    if (r.importo === null || !Number.isSafeInteger(r.importo) || !Number.isSafeInteger(totale + r.importo))
      throw Error('Importo del movimento non verificabile.')
    totale += r.importo
  }
  return totale
}

// Il totale viene sempre dal prospetto della Home. Le righe servono a spiegare
// lo stesso importo nel grafico e nel dettaglio, senza aggiungere i bonifici datati.
export function totaliGestionali(lettura: LetturaGestione, snapshot: HomeSnapshot, periodo: Periodo, d: Modello) {
  const { docs, archivio, impresa, cantieri } = lettura
  const fonti = snapshot.fonti.fatture_emesse
  const q = d.quadratura
  const incassi = incassiDashboard(snapshot.incassi, periodo)
  if (!dataValida(periodo.da) || !dataValida(periodo.a) || periodo.da > periodo.a ||
      !incassi || incassi.totale !== q.finanziario?.verificato || incassi.collegato !== q.finanziario.attribuito)
    throw Error('Aggiorna gli incassi per il periodo selezionato.')
  if (!impresa || fonti.righe.some(r => r.contabilita_impresa_id !== impresa))
    throw Error('Impresa dei documenti non univoca.')
  const p = prospetto(docs, archivio, snapshot, periodo, q, cantieri)
  if (p.parziali.length) throw Error('Un acconto ha una data incerta. Estendi il periodo a tutto il suo intervallo.')
  if (p.totale === null || p.incassato === null) throw Error('Incassi sulle fatture da verificare.')

  const perId = new Map(fonti.righe.filter(r => dataValida(r.data_fattura) &&
    r.data_fattura >= periodo.da && r.data_fattura <= periodo.a).map(r => [testo(r.id), r]))
  if (perId.size !== q.righe.length) throw Error('Il periodo delle fatture è cambiato.')
  const storiche = new Set(p.righe.filter(r => r.storico && r.id).map(r => r.id))
  const righe: MovimentoM1[] = [], documenti: MovimentoM1[] = []
  for (const r of q.righe) {
    const doc = perId.get(r.id)
    if (!doc || doc.data_fattura !== r.data || testo(doc.numero_fattura) !== r.numero ||
        r.totale === null || r.totale !== importoDocumentoFirmato(doc, 'totale') ||
        r.utilizzato === null || r.utilizzato < 0)
      throw Error('Verifica la copertura delle fatture.')
    const storica = storiche.has(r.id)
    const rimborso = r.totale < 0
    const coperto = Math.max(r.utilizzato, r.dichiaratoTitolare ?? 0)
    if (!Number.isSafeInteger(coperto) || coperto > Math.abs(r.totale)) throw Error('Quota incassata incoerente.')
    const documento: MovimentoM1 = {
      id: r.id, fonte: 'fatture_emesse', categoria: 'Fatture clienti', data: r.data, importo: r.totale, sommabile: true,
      descrizione: [rimborso ? 'Nota di credito ' + r.numero : 'Fattura ' + r.numero, r.cliente].filter(Boolean).join(' · '),
      criterio: 'Valore lordo alla data del documento, indipendentemente dallo stato di incasso.',
    }
    documenti.push(documento)
    const importo = storica ? r.totale : rimborso ? -coperto : coperto
    if (!importo) continue
    righe.push({
      ...documento, importo,
      criterio: storica ? 'Fattura dichiarata saldata nello storico. Conta una volta alla data del documento.'
        : rimborso ? 'Rimborso gestionale alla data della nota di credito.'
        : 'Importo incassato alla data del documento, con quote e dichiarazioni già riconciliate.',
    })
  }
  for (const r of p.nuove) {
    const documento: MovimentoM1 = {
      id: r.idSdi, fonte: 'bluenext', categoria: 'Fatture clienti', data: r.data, importo: r.importo, sommabile: true,
      descrizione: 'Fattura ' + r.numero + ' · ' + r.cliente + ' · Provvisoria',
      criterio: 'Importo lordo dal report Bluenext. Documento XML ancora da importare.',
    }
    documenti.push(documento)
    if (r.storico) righe.push({
      ...documento,
      criterio: 'Storico dichiarato saldato alla data della fattura. Documento XML ancora da importare.',
    })
  }
  if (somma(documenti) !== p.lordo) throw Error('Il totale dei documenti emessi non coincide con la Home.')
  if (somma(righe) !== p.incassato) throw Error('Le righe delle fatture non coincidono con il riepilogo.')
  const numeroFatture = righe.filter(r => (r.importo ?? 0) > 0).length
  for (const r of p.extra) {
    righe.push({
      id: r.id, fonte: 'acconti_cantiere', categoria: 'Acconti contrattuali', data: r.data, importo: r.importo,
      sommabile: true, descrizione: [r.nome, r.descrizione, r.metodo].join(' · '),
      criterio: r.data ? 'Incasso aggiuntivo distinto dalle fatture, per data di incasso.'
        : 'Acconto aggiuntivo dal ' + r.dal + ' al ' + r.al + '. Il giorno è da verificare.',
      ...(!r.data && { periodoGestionale: { da: r.dal!, a: r.al! } }),
    })
  }
  if (somma(righe) !== p.totale) throw Error('Il dettaglio non coincide con gli incassi della Home.')
  return { totale: p.totale, incassato: p.incassato, contante: p.contante, bonifici: p.bonifici,
    numeroFatture, numeroAcconti: p.extra.length, righe, documenti }
}

export function selezionaGestione(t: TotaliGestionali | null, quota: QuotaGestione, mese?: string) {
  const righe: MovimentoM1[] = [], nonDatati: MovimentoM1[] = []
  if (!t || mese !== undefined && !/^\d{4}(-0[1-9]|-1[0-2])?$/.test(mese))
    return { righe, centesimi: null, nonDatati, incompleti: 0 }
  for (const r of quota === 'documenti' ? t.documenti : t.righe) {
    if (quota === 'fatture' && r.fonte === 'acconti_cantiere' || quota === 'extra' && r.fonte !== 'acconti_cantiere') continue
    if (!mese || r.data?.startsWith(mese)) righe.push(r)
    else if (r.periodoGestionale) {
      // Un intervallo a cavallo di due mesi non viene ripartito arbitrariamente.
      const da = r.periodoGestionale.da.slice(0, mese.length), a = r.periodoGestionale.a.slice(0, mese.length)
      if (da === mese && a === mese) righe.push(r)
      else if (da <= mese && a >= mese) nonDatati.push(r)
    }
  }
  return { righe, centesimi: nonDatati.length ? null : somma(righe), nonDatati, incompleti: nonDatati.length }
}
