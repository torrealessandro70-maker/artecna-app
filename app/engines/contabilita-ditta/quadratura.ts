import { situazioneDichiarata } from './dichiarazioniIncassi'
import type { FatturaImpresa } from './incassiImpresa'
import { centesimi, dataValida, importoDocumentoFirmato, testo, type Fonti, type Periodo } from './riepilogo'
import type { LetturaContiIncassi } from './contiDaVerificare'
import type { RiepilogoIncassi } from './incassiFatturazione'

/** Financial allocations never depend on fiscal validity. No consolidation of legacy cash. */
export function coperturaFinanziaria(dati: RiepilogoIncassi) {
  let attribuito = 0, disponibile = 0
  const ids = new Set<string>()
  for (const r of dati.righe) {
    let usato = 0
    for (const q of r.quote) {
      if (ids.has(q.id)) throw Error('Quota ripetuta: rileggere le fonti.')
      ids.add(q.id)
      const n = centesimi(q.importo)
      if (n === null || n <= 0) throw Error('Importo quota non verificabile.')
      if (!q.revocata) usato += n
    }
    if (!Number.isSafeInteger(usato) || usato > r.totale) throw Error('Quote superiori al pagamento.')
    attribuito += usato; disponibile += r.totale - usato
  }
  if (!Number.isSafeInteger(attribuito + disponibile) || attribuito + disponibile !== dati.totale) throw Error('Quadratura finanziaria non verificabile.')
  return { verificato: dati.totale, attribuito, disponibile }
}

