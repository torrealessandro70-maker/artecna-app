// Testi di guida statici. Il percorso segue l’ordine dei gruppi e comprende
// i campi dei soli gruppi aperti, senza leggere i valori delle schede.
type Voci = Record<string, readonly [string, string]>

const comandi: Voci = {
  ricarica: ['Ricarica dati', 'Rileggi il cantiere per ripartire dai dati attuali. Prima conserva la bozza e gli eventuali aggiornamenti del registro riservato.'],
  fonti: ['Dati raccolti', 'Controlla da quali fonti provengono i dati. Se hai aperto una copia locale, confrontala con le ultime modifiche del cantiere.'],
  'vai-controlli': ['Vai ai controlli', 'Raggiungi il riepilogo dei punti aperti e dei riscontri da verificare sui documenti.'],
  avvisi: ['Punti da verificare', 'Apri l’elenco e confronta le segnalazioni con le fonti originali prima di usare i dati proposti.'],
  documenti: ['Importa documenti', 'Trascina i documenti del cantiere o scegli «Seleziona file». La lettura avviene sul dispositivo. Verifica le proposte prima di inserirle.'],
  suggerimenti: ['Suggerimenti da confermare', 'Confronta dato e fonte. Nei campi vuoti puoi accettare una proposta con «Usa» o con un doppio clic sul testo grigio se la proposta è unica.'],
  usa: ['Usa il dato', 'Inserisci nel campo il valore indicato, dopo averne controllato la provenienza.'],
  selezionati: ['Inserisci dati selezionati', 'Controlla ogni proposta e togli la spunta a quelle dubbie. Il pulsante trasferisce nella bozza i valori selezionati.'],
  diversi: ['Dati discordanti', 'Confronta il valore già presente con quello proposto e controlla quale fonte è aggiornata.'],
  sostituisci: ['Sostituisci il dato', 'Sostituisci il dato attuale solo dopo aver verificato il documento e la revisione corretti.'],
  completa: ['Completa i campi', 'Apri le domande per i campi vuoti o compila direttamente le sezioni della bozza in basso.'],
  risposta: ['Rispondi alla domanda', 'Scrivi il dato richiesto se lo conosci. Se manca un riscontro, lascia vuota la risposta e scegli «Salta».'],
  continua: ['Prosegui nelle domande', '«Conferma e continua» inserisce la risposta nella bozza. «Salta» lascia il campo vuoto per un controllo successivo.'],
  'usa-continua': ['Usa e continua', 'Verifica il valore indicato dalla fonte. Con questo comando lo inserisci nella bozza e passi alla domanda successiva.'],
  'chiudi-domande': ['Chiudi domande', 'Torna alla compilazione libera. Le risposte già confermate restano nella bozza.'],
  attestati: ['Corsi e visite', 'Usa il registro riservato per i documenti delle singole persone. Escludi diagnosi e referti. Salva il registro separatamente dalla bozza.'],
  'apri-registro': ['Apri registro riservato', 'Scegli il file JSON del registro dello stesso account e cantiere. Ricontrolla le schede prima di confermarle.'],
  'salva-registro': ['Scarica registro riservato', 'Il file JSON contiene solo le schede confermate. Conservalo in una cartella riservata e verifica il download.'],
  'conferma-scheda': ['Conferma scheda', 'Controlla il documento originale, il nominativo e le date. Risolvi le incongruenze prima di confermare.'],
  'inserisci-corso': ['Riferimento del corso', 'Verifica che il corso riguardi la squadra attuale. Puoi riportare nella bozza il riferimento confermato.'],
  integra: ['Aggiungi al testo tecnico', 'Controlla i termini proposti. Il comando li aggiunge al testo che potrai rivedere prima di chiedere la stesura all’AI.'],
  foto: ['Foto dei lavori', 'Puoi scegliere fino a tre foto. Evita persone riconoscibili e dati personali. Le foto restano fuori dalla copia JSON della bozza.'],
  'archivio-foto': ['Archivio del cantiere', 'Apri l’archivio e scegli solo le immagini pertinenti a questa bozza. Controlla le anteprime.'],
  'conferma-foto': ['Conferma delle foto', 'Controlla ogni immagine prima di spuntare la casella. L’invio avviene quando premi «Prepara bozza con AI».'],
  genera: ['Prepara bozza con AI', 'È facoltativo. Premendo il pulsante invii il testo tecnico e le eventuali foto confermate. Puoi anche proseguire a mano.'],
  inserisci: ['Inserisci nella bozza', 'Confronta la proposta con le fonti. Puoi inserirla come sintesi modificabile o scartarla. Verifica prima se esiste già una sintesi.'],
  scarta: ['Scarta proposta', 'Rimuovi la proposta in attesa. Potrai rivedere il testo tecnico o proseguire a mano.'],
  sintesi: ['Sintesi tecnica da verificare', 'Correggi il testo rispetto ai documenti del cantiere e completa i punti aperti con gli esiti delle verifiche.'],
  apri: ['Apri bozza', 'Scegli la copia JSON dello stesso cantiere e dello stesso piano. Prima di sostituire la scheda conserva le modifiche in corso.'],
  controlli: ['Controlli documentali', 'Rivedi i punti aperti. Il riepilogo aiuta a preparare la documentazione per la verifica del tecnico.'],
  mancanti: ['Mostra cosa manca', 'Apri l’elenco dei dati da completare o correggere. Torna alle sezioni interessate e verifica di nuovo il riepilogo.'],
  verifica: ['Riferimenti e allegati', 'Apri questa sezione e confronta una voce alla volta con il relativo documento aggiornato.'],
  riscontro: ['Riferimento verificato', 'Indica documento, data o revisione ed esito del confronto. Lascia fuori i dati sanitari.'],
  conferma: ['Conferma il confronto', 'Spunta solo la voce che hai verificato. Dopo aver modificato il piano o riaperto una copia, ripeti il controllo.'],
  anteprima: ['Anteprima del documento', 'Apri l’anteprima e verifica i dati, le parti da completare e i riscontri ancora aperti.'],
  salva: ['Salva bozza', 'Scarica la copia JSON per riprendere il lavoro. Contiene dati personali. Conservala in una cartella riservata e verifica il download.'],
  word: ['Scarica Word', 'Scarica il documento modificabile. Per riprendere la compilazione nell’app conserva anche la bozza JSON.'],
  stampa: ['Stampa o salva PDF', 'Apre la finestra di stampa del browser. Verifica i punti aperti nel documento prima di scegliere la stampante o il PDF.'],
}

