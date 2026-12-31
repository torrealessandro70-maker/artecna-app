export type Filmato = {
  id: string
  titolo: string
  durata: number
  introduzione: string
  passi: readonly (readonly [secondo: number, testo: string])[]
}

// I tempi corrispondono alle schermate dei video locali, privi di audio.
export const filmati: readonly Filmato[] = [
  {
    id: 'incasso-sdi-v1', titolo: 'Incasso e avviso SdI', durata: 55,
    introduzione: 'Conferma un acconto già inserito senza duplicarlo. L’avviso ti ricorda di emettere la fattura.',
    passi: [
      [0, 'Apri Cantieri → Elenco. Nella riga del cliente scegli «Apri scheda».'],
      [6, 'Apri Economia → SAL e acconti → Gestisci acconti.'],
      [12, 'Verifica data, importo e metodo sulla riga esistente. In Azioni apri «Stato fiscale acconto».'],
      [18, 'In Incasso scegli «Confermo l’incasso».'],
      [24, 'Controlla la data fiscale e la modalità di fatturazione. Nell’esempio è «Immediata ordinaria».'],
      [30, 'In Motivo indica il bonifico e il totale IVA inclusa. L’importo dell’acconto resta l’imponibile.'],
      [36, 'Verifica la scelta, spunta la conferma e premi «Registra stato fiscale» una sola volta.'],
      [42, 'Leggi lo stato e il termine sopra il modulo. Se compare «Fattura da emettere», la conferma è già salvata.'],
      [49, 'Apri Centro notifiche → Fatture da emettere e controlla l’avviso. La trasmissione allo SdI resta separata.'],
    ],
  },
  {
    id: 'fattura-emessa-v1', titolo: 'Registrare una fattura emessa', durata: 52,
    introduzione: 'Riporta in ARTECNA una fattura che hai già emesso. Salvarla nel Registro non la trasmette allo SdI.',
    passi: [
      [0, 'Apri il Registro dal menu principale.'],
      [6, 'Scegli Fatture emesse. Cerca il numero e controlla data e cliente per evitare duplicati.'],
      [12, 'Se la fattura manca, premi «Nuova fattura».'],
      [17, 'Copia numero e data dal documento originale.'],
      [22, 'Indica il cliente e seleziona il cantiere corretto.'],
      [28, 'Riporta imponibile e aliquota IVA dalla fattura.'],
      [34, 'Indica l’importo effettivamente ricevuto. Nell’esempio il cliente ha pagato tutto e lo stato è «Incassata».'],
      [41, 'Controlla i dati, premi «Salva fattura» e attendi la conferma.'],
      [47, 'Verifica la riga in elenco. L’eventuale riconciliazione con un acconto è un passaggio separato.'],
    ],
  },
  {
    id: 'promemoria-agenda-v1', titolo: 'Promemoria in Agenda', durata: 54,
    introduzione: 'Fissa un controllo nel giorno che scegli. Il promemoria in Agenda è distinto dall’avviso «Fatture da emettere».',
    passi: [
      [0, 'Apri Agenda. Verifica che il promemoria non esista già e scegli «Nuova attività».'],
      [5, 'Dai un titolo all’attività, per esempio «Verificare trasmissione SdI». Aggiungi i riferimenti nelle note.'],
      [11, 'Imposta giorno, ora di inizio e fine.'],
      [16, 'Per un promemoria generico scegli «Altro» come tipo di attività e «Da fare» come stato.'],
      [22, 'Per un’attività senza operai né cantiere lascia «Da assegnare» e «Nessun collegamento». Premi «Salva attività».'],
      [28, 'Controlla la sincronizzazione e cerca il titolo nella data scelta.'],
      [33, 'Apri Centro notifiche → Impostazioni notifiche.'],
      [38, 'In Avvisi Agenda verifica gli anticipi «1 giorno prima» e «Giorno stesso». Se li cambi, premi «Salva preferenze».'],
      [46, 'L’Agenda ricorda il controllo. L’avviso fiscale segue l’acconto. In entrambi i casi la fattura va inviata a parte.'],
    ],
  },
]
