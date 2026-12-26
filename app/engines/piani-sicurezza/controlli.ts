import { schede, fase, rilieviDocumento, type Bozza, type TipoPiano } from './piano'
import type { DocumentoPiano } from './esporta'

export type RegistroPiano = { aperti: number, totale: number, avvisi: number }
export const registroVuoto: RegistroPiano = { aperti: 0, totale: 0, avvisi: 0 }
export type Conferme = Record<string, boolean>
export type Esame = { pronto: boolean, mancanti: string[], verifiche: { id: string, titolo: string, riferimento: string, confermato: boolean, daDocumento: boolean }[] }
const controlli = {
  pos: [
    ['figure', 'Impresa, incarichi, addetti alle emergenze e mansioni'],
    ['attestati', 'Squadra effettiva, formazione e sorveglianza sanitaria ove prevista'],
    ['rischi', 'Corrispondenza tra le fasi, i rischi specifici, le misure e i DPI'],
    ['mezzi', 'Opere, attrezzature, schede di sicurezza ed esito della valutazione del rumore'],
    ['psc', 'Coordinamento, emergenze e procedure richieste dal PSC se previsto'],
  ],
  pimus: [
    ['figure', 'Impresa, persona competente, preposto e formazione della squadra'],
    ['libretto', 'Autorizzazione, libretto, componenti effettivi e loro compatibilità'],
    ['disegno', 'Disegno esecutivo, carichi, appoggi, ancoraggi ed eventuale progetto'],
    ['sequenze', 'Schemi delle fasi, accessi, interferenze, protezioni e recupero'],
    ['controlli', 'Regole di utilizzo, verifiche e registri di controllo applicabili'],
  ],
}
const informativi = new Set(['rilievi', 'presenze', 'attrezzature', 'materiali', 'ponteggio', 'note', 'scadenza'])
const condizionati = new Set(['medico', 'rls', 'ufficio', 'psc', 'progetto', 'trasformazione', 'sostanze', 'opere', 'macchine', 'interferenze'])
const incompleto = /^(?:[-–—./?\s]+|n\.?\s*d\.?|n\.?\s*a\.?|ok|s[iì]|no|vedi|x+|prova|nessuno|presente|fatto|da definire|non noto|non indicato|non disponibile|da compilare|da completare|da acquisire|da valutare|da integrare|da verificare|in attesa|da confermare|da allegare|da nominare|mancante|riferimenti da verificare)(?:$|\b)/i
const nonPertinente = /^(?:non applicabile|non previst[oaie]|non pertinent[ei]|non necessari[oaie]|n\.?\s*a\.?|nessun[oaie]?)(?:\b|$)/i
const inSospeso = /(?:^|[\s:–—-])(?:da (?:compilare|completare|acquisire|determinare|definire|integrare|confermare|nominare)|non (?:ancora )?(?:documentat[oaie]|determinat[oaie]|definit[oaie]|acquisit[oaie])|in attesa di (?:conferma|verifica|nomina)|verifiche aperte)(?:\b|$)|(?:^|[\n:–—-])\s*da verificare(?:\b|$)/i
export function sostanziale(valore = '', k = '') {
  const x = valore.trim()
  if (inSospeso.test(x)) return false
  if (nonPertinente.test(x)) return condizionati.has(k) && x.replace(nonPertinente, '').replace(/[^\p{L}\d]/gu, '').length >= 8
  if (!x || incompleto.test(x) || /^(.)\1{2,}$/u.test(x) || /(?:\?\?+|\[inserire|\[completare|\bTODO\b)/i.test(x)) return false
  return k === 'revisione' || x.replace(/[^\p{L}\d]/gu, '').length >= 2
}

export function riferimentoValido(id: string, valore: string) {
  const v = valore.trim()
  if (!sostanziale(v) || v.length < 6 || !/\p{L}/u.test(v)) return false
  if (!rilieviDocumento.some(([k]) => id === k)) return true
  return v.length >= 12 && /\d/.test(v) && !/non risolt|ancora sospes|resta sospes|non superat|in sospeso|esito negativ/i.test(v)
}

function dataIso(giorno = '') {
  giorno = giorno.trim()
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(giorno)
  const iso = m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : giorno
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso ? iso : ''
}

export function esamina(tipo: TipoPiano, b: Bozza, registro: RegistroPiano, conferme: Conferme): Esame {
  const mancanti: string[] = []
  for (const s of schede[tipo]) for (const [k, nome] of s.campi) {
    if (!informativi.has(k) && !sostanziale(b.campi[k], k)) mancanti.push(nome)
  }
  const data = dataIso(b.campi.data), riesame = dataIso(b.campi.scadenza)
  if (b.campi.data?.trim() && !data) mancanti.push('Controlla la data del piano')
  if (b.campi.scadenza?.trim() && !riesame) mancanti.push('Controlla la data di verifica')
  if (data && riesame && riesame < data) mancanti.push('La verifica precede la data del piano')
  if (b.campi.redazione?.trim() && !sostanziale(b.campi.redazione)) mancanti.push('Risolvi le verifiche aperte nella sintesi AI e riporta gli esiti')
  if (/da verificare dopo rettifica/i.test(b.campi.lavorazioni || '')) mancanti.push('Rettifiche alle lavorazioni da risolvere')
  if (tipo === 'pos') {
    if (!b.fasi.length) mancanti.push('Inserisci almeno una fase')
    b.fasi.forEach((v, i) => {
      for (const [k, nome] of fase.campi) if (!sostanziale(v[k], k)) mancanti.push('Fase ' + (i + 1) + ' · ' + nome)
    })
  }
  if (b.proposta) mancanti.push('Inserisci o scarta la proposta AI')
  if (registro.aperti) mancanti.push('Corsi e visite · ' + registro.aperti + ' schede non confermate o con anomalie da risolvere')
  const avvisi = new Set(b.letture?.flatMap(d => d.avvisi))
  const elenco = [
    ...rilieviDocumento.filter(([,a]) => avvisi.has(a)).map(([id, a]) => [id, a]),
    ...controlli[tipo],
    ['allegati', 'Riscontro degli allegati e delle revisioni citate nel piano'],
    ['fonti', 'Riesame dei dati precaricati, degli avvisi, delle differenze e delle eventuali esclusioni'],
  ]
  if (b.campi.redazione?.trim()) elenco.push(['ai', 'Riscontri su tutte le domande AI e sulle osservazioni ricavate dalle foto'])
  if (registro.avvisi) elenco.push(['registro', 'Riscontro degli avvisi residui del registro riservato, senza riportare dati sanitari'])
  const verifiche = elenco.map(([id, titolo]) => {
    const riferimento = b.riscontri?.[id]?.trim() || ''
    const confermato = conferme[id] === true && riferimentoValido(id, riferimento)
    return { id, titolo, riferimento, confermato, daDocumento: rilieviDocumento.some(([k]) => id === k) }
  })
  return { pronto: !mancanti.length && verifiche.every(v => v.confermato), verifiche, mancanti }
}

export function conEsame(d: DocumentoPiano, esame: Esame, referente: string): DocumentoPiano {
  const sezioni = d.sezioni.map(s => {
    if (s.titolo === 'Fonti e punti di controllo' && esame.pronto)
      return { titolo: 'Fonti esaminate', righe: s.righe.filter(r => r.etichetta === 'Fonti consultate') }
    if (!esame.pronto) return s
    return { ...s, righe: s.righe.filter(r => r.valore.trim()) }
  }).filter(s => s.righe.length)
  sezioni.push({
    titolo: 'Riepilogo dei controlli documentali',
    righe: [
      { etichetta: 'Referente per la verifica', valore: referente || 'Da indicare' },
      { etichetta: 'Esito', valore: esame.pronto ? 'Pronto per la verifica del tecnico' : 'In preparazione' },
      ...esame.verifiche.map(v => ({
        etichetta: v.daDocumento ? 'Documento importato · ' + v.titolo : v.titolo,
        valore: (v.confermato ? 'Riscontro confermato' : 'Controllo aperto') + (v.riferimento ? ' · ' + v.riferimento : ''),
      })),
      ...(esame.mancanti.length ? [{ etichetta: 'Da completare o correggere', valore: esame.mancanti.join('\n') }] : []),
    ],
  })
  return { ...d, pronto: esame.pronto, sezioni }
}