const dati: Voci = {
  'gruppo-cantiere': ['Cantiere e impresa', 'Apri la sezione per verificare l’intestazione, il periodo e i dati dell’impresa. I numeri indicano quanti campi sono compilati.'],
  'nome-cantiere': ['Nome del cantiere', 'Il nome segue la scelta fatta in alto. Controlla che il cantiere corrisponda ai documenti consultati.'],
  indirizzo: ['Indirizzo del cantiere', 'Controlla via, numero civico e comune del luogo dei lavori.'],
  committente: ['Committente', 'Usa il nominativo o la ragione sociale indicati nel contratto. Verifica il dato anche se è già proposto.'],
  periodo: ['Periodo dei lavori', 'Riporta inizio e fine previsti dal programma aggiornato del cantiere.'],
  impresa: ['Impresa esecutrice', 'Verifica la ragione sociale dell’impresa che esegue le lavorazioni descritte.'],
  datore: ['Datore di lavoro', 'Verifica il nominativo nei documenti dell’impresa esecutrice.'],
  sede: ['Sede e telefono', 'Indica l’indirizzo della sede dell’impresa e il recapito aggiornato.'],
  ufficio: ['Ufficio di cantiere', 'Indica ubicazione e recapito dell’ufficio di cantiere, se presente.'],
  data: ['Data della bozza', 'Controlla la data proposta e aggiornala se stai riprendendo una bozza precedente.'],
  revisione: ['Revisione', 'Usa il numero della versione che stai preparando. Verifica la corrispondenza con gli allegati.'],
  'gruppo-lavorazioni': ['Lavori e risorse del cantiere', 'Apri la sezione e confronta le voci raccolte con i lavori e le risorse effettivamente previsti.'],
  lavorazioni: ['Lavorazioni', 'Controlla le voci confrontandole con il preventivo e le varianti approvate.'],
  rilievi: ['Rilievi e Quaderno', 'Indica i riferimenti tecnici del sopralluogo e del Quaderno, con la data del rilievo.'],
  presenze: ['Presenze storiche', 'Confronta le presenze registrate con la squadra prevista per i lavori attuali.'],
  materiali: ['Materiali registrati', 'Controlla quali materiali riguardano effettivamente le attività del piano.'],
  attrezzature: ['Attrezzature registrate', 'Confronta l’elenco con i mezzi previsti in cantiere. Segnala le differenze da chiarire.'],
  ponteggio: ['Riferimenti al ponteggio', 'Verifica le indicazioni raccolte confrontandole con la documentazione specifica del ponteggio.'],
}

