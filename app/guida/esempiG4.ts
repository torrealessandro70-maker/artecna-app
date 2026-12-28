import type { Passaggio } from './Esercitazione'

const nome = 'Villa Aurora'
const contratto = 'Terrazzo'
const posa = 'Posa pavimento'
const scegli = { campo: 'scelta', comando: 'Cantiere', risposta: nome, alternativa: 'Casa Olmo' } as const
const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })
export const previsto = 600
export const avanzamento = 50
export function maturatoEsempio(percentuale: number) {
  return Number.isFinite(percentuale) && percentuale >= 0 && percentuale <= 100
    ? euro.format(previsto * percentuale / 100) : '—'
}
const importo = euro.format(previsto)
const documento = contratto + ' — ' + importo

export const esempiG4: Record<'cantieri' | 'varianti' | 'sal', Passaggio[]> = {
  cantieri: [
    { schermata: 'Cantieri · Elenco', titolo: 'Controlla se il cantiere esiste già', comando: 'Cerca cantiere',
      campo: 'testo', risposta: nome,
      testo: 'Cerca «Villa Aurora». Se trovi già la scheda, aprila per evitare di registrare due volte lo stesso lavoro.' },
    { schermata: 'Cantieri · Elenco', titolo: 'Crea la scheda', comando: 'Nuovo cantiere',
      dati: [['Ricerca', nome], ['Risultati', 'Nessun cantiere trovato']],
      testo: 'In questa prova il cantiere manca. Premi «Nuovo cantiere» per aprire il modulo.' },
    { schermata: 'Nuovo cantiere', titolo: 'Scegli un nome riconoscibile', comando: 'Nome cantiere',
      campo: 'testo', risposta: nome, testo: 'Scrivi «Villa Aurora». Con questo nome ritroverai il lavoro nei rapportini e nel fascicolo.' },
    { schermata: 'Nuovo cantiere', titolo: 'Indica l’importo previsto', comando: 'Preventivo €',
      campo: 'importo', risposta: String(previsto), dati: [['Nome cantiere', nome]],
      testo: 'Inserisci 600, l’importo di esempio per il pavimento. Le singole lavorazioni si importeranno a parte nel SAL.' },
    { schermata: 'Nuovo cantiere', titolo: 'Controlla i dati', comando: 'Aggiungi',
      dati: [['Nome cantiere', nome], ['Preventivo', importo]],
      testo: 'Verifica nome e importo, poi premi «Aggiungi». Nella pagina reale questo comando crea il cantiere.' },
    { schermata: 'Cantieri · Elenco', titolo: 'Ritrova il lavoro', comando: 'Apri scheda',
      dati: [['Cantiere', nome], ['Preventivo', importo]],
      testo: 'Apri la scheda di Villa Aurora. Da qui puoi raggiungere il Quaderno, i documenti e le varianti del cantiere.' },
  ],
  varianti: [
    { schermata: 'Strumenti · Crea preventivo', titolo: 'Distingui il lavoro extra', comando: 'Variante di cantiere',
      testo: 'Il cliente chiede anche il battiscopa. Scegli «Variante di cantiere». Puoi arrivarci anche da «Scheda cantiere → Varianti».' },
    { schermata: 'Variante di cantiere', titolo: 'Individua il cantiere', ...scegli,
      testo: 'Seleziona «Villa Aurora». Per questa prova il preventivo del terrazzo è già collegato come contratto.' },
    { schermata: 'Varianti', titolo: 'Apri una nuova bozza', comando: 'Nuova variante',
      dati: [['Cantiere', nome], ['Contratto', documento]],
      testo: 'Prima di creare la variante controlla che non esista già una bozza per lo stesso lavoro.' },
    { schermata: 'Nuova variante', titolo: 'Dai un titolo alla variante', comando: 'Titolo *',
      campo: 'testo', risposta: 'Battiscopa', testo: 'Scrivi «Battiscopa». Scegli un titolo breve che distingua questa richiesta dalle altre.' },
    { schermata: 'Nuova variante', titolo: 'Precisa la lavorazione', comando: 'Descrizione',
      campo: 'testo', risposta: 'Posa battiscopa 8 ml',
      testo: 'Scrivi «Posa battiscopa 8 ml». Per facilitare la revisione indica sempre quantità e unità di misura.' },
    { schermata: 'Nuova variante', titolo: 'Conserva la richiesta in bozza', comando: 'Salva bozza',
      dati: [['Titolo', 'Battiscopa'], ['Descrizione', 'Posa battiscopa 8 ml'], ['Data variante', '28/12/2026']],
      testo: 'Verifica la data e salva la bozza. Potrai completare le voci e preparare la proposta. L’approvazione è un passaggio separato.' },
  ],
  sal: [
    { schermata: 'Cantieri · Fascicolo cantiere', titolo: 'Scegli il cantiere', ...scegli,
      testo: 'Per aggiornare lo stato di avanzamento lavori (SAL), seleziona «Villa Aurora» nel fascicolo.' },
    { schermata: 'Fascicolo cantiere', titolo: 'Apri lo stato di avanzamento', comando: 'SAL',
      dati: [['Cantiere', nome]], testo: 'Apri «SAL». Se la lavorazione è già nella tabella operativa, puoi passare direttamente alla percentuale.' },
    { schermata: 'SAL', titolo: 'Prepara le lavorazioni', comando: 'Preparazione SAL',
      dati: [['Cantiere', nome], ['Lavorazioni nel SAL', 'Nessuna']],
      testo: 'Questa è la prima rilevazione. Con «Preparazione SAL» puoi scegliere le voci da importare.' },
    { schermata: 'Importa lavorazioni dal preventivo', titolo: 'Scegli il preventivo', comando: 'Preventivo',
      campo: 'scelta', risposta: documento, alternativa: 'Bagno — 900,00 €',
      testo: 'Scegli «Terrazzo», il preventivo da 600 €. Verifica che il documento sia quello del lavoro da misurare.' },
    { schermata: 'Importa lavorazioni dal preventivo', titolo: 'Verifica le righe selezionate', comando: 'Importa nel SAL',
      dati: [['Voce selezionata', posa], ['Superficie', '24 m²'], ['Totale selezionato', importo]],
      testo: 'Importa solo le voci che ti servono. Una riga indicata come «Già nel SAL» è già presente e non va importata di nuovo.' },
    { schermata: 'Preparazione SAL', titolo: 'Rientra nella tabella operativa', comando: 'Torna al cantiere',
      dati: [['Cantiere', nome], ['Lavorazioni importate', '1']],
      testo: 'Torna al cantiere e cerca «Posa pavimento» nella tabella del SAL operativo.' },
    { schermata: 'SAL operativo', titolo: 'Registra la quota eseguita', comando: '% eseguita',
      campo: 'percentuale', risposta: String(avanzamento), dati: [['Lavorazione', posa], ['Importo previsto', importo]],
      testo: 'Hai posato 12 m² su 24. Inserisci 50 e controlla il maturato. Nella pagina reale premi Invio o esci dal campo per salvare.' },
  ],
}
