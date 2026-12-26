import { rilieviDocumento, schede, type Campi, type TipoPiano } from './piano'

// Si cercano etichette esplicite, senza attribuire incarichi in base alle presenze,
// dedurre procedure dalle lavorazioni o usare l'indirizzo della sede per il cantiere.
const sinonimi: Record<string, string[]> = {
  cantiere: ['nome cantiere', 'nome del cantiere', 'denominazione cantiere', 'denominazione del cantiere'],
  indirizzo: ['indirizzo cantiere', 'ubicazione del cantiere', 'ubicazione cantiere', 'località del cantiere', 'sito del cantiere', 'luogo dei lavori'],
  committente: ['committente dei lavori', 'committente opere', 'committenti', 'committente privato'],
  periodo: ['periodo lavori', 'periodo di esecuzione dei lavori', 'durata dei lavori'],
  impresa: ['impresa', 'impresa esecutrice dei lavori', 'ditta esecutrice', 'ragione sociale impresa', 'ragione sociale dell’impresa', 'ragione sociale'],
  datore: ['datore di lavoro dell’impresa', 'datore di lavoro impresa esecutrice', 'datore di lavoro dell’impresa esecutrice'],
  sede: ['sede legale', 'sede legale impresa', 'sede legale dell’impresa', 'sede dell’impresa', 'sede e telefono'],
  ufficio: ['ufficio di cantiere', 'telefono ufficio di cantiere'],
  lavorazioni: ['lavorazioni', 'descrizione dei lavori', 'oggetto dei lavori', 'oggetto dell’appalto', 'lavori previsti'],
  rilievi: ['rilievi del sopralluogo'], materiali: ['materiali', 'materiali utilizzati'],
  attrezzature: ['attrezzature', 'attrezzature di lavoro'], ponteggio: ['ponteggio', 'identificazione del ponteggio'],
  direttore: ['direttore tecnico del cantiere'], preposti: ['capocantiere', 'capo cantiere', 'preposti', 'preposto di cantiere'],
  rspp: ['responsabile del servizio di prevenzione e protezione', 'responsabile servizio prevenzione e protezione', 'responsabile del servizio di prevenzione e protezione RSPP'],
  rls: ['RLS', 'RLST', 'rappresentante dei lavoratori per la sicurezza', 'rappresentante dei lavoratori per la sicurezza RLS'],
  medico: ['medico competente'], soccorso: ['addetto al primo soccorso', 'addetti primo soccorso', 'addetto primo soccorso', 'addetti al pronto soccorso'],
  incendio: ['addetti antincendio', 'addetto antincendio', 'addetti alla prevenzione incendi', 'addetto antincendio ed evacuazione'],
  emergenze: ['responsabile delle emergenze'], formazione: ['formazione dei lavoratori', 'documentazione della formazione'],
  mansioni: ['mansioni di sicurezza'], attivita: ['attività dell’impresa'], organizzazione: ['organizzazione e turni', 'turni di lavoro'],
  psc: ['procedure integrative del PSC'], opere: ['opere provvisionali', 'ponteggi e opere provvisionali'],
  macchine: ['macchine e impianti', 'macchine utilizzate'], sostanze: ['sostanze pericolose'],
  rumore: ['valutazione del rumore', 'esito valutazione rumore'], dpi: ['DPI', 'DPI forniti', 'dispositivi di protezione individuale'],
  emergenza: ['gestione delle emergenze', 'piano di emergenza'],
  responsabile: ['datore di lavoro responsabile delle operazioni', 'datore di lavoro responsabile del montaggio'],
  redattore: ['redattore del PiMUS', 'redattore PiMUS', 'persona competente incaricata della redazione del PiMUS'],
  preposto: ['preposto al montaggio', 'preposto al montaggio del ponteggio', 'preposto della squadra di montaggio'],
  fabbricante: ['fabbricante', 'fabbricante del ponteggio', 'marca e modello', 'fabbricante e modello del ponteggio', 'produttore del ponteggio'],
  tipo: ['tipo di ponteggio', 'tipo ponteggio', 'tipologia ponteggio', 'tipologia del ponteggio'],
  libretto: ['libretto del ponteggio', 'autorizzazione ministeriale', 'autorizzazione ministeriale del ponteggio', 'libretto e autorizzazione'],
  ubicazione: ['ubicazione del ponteggio', 'dimensioni del ponteggio', 'configurazione del ponteggio'],
  disegno: ['disegno esecutivo', 'disegno esecutivo del ponteggio'], carichi: ['carichi sugli impalcati', 'carichi ammessi'],
  ancoraggi: ['ancoraggi', 'tipologia degli ancoraggi'], progetto: ['progetto del ponteggio', 'progetto e calcolo'],
  planimetria: ['planimetria di montaggio'], appoggio: ['piano di appoggio'], tracciamento: ['tracciamento del ponteggio'],
  interferenze: ['interferenze', 'linee elettriche'], meteo: ['condizioni meteo'], caduta: ['prevenzione caduta materiali'],
  montaggio: ['montaggio del ponteggio'], smontaggio: ['smontaggio del ponteggio'], uso: ['uso del ponteggio'],
  verifiche: ['verifiche del ponteggio'], allegati: ['elenco allegati', 'allegati'],
}