const riesame: Voci = {
  'gruppo-allegati': ['Allegati e riesame', 'Apri la sezione per indicare i documenti di supporto e chi seguirà il riesame della bozza.'],
  allegati: ['Elenco degli allegati', 'Indica il titolo e la revisione di ogni documento da allegare. Controlla la disponibilità dei file.'],
  note: ['Note e integrazioni', 'Segnala quali informazioni sono ancora da verificare e con chi chiarirle.'],
  referente: ['Referente per la verifica', 'Indica la persona che esaminerà i punti ancora aperti.'],
  scadenza: ['Data di verifica', 'Inserisci la data prevista per il prossimo riesame del piano.'],
}

const pos: Voci = {
  'gruppo-direttore': ['Squadra e incarichi', 'Apri la sezione e confronta i nominativi con gli incarichi documentati per questo cantiere.'],
  direttore: ['Direttore tecnico di cantiere', 'Verifica il nominativo e l’incarico nei documenti del cantiere.'],
  preposti: ['Capocantiere e preposti', 'Indica per ciascuna figura il nominativo e l’incarico effettivo.'],
  rspp: ['RSPP', 'Riporta il nominativo del responsabile del servizio di prevenzione e protezione indicato nell’incarico.'],
  medico: ['Medico competente', 'Se previsto, indica il medico incaricato. Lascia fuori le informazioni sanitarie dei lavoratori.'],
  rls: ['RLS o RLST', 'Riporta il rappresentante indicato nella documentazione disponibile, ove designato.'],
  soccorso: ['Primo soccorso', 'Controlla i nominativi degli addetti negli incarichi aggiornati.'],
  incendio: ['Antincendio ed evacuazione', 'Confronta l’elenco degli addetti con gli incarichi e la squadra del cantiere.'],
  emergenze: ['Responsabili delle emergenze', 'Riporta incarichi e nominativi come risultano dai documenti del cantiere.'],
  mansioni: ['Mansioni di sicurezza', 'Collega ogni figura alle mansioni descritte nell’incarico.'],
  squadra: ['Squadra di lavoro', 'Distinguendo le imprese, indica dipendenti, autonomi, numero di addetti e qualifiche.'],
  formazione: ['Formazione dei lavoratori', 'Indica i documenti consultati. Puoi riportare i riferimenti dei corsi confermati da «Corsi e visite».'],
  'gruppo-attivita': ['Organizzazione e prevenzione', 'Apri la sezione per descrivere come sono organizzati i lavori. Controlla i dati con il datore di lavoro.'],
  attivita: ['Attività effettive', 'Distingui le lavorazioni dell’impresa da quelle dei subaffidatari.'],
  organizzazione: ['Organizzazione del lavoro', 'Indica modalità di esecuzione e turni in base al programma del cantiere.'],
  psc: ['Procedure del PSC', 'Se previsto, consulta il PSC aggiornato e richiama le procedure che riguardano queste lavorazioni.'],
  opere: ['Opere provvisionali', 'Verifica quali opere provvisionali o ponteggi sono effettivamente previsti e indica i riferimenti disponibili.'],
  macchine: ['Macchine e impianti', 'Riporta i mezzi e gli impianti previsti nelle singole lavorazioni.'],
  sostanze: ['Sostanze e schede', 'Abbina i prodotti impiegati alle rispettive schede di sicurezza aggiornate.'],
  rumore: ['Valutazione del rumore', 'Trascrivi l’esito dal documento di valutazione e indicane il riferimento.'],
  dpi: ['DPI forniti', 'Per ogni attività riporta i dispositivi e le modalità d’impiego documentate.'],
  emergenza: ['Gestione delle emergenze', 'Riporta le procedure e i riferimenti di coordinamento previsti per questo cantiere.'],
}
const fasi: Voci = {
  'crea-fasi': ['Crea fasi dalle lavorazioni', 'Il comando prepara una fase per voce. Controlla le attività risultanti e completa ogni fase con il datore di lavoro.'],
  'gruppo-fase': ['Fase di lavoro', 'Apri la fase per indicare zona, addetti, rischi, interferenze, misure e riferimenti specifici.'],
  'fase-attivita': ['Attività, zona e addetti', 'Descrivi una sola fase e indica dove si svolge e chi la esegue.'],
  'fase-rischi': ['Rischi e interferenze', 'Riporta quanto emerso dalla valutazione della fase, comprese le interferenze con altre attività.'],
  'fase-misure': ['Misure della fase', 'Collega ai rischi specifici le misure, le procedure e i DPI definiti per la fase.'],
  'fase-riferimenti': ['Responsabili e documenti', 'Indica chi segue questa fase e i riferimenti dei documenti utilizzati.'],
  'aggiungi-fase': ['Aggiungi fase', 'Crea una nuova sezione per un’altra fase. Controlla che non sia già presente tra quelle ricavate dalle lavorazioni.'],
}

