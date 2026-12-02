/** Mappatura limitata alle causali documentate. Nessuna equivalenza con estinzione del debito.
 * Fonte INPS, verificata il 02/12/2026: sezione «Causali di versamento».
 */
export const FONTE_CAUSALI_INPS = 'https://www.inps.it/it/it/dettaglio-approfondimento.schede-informative.49923.f24-per-artigiani-e-commercianti.html'
export const CAUSALI_INPS: Readonly<Record<string, { gestione: 'artigiani' | 'commercianti'; descrizione: string }>> = Object.fromEntries([
 ['AF', 'CF', 'Contributi sul minimale'],
 ['AP', 'CP', 'Contributi eccedenti il minimale (debito o credito da verificare)'],
 ['APR', 'CPR', 'Pagamento rateale dei contributi eccedenti il minimale'],
 ['AFP', 'CFP', 'Contributi sul minimale di anni pregressi'],
 ['APP', 'CPP', 'Contributi eccedenti il minimale di anni pregressi'],
 ['AR', 'CR', 'Debiti da avviso di pagamento'],
 ['ARN', 'CRN', 'Debiti da avviso di pagamento'],
 ['APMF', 'CPMF', 'Debiti contributivi da accertamento con adesione'],
 ['AD', 'CD', 'Rata dilazione contributiva'],
].flatMap(([a, c, descrizione]) => [[a, { gestione: 'artigiani' as const, descrizione }], [c, { gestione: 'commercianti' as const, descrizione }]]))

/** Conserva precisione mese. Non converte in una data di pagamento o in un giorno documentato. */
export function periodoContributivo(raw: string): string | null {
 const match = raw.replace(/\s/g, '').match(/^(0[1-9]|1[0-2])\/?((?:19|20)\d{2})$/)
 return match ? `${match[2]}-${match[1]}` : null
}
/** Intervallo gestionale derivato, utilizzabile soltanto su conferma esplicita. */
export function intervalloMensile(dal: string, al: string): { dal: string; al: string } | null {
 if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(dal) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(al) || dal > al) return null
 return { dal: dal + '-01', al: al + '-' + new Date(Date.UTC(Number(al.slice(0, 4)), Number(al.slice(5)), 0)).getUTCDate() }
}
