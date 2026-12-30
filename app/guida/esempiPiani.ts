import type { Passaggio } from './Esercitazione'

const cantiere = 'Villa Aurora'
const scegli = {
  titolo: 'Scegli il cantiere', comando: 'Seleziona il cantiere',
  campo: 'scelta', risposta: cantiere, alternativa: 'Casa Olmo',
  testo: 'Seleziona «Villa Aurora». Nella pagina reale vedrai i dati raccolti per quel cantiere e le fonti da controllare.',
} as const

// Sono solo schede di esempio. Il pulsante della proposta fa avanzare la guida.
function proposta(testo: string, dettaglio: string): Passaggio[] {
  return [
    { schermata: 'Prima stesura con AI', titolo: 'Controlla cosa invieresti', comando: 'Prepara bozza con AI',
      dati: [['Testo tecnico per l’AI', testo], ['Foto selezionate', 'Nessuna']],
      testo: 'Rileggi il testo tecnico e togli nomi, contatti e prezzi. Qui il pulsante mostra un esempio già scritto, senza usare l’AI.' },
    { schermata: 'Proposta AI da rivedere', titolo: 'Riconosci un dettaglio errato', comando: 'Scarta proposta',
      dati: [['Testo tecnico', testo], ['Proposta di esempio', dettaglio]],
      testo: 'La proposta non corrisponde al testo tecnico. Premi «Scarta proposta». Puoi proseguire a mano nella bozza.' },
  ]
}

function verifica(piano: string, voce: string): Passaggio[] {
  return [
    { schermata: 'Dati raccolti', titolo: 'Ritrova le verifiche aperte', comando: 'Vai ai controlli',
      dati: [['Cantiere', cantiere], ['Stato', 'In preparazione']],
      testo: 'Usa «Vai ai controlli» in alto nella scheda per raggiungere il riepilogo delle voci da rivedere.' },
    { schermata: 'Prima di presentarlo al tecnico', titolo: 'Individua i dati mancanti', comando: 'Mostra cosa manca',
      testo: 'Apri l’elenco dei punti da completare. Lascia in sospeso i riscontri che non hai ancora verificato sui documenti.' },
    { schermata: 'Bozza ' + piano, titolo: 'Conserva il lavoro da completare', comando: 'Salva bozza',
      dati: [['Cantiere', cantiere], ['Da verificare', voce]],
      testo: 'Simula il salvataggio. Nella pagina reale scarichi un file JSON. Con «Apri bozza» puoi riprenderlo nello stesso cantiere e nello stesso tipo di piano.' },
  ]
}

export const esempiPiani: Record<'pos' | 'pimus', Passaggio[]> = {
  pos: [
    { schermata: 'Strumenti · Crea POS', ...scegli },
    { schermata: 'Completiamo il piano', titolo: 'Controlla un dato suggerito', comando: 'Usa',
      dati: [['Committente nel documento', 'Cooperativa Aurora'], ['Suggerimento', 'Cooperativa Aurora']],
      testo: 'Il nome coincide con quello del documento di esempio. Premi «Usa» per inserirlo nel campo Committente.' },
    ...proposta('Posa pavimento sul terrazzo', 'Posa pavimento nel garage'),
    { schermata: 'Bozza POS', titolo: 'Apri la prima fase', comando: 'Fase di lavoro 1',
      dati: [['Lavorazione', 'Posa pavimento sul terrazzo']],
      testo: 'Apri «Fase di lavoro 1» per descrivere l’attività. Per un’altra lavorazione puoi usare «+ Aggiungi fase».' },
    { schermata: 'Fase di lavoro 1', titolo: 'Indica attività, zona e addetti', comando: 'Attività, zona e addetti',
      campo: 'testo', risposta: 'Posa pavimento, terrazzo, squadra A',
      testo: 'Scrivi «Posa pavimento, terrazzo, squadra A». La descrizione è di esempio. I campi dedicati a rischi e misure restano da completare.' },
    ...verifica('POS', 'Rischi specifici e interferenze'),
  ],
  pimus: [
    { schermata: 'Strumenti · Crea PiMUS', ...scegli },
    { schermata: 'Completiamo il piano', titolo: 'Confronta il modello con il libretto', comando: 'Usa',
      dati: [['Libretto di esempio', 'Ponteggi Aurora, modello A'], ['Fabbricante e modello', 'Ponteggi Aurora, modello A']],
      testo: 'Il suggerimento coincide con il libretto di esempio. Premi «Usa» per riportarlo nel campo «Fabbricante e modello».' },
    ...proposta('Ponteggio sul lato nord', 'Ponteggio sul lato sud'),
    { schermata: 'Bozza PiMUS', titolo: 'Ritrova il riferimento al disegno', comando: 'Disegno e progetto',
      testo: 'Apri «Disegno e progetto» per indicare quale tavola hai consultato. Nell’esempio sono disponibili due revisioni.' },
    { schermata: 'Disegno e progetto', titolo: 'Riporta la revisione indicata', comando: 'Disegno esecutivo, revisione e firmatario',
      dati: [['Tavola di esempio', 'D1'], ['Revisione in uso', '02'], ['Firmatario', 'Tecnico A']],
      campo: 'testo', risposta: 'D1, rev. 02, Tecnico A',
      testo: 'Scrivi «D1, rev. 02, Tecnico A». Usa la revisione della tavola di esempio che vedi qui sotto.' },
    ...verifica('PiMUS', 'Riferimenti ad autorizzazione e libretto'),
  ],
}