const pimus: Voci = {
  'gruppo-responsabile': ['Ponteggio e squadra', 'Apri la sezione per verificare incarichi e squadra. Identifica il ponteggio dai documenti del sistema previsto.'],
  responsabile: ['Datore responsabile', 'Riporta il nominativo del datore responsabile delle operazioni sul ponteggio.'],
  redattore: ['Redattore del PiMUS', 'Indica la persona competente incaricata della redazione, verificando il documento d’incarico.'],
  preposto: ['Preposto alle operazioni', 'Controlla il nominativo nell’incarico relativo alle operazioni sul ponteggio.'],
  fabbricante: ['Fabbricante e modello', 'Riprendi dal libretto l’identificazione esatta del ponteggio e controllala con la persona competente.'],
  tipo: ['Tipologia di ponteggio', 'Riporta la tipologia indicata nella documentazione del sistema scelto.'],
  libretto: ['Autorizzazione e libretto', 'Trascrivi gli estremi dei documenti consultati. Verifica che riguardino il modello indicato.'],
  squadra: ['Squadra del ponteggio', 'Controlla incarichi, qualifiche e riferimenti alla formazione delle persone previste per le operazioni.'],
  ubicazione: ['Ubicazione e configurazione', 'Riporta posizione, dimensioni e configurazione dalle tavole verificate per questo cantiere.'],
  'gruppo-disegno': ['Disegno e progetto', 'Apri la sezione con gli elaborati aggiornati a disposizione. Fai verificare le corrispondenze alla persona competente.'],
  disegno: ['Disegno esecutivo', 'Indica il riferimento alla tavola, la revisione e il firmatario.'],
  carichi: ['Carichi', 'Riporta i dati documentati per impalcati e appoggi, con il riferimento all’elaborato verificato.'],
  ancoraggi: ['Posizione e tipologia degli ancoraggi', 'Richiama la tavola verificata e i relativi dettagli. Sottoponi i dati mancanti al tecnico.'],
  progetto: ['Progetto e calcolo', 'Se previsti, riporta gli estremi del progetto e dei calcoli, con versione e riferimento agli elaborati.'],
  planimetria: ['Planimetria', 'Richiama l’elaborato che individua aree di montaggio, deposito, delimitazioni e viabilità.'],
  'gruppo-appoggio': ['Organizzazione e rischi', 'Apri la sezione per riportare verifiche, procedure e misure definite per la configurazione documentata.'],
  appoggio: ['Piano di appoggio', 'Riporta esito e riferimento della verifica effettuata per questo cantiere.'],
  tracciamento: ['Tracciamento', 'Richiama gli elaborati e i controlli previsti per prima campata, quote, verticalità e distanze.'],
  dpi: ['DPI e sistema anticaduta', 'Trascrivi le indicazioni della persona competente sui dispositivi e i riferimenti ai punti di collegamento.'],
  mezzi: ['Attrezzature', 'Indica le attrezzature previste e i riferimenti alle procedure di installazione e uso.'],
  interferenze: ['Interferenze', 'Riporta le interferenze individuate, comprese eventuali linee elettriche, e i relativi riscontri.'],
  realizzazione: ['Realizzazione degli ancoraggi', 'Richiama i dettagli e le procedure documentati per il ponteggio in esame.'],
  meteo: ['Condizioni meteorologiche', 'Riporta quanto previsto nelle procedure per le condizioni meteo del cantiere.'],
  caduta: ['Caduta di materiali', 'Indica i riferimenti alle misure definite per il rischio di caduta di materiali e oggetti.'],
  emergenza: ['Emergenze e recupero', 'Riporta i riferimenti alle procedure di emergenza e recupero predisposte per il cantiere.'],
  'gruppo-montaggio': ['Sequenze, uso e controlli', 'Apri la sezione e consulta le tavole per ciascuna operazione. Fai riesaminare le sequenze dalla persona competente.'],
  montaggio: ['Montaggio', 'Riporta la sequenza documentata per il montaggio e i riferimenti alle tavole pertinenti.'],
  trasformazione: ['Trasformazione', 'Se prevista, indica gli schemi e le procedure specifici per la trasformazione.'],
  smontaggio: ['Smontaggio', 'Indica la procedura documentata per lo smontaggio e le relative tavole.'],
  uso: ['Utilizzo e accessi', 'Riporta le regole di utilizzo e di accesso definite per questo ponteggio.'],
  verifiche: ['Verifiche del ponteggio', 'Riporta i controlli preliminari e quelli durante l’uso, distinguendo gli esiti disponibili dalle verifiche programmate.'],
}

