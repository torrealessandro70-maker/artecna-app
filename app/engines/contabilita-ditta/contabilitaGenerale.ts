import { centesimi, dataValida, importoDocumentoFirmato, testo, type Fonti, type Lettura, type Periodo, type Riga } from './riepilogo'
import { costruisciQuadratura } from './quadratura'
import { quadroFornitori } from './pagamentiSemplici'
import type { LetturaContiIncassi } from './contiDaVerificare'
import type { ScadenzaPersistita } from './scadenziarioPersistenza'
import { costoStoricoRapporto } from './costoPersonale'
import { pagamentoDocumentatoSpesa, raggruppaControlli, type ArchivioSpese } from './speseAziendali'

export const FONTI_M1 = ['spese_impresa', 'fatture_fornitori_righe', 'rapportini', 'rapportino_prestazioni', 'timbrature'] as const
export type FonteM1 = typeof FONTI_M1[number]
export type ExtraM1 = Record<FonteM1, Lettura> & { scadenze: { righe: readonly ScadenzaPersistita[]; errore: string }; spese?: { archivio: ArchivioSpese | null; errore: string } }
export type CategoriaM1 = 'Fatture clienti' | 'Acquisti documentati' | 'Incassi verificati datati' | 'Pagamenti operai datati' | 'Maturato operai storico' | 'Classificazioni spese' | 'Scadenze previste' | 'Pagamenti fornitori dichiarati' | 'Acconti contrattuali' | 'Incassi storici separati' | 'Debiti fornitori separati' | 'Scadenze fuori previsione' | 'Spese autonome: costi gestionali' | 'Spese autonome: impegni separati' | 'Spese autonome: pagato dichiarato' | 'Spese autonome: collegamenti' | 'Spese autonome: uscite documentate datate'
export type MovimentoM1 = { id: string; fonte: string; categoria: CategoriaM1; descrizione: string; data: string | null; importo: number | null; criterio: string; sommabile: boolean; periodoGestionale?: Periodo }
export const extraM1Vuoto = (): ExtraM1 => {
  const vuota = (): Lettura => ({ stato: 'caricamento', righe: [] })
  return { spese_impresa: vuota(), fatture_fornitori_righe: vuota(), rapportini: vuota(), rapportino_prestazioni: vuota(), timbrature: vuota(), scadenze: { righe: [], errore: 'Scadenziario in caricamento' } }
}
const pronta = (l: Lettura) => l.stato === 'pronta' && !l.limite
const nel = (data: string, p: Periodo) => data >= p.da && data <= p.a

