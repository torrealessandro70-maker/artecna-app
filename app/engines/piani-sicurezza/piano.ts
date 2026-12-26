import type { DocumentoPiano } from './esporta'
import type { FontiPiano } from './fonti'
import type { BozzaAI } from './genera'

export type TipoPiano = DocumentoPiano['tipo']
export type Campi = Record<string, string>
export type Scheda = { titolo: string, campi: [string, string, 'lungo'?][] }
export type DocumentoLetto = { nome: string, valori: Record<string, string[]>, avvisi: string[] }
export type Bozza = { campi: Campi, fasi: Campi[], tecnico: string, proposta: string, letture?: DocumentoLetto[], riscontri?: Campi }

// Sono segnalazioni della fonte alla data di redazione. Nessun testo libero
// estratto dal documento finisce automaticamente nel riepilogo dei riscontri.
export const rilieviDocumento: [string, string, RegExp][] = [
  ['sospensione', 'Sospensione o divieto segnalato. Verifica il provvedimento e il successivo riscontro del tecnico',
    /\b(?:(?:montaggio|uso|lavor[io]|attivit[àa]|utilizzo|messa in servizio)(?: e (?:uso|montaggio|smontaggio))? (?:sono |è |restano |ancora )?(?:sospes[oaie]|vietat[oaie]|interdett[oaie])|(?:divieto|sospensione) (?:di |del |dei |dell[’'])(?:montaggio|lavori|uso|utilizzo))\b/i],
  ['elaborati', 'Elaborati indicati come preliminari o mancanti. Verifica il disegno firmato, lo schema e il progetto se previsto',
    /(?:elaborati|tavol[ae]|disegn[oi]|schema autorizzato|progetto).{0,110}\bnon (?:ancora |risulta )?(?:validat|esecutiv|dimostrat|acquisit|disponibil|firmat|approvat)/i],
  ['verbale', 'Esito dei controlli assente o negativo nel documento. Verifica i verbali aggiornati',
    /nessun esito favorevole|(?:esito|controllo|verifica) (?:negativ[ao]|non (?:favorevole|superat[ao]|registrat[ao]))/i],
  ['recupero', 'Dotazioni di recupero indicate come mancanti. Verifica disponibilità e procedura di emergenza',
    /(?:recupero in quota|kit (?:di |per il )?(?:recupero|salvataggio)).{0,150}(?:non (?:ancora |risulta )?(?:acquisit|disponibil|present)|mancant)/i],
  ['agenti', 'Rapporti su rumore o vibrazioni indicati come mancanti. Verifica le valutazioni aggiornate',
    /(?:rumore|vibrazioni|agenti fisici).{0,90}non (?:ancora |risulta(?:no)? )?(?:acquisit|disponibil|present)/i],
  ['coordinamento', 'Riscontro mancante su PSC o coordinamento. Verifica il documento aggiornato e le indicazioni del coordinatore',
    /\b(?:PSC|CSE)\b.{0,65}non (?:ancora |risulta(?:no)? )?(?:acquisit|disponibil|present|ricevut)/i],
  ['schedeProdotti', 'Schede di sicurezza indicate come mancanti. Verifica i prodotti effettivi e le schede aggiornate',
    /\b(?:SDS|schede di sicurezza)\b.{0,65}non (?:ancora |risulta(?:no)? )?(?:acquisit|disponibil|present)/i],
]

export const titoli = {
  pos: 'Piano operativo di sicurezza',
  pimus: 'Piano di montaggio, uso e smontaggio del ponteggio',
}

const identita: Scheda = { titolo: 'Cantiere e impresa', campi: [
  ['cantiere', 'Cantiere'], ['indirizzo', 'Indirizzo del cantiere'],
  ['committente', 'Committente'], ['periodo', 'Periodo dei lavori'],
  ['impresa', 'Impresa esecutrice'], ['datore', 'Datore di lavoro'],
  ['sede', 'Sede e telefono dell’impresa'], ['ufficio', 'Ufficio di cantiere e telefono'],
  ['data', 'Data della bozza'], ['revisione', 'Revisione'],
] }
const contesto: Scheda = { titolo: 'Lavori e risorse del cantiere', campi: [
  ['lavorazioni', 'Lavorazioni da preventivo e varianti approvate', 'lungo'],
  ['rilievi', 'Riferimenti tecnici del sopralluogo e del Quaderno', 'lungo'],
  ['presenze', 'Presenze storiche, da verificare per la squadra attuale', 'lungo'],
  ['materiali', 'Materiali registrati', 'lungo'],
  ['attrezzature', 'Attrezzature registrate', 'lungo'],
  ['ponteggio', 'Riferimenti al ponteggio da verificare', 'lungo'],
] }
const chiusura: Scheda = { titolo: 'Allegati e riesame', campi: [
  ['allegati', 'Documenti da allegare e relative revisioni', 'lungo'],
  ['note', 'Note e integrazioni da verificare', 'lungo'],
  ['referente', 'Referente per la verifica'], ['scadenza', 'Verifica prevista il'],
] }
export const fase: Scheda = { titolo: 'Fase di lavoro', campi: [
  ['attivita', 'Attività, zona e addetti', 'lungo'],
  ['rischi', 'Rischi specifici e interferenze', 'lungo'],
  ['misure', 'Misure di prevenzione e protezione, procedure e DPI', 'lungo'],
  ['riferimenti', 'Responsabili e documenti di riferimento', 'lungo'],
] }
export const schede: Record<TipoPiano, Scheda[]> = {
  pos: [
    identita, contesto,
    { titolo: 'Squadra e incarichi', campi: [
      ['direttore', 'Direttore tecnico di cantiere'], ['preposti', 'Capocantiere e preposti'],
      ['rspp', 'RSPP'], ['medico', 'Medico competente, se previsto'],
      ['rls', 'RLS o RLST, ove designato'], ['soccorso', 'Addetti al primo soccorso'],
      ['incendio', 'Addetti antincendio ed evacuazione'], ['emergenze', 'Responsabili delle emergenze'],
      ['mansioni', 'Mansioni di sicurezza di ciascuna figura', 'lungo'],
      ['squadra', 'Dipendenti e autonomi per impresa, numero e qualifiche', 'lungo'],
      ['formazione', 'Informazione e formazione dei lavoratori, documentazione', 'lungo'],
    ] },
    { titolo: 'Organizzazione e prevenzione', campi: [
      ['attivita', 'Attività effettive dell’impresa e dei subaffidatari', 'lungo'],
      ['organizzazione', 'Modalità di esecuzione, organizzazione e turni', 'lungo'],
      ['psc', 'Procedure integrative e di dettaglio richieste dal PSC, se previsto', 'lungo'],
      ['opere', 'Ponteggi e opere provvisionali effettivamente utilizzati', 'lungo'],
      ['macchine', 'Macchine e impianti utilizzati', 'lungo'],
      ['sostanze', 'Sostanze pericolose e schede di sicurezza', 'lungo'],
      ['rumore', 'Esito della valutazione del rumore', 'lungo'],
      ['dpi', 'DPI forniti ai lavoratori e modalità d’impiego', 'lungo'],
      ['emergenza', 'Gestione delle emergenze e coordinamento', 'lungo'],
    ] }, chiusura,
  ],
  pimus: [
    identita, contesto,
    { titolo: 'Ponteggio e squadra', campi: [
      ['responsabile', 'Datore responsabile delle operazioni'], ['redattore', 'Persona competente incaricata della redazione'],
      ['preposto', 'Preposto alle operazioni'], ['fabbricante', 'Fabbricante e modello'],
      ['tipo', 'Tipologia di ponteggio'], ['libretto', 'Riferimenti ad autorizzazione e libretto'],
      ['squadra', 'Squadra, incarichi, qualifiche e riferimenti alla formazione', 'lungo'],
      ['ubicazione', 'Ubicazione, dimensioni e configurazione documentata', 'lungo'],
    ] },
    { titolo: 'Disegno e progetto', campi: [
      ['disegno', 'Disegno esecutivo, revisione e firmatario', 'lungo'],
      ['carichi', 'Carichi sugli impalcati e sugli appoggi', 'lungo'],
      ['ancoraggi', 'Posizione e tipologia degli ancoraggi', 'lungo'],
      ['progetto', 'Progetto e calcolo, ove previsti', 'lungo'],
      ['planimetria', 'Planimetria di montaggio, deposito, delimitazioni e viabilità', 'lungo'],
    ] },
    { titolo: 'Organizzazione e rischi', campi: [
      ['appoggio', 'Verifica del piano di appoggio', 'lungo'],
      ['tracciamento', 'Tracciamento, prima campata, quote, verticalità e distanze', 'lungo'],
      ['dpi', 'DPI, sistema anticaduta e punti di collegamento', 'lungo'],
      ['mezzi', 'Attrezzature, installazione e uso', 'lungo'],
      ['interferenze', 'Linee elettriche e interferenze', 'lungo'],
      ['realizzazione', 'Modalità di realizzazione degli ancoraggi', 'lungo'],
      ['meteo', 'Condizioni meteo e misure previste', 'lungo'],
      ['caduta', 'Prevenzione della caduta di materiali e oggetti', 'lungo'],
      ['emergenza', 'Emergenze e recupero', 'lungo'],
    ] },
    { titolo: 'Sequenze, uso e controlli', campi: [
      ['montaggio', 'Montaggio e riferimenti alle tavole', 'lungo'],
      ['trasformazione', 'Trasformazione, se prevista, e schemi relativi', 'lungo'],
      ['smontaggio', 'Smontaggio e riferimenti alle tavole', 'lungo'],
      ['uso', 'Regole di utilizzo del ponteggio e accessi', 'lungo'],
      ['verifiche', 'Verifiche preliminari, durante l’uso e riferimenti all’allegato XIX', 'lungo'],
    ] }, chiusura,
  ],
}

export function creaBozza(tipo: TipoPiano, dati: FontiPiano): Bozza {
  const campi = { ...dati.campi, data: new Date().toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' }), revisione: '00' }
  return { campi, tecnico: dati.tecnico, proposta: '', fasi: tipo === 'pos' ? [{}] : [] }
}

export function redazione(ai: BozzaAI) {
  return [ai.sintesi, ...ai.sezioni.map(s => s.titolo + '\n' + s.testo),
    'Verifiche aperte\n' + ai.verifiche.map(s => '• ' + s).join('\n')].join('\n\n')
}

export function documento(tipo: TipoPiano, b: Bozza, fonti: FontiPiano): DocumentoPiano {
  const sezione = (s: Scheda, dati: Campi, titolo = s.titolo) => ({
    titolo, righe: s.campi.map(([k, etichetta]) => ({ etichetta, valore: dati[k] || '' })),
  })
  const sezioni = schede[tipo].filter(s => s !== chiusura).map(s => sezione(s, b.campi))
  if (b.campi.redazione?.trim()) sezioni.splice(2, 0, {
    titolo: 'Sintesi tecnica da verificare', righe: [{ etichetta: 'Testo elaborato con AI', valore: b.campi.redazione }],
  })
  if (tipo === 'pos') b.fasi.forEach((v, i) => sezioni.push(sezione(fase, v, 'Fase di lavoro ' + (i + 1))))
  sezioni.push(sezione(chiusura, b.campi))
  sezioni.push({ titolo: 'Fonti e punti di controllo', righe: [
    { etichetta: 'Fonti consultate', valore: fonti.fonti.join(' · ') },
    ...fonti.avvisi.map(valore => ({ etichetta: 'Da verificare', valore })),
  ] })
  return { tipo, cantiere: b.campi.cantiere, revisione: b.campi.revisione, sezioni }
}

// La copia locale contiene il documento, mai la sessione o i record delle query.
export function salvaCopia(tipo: TipoPiano, id: string, bozza: Bozza, fonti: FontiPiano) {
  return JSON.stringify({ versione: 1, tipo, id, bozza, fonti: fonti.fonti, avvisi: fonti.avvisi })
}

function invalida(): never { throw Error('Usa una copia salvata per questo cantiere e questo tipo di piano.') }
function stringa(v: unknown) {
  if (typeof v !== 'string') invalida()
  return v
}
function elenco(v: unknown) {
  if (!Array.isArray(v) || v.length > 200) invalida()
  return v.map(stringa)
}
function daCampi(v: unknown, ammessi: string[]) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) invalida()
  return Object.fromEntries(Object.entries(v).map(([k, val]) => {
    if (!ammessi.includes(k)) invalida()
    return [k, stringa(val)]
  }))
}

export function apriCopia(raw: string, tipo: TipoPiano, id: string, nome: string) {
  const dati = JSON.parse(raw)
  if (dati?.versione !== 1 || dati.tipo !== tipo || dati.id !== id || !id) invalida()
  const b = dati.bozza
  if (!Array.isArray(b?.fasi) || (tipo === 'pos' ? !b.fasi.length || b.fasi.length > 100 : b.fasi.length !== 0)) invalida()
  const campi = daCampi(b.campi, [...schede[tipo].flatMap(s => s.campi.map(([k]) => k)), 'redazione'])
  campi.cantiere = nome
  const tecnico = stringa(b.tecnico)
  if (tecnico.length > 16000) invalida()
  const bozza: Bozza = {
    tecnico, campi, proposta: stringa(b.proposta),
    fasi: b.fasi.map((f: unknown) => daCampi(f, fase.campi.map(([k]) => k))),
  }
  if (b.riscontri !== undefined) {
    bozza.riscontri = daCampi(b.riscontri, ['figure','attestati','rischi','mezzi','psc','libretto','disegno','sequenze','controlli','allegati','fonti','ai','registro', ...rilieviDocumento.map(([id]) => id)])
  }
  if (b.letture !== undefined) {
    if (!Array.isArray(b.letture) || b.letture.length > 30) invalida()
    const campiValidi = new Set(schede[tipo].flatMap(s => s.campi.map(([k]) => k)))
    bozza.letture = b.letture.map((d: DocumentoLetto) => {
      if (!d?.valori || typeof d.valori !== 'object' || Array.isArray(d.valori)) invalida()
      const valori = Object.fromEntries(Object.entries(d.valori).map(([k, lista]) => {
        if (!campiValidi.has(k) || ['cantiere', 'data', 'revisione'].includes(k)) invalida()
        return [k, elenco(lista)]
      }))
      return { nome: stringa(d.nome), avvisi: elenco(d.avvisi), valori }
    })
  }
  return { bozza, fonti: elenco(dati.fonti), avvisi: elenco(dati.avvisi) }
}
