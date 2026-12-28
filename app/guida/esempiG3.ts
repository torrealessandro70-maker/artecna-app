import type { Passaggio } from './Esercitazione'

const titolo = 'Terrazzo'
const nota = 'Posa pavimento 24 mq'
const dati: [string, string][] = [['Cliente', 'Villa Aurora'], ['Titolo', titolo], ['Data', '28/12/2026']]

export const esempiG3: Record<'sopralluoghi' | 'quaderno' | 'preventivi', Passaggio[]> = {
  sopralluoghi: [
    { schermata: 'Sopralluoghi', titolo: 'Fissa la prima visita', comando: 'Nuovo sopralluogo',
      testo: 'Un cliente ti ha chiesto di rifare il pavimento del terrazzo. Apri la scheda per prendere appuntamento.' },
    { schermata: 'Nuovo sopralluogo', titolo: 'Identifica il cliente', comando: 'Cliente',
      campo: 'testo', risposta: 'Villa Aurora',
      testo: 'Scrivi «Villa Aurora». Usiamo un nome di fantasia. Nel lavoro reale aggiungi il telefono e l’indirizzo della visita.' },
    { schermata: 'Nuovo sopralluogo', titolo: 'Indica l’orario di arrivo', comando: 'Ora appuntamento',
      dati: [['Cliente', 'Villa Aurora'], ['Data sopralluogo', '28/12/2026']], campo: 'ora', risposta: '09:30',
      testo: 'Hai concordato la visita per le 09:30. Imposta l’ora e controlla la data.' },
    { schermata: 'Nuovo sopralluogo', titolo: 'Descrivi il lavoro', comando: 'Tipo lavoro',
      dati: [['Cliente', 'Villa Aurora'], ['Promemoria', 'Chiamare prima di partire']], campo: 'testo', risposta: titolo,
      testo: 'Scrivi «Terrazzo» come tipo di lavoro. Nelle note puoi precisare quali misure dovrai rilevare.' },
    { schermata: 'Nuovo sopralluogo', titolo: 'Controlla l’appuntamento', comando: 'Salva sopralluogo',
      dati: [['Cliente', 'Villa Aurora'], ['Visita', '28/12/2026 · 09:30'], ['Tipo lavoro', titolo], ['Note', 'Misurare la superficie da pavimentare']],
      testo: 'Verifica cliente, data e ora. Dopo il salvataggio potrai riaprire la scheda per aggiungere appunti e foto.' },
  ],
  quaderno: [
    { schermata: 'Strumenti · Quaderno', titolo: 'Dai un nome al rilievo', comando: 'Titolo nuovo progetto',
      campo: 'testo', risposta: titolo,
      testo: 'Scrivi «Terrazzo». Un titolo riconoscibile ti aiuterà a ritrovare il lavoro in archivio.' },
    { schermata: 'Strumenti · Quaderno', titolo: 'Apri un progetto vuoto', comando: 'Nuovo progetto',
      dati: [['Titolo nuovo progetto', titolo]],
      testo: 'Scegli «Nuovo progetto». Se il rilievo è già in archivio, usa «Apri» sulla sua riga per continuare.' },
    { schermata: 'Quaderno · Terrazzo', titolo: 'Annota lavorazione e misura', comando: 'Appunti',
      campo: 'testo', risposta: nota, dati: [['Misure rilevate', '6 m × 4 m = 24 m²']],
      testo: 'Scrivi «Posa pavimento 24 mq». Riporta negli appunti anche le quantità che serviranno per il preventivo.' },
    { schermata: 'Quaderno · Terrazzo', titolo: 'Conserva il rilievo', comando: 'Salva',
      dati: [['Titolo', titolo], ['Appunti', nota]],
      testo: 'Salva il progetto. Per trasformare gli appunti in voci, apri «Strumenti → Crea preventivo → Da Quaderno» e scegli «Terrazzo».' },
  ],
  preventivi: [
    { schermata: 'Strumenti · Crea preventivo', titolo: 'Parti dal rilievo', comando: 'Da Quaderno',
      testo: 'Hai già preso le misure del terrazzo. Con «Da Quaderno» puoi usare gli appunti per preparare le voci del preventivo.' },
    { schermata: 'Preventivo da Quaderno', titolo: 'Scegli il progetto', comando: 'Apri',
      dati: [['Quaderno', titolo]], testo: 'Trova «Terrazzo» e premi «Apri» nella sua riga. Puoi anche creare un Quaderno da questa pagina.' },
    { schermata: 'Quaderno · Terrazzo', titolo: 'Verifica gli appunti', comando: 'Salva e vai al preventivo',
      dati: [['Appunti', nota]], testo: 'Verifica il testo e la misura. Questo comando salva il Quaderno e porta gli appunti nel preventivo.' },
    { schermata: 'Preventivo da Quaderno', titolo: 'Prepara le voci', comando: 'Genera preventivo con AI',
      dati: [['Appunti', nota]], testo: 'L’AI propone le voci dagli appunti scritti. Qui usiamo una risposta di esempio. Nel lavoro reale verifica ogni riga.' },
    { schermata: 'Preventivo da Quaderno', titolo: 'Completa l’intestazione', comando: 'Cliente',
      campo: 'testo', risposta: 'Villa Aurora', dati: [['Titolo', titolo], ['Data', '28/12/2026']],
      testo: 'Scrivi «Villa Aurora» nel campo Cliente. Prima di salvare controlla anche il titolo e la data del preventivo.' },
    { schermata: 'Posa pavimento', titolo: 'Completa il prezzo mancante', comando: 'Prezzo unitario (€)',
      dati: [['Quantità', '24 m²'], ['Stato', 'Da prezzare']], campo: 'prezzo', risposta: '25',
      testo: 'Verifica unità e quantità. Inserisci 25 come prezzo al metro quadrato. È un importo di esempio per questa prova.' },
    { schermata: 'Preventivo da Quaderno', titolo: 'Verifica e salva la revisione', comando: 'Salva revisione',
      dati: [...dati, ['Posa pavimento', '24 m² × 25,00 € = 600,00 €']],
      testo: 'Verifica il totale di 600,00 €. Nella pagina reale «Salva revisione» registra il preventivo nel Registro.' },
  ],
}
