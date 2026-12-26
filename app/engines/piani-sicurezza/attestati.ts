export type SchedaAttestato = {
  tipo: 'corso' | 'visita' | 'altro'
  nominativo: string
  titolo: string
  mansione: string
  ente: string
  data: string
  scadenza: string
  ore: string
  riferimento: string
}

function normalizza(v: string) {
  return v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

const clinico = /\b(?:refert[oi]|diagnosi|anamnesi|terapi[ae]|cartella (?:clinica|sanitaria)|esame obiettivo|esami (?:ematici|di laboratorio)|dati clinici|patologi[ae]|glicemia|emocromo|allergi[ae]|farmaci)\b/
const visita = /\b(?:visita (?:medica|di controllo|periodica|preventiva|del medico|sanitaria)|data (?:della )?visita|prossima visita|giudizio (?:medico|del medico|di idoneita|di non idoneita)|(?:certificato|certificazione) (?:medic[ao]|di idoneita)|idoneita (?:alla mansione|lavorativa|fisica|sanitaria)|sorveglianza sanitaria|medicina del lavoro|idone[oa] (?:alla mansione|con prescrizioni|con limitazioni))\b/
const sensibile = /\b(?:esito|prescrizion[ei]|limitazion[ei]|giudizio|inidone[aoi]|idone[aoi]|idoneita|inidoneita|sanitari[oa]|medic[oa]|visita|controindicazion[ei]|esoner[oa]|esclusione|divieto|vietat[oa]|salute|invalidita|malattia|disabilita|obbligo|senza|con riserva|non puo|evitare|astenersi|ridott[oa]|solo|nessun[oa]?|firma|nato|nata|residente|codice fiscale|c f)\b/

export function potrebbeEssereSanitario(testo: string): boolean {
  // Solo la descrizione generica della mansione nella tabella POS. Restano
  // sotto controllo sia la prima cella sia le altre righe dello stesso file.
  const n = normalizza(testo.replace(
    /^([ \t]*medico competente[ \t]*:[^|\r\n]*)\|[ \t]*sorveglianza sanitaria ove dovuta e giudizi di idoneità\.?[ \t]*$/gim, '$1'))
  return clinico.test(n) || visita.test(n) ||
    /\b(?:esito (?:della )?visita|giudizio (?:sanitario|espresso dal medico)|non idone[oa]|inidone[oa]|prescrizioni mediche|visita del|medico del lavoro)\b/.test(n) ||
    /\b(?:giudizio|esito|lavoratore|lavoratrice|dipendente) (?:finale |e |risulta |dichiarat[oa] |e stat[oa] giudicat[oa] )?idone[oa]\b/.test(n) ||
    /^(?:[ \t]*(?:lavoratore|lavoratrice|dipendente)[ \t]*:[^\r\n]{1,90}[|;,–—-])?[ \t]*idone[oa][ .;\t]*$/im.test(testo) ||
    /^\s*visita\s*[:=]/im.test(testo)
}

function errore(): never {
  throw Error('Documento non utilizzabile. Seleziona un singolo attestato privo di dati clinici.')
}

const formato = /^(?:(\d{2})\/(\d{2})\/(\d{4})|\d{4}-\d{2}-\d{2})$/
function iso(v: string) {
  const m = formato.exec(v)
  if (!m) return ''
  const data = m[1] ? [m[3], m[2], m[1]].join('-') : v
  const d = new Date(data + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === data ? data : ''
}

const chiavi = {
  nominativo: ['nominativo', 'nome e cognome', 'cognome e nome', 'lavoratore', 'lavoratrice', 'nome del lavoratore', 'nominativo lavoratore', 'nominativo del lavoratore', 'dipendente', 'partecipante', 'discente', 'corsista', 'intestatario', 'rilasciato a', 'sig', 'sig ra'],
  nome: ['nome'], cognome: ['cognome'],
  mansione: ['mansione', 'mansione specifica', 'mansione lavorativa', 'mansione svolta', 'qualifica', 'qualifica professionale'],
  titolo: ['titolo', 'titolo corso', 'titolo del corso', 'corso', 'corso di formazione', 'denominazione corso', 'denominazione del corso', 'oggetto del corso'],
  ente: ['ente', 'ente formatore', 'ente di formazione', 'soggetto formatore', 'organismo di formazione', 'ente organizzatore', 'organizzatore'],
  data: ['data', 'data corso', 'data del corso', 'data di svolgimento', 'svolto il', 'data fine corso', 'data di fine corso', 'data conseguimento', 'data visita', 'data della visita', 'data visita medica', 'data della visita medica', 'visita', 'visita del', 'visita medica del', 'data del giudizio', 'data giudizio'],
  rilascio: ['data rilascio', 'data di rilascio', 'rilasciato il', 'data attestato', 'data di emissione'],
  scadenza: ['scadenza', 'data di scadenza', 'data scadenza', 'scadenza attestato', 'scadenza visita', 'scadenza visita medica', 'scadenza idoneità', 'valido fino al', 'valida fino al', 'validità fino al', 'scade il', 'rinnovo entro', 'prossima visita', 'prossima visita medica', 'data prossima visita', 'data della prossima visita', 'prossimo controllo', 'prossima visita entro'],
  ore: ['ore', 'n ore', 'numero ore', 'totale ore', 'durata', 'durata in ore', 'durata complessiva', 'durata del corso'],
  riferimento: ['riferimento', 'rif', 'protocollo', 'protocollo n', 'n protocollo', 'attestato n', 'n attestato', 'numero attestato', 'numero protocollo', 'codice attestato', 'prot', 'prot n', 'certificato n'],
}
type Chiave = keyof typeof chiavi
const etichette = new Map((Object.keys(chiavi) as Chiave[]).flatMap(k => chiavi[k].map(s => [normalizza(s), k] as const)))
const identita = (s: string) => normalizza(s).split(' ').sort().join(' ')

// Estrae solo valori con etichetta specifica. Nessuna copia del documento,
// di sezioni descrittive o del giudizio nella scheda della visita.
export function leggiAttestato(testo: string): SchedaAttestato {
  const n = normalizza(testo)
  if (clinico.test(n) || /\b(?:elenco (?:dei )?(?:partecipanti|lavoratori|dipendenti)|registro presenze)\b/.test(n)) errore()
  const tipo = potrebbeEssereSanitario(testo) ? 'visita' :
    /\b(?:corso|formazione|attestato di frequenza|aggiornamento|addestramento|corsista)\b/.test(n) ? 'corso' : 'altro'
  const campi = new Map<Chiave, Set<string>>()
  function registra(k: Chiave, raw: string) {
    if (tipo !== 'corso' && ['titolo', 'ente', 'ore', 'rilascio'].includes(k)) return
    let v = raw.trim()
    if (!v || v.length > 200 || /[<>_?]/.test(v) || /^(?:da completare|da verificare|non disponibile|n d|firma|omissis)\b/.test(normalizza(v))) return
    if (k === 'data' || k === 'scadenza' || k === 'rilascio') v = iso(v)
    else if (k === 'ore') {
      const ore = /^(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:ore|h)?$/i.exec(v)
      v = ore && Number(ore[1].replace(',', '.')) > 0 ? ore[1] : ''
    } else {
      if (k === 'nominativo' || k === 'nome' || k === 'cognome') {
        v = v.replace(/^(?:il |la |il\/la )?sig(?:\.ra|nora|nor)?\.?\s+/i, '')
          .split(/\s+(?:nat[oa]|residente|ha frequentato|ha partecipato|codice fiscale|c\.f\.)\b/i)[0].replace(/,$/, '').trim()
        if (/[;&/|]|\s+e\s+|,\s*\p{L}+\s+\p{L}+/iu.test(v)) errore()
        if (!/^[\p{L}’' -]{2,90}$/u.test(v)) return
      }
      if (sensibile.test(normalizza(v)) || /[:=]/.test(v)) return
      if (k === 'mansione' && !/^[\p{L}’' ()./-]{2,80}$/u.test(v)) return
      if (k === 'riferimento' && (!/^[a-z0-9][a-z0-9./-]{0,59}$/i.test(v) || !/\d/.test(v))) return
    }
    if (!v) return
    const lista = campi.get(k) ?? new Set<string>()
    if (['nominativo', 'nome', 'cognome'].includes(k) && [...lista].some(x => identita(x) !== identita(v))) errore()
    lista.add(v)
    campi.set(k, lista)
  }

  const righe = testo.split(/[\r\n]+/).map(s => s.replace(/\t/g, '|').replace(/\s+/g, ' ').trim()).filter(Boolean)
  let attesa: Chiave | undefined
  let colonne: (Chiave | undefined)[] = []
  for (const r of righe) {
    const celle = r.split('|').map(s => s.trim())
    const header = celle.map(s => etichette.get(normalizza(s)))
    if (celle.length > 1 && header.some(Boolean) && celle.every((s, i) => header[i] ||
        /^(?:firma|giudizio|esito|prescrizioni|data di nascita|codice fiscale)$/.test(normalizza(s)))) {
      colonne = header
      attesa = undefined
      continue
    }
    if (colonne.length === celle.length && !header.some(Boolean)) {
      colonne.forEach((k, i) => { if (k) registra(k, celle[i]) })
      continue
    }
    colonne = []
    for (const cella of celle) {
      if (/^(?:lavoratori|nominativi|partecipanti|dipendenti|corsisti)\s*[:=]/i.test(cella)) errore()
      const et = /^(.{1,65}?)(?:\s*[:=：]\s*|\s+[-–—]\s+)(.*)$/.exec(cella)
      const k = etichette.get(normalizza(et?.[1] ?? cella))
      if (k) {
        attesa = et?.[2] ? undefined : k
        if (et?.[2]) registra(k, et[2])
        continue
      }
      const semplice = /^(attestato n[.°º]?|prot(?:ocollo)?\.?\s*(?:n[.°º]?)?|valido fino al|valida fino al|visita del|visita medica del|svolto il|rilasciato il|scade il|durata|ore|sig\.?(?:ra)?)\s+(.+)$/i.exec(cella)
      const campo = semplice && etichette.get(normalizza(semplice[1]))
      if (semplice && campo) registra(campo, semplice[2])
      else if (/^si attesta che\s+/i.test(cella)) registra('nominativo', cella.replace(/^si attesta che\s+/i, ''))
      else if (attesa && !et) registra(attesa, cella)
      else if (/^corso (?:di |per )/i.test(cella) && !et) registra('titolo', cella)
      attesa = undefined
    }
  }
  const valore = (k: Chiave) => {
    const valori = [...campi.get(k) ?? []]
    return valori.length === 1 ? valori[0] : ''
  }
  const completo = valore('nome') && valore('cognome') ? valore('nome') + ' ' + valore('cognome') : ''
  const nominativo = valore('nominativo') || completo
  if (completo && identita(completo) !== identita(nominativo)) errore()
  return {
    tipo, nominativo, titolo: valore('titolo'), mansione: valore('mansione'), ente: valore('ente'),
    data: campi.has('data') ? valore('data') : valore('rilascio'), scadenza: valore('scadenza'),
    ore: valore('ore'), riferimento: valore('riferimento'),
  }
}

export function controllaAttestato(s: SchedaAttestato, presenze: string, oggi?: string): string[] {
  const avvisi: string[] = []
  if (s.tipo === 'altro') avvisi.push('Verifica se il documento riguarda un corso o una visita.')
  const richiesti: [keyof SchedaAttestato, string][] = [
    ['nominativo', 'nominativo'], ['mansione', 'mansione'], ['riferimento', 'riferimento del documento'],
    ['data', 'data'], ['scadenza', 'scadenza esplicita'],
  ]
  if (s.tipo === 'corso') richiesti.push(['titolo', 'titolo del corso'], ['ente', 'ente formatore'], ['ore', 'durata in ore'])
  for (const [k, nome] of richiesti) if (!s[k].trim()) avvisi.push('Dato mancante — ' + nome + '.')
  if (s.tipo === 'corso' && s.ore && (!/^\d+(?:[.,]\d+)?$/.test(s.ore) || !(Number(s.ore.replace(',', '.')) > 0)))
    avvisi.push('Verifica la durata del corso.')
  const data = iso(s.data), scadenza = iso(s.scadenza)
  const adesso = iso(oggi || '') || new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' })
  if ((s.data && !data) || (s.scadenza && !scadenza)) avvisi.push('Verifica il formato e la validità delle date.')
  if (data > adesso) avvisi.push('La data è futura. Controlla se l’attività è soltanto programmata.')
  if (scadenza && data && scadenza < data) avvisi.push('Date incoerenti. La scadenza precede la data indicata.')
  if (scadenza && scadenza < adesso) avvisi.push('Il termine indicato è scaduto. Verifica se esiste un aggiornamento.')
  else if (scadenza && Date.parse(scadenza) - Date.parse(adesso) <= 30 * 86400000)
    avvisi.push('Scadenza entro 30 giorni. Verifica il rinnovo.')
  if (s.nominativo.trim()) {
    const nomi = presenze.split(/\r?\n/).map(r => identita(r.split(/\s+[—–-]\s+/)[0])).filter(Boolean)
    const nome = identita(s.nominativo)
    const esatti = nomi.filter(n => n === nome)
    if (esatti.length > 1 || (!esatti.length && nomi.filter(n => nome.split(' ').every(t => n.split(' ').includes(t))).length > 1))
      avvisi.push('Nominativo ambiguo fra le presenze. Verifica la persona sul documento.')
    else if (!esatti.length) avvisi.push('Il nominativo non compare fra le presenze del cantiere. Verifica la persona.')
  }
  return avvisi
}