/** Proiezione di sola consultazione. Assi separati: nessuna somma tra costo, pagamento e classificazione. */
export function contabilitaGenerale(fonti: Fonti, extra: ExtraM1, periodo: Periodo, incassi: LetturaContiIncassi | null = null) {
  if (!dataValida(periodo.da) || !dataValida(periodo.a) || periodo.da > periodo.a || Number(periodo.a.slice(0, 4)) - Number(periodo.da.slice(0, 4)) > 20) throw Error('Scegli un intervallo valido, non superiore a ventuno anni.')
  const avvisi: string[] = [], movimenti: MovimentoM1[] = []
  for (const [fonte, lettura] of Object.entries({ ...fonti, ...Object.fromEntries(FONTI_M1.map(f => [f, extra[f]])) })) if (!pronta(lettura)) avvisi.push(`${fonte}: ${lettura.limite || 'lettura incompleta o non disponibile'}`)
  if (extra.scadenze.errore) avvisi.push(extra.scadenze.errore)
  if (extra.spese?.errore) avvisi.push(extra.spese.errore)
  const uniche = (righe: readonly Riga[], fonte: string) => {
    const conta = new Map<string, number>(); for (const r of righe) conta.set(testo(r.id), (conta.get(testo(r.id)) || 0) + 1)
    return righe.filter(r => { const ok = !!testo(r.id) && conta.get(testo(r.id)) === 1; if (!ok) avvisi.push(`${fonte}: identità mancante o duplicata, esclusa dal subtotal.`); return ok })
  }
  const aggiungi = (r: Riga, fonte: string, categoria: CategoriaM1, importo: number | null, data: unknown, criterio: string, sommabile = true, periodoGestionale?: Periodo) => {
    const valida = dataValida(data), d = valida ? testo(data) : null
    if (d && !nel(d, periodo)) return
    if (importo === null || !Number.isSafeInteger(importo)) { importo = null; avvisi.push(`${fonte}/${testo(r.id)}: importo non determinabile.`) }
    movimenti.push({ id: testo(r.id), fonte, categoria, descrizione: testo(r.numero_fattura || r.descrizione || r.fornitore || r.operaio_nome || r.cliente) || categoria, data: d, importo, criterio, sommabile, ...(periodoGestionale ? { periodoGestionale } : {}) })
  }
  for (const r of uniche(fonti.fatture_emesse.righe, 'fatture_emesse')) aggiungi(r, 'fatture_emesse', 'Fatture clienti', importoDocumentoFirmato(r, 'totale'), r.data_fattura, 'Data documento; fatturato lordo, non incasso.')
  for (const r of uniche(fonti.fatture_fornitori.righe, 'fatture_fornitori')) aggiungi(r, 'fatture_fornitori', 'Acquisti documentati', importoDocumentoFirmato(r, 'importo_totale'), r.data_fattura, 'Data documento; note di credito con segno, non pagamento o costo di competenza definitivo.')
  for (const r of uniche(fonti.pagamenti_operai.righe, 'pagamenti_operai')) aggiungi(r, 'pagamenti_operai', 'Pagamenti operai datati', centesimi(r.importo), r.data_pagamento, 'Pagamento registrato; non aggiunto al maturato.')
  for (const r of uniche(fonti.acconti_cantiere.righe, 'acconti_cantiere')) aggiungi(r, 'acconti_cantiere', 'Acconti contrattuali', centesimi(r.importo), r.data_incasso, 'Registro contrattuale: base imponibile/lorda da verificare nel dettaglio originale. Non aggiunto agli incassi.', false)
  for (const r of uniche(fonti.incassi_non_fatturati.righe, 'incassi_non_fatturati')) aggiungi(r, 'incassi_non_fatturati', 'Incassi storici separati', centesimi(r.importo), r.data_incasso, 'Fonte storica distinta: possibile sovrapposizione con acconti o incassi verificati, non sommata.', false)
  const allineati = incassi?.dati && !incassi.errore && incassi.da === periodo.da && incassi.a === periodo.a
  if (allineati) for (const r of incassi.dati!.righe) aggiungi(r, 'incassi_lordi_clienti', 'Incassi verificati datati', r.totale, r.data, 'Data effettiva del movimento verificato; quote e acconti non aggiunti nuovamente.')
  else avvisi.push('Incassi datati: lettura verificata non disponibile per questo intervallo. Nessuna data fattura usata come data incasso.')
  const fatture = new Map(fonti.fatture_fornitori.righe.map(r => [testo(r.id), r]))
  const righeFattura = new Map(extra.fatture_fornitori_righe.righe.map(r => [testo(r.id), r]))
  for (const r of uniche(extra.spese_impresa.righe, 'spese_impresa')) {
    const riga = righeFattura.get(testo(r.riga_fattura_id)), collegata = fatture.has(testo(r.fattura_id)) && riga?.fattura_id === r.fattura_id
    if (!collegata) avvisi.push(`spese_impresa/${testo(r.id)}: collegamento da verificare; nessun nuovo costo presunto.`)
    aggiungi(r, 'spese_impresa', 'Classificazioni spese', centesimi(r.importo), r.data_documento, `${testo(r.categoria)} — classificazione del documento, mai sommata agli acquisti o ai flussi.`, false)
  }
  const rapporti = uniche(extra.rapportini.righe, 'rapportini'), prestazioni = uniche(extra.rapportino_prestazioni.righe, 'rapportino_prestazioni')
  const attive = prestazioni.filter(r => r.rimossa_at === null)
  const rapportiMap = new Map(rapporti.map(r => [testo(r.id), r]))
  for (const id of new Set(attive.map(r => testo(r.rapportino_id)))) {
    const gruppo = attive.filter(r => r.rapportino_id === id), rapporto = rapportiMap.get(id)
    const valore = rapporto?.versione_prestazioni === 1 ? costoStoricoRapporto(gruppo) : null
    aggiungi({ id, descrizione: `Rapportino · ${gruppo.length} prestazioni attive` }, 'rapportino_prestazioni', 'Maturato operai storico', valore, rapporto?.data, `Somma ore × costo orario storico, arrotondata una volta per rapportino. Stato operativo ${testo(rapporto?.stato_operativo) || 'non classificato'}; eventuali bozze sono provvisorie. Costo interno, non costo previdenziale/contributivo complessivo né pagamento.`)
  }
  const prestazioniIds = new Set(prestazioni.map(r => testo(r.id)))
  for (const t of uniche(extra.timbrature.righe, 'timbrature')) {
    if (dataValida(t.data) && !nel(testo(t.data), periodo)) continue
    if (prestazioniIds.has(testo(t.prestazione_rapportino_id))) continue
    avvisi.push(`timbrature/${testo(t.id)}: presenza legacy senza collegamento strutturato verificabile; non sommata, costo storico da verificare.`)
  }
  const fornitori = quadroFornitori(fonti.fatture_fornitori.righe, fonti.pagamenti_fornitori.righe, periodo)
  for (const r of uniche(fornitori.orfani, 'pagamenti_fornitori')) aggiungi(r, 'pagamenti_fornitori', 'Debiti fornitori separati', centesimi(r.importo_pagato), null, 'Debito manuale o fattura non disponibile nella lettura: cumulativo non aggiunto ai pagamenti delle fatture. Non attribuito arbitrariamente a un periodo.', false)
  for (const r of fornitori.righe) {
    if (r.problema) { avvisi.push(`fattura fornitori/${testo(r.fattura.id)}: ${r.problema}`); continue }
    const dichiarazione = r.debito?.dichiarazione_titolare as Record<string, unknown> | null
    // Un cumulativo non è una serie di movimenti. La sua data facoltativa non prova l'intera cronologia.
    aggiungi({ ...r.fattura, id: r.debito?.id || r.fattura.id }, 'pagamenti_fornitori', 'Pagamenti fornitori dichiarati', r.pagato, null, `Cumulativo gestionale sulle fatture del periodo; data dichiarata ${testo(dichiarazione?.data_effettiva) || 'assente'}. Non movimento bancario né competenza mensile.`, false)
  }
  for (const s of extra.scadenze.righe) {
    if (s.archiviataAt || !s.includiNeiTotali || s.stato === 'Pagato') {
      aggiungi({ id: s.id, descrizione: `${s.tipo} · ${s.periodo}` }, 'scadenziario', 'Scadenze fuori previsione', s.importoCentesimi, s.dataScadenza, `Stato ${s.stato}${s.archiviataAt ? ', archiviata' : ''}; ${s.includiNeiTotali ? 'non aperta' : 'esclusa dai totali'}. Annotazione pagata ${s.importoPagato ?? 'non disponibile'}, data ${s.dataPagamento ?? 'assente'}. Non aggiunta a pagamenti o costi.`, false)
      continue
    }
    aggiungi({ id: s.id, descrizione: `${s.tipo} · ${s.periodo}` }, 'scadenziario', 'Scadenze previste', s.importoCentesimi, s.dataScadenza, 'Importo previsto aperto; non costo né pagamento. Annotazioni di pagamento consultabili nello scadenziario.')
  }
  const quadratura = costruisciQuadratura(fonti, periodo, incassi)
  for (const s of (extra.spese?.errore ? [] : extra.spese?.archivio?.spese) || []) {
    if (s.archiviata) continue
    const r = { id: s.id, descrizione: `${s.categoria} · ${s.descrizione}` }
    if (s.fonte === 'autonoma' && s.scadenza && s.stato !== 'Interamente pagata') aggiungi(r, 'spese_autonome', 'Scadenze previste', s.importo - (s.pagato ?? 0), s.scadenza, 'Scadenza inserita nella spesa autonoma: impegno residuo noto o previsto, non pagamento. Nessuna scadenza fiscale dedotta o notifica automatica.')
    const competenzaNelPeriodo = s.dal <= periodo.a && s.al >= periodo.da
    if (s.fonte !== 'autonoma') { if (competenzaNelPeriodo) aggiungi(r, 'spese_autonome', 'Spese autonome: collegamenti', s.importo, s.dal, `Fonte ${s.fonte}: già conteggiata altrove, nessun nuovo costo o pagamento.`, false); continue }
    const pagamento = pagamentoDocumentatoSpesa(s)
    if (pagamento.data && pagamento.importo > 0) aggiungi(r, 'spese_autonome', 'Spese autonome: uscite documentate datate', pagamento.importo, pagamento.data, pagamento.motivo)
    if (!competenzaNelPeriodo) continue
    const data = s.dal === s.al ? s.dal : null
    if (!data) avvisi.push(`spese_autonome/${s.id}: periodo ${s.dal} → ${s.al}, importo non ripartito arbitrariamente nei mesi.`)
    aggiungi(r, 'spese_autonome', s.trattamento === 'costo_gestionale' ? 'Spese autonome: costi gestionali' : 'Spese autonome: impegni separati', s.importo, data, `Competenza dichiarata ${s.dal} → ${s.al}; deducibilità non accertata. Non sommata agli acquisti documentali.`, true, { da: s.dal, a: s.al })
    if (pagamento.nonDatato === null || pagamento.nonDatato > 0) aggiungi(r, 'spese_autonome', 'Spese autonome: pagato dichiarato', pagamento.nonDatato, null, `Quota del cumulativo non attribuibile temporalmente; data dichiarata ${s.dataPagamento || 'non conosciuta'}. ${pagamento.motivo} Non aggiunta ai pagamenti fornitori.`, false)
  }
  const anni = Array.from({ length: Number(periodo.a.slice(0, 4)) - Number(periodo.da.slice(0, 4)) + 1 }, (_, i) => Number(periodo.da.slice(0, 4)) + i)
  const somma = (categoria: CategoriaM1, filtro: (m: MovimentoM1) => boolean) => {
    const righe = movimenti.filter(m => m.categoria === categoria && m.sommabile && filtro(m))
    const importo = righe.reduce((n, r) => n + (r.importo ?? 0), 0)
    if (!Number.isSafeInteger(importo)) throw Error('Totale oltre la precisione verificabile: consultazione interrotta, nessuna scrittura.')
    return { importo, incompleti: righe.filter(r => r.importo === null).length, numero: righe.length }
  }
  const mesi = anni.flatMap(anno => Array.from({ length: 12 }, (_, i) => {
    const mese = `${anno}-${String(i + 1).padStart(2, '0')}`
    const selezionato = `${mese}-01` <= periodo.a && `${mese}-${new Date(Date.UTC(anno, i + 1, 0)).getUTCDate()}` >= periodo.da
    return { mese, selezionato, fatturato: somma('Fatture clienti', m => m.data?.startsWith(mese) === true), acquisti: somma('Acquisti documentati', m => m.data?.startsWith(mese) === true), incassi: somma('Incassi verificati datati', m => m.data?.startsWith(mese) === true), operai: somma('Pagamenti operai datati', m => m.data?.startsWith(mese) === true), maturato: somma('Maturato operai storico', m => m.data?.startsWith(mese) === true), previsioni: somma('Scadenze previste', m => m.data?.startsWith(mese) === true), spese: somma('Spese autonome: costi gestionali', m => m.data?.startsWith(mese) === true), impegni: somma('Spese autonome: impegni separati', m => m.data?.startsWith(mese) === true), usciteSpese: somma('Spese autonome: uscite documentate datate', m => m.data?.startsWith(mese) === true) }
  }))
  const totaliAnnuali = anni.map(anno => {
    const righe = mesi.filter(m => m.mese.startsWith(String(anno)))
    const totale = (k: keyof Omit<typeof mesi[number], 'mese' | 'selezionato'>) => {
      const importo = righe.reduce((n, m) => n + m[k].importo, 0)
      if (!Number.isSafeInteger(importo)) throw Error('Totale annuale oltre la precisione verificabile.')
      return { importo, incompleti: righe.reduce((n, m) => n + m[k].incompleti, 0) }
    }
    const competenza = (m: MovimentoM1) => !!m.periodoGestionale && m.periodoGestionale.da >= `${anno}-01-01` && m.periodoGestionale.a <= `${anno}-12-31` && m.periodoGestionale.da >= periodo.da && m.periodoGestionale.a <= periodo.a
    return { anno, fatturato: totale('fatturato'), acquisti: totale('acquisti'), incassi: totale('incassi'), operai: totale('operai'), maturato: totale('maturato'), previsioni: totale('previsioni'), spese: somma('Spese autonome: costi gestionali', competenza), impegni: somma('Spese autonome: impegni separati', competenza), usciteSpese: totale('usciteSpese') }
  })
  const disponibilita = { fatturato: pronta(fonti.fatture_emesse), acquisti: pronta(fonti.fatture_fornitori), incassi: !!allineati, operai: pronta(fonti.pagamenti_operai), maturato: pronta(extra.rapportini) && pronta(extra.rapportino_prestazioni) && pronta(extra.timbrature), previsioni: !extra.scadenze.errore, spese: !!extra.spese?.archivio && !extra.spese.errore, impegni: !!extra.spese?.archivio && !extra.spese.errore, usciteSpese: !!extra.spese?.archivio && !extra.spese.errore }
  const periodiGestionali = movimenti.filter(m => !m.data && m.periodoGestionale)
  return { movimenti, mesi, anni, totaliAnnuali, periodiGestionali, avvisi: [...new Set(avvisi)], controlli: raggruppaControlli([...new Set(avvisi)]), personale: { rapportiLetti: rapporti.length, rapportiConAttive: new Set(attive.map(r => testo(r.rapportino_id))).size, rapportiSoloRimossi: rapporti.filter(r => !attive.some(p => p.rapportino_id === r.id)).length, prestazioniAttive: attive.length, prestazioniRimosse: prestazioni.length - attive.length }, quadratura, fornitori, disponibilita, fornitoriCompleti: pronta(fonti.fatture_fornitori) && pronta(fonti.pagamenti_fornitori), senzaData: movimenti.filter(m => !m.data && !m.periodoGestionale), somma }
}