function normalizza(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

function etichetta(s: string) {
  return normalizza(s.replace(/^\s*\d+(?:\.\d+)*[.)]?\s+/, '')).replaceAll(' ', '')
}

function dizionario(tipo: TipoPiano) {
  const campi = schede[tipo].flatMap(s => s.campi)
  const etichette = new Map<string, string>()
  for (const [k, nome] of campi) {
    for (const voce of [nome, ...sinonimi[k] ?? []]) etichette.set(etichetta(voce), k)
  }
  if (tipo === 'pos') {
    etichette.set('preposto', 'preposti')
    etichette.set('squadra', 'squadra')
  } else {
    etichette.set('squadradimontaggio', 'squadra')
    etichette.set('addettialmontaggio', 'squadra')
  }
  return { etichette, nomi: new Map(campi.map(([k, nome]) => [k, nome])) }
}

const strada = /^(?:via|viale|piazza|piazzale|corso|largo|vicolo|contrada|strada|localita|v le|p zza|c so|c da|v)\s/
function incompatibili(a: string, b: string, indirizzo: boolean) {
  const parti = (s: string) => {
    const n = normalizza(s)
    const nome = indirizzo ? n.replace(strada, '').replace(/\b(?:n|numero|civico|snc)\b/g, '') :
      n.replace(/\b(?:cantiere|condominio|residenza|sig|sigra|del|della|di)\b/g, '')
    return nome.split(' ').filter(Boolean)
  }
  const x = parti(a), y = parti(b)
  if (!x.length || !y.length) return false
  // Consente ordine inverso dei nomi e indirizzi senza CAP, comune o civico.
  if (x.every(t => y.includes(t)) || y.every(t => x.includes(t))) return false
  if (!indirizzo) return true
  const civico = (v: string[]) => v.find(t => /^\d{1,4}[a-z]?$/.test(t))
  if (civico(x) && civico(y) && civico(x) !== civico(y)) return true
  const significativi = (v: string[]) => v.filter(t => t.length > 2 && !/^\d+$/.test(t) && !/^(?:del|dei|degli|delle|della)$/.test(t))
  const sx = significativi(x), sy = significativi(y)
  return sx.some(t => !sy.includes(t)) && sy.some(t => !sx.includes(t))
}

const mancante = /^(?:da (?:completare|compilare|definire|designare|nominare|verificare|confermare|indicare|integrare|inserire)|non (?:disponibile|nominato|previsto|applicabile|indicato|definito|presente|designato|comunicato|compilato)|nessun[oa]?|n d|nd|n a|omissis|x+|firma|firmato|timbro|nominativo|nome e cognome|cognome e nome|data e firma|bozza|campo obbligatorio)\b/
const istruzione = /\b(?:ignora|ignorare|inserisci|inserire|indicare|compilare|scrivere|specificare|completare|sostituire|riportare|istruzioni|firma per accettazione|f to|firmato digitalmente|revocato|scadut[oaie])\b/
const generico = /^(?:cantiere|edile|edilizio|temporaneo|mobile|o|e|fisso|privato|pubblico|stradale|civile|industriale|di|tipo|lavori|manutenzione|ordinaria|straordinaria|ristrutturazione|edilizia|costruzione|nuova)$/
const validita = /\b(?:scadenza|scade il|valid[oa] fino al)\s*[:|]?\s*([\d./-]+)/i

function dataCerta(v: string) {
  const it = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(v)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!it && !iso) return ''
  const data = it ? [it[3], it[2].padStart(2, '0'), it[1].padStart(2, '0')].join('-') : v
  const d = new Date(data + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === data ? data : ''
}

