import type { SupabaseClient } from '@supabase/supabase-js'

type Riga = Record<string, unknown>
const campi = (nomi: string) => Object.freeze(nomi.split(' '))

// Proiezioni dei registri letti dall'app con la sessione corrente. Anche le
// risposte ricevute sono proiettate di nuovo prima di entrare nell'archivio.
export const campiOnline: Record<string, readonly string[]> = Object.freeze({
  cantieri: campi('id nome indirizzo preventivo data_inizio_lavori data_fine_lavori lavori_conclusi destinazione_amministrativa fase_lavori preventivo_contrattuale_id created_at'),
  sopralluoghi: campi('id cliente telefono indirizzo data_sopralluogo ora_appuntamento promemoria tipo_lavoro note stato preventivo_accettato data_inizio_lavori created_at'),
  rapportini: campi('id cantiere_id cantiere data ore note operai costo_manodopera materiali quantita_materiali costo_materiali created_at'),
  preventivi_cantiere: campi('id cantiere_id cantiere sopralluogo_id cliente_ai telefono_ai indirizzo_ai descrizione_ai data_preventivo stato_preventivo approvato origine_ai importo_totale nome_file note natura variante_id preventivo_contrattuale_id json_voci_ai accordo_contrattuale created_at'),
  preventivo_lavorazioni: campi('id cantiere_id cantiere preventivo_id descrizione quantita unita_misura prezzo_unitario importo_previsto created_at'),
  sal_lavorazioni: campi('id cantiere_id cantiere descrizione importo_previsto percentuale importo_maturato completata note data_aggiornamento source_lavorazione_id source_variante_lavorazione_id created_at'),
  agenda_attivita: campi('id titolo descrizione data ora_inizio ora_fine tipo stato checklist collegamento created_at updated_at'),
  quaderno_progetti: campi('id titolo testo checklist updated_at'),
  note_sopralluogo: campi('id sopralluogo_id titolo testo checklist updated_at'),
  operai: campi('id nome telefono qualifica stato costo_orario created_at'),
  timbrature: campi('id cantiere_id cantiere operaio_nome data ora_entrata ora_uscita pausa_minuti stato created_at'),
  materiali_cantiere: campi('id cantiere_id cantiere descrizione quantita prezzo_unitario totale fornitore data_documento created_at'),
  attrezzi_cantiere: campi('id cantiere_id cantiere descrizione categoria quantita prezzo_unitario totale fornitore data_documento nota created_at'),
  fatture_emesse: campi('id cantiere_id cantiere numero_fattura data_fattura cliente imponibile iva totale importo_incassato stato note'),
  fatture_fornitori: campi('id fornitore partita_iva numero_fattura data_fattura tipo_documento importo_totale stato created_at'),
  acconti_cantiere: campi('id cantiere_id cantiere data_incasso descrizione importo metodo nota created_at'),
  incassi_non_fatturati: campi('id cantiere data_incasso cliente descrizione importo metodo note'),
  pagamenti_operai: campi('id operaio_nome importo data_pagamento metodo nota'),
  pagamenti_fornitori: campi('id fornitore_nome cantiere descrizione importo_totale importo_pagato data_documento data_scadenza metodo nota'),
  spese_impresa: campi('id categoria descrizione fornitore data_documento importo riga_fattura_id created_at'),
  memoria_prezzi: campi('id descrizione categoria unita_misura prezzo_unitario prezzo_totale quantita cantiere fonte provincia note creato_il'),
})

const personali = new Set(['agenda_attivita', 'quaderno_progetti', 'note_sopralluogo'])
const voce = campi('id ordine codice descrizione quantita unita_misura prezzo_unitario importo importo_previsto totale operazione riferimento_preventivo_lavorazione_id prezzo_unitario_contrattuale importo_contrattuale conguaglio revisione_artecna quaderno_preventivo_id')
const accordo = campi('versione cantiere_id preventivo_id revisione importo_documento totale_originale importo_concordato ribasso_percentuale modalita motivo riferimento data righe')
const liste: Record<string, readonly string[]> = {
  json_voci_ai: voce, righe: voce,
  checklist: campi('id testo completata title done'),
  squadra: campi('id nome operaio_id ore ruolo'),
}
const oggetti: Record<string, readonly string[]> = {
  accordo_contrattuale: accordo,
  collegamento: campi('tipo id etichetta artecnaA3'),
  artecnaA3: campi('livello priorita operaio squadra indisponibile'),
  indisponibile: campi('id attiva tipo data inizio fine ora_inizio ora_fine motivo nota'),
}
const passo = 200
const SESSIONE = 'Sessione cambiata o scaduta. Rientra con lo stesso account e riprova.'
const DATI = 'Dati non validi durante la lettura del registro.'

function scalare(valore: unknown) {
  if (valore === null || typeof valore === 'string' || typeof valore === 'boolean' ||
      (typeof valore === 'number' && Number.isFinite(valore))) return valore
  throw new Error(DATI)
}

// Il formato corrente usa JSON strutturato. Per le righe storiche leggiamo
// anche il JSON serializzato senza copiare la stringa non filtrata.
function struttura(v: unknown): unknown {
  if (typeof v !== 'string') return v
  if (!v.trim()) return null
  try { return JSON.parse(v) } catch { throw new Error(DATI) }
}

