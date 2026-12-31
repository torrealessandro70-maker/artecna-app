import type { Intestazione } from '../../modello/tipi'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Cantiere } from '../../types'
import { letturaMaterialiValida } from '../rapportini/validaLetturaMateriali'

export type FontiPiano = {
  campi: Record<string, string>
  fonti: string[]
  avvisi: string[]
  tecnico: string
  daIntegrare?: string[]
}

type Riga = Record<string, unknown>
const testo = (v: unknown) => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
const distinti = (v: string[]) => [...new Set(v.filter(Boolean))]
const data = (v?: string | null) => v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : ''
const ponteggio = /\bpontegg(?:io|i|istica)\b/i

// Al servizio AI arrivano solo voci di questo vocabolario. Anche le descrizioni
// di magazzino e i testi delle lavorazioni possono contenere nomi, importi e istruzioni.
const termini: [string, RegExp][] = [
  ['ponteggio', ponteggio], ['trabattello', /\btrabattell[oi]\b/i],
  ['piattaforma elevabile', /\b(?:ple|piattaform[ae] (?:aere|elevabil))/i], ['gru', /\bgru\b/i],
  ['betoniera', /\bbetonier[ae]\b/i], ['escavatore', /\b(?:mini)?escavator[ei]\b/i],
  ['smerigliatrice', /\bsmerigliatric[ei]\b/i], ['trapano', /\btrapan[oi]\b/i],
  ['montacarichi', /\bmontacarichi\b/i], ['martello demolitore', /\bmartell[oi] demolitor[ei]\b/i],
  ['parapetti', /\bparapett[oi]\b/i], ['ancoraggi', /\bancoragg(?:io|i)\b/i],
  ['isolamento a cappotto', /\bcappott[oi]\b/i], ['coibentazione', /\b(?:coibent|isolament[oi] termic)/i],
  ['EPS', /\beps\b/i], ['XPS', /\bxps\b/i], ['polistirene', /\bpolistiren[eo]\b/i], ['grafite', /\bgrafite\b/i],
  ['rete in fibra di vetro', /\brete .{0,15}fibra di vetro\b/i], ['lana di roccia', /\blana di roccia\b/i],
  ['intonaco', /\bintonac/i], ['collante', /\bcollant[ei]\b/i], ['rasatura', /\brasatur/i],
  ['pittura', /\b(?:pittur|tinteggi|idropittur)/i], ['vernici', /\bvernici/i],
  ['facciate', /\bfacciat[ae]\b/i], ['infissi', /\binfiss[oi]\b/i], ['ringhiere', /\bringhier[ae]\b/i],
  ['coperture', /\b(?:tett[oi]|copertur[ae])\b/i], ['impermeabilizzazione', /\bimpermeabilizz/i],
  ['guaina', /\bguain[ae]\b/i], ['demolizione', /\bdemoliz/i], ['scavi', /\bscav[oi]\b/i],
  ['movimento terra', /\bmovimento terra\b/i], ['smaltimento', /\bsmaltiment/i],
  ['muratura', /\bmuratur/i], ['cartongesso', /\bcartongesso\b/i], ['controsoffitti', /\bcontrosoffitt/i],
  ['pavimentazione', /\bpaviment/i], ['rivestimenti', /\brivestiment/i], ['massetto', /\bmassett[oi]\b/i],
  ['cemento', /\bcement[oi]\b/i], ['calcestruzzo', /\b(?:calcestruzz[oi]|cls)\b/i],
  ['malta', /\bmalt[ae]\b/i], ['acciaio', /\bacciaio\b/i], ['legno', /\blegno\b/i],
  ['impianto elettrico', /\bimpiant[oi] elettric/i], ['impianto idraulico', /\bimpiant[oi] (?:idraulic|idric)/i],
  ['saldatura', /\bsaldatur/i], ['taglio', /\btagli(?:o)?\b/i], ['bonifica', /\bbonific/i],
  ['amianto', /\b(?:amianto|eternit)\b/i], ['rimozione', /\brimozion/i],
]
function sintesi(fonte: string, descrizioni: string[]) {
  const presenti = termini.filter(([, re]) => descrizioni.some(d => re.test(d)))
  return presenti.length ? fonte + ' — ' + presenti.map(([nome]) => nome).join(', ') : ''
}