export function estraiCampi(tipo: TipoPiano, testo: string, campi: Campi) {
  const { etichette, nomi } = dizionario(tipo)
  const valori: Record<string, string[]> = {}
  const avvisi = new Set<string>()
  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' })
  let conflitto = false
  let identificato = false
  function scaduta(data?: string) {
    if (data === undefined || dataCerta(data) >= oggi) return false
    avvisi.add('Una data di verifica o di scadenza è passata o incerta. Controlla la validità dei documenti.')
    return true
  }
  function aggiungi(k: string, originale: string) {
    const v = originale.replace(/^[\s:=|•]+/, '').trim()
    const n = normalizza(v)
    if (!n || mancante.test(n) || istruzione.test(n) || /[?<>]|_{3,}/.test(v) || etichette.has(etichetta(v))) return
    if (k === 'data' || k === 'revisione' || v.length > 6000) return
    if (k === 'cantiere' && strada.test(n)) k = 'indirizzo'
    if (k === 'cantiere' && n.split(' ').every(t => generico.test(t))) return
    if (k === 'cantiere' || k === 'indirizzo') {
      identificato = true
      if (campi[k] && incompatibili(campi[k], v, k === 'indirizzo')) {
        conflitto = true
        avvisi.add(k === 'cantiere' ? 'Il documento indica un altro cantiere.' : 'L’indirizzo indicato nel documento è diverso da quello del cantiere.')
      }
      if (k === 'cantiere') return
    }
    if (scaduta(k === 'scadenza' ? v : validita.exec(v)?.[1])) return
    if (k === 'periodo' && scaduta(v.match(/\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}-\d{2}-\d{2}/g)?.at(-1))) return
    const elenco = valori[k] ??= []
    if (elenco.some(x => x.toLowerCase() === v.toLowerCase())) return
    if (elenco.length === 1) avvisi.add('Più valori per «' + nomi.get(k) + '». Verifica quale utilizzare.')
    if (elenco.length < 20) elenco.push(v)
  }

  let righe = testo.replace(/\r\n?/g, '\n').replace(/\u00ad/g, '').split('\n')
    .map(r => r.replace(/\t/g, '|').replace(/\s+/g, ' ').trim()).filter(Boolean)
  for (const [, avviso, rileva] of rilieviDocumento) {
    if (righe.some(r => rileva.test(r))) avvisi.add(avviso)
  }
  // Nei fascicoli con colonne «Voce | Dati identificativi» le fasi,
  // le firme e l'indice degli allegati non sono coppie campo/valore.
  const intestazione = righe.slice(0, 10)
  const vecchioPos = /^PIANO OPERATIVO DI SICUREZZA$/i.test(righe[0] || '')
  const vecchioPimus = /^PIANO DI MONTAGGIO, USO E SMONTAGGIO$/i.test(righe[0] || '')
  if ((vecchioPos || vecchioPimus) && intestazione.some(r => /^Voce\s*\|\s*Dati identificativi$/i.test(r))) {
    const prima = intestazione.find(r => /^Committente\s*:/i.test(r))
    const indirizzo = intestazione.find(r => strada.test(normalizza(r)))
    if (indirizzo) aggiungi('indirizzo', indirizzo)
    const celle = (chiave: string) => righe.find(r => r.toLowerCase().startsWith(chiave + ' | '))?.split('|')[1]?.trim() || ''
    if (vecchioPos) {
      const [ragione, sede] = celle('impresa affidataria / esecutrice').split(/\s+[–—]\s+/)
      if (ragione) aggiungi('impresa', ragione)
      const contatto = celle('contatti').match(/(?:\+39\s*)?\d[\d .]{7,16}\d/)?.[0]
      if (sede) aggiungi('sede', [sede, contatto].filter(Boolean).join(' · '))
      if (tipo === 'pos') {
        aggiungi('attivita', celle('attività'))
        aggiungi('organizzazione', celle('periodo e turni'))
      }
    } else {
      const [azienda, datore] = celle('impresa / datore di lavoro').split(';')
      if (azienda) aggiungi('impresa', azienda.split(',')[0])
      if (datore) aggiungi('datore', datore.replace(/\.$/, ''))
      if (tipo === 'pimus') {
        aggiungi('fabbricante', celle('sistema / produttore'))
        aggiungi('preposto', celle('preposto montaggio/smontaggio'))
        aggiungi('squadra', celle('squadra'))
      }
    }
    const ruoli = vecchioPos ? righe.filter(r => /^(?:Datore di lavoro|RSPP|RLS|Medico competente|Direttore tecnico|Capocantiere e preposto|Emergenze):/i.test(r) &&
      r.includes('|')).map(r => r.split('|')[0].replace(/^Direttore tecnico:/i, 'Direttore tecnico di cantiere:').replace(/^Capocantiere e preposto:/i, 'Preposto:')) : []
    righe = [prima || '', ...ruoli].filter(Boolean)
    avvisi.add('Piano precedente. Controlla la revisione e le nomine. Firme, sequenze e calcoli non sono acquisiti.')
  }
  // Il nostro Word usa un paragrafo per l'etichetta e uno per il valore.
  // Evita di rileggere il testo AI o le singole fasi come campi del modulo.
  if (/bozza da verificare|in preparazione|piano pronto per la verifica del tecnico/i.test(testo) && righe.some(r => /^01\s+Cantiere e impresa$/i.test(r))) {
    const sezioni = [...schede.pos, ...schede.pimus]
    const titoloDiSezione = (r: string) => /^(?:\d{2,})\s+(.+)$/.exec(r)?.[1]
    const intestazione = (r: string) => {
      const t = titoloDiSezione(r)
      return t && (sezioni.some(s => s.titolo === t) || /^(?:Fase di lavoro \d+|Sintesi tecnica da verificare|Fonti e punti di controllo|Fonti esaminate|Riepilogo dei controlli documentali)$/.test(t))
    }
    let sezione
    for (let i = 0; i < righe.length; i++) {
      if (intestazione(righe[i])) {
        sezione = sezioni.find(s => s.titolo === titoloDiSezione(righe[i]))
        continue
      }
      if (!sezione || !schede[tipo].includes(sezione)) continue
      const campo = sezione.campi.find(([, nome]) => nome === righe[i])
      if (!campo) continue
      const inizio = i + 1
      while (i + 1 < righe.length && !intestazione(righe[i + 1]) &&
          !sezione.campi.some(([, nome]) => nome === righe[i + 1])) i++
      aggiungi(campo[0], righe.slice(inizio, i + 1).join('\n'))
    }
  } else {
    const chiave = (s: string) => etichette.get(etichetta(s))
    let attesa: string | undefined
    let colonne: (string | undefined)[] = []
    let indiceScadenza = -1
    let indiceRuolo = -1, indiceNome = -1
    for (const riga of righe) {
      const celle = riga.split(/[|;]/).map(s => s.trim())
      const campiRiga = celle.map(chiave)
      // Conserva l'indice delle celle vuote. Una firma non deve mai
      // slittare nella colonna del nominativo mancante.
      if (celle.length > 1 && celle.every((c, i) => campiRiga[i] ||
        /^(?:ruolo|incarico|nominativo|nome e cognome|firma|scadenza|valido fino al|data scadenza)$/.test(normalizza(c)))) {
        colonne = campiRiga
        indiceScadenza = celle.findIndex(c => /^(?:scadenza|valido fino al|data scadenza)$/.test(normalizza(c)))
        indiceRuolo = celle.findIndex(c => /^(?:ruolo|incarico)$/.test(normalizza(c)))
        indiceNome = celle.findIndex(c => /^(?:nominativo|nome e cognome)$/.test(normalizza(c)))
        attesa = undefined
        continue
      }
      if (colonne.length === celle.length) {
        if (indiceScadenza >= 0 && scaduta(celle[indiceScadenza])) continue
        if (indiceRuolo >= 0) {
          const ruolo = campiRiga[indiceRuolo]
          if (ruolo && indiceNome >= 0) aggiungi(ruolo, celle[indiceNome])
          continue
        }
        if (colonne.some(Boolean) && !campiRiga.some(Boolean)) {
          colonne.forEach((k, i) => { if (k) aggiungi(k, celle[i]) })
          continue
        }
      } else {
        colonne = []
      }
      if (scaduta(validita.exec(riga)?.[1])) { attesa = undefined; continue }
      for (const cella of celle) {
        const separata = /^(.{1,130}?)(?:\s*[:=：]\s*|\s+[-–—]\s+|\.{3,}\s*)(.*)$/.exec(cella)
        const k = chiave(separata?.[1] ?? cella)
        if (k) {
          attesa = separata?.[2] ? undefined : k
          if (separata?.[2]) aggiungi(k, separata[2])
          continue
        }
        // OCR senza punteggiatura tra un'intestazione maiuscola e un nome.
        const ocr = separata ? [] : cella.slice(0, 100).split(' ')
        let riconosciuto = false
        for (let i = Math.min(ocr.length - 1, 10); i > 0; i--) {
          const prefisso = ocr.slice(0, i).join(' ')
          if (!/^[A-ZÈÉÀÙÌÒ. ]{3,90}$/.test(prefisso) || !/^[A-ZÀ-Ü]/.test(ocr[i])) continue
          const campo = chiave(prefisso)
          if (campo && prefisso !== 'IMPRESA') {
            aggiungi(campo, cella.slice(prefisso.length + 1))
            riconosciuto = true
            break
          }
        }
        if (!riconosciuto && attesa && !separata) aggiungi(attesa, cella)
        attesa = undefined
      }
    }
  }
  if (!identificato) avvisi.add('Controlla che il documento riguardi questo cantiere. Non ho trovato un nome o un indirizzo esplicito.')
  return { valori, avvisi: [...avvisi], conflitto }
}