export const aiutiPiani: Voci = {}
export const passiPiani: Record<string, string[]> = {}
for (const tipo of ['pos', 'pimus'] as const) {
  const prefisso = tipo === 'pos' ? 'po-' : 'pi-'
  const sigla = tipo === 'pos' ? 'POS' : 'PiMUS'
  const campi = { ...dati, ...(tipo === 'pos' ? pos : pimus), ...riesame, ...(tipo === 'pos' ? fasi : {}) }
  const voci: Voci = {
    ...comandi, ...campi,
    cantiere: ['Seleziona il cantiere · ' + sigla, 'Scegli il cantiere dall’elenco e attendi il caricamento dei dati. Se la scheda è già aperta, controlla il nome e prosegui con «Avanti».'],
    tecnico: ['Testo tecnico per l’AI', (tipo === 'pos'
      ? 'Descrivi attività, fasi, macchine e interferenze note.'
      : 'Usa i dati del ponteggio e dell’area già verificati sui documenti.') + ' Rimuovi nomi, contatti e prezzi prima dell’invio.'],
  }
  if (tipo === 'pos') voci['rimuovi-fase'] = ['Elimina fase', 'Verifica la fase selezionata. Dopo la conferma la fase e i suoi dati vengono rimossi dalla bozza.']
  for (const [k, testo] of Object.entries(voci)) aiutiPiani[prefisso + k] = testo
  passiPiani[tipo] = [
    'cantiere', 'fonti', 'avvisi', 'documenti', 'suggerimenti', 'diversi', 'completa', 'risposta', 'continua',
    'attestati', 'tecnico', 'foto', 'conferma-foto', 'genera', 'inserisci', 'sintesi',
    ...Object.keys(campi),
    'controlli', 'mancanti', 'verifica', 'riscontro', 'conferma', 'anteprima', 'salva', 'word', 'stampa',
  ].map(k => prefisso + k)
}
