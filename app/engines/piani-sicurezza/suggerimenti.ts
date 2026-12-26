import { schede, type Bozza, type Campi, type TipoPiano } from './piano'

export type Consiglio = { valore: string, fonte: string }
export type Proposte = Record<string, Consiglio[]>
const uguale = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')

const domande: Campi = {
  indirizzo: 'Dove si svolgono i lavori?', committente: 'Chi è il committente?',
  periodo: 'Quando iniziano e finiscono i lavori?', datore: 'Chi è il datore di lavoro?',
  ufficio: 'Dove si trova l’ufficio di cantiere e qual è il recapito?',
  direttore: 'Chi è il direttore tecnico di cantiere?', preposti: 'Chi sono il capocantiere e i preposti incaricati?',
  rspp: 'Chi è il responsabile del servizio di prevenzione e protezione?',
  preposto: 'Chi è il preposto incaricato per il ponteggio?', redattore: 'Chi è la persona competente incaricata?',
  responsabile: 'Quale datore è responsabile delle operazioni?', squadra: 'Chi fa parte della squadra e con quali qualifiche?',
  fabbricante: 'Quali fabbricante e modello risultano dal libretto?', libretto: 'Quali sono i riferimenti del libretto e dell’autorizzazione?',
  disegno: 'Che disegno esecutivo è stato predisposto, da chi e in quale revisione?',
  ancoraggi: 'Quali ancoraggi sono indicati sul disegno verificato?', dpi: 'Quali DPI sono previsti e documentati?',
  formazione: 'Quali attestati e registri documentano la formazione?', allegati: 'Quali allegati e revisioni accompagnano il piano?',
  note: 'Cosa resta da verificare?', verifiche: 'Quali verifiche sono documentate o programmate?',
  rilievi: 'Quali riferimenti tecnici risultano dal sopralluogo?', attivita: 'Quali attività dovrà eseguire la squadra?',
  rischi: 'Quali rischi sono stati individuati per questa fase?', misure: 'Quali misure sono state definite per questa fase?',
  materiali: 'Quali materiali sono previsti?', attrezzature: 'Quali attrezzature sono previste?',
  ponteggio: 'Quali dati sono disponibili sul ponteggio?', emergenza: 'Come sono organizzate le emergenze?',
}
export function domanda(k: string, nome: string) {
  return domande[k] || 'Quali dati puoi indicare per «' + nome + '»?'
}

export function suggerimenti(tipo: TipoPiano, b: Bozza, avvisi: string[], altro?: Campi): Proposte {
  const proposte: Proposte = {}
  const c = b.campi
  const ammissibili = new Set(schede[tipo].flatMap(s => s.campi.map(([k]) => k)))
  function proponi(k: string, dato: string | undefined, fonte: string) {
    const valore = dato?.trim()
    if (!valore || !ammissibili.has(k) || ['data','cantiere','revisione'].includes(k)) return
    if (uguale(c[k] || '', valore) || /^(da (verificare|completare|compilare)|non disponibile)$/i.test(valore)) return
    const lista = proposte[k] ||= []
    if (!lista.some(p => uguale(p.valore, valore))) lista.push({ valore, fonte })
  }
  // Nessuna deduzione di nomine, idoneità, progetti o calcoli a partire dalle presenze.
  for (const d of b.letture || []) {
    for (const [k, valori] of Object.entries(d.valori)) {
      for (const v of valori) proponi(k, v, d.nome)
    }
  }
  if (altro) {
    for (const k of ['indirizzo', 'committente', 'periodo', 'ufficio', 'rilievi', 'ponteggio']) {
      if (!c[k]?.trim()) proponi(k, altro[k], tipo === 'pos' ? 'PiMUS dello stesso cantiere' : 'POS dello stesso cantiere')
    }
    if (!c.datore?.trim() && c.impresa && uguale(c.impresa, altro.impresa || ''))
      proponi('datore', altro.datore, 'Stessa impresa nell’altro piano del cantiere')
  }
  const nome = c.cantiere?.trim()
  if (!c.committente?.trim() && !proposte.committente && nome && !avvisi.some(a => /committente discordante/i.test(a)) &&
      /^[\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){1,3}$/u.test(nome) && !/\b(cantiere|lavori|via|piazza|viale|garage|ufficio|appartamento|cortile|prova|villa|casa|palazzina|facciata)\b/i.test(nome))
    proponi('committente', nome, 'Solo nome del cantiere. Verifica che coincida con il committente')
  if (tipo === 'pos') {
    if (!c.attivita?.trim() && !proposte.attivita && !/rettifica/i.test(c.lavorazioni || ''))
      proponi('attivita', c.lavorazioni, 'Lavorazioni previste. Verifica chi le esegue')
    if (!c.macchine?.trim() && !proposte.macchine)
      proponi('macchine', c.attrezzature, 'Attrezzature registrate. Verifica l’impiego effettivo')
    if (!c.opere?.trim() && !proposte.opere)
      proponi('opere', c.ponteggio, 'Riferimenti al ponteggio da controllare')
  }
  return proposte
}

export function attivitaPreviste(campi: Campi) {
  return [...new Set((campi.lavorazioni || '').split('\n').map(s => s.trim())
    .filter(s => s && !/^Da verificare dopo rettifica/i.test(s)))]
}

// L'inserimento multiplo non deve accettare ipotesi ricavate dal nome,
// suggerimenti dell'altro piano o sostituzioni di valori già presenti.
export function univoci(dati: Bozza, proposte: Proposte, esclusi: string[] = []) {
  return Object.fromEntries(Object.entries(proposte).flatMap(([k, lista]) => {
    if (lista.length !== 1 || esclusi.includes(k) || dati.campi[k]?.trim()) return []
    const { fonte, valore } = lista[0]
    return dati.letture?.some(d => d.nome === fonte && d.valori[k]?.includes(valore)) ? [[k, valore]] : []
  })) as Campi
}