export function costruisciQuadratura(fonti: Fonti, periodo: Periodo, lettura: LetturaContiIncassi | null) {
  if (!dataValida(periodo.da) || !dataValida(periodo.a) || periodo.da > periodo.a) throw Error('Periodo non valido.')
  const pronta = fonti.fatture_emesse.stato === 'pronta' && !fonti.fatture_emesse.limite
  const allineata = !!lettura?.dati && !lettura.errore && lettura.da === periodo.da && lettura.a === periodo.a
  let finanziario: { verificato: number; attribuito: number | null; disponibile: number | null } | null = null
  let erroreFinanziario = ''
  if (allineata) { try { finanziario = coperturaFinanziaria(lettura.dati!) } catch { erroreFinanziario = 'Fonte incassi incoerente: conteggi finanziari non determinabili; i documenti mantengono il proprio totale.' } }
  const ids = new Set<string>(), quote = new Map<string, number>()
  if (finanziario) for (const r of lettura!.dati!.righe) for (const q of r.quote) {
    if (!q.revocata) quote.set(q.fattura_id, (quote.get(q.fattura_id) ?? 0) + centesimi(q.importo)!)
  }
  let rimborsiConsolidati = 0, consolidato = 0, nonSovrapposto = 0, residuoGestionale = 0, sovrapposto = 0, quoteDocumentali = 0, coperturaCompleta = pronta
  let titolare = 0, senzaData = 0, daCompletare = 0, dichiarazioniNote = 0, rimborsiDichiarati = 0
  let lordo = 0, storico = 0, completa = pronta, storicoCompleto = pronta, quoteIncoerenti = false
  const righe = fonti.fatture_emesse.righe.filter(r => !dataValida(r.data_fattura) || r.data_fattura >= periodo.da && r.data_fattura <= periodo.a).map(r => {
    const id = testo(r.id), totale = importoDocumentoFirmato(r, 'totale'), dichiarato = centesimi(r.importo_incassato)
    const problemi: string[] = []
    if (!id || ids.has(id)) problemi.push('Identità mancante o ripetuta')
    ids.add(id)
    if (!dataValida(r.data_fattura)) problemi.push('Data mancante o non valida')
    if (totale === null) problemi.push('Importo documentale non verificabile')
    if (problemi.length) { completa = false; storicoCompleto = false }
    const copertura = r.quote_finanziarie_impresa as { quote: FatturaImpresa['quote']; impronta: string } | undefined
    const quoteComplete = !!copertura && /^[a-f0-9]{64}$/.test(copertura.impronta) && Array.isArray(copertura.quote)
    const utilizzato = quoteComplete ? copertura.quote.filter(q => !q.revocata).reduce((n, q) => n + (centesimi(q.importo) ?? NaN), 0) : finanziario ? quote.get(id) ?? 0 : null
    if (!quoteComplete || utilizzato === null || !Number.isSafeInteger(utilizzato)) coperturaCompleta = false
    if (totale !== null && utilizzato !== null && utilizzato > Math.abs(totale)) { problemi.push('Quote superiori al documento'); quoteIncoerenti = true }
    if (totale !== null && totale >= 0 && (dichiarato === null || dichiarato < 0 || dichiarato > totale)) { problemi.push('Incassato storico non verificabile'); storicoCompleto = false }
    if (totale !== null) lordo += totale
    if (dichiarato !== null && dichiarato >= 0 && totale !== null && dichiarato <= totale) storico += dichiarato
    const dichiarazione = r.contabilita_dichiarazione as FatturaImpresa['dichiarazione']
    const situazione = situazioneDichiarata({ totale: totale === null ? null : totale / 100, storico_dichiarato: dichiarato === null ? null : dichiarato / 100, dichiarazione,
      quote: utilizzato && utilizzato > 0 ? [{ id: 'riepilogo', incasso_id: 'riepilogo', importo: utilizzato / 100, revocata: false, direzione: totale !== null && totale < 0 ? 'rimborso' : 'incasso' }] : [] })
    if (totale !== null && totale >= 0) {
      if (quoteComplete && utilizzato !== null && Number.isSafeInteger(utilizzato) && utilizzato <= totale) {
        quoteDocumentali += utilizzato
        if (situazione.dichiarato !== null || utilizzato === totale) {
          const dichiaratoNoto = situazione.dichiarato ?? 0
          const netto = Math.max(0, dichiaratoNoto - utilizzato)
          nonSovrapposto += netto; sovrapposto += Math.min(dichiaratoNoto, utilizzato)
          consolidato += utilizzato + netto; residuoGestionale += totale - utilizzato - netto
        } else coperturaCompleta = false
      } else coperturaCompleta = false
      if (situazione.dichiarato !== null) { titolare += situazione.dichiarato; dichiarazioniNote++ }
      if (situazione.senzaData) senzaData += Math.max(0, (situazione.dichiarato ?? 0) - (utilizzato ?? 0))
    }
    if (totale !== null && totale < 0) {
      if (situazione.dichiarato !== null) rimborsiDichiarati += situazione.dichiarato
      if (quoteComplete && utilizzato !== null && (situazione.dichiarato !== null || utilizzato === Math.abs(totale))) { const rimborso = Math.max(utilizzato, situazione.dichiarato ?? 0); rimborsiConsolidati += rimborso; consolidato -= rimborso }
      else coperturaCompleta = false
    }
    if (situazione.daCompletare) daCompletare++
    // A partial-period payment snapshot cannot prove that the remaining debt is unpaid.
    const residuo = totale !== null && utilizzato === Math.abs(totale) ? 0 : null
    return { id, numero: testo(r.numero_fattura), data: testo(r.data_fattura), cliente: testo(r.cliente), cantiereId: testo(r.cantiere_id), totale, dichiarato, dichiaratoTitolare: situazione.dichiarato, dichiaratoNonSovrapposto: quoteComplete && situazione.dichiarato !== null && utilizzato !== null ? Math.max(0, situazione.dichiarato - utilizzato) : null, residuoDichiarato: situazione.residuoDichiarato, utilizzato, residuo, problemi }
  })
  if (quoteIncoerenti && finanziario) { finanziario = { ...finanziario, attribuito: null, disponibile: null }; erroreFinanziario = 'Quote superiori ai documenti: incassi registrati distinti da riconciliazione e disponibilità non determinabili.' }
  const ricevute = fonti.fatture_fornitori
  let ricevuteConSegno = 0, ricevuteComplete = ricevute.stato === 'pronta' && !ricevute.limite
  const ricevuteIds = new Set<string>()
  for (const r of ricevute.righe) {
    if (!dataValida(r.data_fattura)) { ricevuteComplete = false; continue }
    if (r.data_fattura < periodo.da || r.data_fattura > periodo.a) continue
    const n = importoDocumentoFirmato(r, 'importo_totale'), id = testo(r.id)
    if (n === null || !id || ricevuteIds.has(id)) ricevuteComplete = false
    else ricevuteConSegno += n
    ricevuteIds.add(id)
  }
  const gestionaleCompleto = completa && coperturaCompleta && !quoteIncoerenti && [consolidato, nonSovrapposto, residuoGestionale, quoteDocumentali].every(Number.isSafeInteger)
  return { rimborsiConsolidati: gestionaleCompleto ? rimborsiConsolidati : null, consolidato: gestionaleCompleto ? consolidato : null, dichiaratoNonSovrapposto: gestionaleCompleto ? nonSovrapposto : null, residuoGestionale: gestionaleCompleto ? residuoGestionale : null, quoteDocumentali: gestionaleCompleto ? quoteDocumentali : null, sovrapposto, righe, titolare: pronta && (dichiarazioniNote > 0 || !righe.length) ? titolare : null, rimborsiDichiarati, dichiaratiSenzaData: senzaData, informazioniDaCompletare: daCompletare, lordo: completa && Number.isSafeInteger(lordo) ? lordo : null, storico: storicoCompleto && Number.isSafeInteger(storico) ? storico : null, finanziario,
    ricevuteConSegno: ricevuteComplete && Number.isSafeInteger(ricevuteConSegno) ? ricevuteConSegno : null,
    credito: null, avviso: erroreFinanziario || (allineata ? 'Quote finanziarie distinte dalla copertura fiscale. Gli storici dichiarati non vengono sommati agli incassi verificati.' : 'Allinea il periodo degli incassi per confrontare i movimenti: nessuno zero sostitutivo.') }
}