// Solo la quantità della riga, mai numeri estratti dal testo o campi economici.
function misura(r: Riga) {
  const q = String(r.quantita_delta ?? r.quantita ?? '').replace(',', '.')
  const unita = testo(r.unita_misura ?? r.unitaMisura ?? r.unita).toLowerCase()
  if (!/^\d{1,7}(?:\.\d{1,6})?$/.test(q) || Number(q) <= 0 ||
      !/^(?:mq|mc|ml|m[²³23]?|cm|mm|kg|t|l|pz|cad\.?|n\.?|h|ore|giorni|a corpo|corpo)$/.test(unita)) return ''
  return Number(q).toLocaleString('it-IT', { maximumFractionDigits: 6 }) + ' ' + unita
}

// Nei preventivi storici anche un documento importato può avere righe di
// contabilità. Nessun filtro sul solo prezzo, sull'unità o sul maiuscolo:
// anche una lavorazione reale può essere a ore, a pezzi o fuori vocabolario.
function registrazioneEconomica(r: Riga, descrizione: string) {
  const fonte = testo(r.fonte).toLowerCase().replace(/[_-]+/g, ' ')
  if (/^(?:raccolta economia|lavori in economia|economia|prestazion[ei] rapportin[oi]|rapportin[oi]|fattur[ae] fornitor[ei]|materiali cantiere|attrezzi cantiere|cost[oi] manodopera)$/.test(fonte)) return true
  if (/^(?:prestazion[ei] (?:dal? )?rapportin[oi]\b|rapportino\s*(?:n\.?\s*)?\d|mano\s*d[’']?opera\s*[-–—:])/i.test(descrizione)) return true
  if (/^(?:imponibile|totale (?:documento|fattura|manodopera|materiali)|iva|ritenuta|sconto|imposta di bollo|spese (?:di incasso|generali|bancarie))\b/i.test(descrizione)) return true
  const intervento = /\b(?:posa|installazione|montaggio|smontaggio|rimozione|demolizione|realizzazione|applicazione|ripristino|sostituzione|esecuzione|manutenzione|riparazione|lavorazione|costruzione)\b/i
  if (intervento.test(descrizione)) return false
  if (/^(?:material[ei]|fornitur[ae]|manodopera|fattur[ae]|acquist[oi]|cost[oi]|spes[ae])$/.test(fonte)) return true
  return /^(?:(?:\w+\*?\s+)?shopper\b|scatol[ae] (?:di )?derivazione\b|(?:sola )?fornitura (?:senza posa|di soli materiali)\b)/i.test(descrizione)
}

// La lettura desktop già in uso verifica i permessi del singolo cantiere.
// La proiezione testuale del rapportino può essere obsoleta dopo il passaggio a V2.
async function materialiRapportini(db: SupabaseClient, id: string, rapportini: Riga[], avvisi: Set<string>) {
  const valori = rapportini.filter(r => r.versione_materiali !== 1).map(r => testo(r.materiali))
  const strutturati = rapportini.filter(r => r.versione_materiali === 1)
  for (let i = 0; i < strutturati.length; i += 4) {
    const blocco = await Promise.all(strutturati.slice(i, i + 4).map(async r => {
      const contesto = { cantiere_id: id, rapportino_id: testo(r.id), data: testo(r.data) }
      try {
        const { data: risposta, error } = await db.rpc('leggi_rapportino_desktop', {
          p_cantiere_id: id, p_rapportino_id: contesto.rapportino_id, p_data: contesto.data, p_versione_lettura: 2,
        })
        if (!error && letturaMaterialiValida(risposta, contesto) && risposta.dettaglio?.versione_materiali === 1)
          return risposta.dettaglio.materiali.filter(m => !m.rimossa_at).map(m => testo(m.descrizione))
      } catch { /* Prosegui con le altre fonti. */ }
      avvisi.add('Materiali dei rapportini parziali. Controlla le righe strutturate nel Registro.')
      return []
    }))
    valori.push(...blocco.flat())
  }
  return valori
}

export async function leggiFonti(db: SupabaseClient, cantiere: Cantiere, intestazione?: Intestazione): Promise<FontiPiano> {
  const id = cantiere.id
  if (!id?.trim() || cantiere.destinazione_amministrativa === 'archivio_acquisti_personali')
    throw Error('Seleziona un cantiere di lavoro con identificativo valido.')
  const originale = !intestazione || intestazione.originale
  const m = intestazione?.modello
  const fonti = new Set(['Cantiere'])
  if (originale || m) fonti.add('Modello aziendale')
  const avvisi = new Set<string>()
  const inizio = data(cantiere.data_inizio_lavori), fine = data(cantiere.data_fine_lavori)
  const campi: Record<string, string> = {
    cantiere: testo(cantiere.nome),
    periodo: [inizio && 'Inizio ' + inizio, fine && 'Fine ' + fine].filter(Boolean).join(' · '),
    impresa: originale ? 'ARTECNA - Impresa Edile · P.IVA 06218050877'
      : [m?.nome, m?.piva && 'P. IVA ' + m.piva].filter(Boolean).join(' · '),
    sede: originale ? 'Via F.lli Bandiera, 14 – 95122 Catania · Cell. 3495268537'
      : [m?.indirizzo, m?.telefono && 'Tel. ' + m.telefono, m?.email].filter(Boolean).join(' · '),
  }
  avvisi.add('Verifica impresa e sede del modello aziendale e completa i ruoli di sicurezza.')

  // Ripeti anche sul risultato i vincoli di appartenenza. Nessun recupero per nome,
  // nessun filtro esteso a un altro cantiere se una relazione manca.
  async function leggi(origine: string, colonne: string, filtri: Record<string, string | string[]>, fonte: string) {
    const righe: Riga[] = []
    const letti = new Set<unknown>()
    try {
      for (;;) {
        // Per le varianti si usano i controlli di appartenenza delle RPC del Registro.
        const opzioni = { count: 'exact' } as const
        let q = origine === 'leggi_varianti_cantiere'
          ? db.rpc(origine, { p_cantiere_id: id }, opzioni).select(colonne)
          : origine === 'leggi_lavorazioni_variante'
            ? db.rpc(origine, { p_variante_id: filtri.variante_id }, opzioni).select(colonne)
            : db.from(origine).select(colonne, opzioni)
        for (const [k, v] of Object.entries(filtri))
          q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v)
        const { data, error, count } = await q.order('id').range(righe.length, righe.length + 199)
        if (error || !Array.isArray(data)) throw Error()
        for (const r of data as unknown as Riga[]) {
          if (!r?.id || letti.has(r.id) || !Object.entries(filtri).every(([k, v]) =>
            Array.isArray(v) ? typeof r[k] === 'string' && v.includes(r[k]) : r[k] === v)) throw Error()
          letti.add(r.id)
          righe.push(r)
        }
        if (count == null ? data.length < 200 : righe.length === count) break
        if (!data.length || (count != null && righe.length > count)) throw Error()
      }
      if (righe.length) fonti.add(fonte)
      return righe
    } catch {
      avvisi.add(fonte + ' non disponibili o incoerenti. Verifica e integra a mano.')
      return []
    }
  }

  async function leggiQualifiche(ids: string[]) {
    const righe: Riga[] = []
    for (let i = 0; i < ids.length; i += 50)
      righe.push(...await leggi('operai', 'id,nome,qualifica', { id: ids.slice(i, i + 50) }, 'Qualifiche'))
    if (righe.length !== ids.length) avvisi.add('Qualifiche parziali. Verifica nel Registro.')
    return righe
  }

  // La raccolta Economia genera una variante dedicata e immutabile. Il lettore
  // delle righe da solo non distingue manodopera e acquisti da lavorazioni.
  // Verifica la sorgente senza caricare lo snapshot con costi e nominativi.
  async function varianteOperativa(varianteId: string) {
    try {
      const { data, error } = await db.rpc('leggi_sorgenti_variante', { p_variante_id: varianteId })
        .select('id,variante_id,tipo').eq('variante_id', varianteId).eq('tipo', 'raccolta_economia').range(0, 0)
      if (error || !Array.isArray(data) || data.some(s => s?.variante_id !== varianteId ||
          s.tipo !== 'raccolta_economia' || !s.id)) throw Error()
      return data.length === 0
    } catch {
      avvisi.add('Origine di alcune varianti non verificabile. Controlla le lavorazioni nel Registro.')
      return false
    }
  }

  const filtro = { cantiere_id: id }
  const [preventivi, magazzino, attrezzi, rapportini, presenze] = await Promise.all([
    leggi('preventivi_cantiere', 'id,cantiere_id,natura,approvato,sopralluogo_id,cliente_ai,indirizzo_ai,variante_id,preventivo_contrattuale_id', filtro, 'Registro preventivi'),
    leggi('materiali_cantiere', 'id,cantiere_id,descrizione', filtro, 'Materiali'),
    leggi('attrezzi_cantiere', 'id,cantiere_id,descrizione', filtro, 'Attrezzature'),
    leggi('rapportini', 'id,cantiere_id,data,operai,materiali,versione_materiali,note', filtro, 'Rapportini'),
    leggi('timbrature', 'id,cantiere_id,operaio_nome,operaio_id', filtro, 'Timbrature'),
  ])
  const operaiId = distinti(presenze.map(p => testo(p.operaio_id)))
  const materialiRegistrati = materialiRapportini(db, id, rapportini, avvisi)
  const qualifiche = leggiQualifiche(operaiId)
  const contratto = cantiere.preventivo_contrattuale_id
  const basi = preventivi.filter(p => p.natura !== 'integrativo')
  const scelte = basi.filter(p => contratto ? p.id === contratto : p.approvato === true)
  const base = scelte.length === 1 ? scelte[0] : undefined
  if (!base) avvisi.add('Preventivo contrattuale assente o ambiguo. Verifica le lavorazioni.')
  else if (!contratto) avvisi.add('Usato l’unico preventivo approvato. Verifica il contratto e le varianti.')
  const lavorazioni: string[] = []
  const vociTecniche: string[] = []
  const nonRiconosciute = new Map<string, string>()
  const integrativi: Riga[] = []
  function aggiungiVoce(r: Riga, modificata = false) {
    const descrizione = testo(r.descrizione)
    if (!descrizione || registrazioneEconomica(r, descrizione)) return
    const origine = r.operazione === 'aumento' ? 'Aumento' : r.operazione === 'nuova' ? 'Variante' : 'Voce'
    const quantita = misura(r)
    const voce = [origine, quantita].filter(Boolean).join(' ')
    lavorazioni.push((modificata ? 'Da verificare dopo rettifica' : voce) + ' — ' + descrizione)
    if (modificata) return
    const riassunto = sintesi(voce, [descrizione])
    if (riassunto) vociTecniche.push(riassunto)
    else {
      const chiave = descrizione.toLowerCase()
      if (!nonRiconosciute.has(chiave)) nonRiconosciute.set(chiave, descrizione)
    }
  }
  const rilievi: string[] = []
  if (base) {
    const preventivo_id = testo(base.id)
    const [righe, varianti] = await Promise.all([
      leggi('preventivo_lavorazioni', 'id,cantiere_id,preventivo_id,descrizione,quantita,unita_misura,fonte',
        { ...filtro, preventivo_id }, contratto ? 'Lavorazioni contrattuali' : 'Preventivo approvato'),
      contratto ? leggi('leggi_varianti_cantiere', 'id,cantiere_id,preventivo_contrattuale_id,stato',
        { ...filtro, preventivo_contrattuale_id: contratto, stato: 'approvata' }, 'Varianti approvate') : [],
    ])
    const aggiunte: Riga[] = []
    for (const v of varianti) {
      if (!await varianteOperativa(testo(v.id))) continue
      integrativi.push(...preventivi.filter(p => p.natura === 'integrativo' && p.variante_id === v.id &&
        p.preventivo_contrattuale_id === contratto && p.cantiere_id === id))
      const lavori = await leggi('leggi_lavorazioni_variante',
        'id,variante_id,operazione,descrizione,quantita_delta,unita_misura,riferimento_preventivo_lavorazione_id,riferimento_variante_lavorazione_id',
        { variante_id: testo(v.id) }, 'Lavorazioni delle varianti')
      if (!lavori.length) avvisi.add('Lavorazioni delle varianti parziali. Verifica nel Registro.')
      aggiunte.push(...lavori)
    }
    const rettifiche = aggiunte.filter(r => r.operazione !== 'nuova' && r.operazione !== 'aumento')
    if (rettifiche.length)
      avvisi.add('Verifica riduzioni ed eliminazioni nelle varianti. Le voci rettificate sono escluse dal testo AI.')
    for (const r of righe) aggiungiVoce(r, rettifiche.some(v => v.riferimento_preventivo_lavorazione_id === r.id))
    if (!righe.some(r => testo(r.descrizione))) {
      // Nei preventivi storici il dettaglio può essere presente solo nel documento confermato.
      const [documento] = await leggi('preventivi_cantiere', 'id,cantiere_id,json_voci_ai',
        { ...filtro, id: preventivo_id }, 'Voci del preventivo')
      if (Array.isArray(documento?.json_voci_ai)) {
        for (const v of documento.json_voci_ai) {
          if (v && typeof v === 'object') aggiungiVoce({
            descrizione: v.descrizione, quantita: v.quantita, unita_misura: v.unita_misura ?? v.unitaMisura ?? v.unita, fonte: v.fonte,
          }, rettifiche.length > 0)
        }
      }
    }
    if (!lavorazioni.length) avvisi.add('Lavorazioni del preventivo non leggibili. Integrale a mano.')
    for (const r of aggiunte) {
      if (r.operazione === 'nuova' || r.operazione === 'aumento')
        aggiungiVoce(r, rettifiche.some(v => v.riferimento_variante_lavorazione_id === r.id))
    }
  }

  const visite = distinti(basi.map(p => testo(p.sopralluogo_id)))
  const visita = testo(base?.sopralluogo_id) || (visite.length === 1 ? visite[0] : '')
  if (!visita && visite.length > 1) avvisi.add('Più sopralluoghi collegati. Nessuno selezionato automaticamente.')
  let sopralluogo: Riga | undefined
  if (visita) {
    const [collegato] = await leggi('sopralluoghi', 'id,cliente,indirizzo,tipo_lavoro,note,data_inizio_lavori', { id: visita }, 'Sopralluogo')
    sopralluogo = collegato
    if (!sopralluogo) avvisi.add('Sopralluogo collegato non disponibile.')
    else {
      const indicativa = data(testo(sopralluogo.data_inizio_lavori))
      if (!inizio && indicativa)
        campi.periodo = ['Inizio indicativo da sopralluogo ' + indicativa, campi.periodo].filter(Boolean).join(' · ')
      rilievi.push(testo(sopralluogo.tipo_lavoro))
      rilievi.push(sintesi('Note del sopralluogo, termini da verificare', [testo(sopralluogo.note)]))
      try {
        const utente = await db.auth.getUser()
        const user_id = utente.data.user?.id
        if (utente.error || !user_id) throw Error()
        const note = await leggi('note_sopralluogo', 'id,user_id,sopralluogo_id,testo',
          { user_id, sopralluogo_id: visita }, 'Quaderno del sopralluogo')
        if (note.length > 1) throw Error()
        // Non riprodurre le note private nel documento. Solo riferimenti tecnici riconosciuti.
        rilievi.push(sintesi('Quaderno, termini da verificare', [testo(note[0]?.testo)]))
      } catch { avvisi.add('Quaderno non disponibile o ambiguo. Verifica gli appunti del sopralluogo.') }
    }
  }
  function concorde(etichetta: string, valori: unknown[], campo: 'cliente_ai' | 'indirizzo_ai') {
    const principali = valori.map(testo).filter(Boolean)
    const secondari = integrativi.map(p => testo(p[campo])).filter(Boolean)
    const candidati = principali.length ? principali : secondari
    if (new Set(candidati.map(s => s.toLowerCase())).size > 1) {
      avvisi.add(etichetta + ' discordante tra le fonti. Compila a mano.')
      return ''
    }
    if (!principali.length && secondari.length) fonti.add('Preventivi integrativi di varianti approvate')
    if (principali.length && secondari.some(s => s.toLowerCase() !== principali[0].toLowerCase()))
      avvisi.add(etichetta + ' discordante nei preventivi integrativi. Verifica il dato principale.')
    return candidati[0] || ''
  }
  // Alcune schede includono campi anagrafici espliciti oltre a quelli comuni a tutti i cantieri.
  const sito = cantiere as Cantiere & Partial<Record<'cliente' | 'cliente_ai' | 'committente' | 'indirizzo' | 'indirizzo_cantiere', string>>
  campi.committente = concorde('Committente',
    [sito.committente, sito.cliente, sito.cliente_ai, base?.cliente_ai, sopralluogo?.cliente], 'cliente_ai')
  campi.indirizzo = concorde('Indirizzo',
    [sito.indirizzo_cantiere, sito.indirizzo, base?.indirizzo_ai, sopralluogo?.indirizzo], 'indirizzo_ai')
  const storico = sintesi('Rapportini, citazioni storiche da verificare', rapportini.map(r => testo(r.note)))
  campi.rilievi = distinti([...rilievi, storico]).join('\n')
  campi.lavorazioni = lavorazioni.join('\n')

  const anagrafica = new Map((await qualifiche).map(r => [r.id, r]))
  const persone = new Set<string>()
  const nomi = new Set<string>()
  for (const p of presenze) {
    const operaio = anagrafica.get(p.operaio_id)
    const nome = testo(operaio?.nome) || testo(p.operaio_nome)
    const qualifica = testo(operaio?.qualifica)
    if (nome) {
      nomi.add(nome.toLowerCase())
      persone.add(qualifica ? nome + ' — ' + qualifica : nome)
    }
  }
  for (const r of rapportini) {
    for (const voce of testo(r.operai).replace(/\s*\([\d: -]+\/[\d: -]+-\s*[\d.,]+h\)/gi, '').split(/[,;]+/)) {
      const nome = voce.trim()
      if (nome && !nomi.has(nome.toLowerCase())) persone.add(nome)
    }
  }
  campi.presenze = [...persone].join('\n')
  if (persone.size) avvisi.add('Presenze storiche. Verifica squadra e qualifiche attuali. Nessun incarico dedotto.')
  const materiali = distinti([...magazzino.map(r => testo(r.descrizione)), ...await materialiRegistrati])
  const attrezzature = distinti(attrezzi.map(r => testo(r.descrizione)))
  campi.materiali = materiali.join('\n')
  campi.attrezzature = attrezzature.join('\n')
  const riferimenti = distinti([...lavorazioni, ...materiali, ...attrezzature]
    .filter(v => !v.startsWith('Da verificare dopo rettifica') && ponteggio.test(v)))
  campi.ponteggio = riferimenti.length ? 'Riferimenti da verificare\n' + riferimenti.join('\n') : ''

  const testoAI = [
    sintesi('Materiali registrati, da verificare', materiali),
    sintesi('Attrezzature registrate, da verificare', attrezzature),
    sintesi('Sopralluogo e Quaderno, termini citati da verificare', rilievi),
    storico,
    riferimenti.length ? 'Ponteggio citato. Impiego e configurazione da verificare.' : '',
    vociTecniche.length ? 'Termini e quantità delle singole lavorazioni da verificare, senza sommare le voci' : '',
    ...vociTecniche,
  ].filter(Boolean).join('\n')
  const tecnico = testoAI.length <= 16000 ? testoAI : testoAI.slice(0, testoAI.lastIndexOf('\n', 15999))
  if (tecnico !== testoAI) avvisi.add('Il testo per l’AI supera 16.000 caratteri. Alcune lavorazioni non sono incluse.')
  const daIntegrare = [...nonRiconosciute.values()]
  if (daIntegrare.length) avvisi.add('Alcune lavorazioni non sono state riconosciute. Integrale nel testo per l’AI.')
  if (!tecnico) avvisi.add('Nessuna voce tecnica riconosciuta. Completa il testo per l’AI.')
  return { campi, fonti: [...fonti], avvisi: [...avvisi], tecnico, daIntegrare }
}

// Suggerisci solo termini tecnici dei campi che l'utente ha già compilato o
// accettato. Mai il testo del file, i suggerimenti pendenti o un'identità.
export function terminiConfermati(campi: Record<string, string>, tecnico: string) {
  const chiavi = ['attivita', 'opere', 'macchine', 'sostanze', 'materiali', 'attrezzature', 'ponteggio',
    'tipo', 'mezzi', 'interferenze', 'montaggio', 'trasformazione', 'smontaggio', 'ancoraggi', 'appoggio']
  const righe = chiavi.flatMap(k => (campi[k] || '').split('\n')).filter(v => !v.startsWith('Da verificare dopo rettifica'))
  const aggiunti = termini.filter(([termine, re]) => !tecnico.toLowerCase().includes(termine.toLowerCase()) &&
    righe.some(r => re.test(r))).map(([termine]) => termine)
  return aggiunti.length ? 'Termini citati nella scheda da verificare — ' + aggiunti.join(', ') : ''
}