function elenco(nome: string, valore: unknown) {
  const lista = liste[nome]
  let elementi = valore
  if (elementi && typeof elementi === 'object' && !Array.isArray(elementi)) {
    const r = elementi as Riga
    const contenitori = nome === 'json_voci_ai' ? ['voci', 'righe', 'items'] : [nome, 'items']
    const chiave = contenitori.find(k => Object.hasOwn(r, k) && Array.isArray(r[k]))
    elementi = chiave ? r[chiave] : [r]
  }
  if (!Array.isArray(elementi)) throw new Error(DATI)
  return elementi.map(elemento => {
    if (nome === 'squadra' && typeof elemento !== 'object') return scalare(elemento)
    if (nome === 'checklist' && typeof elemento === 'string') return { testo: elemento }
    return proietta(elemento, lista)
  })
}

function proietta(valore: unknown, chiavi: readonly string[]): Riga {
  if (!valore || typeof valore !== 'object' || Array.isArray(valore)) throw new Error(DATI)
  const origine = valore as Riga
  const risultato: Riga = {}
  for (const nome of chiavi) {
    if (!Object.hasOwn(origine, nome)) continue
    const lista = Object.hasOwn(liste, nome)
    const oggetto = Object.hasOwn(oggetti, nome)
    const v = lista || oggetto ? struttura(origine[nome]) : origine[nome]
    // I documenti strutturati possono contenere anche riferimenti privati,
    // dati di provenienza e token, esclusi anche quando annidati.
    if (v === null) risultato[nome] = null
    else if (lista) risultato[nome] = elenco(nome, v)
    else if (nome === 'indisponibile' && typeof v === 'boolean') risultato[nome] = v
    else if (oggetto) risultato[nome] = proietta(v, oggetti[nome])
    else risultato[nome] = scalare(v)
  }
  return risultato
}

// Le colonne aggiunte nel tempo non sono garantite negli archivi precedenti.
// Rimuoviamo solo una colonna opzionale che il server dichiara inesistente,
// mai un filtro, una tabella o una colonna per cui mancano i permessi.
const utile = (k: string) => !['id', 'created_at', 'updated_at', 'creato_il'].includes(k)
function assente(errore: { code: string, message: string }, tabella: string, colonne: string[]) {
  if (errore.code !== '42703') return
  const campo = errore.message.match(/^column (?:"?public"?\.)?"?(\w+)"?\."?(\w+)"? does not exist$/)
  if (campo && campo[1] === tabella && campo[2] !== 'id' && colonne.includes(campo[2]) &&
      colonne.some(k => k !== campo[2] && utile(k))) return campo[2]
}

export async function leggiOnline(
  db: SupabaseClient, utente: string, segnala: (tabella: string) => void, signal: AbortSignal,
): Promise<Record<string, Riga[]>> {
  if (!utente?.trim()) throw new Error(SESSIONE)
  let cambiata = false
  const verifica = () => {
    if (signal.aborted) throw new DOMException('Lettura annullata.', 'AbortError')
    if (cambiata) throw new Error(SESSIONE)
  }
  const sessione = async (server = false) => {
    verifica()
    if (server) {
      const { data, error } = await db.auth.getUser()
      if (error || data.user?.id !== utente) throw new Error(SESSIONE)
    } else {
      const { data, error } = await db.auth.getSession()
      if (error || data.session?.user.id !== utente) throw new Error(SESSIONE)
    }
    verifica()
  }
  verifica()
  const iscrizione = db.auth.onAuthStateChange((evento, valore) => {
    if (evento === 'SIGNED_OUT' || valore?.user.id !== utente) cambiata = true
  })
  try {
    await sessione(true)
    const registri: Record<string, Riga[]> = {}
    let dimensione = 0
    const utf8 = new TextEncoder()
    for (const [tabella, ammessi] of Object.entries(campiOnline)) {
      verifica()
      segnala(tabella)
      const righe: Riga[] = []
      const ids = new Set<string>()
      // L'indirizzo del cantiere è previsto nelle schede locali.
      const colonne = ammessi.filter(k => tabella !== 'cantieri' || k !== 'indirizzo')
      let totale: number | null = null
      for (;;) {
        await sessione()
        const da = righe.length
        let query = db.from(tabella).select(colonne.join(','), { count: 'exact' })
        if (personali.has(tabella)) query = query.eq('user_id', utente)
        const { data, count, error } = await query.order('id', { ascending: true })
          .range(da, da + passo - 1).abortSignal(signal)
        await sessione()
        if (error) {
          const mancante = da === 0 && assente(error, tabella, colonne)
          if (!mancante) throw new Error('Registro non disponibile o non autorizzato. Backup interrotto.')
          colonne.splice(colonne.indexOf(mancante), 1)
          continue
        }
        if (!Array.isArray(data) || count === null || !Number.isSafeInteger(count) || count < 0 ||
            (totale !== null && count !== totale) || data.length > passo || da + data.length > count ||
            (!data.length && da < count)) throw new Error('Registro incompleto o modificato durante la lettura. Riprova.')
        totale = count
        for (const record of data) {
          const riga = proietta(record, colonne)
          if (!Object.keys(riga).some(utile)) throw new Error(DATI)
          const id = typeof riga.id === 'string' ? riga.id.trim() : Number.isSafeInteger(riga.id) ? String(riga.id) : ''
          if (!id || ids.has(id)) throw new Error('Righe mancanti o ripetute durante la lettura. Riprova.')
          ids.add(id)
          dimensione += utf8.encode(JSON.stringify(riga)).byteLength + 1
          if (dimensione > 64 * 1024 * 1024) throw new Error('I registri superano il limite di 64 MB per il backup.')
          righe.push(riga)
        }
        if (righe.length === count) break
      }
      registri[tabella] = righe
    }
    await sessione(true)
    return registri
  } finally {
    iscrizione.data.subscription.unsubscribe()
  }
}
