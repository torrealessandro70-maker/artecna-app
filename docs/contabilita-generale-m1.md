# Contabilità generale M1 — consultazione locale

Base: `9f1798afe804bb7e19ec9087ab6d3c368ecbed8d`. Il precheck ha richiesto una RPC additiva locale per il personale, ancora non installata. Nessun nuovo registro o writer; nessun ampliamento degli accessi diretti o modifica delle policy.

## Contratto dei valori

Il periodo di Economia generale è condiviso con la VistaOperativa. La tabella mostra dodici mesi per anno e il totale del periodo selezionato: i mesi esclusi non diventano mesi senza movimenti.

| Asse | Fonte riutilizzata | Trattamento |
| --- | --- | --- |
| Gestione clienti | Fatture, dichiarazioni e quote del motore quadratura | Consolidamento per fattura, senza sovrapporre dichiarazioni e quote. Periodo della fattura, non data del pagamento. |
| Gestione fornitori | Fatture e registro pagamenti esistente | Massimo tra storico e dichiarazione cumulativa; rettifiche e rimborsi restano nella gestione documentata esistente. Un cumulativo non è una cronologia bancaria. |
| Documenti | Fatture emesse e ricevute | Lordi con segno, incluse note di credito. Non utile, costo netto di competenza o liquidazione IVA. |
| Flussi clienti | Lettore autorizzato degli incassi verificati | Solo snapshot valido e allineato al periodo. Acconti e quote non sono ulteriori incassi. |
| Personale finanziario | Pagamenti operai | Importo per data di pagamento effettivamente registrata. |
| Personale economico | Prestazioni strutturate attive e rapportino | Ore × costo orario storico, arrotondamento una volta per rapportino; stato operativo visibile, bozze provvisorie. Nessun salario attuale usato per il passato. |
| Presenze legacy | Timbrature | Proiezioni collegate non aggiunte; righe non collegate segnalate, senza stima del costo. |
| Costi generali / spese impresa | Classificazioni esistenti collegate a fattura e riga | Consultazione per categoria e movimento, nessun secondo costo o pagamento. Un collegamento mancante richiede verifica, non genera un costo autonomo. |
| Previsioni | Elenco autorizzato dello scadenziario | Importi previsti aperti, esclusi archiviati, pagati e voci non incluse nei totali. Nessuna prova bancaria presunta. |

Importi e date mancanti rimangono sconosciuti. I subtotali mensili includono solo righe con importo e data validi. Gli importi senza data finanziaria non vengono attribuiti al mese della fattura. Le letture paginate separate non sono uno snapshot atomico; conteggi variati, duplicati, errori e dinieghi rendono la fonte incompleta. Nessun fallback anonimo o estensione ACL/RLS. Non vengono letti PIN, fotografie o note dei rapportini.

La semplice consultazione non modifica dichiarazioni clienti/fornitori, quote, IVA, assegnazioni, materiali, contratti o SAL. Le funzioni operative preesistenti restano accessibili tornando a Economia generale.

## Prossimi micro-step, non implementati da M1

1. Nuova spesa, anche retroattiva: scegliere prima documento esistente o spesa autonoma reale. Riutilizzare il registro adeguato; prevenire doppioni tramite identità del documento e collegamenti espliciti. Non trasformare automaticamente classificazioni in nuove uscite.
2. Categorie personalizzabili: tassonomia/configurazione condivisa, separata dal denaro. Comprendere consulenti, commercialista, INPS, INAIL, Cassa Edile, contributi e altre spese; analizzare F24 e componenti per evitare doppio conteggio. Nessuna modifica agli storici durante la classificazione.
3. Ricorrenze: configurazione della serie e occorrenze nello scadenziario esistente, se compatibile. Intervallo personalizzabile e regole esplicite per fine mese/anni bisestili; chiave univoca serie+occorrenza. Importo variabile sconosciuto, senza zero sostitutivo. Una previsione non crea automaticamente un pagamento.
4. Conferma cumulativa: dichiarazione distinta da verifica documentale, riuso del pagamento e successivo completamento dei dettagli senza nuovo denaro. Concorrenza, revisioni, idempotenza e rollback del batch richiesti. Nessuna data o scadenza inventata.
5. Notifiche: riuso del generatore/ciclo già installati, con identità dell'occorrenza, chiusura/revoca documentata e separazione tra adempimento, debito e pagamento.

Eventuali modifiche allo schema saranno motivate e autorizzate separatamente dopo l'analisi dei registri esistenti. Nessuna migrazione viene predisposta in M1.

## Evidenze e limiti

L'inventario `ARTECNA_CONTABILITA_GENERALE_DIAGNOSI_READONLY` è fornito dall'utente, non acquisito da una nuova query Codex. Le 39 spese risultano collegate a fattura e riga. L'originale e i dettagli diagnostici rimangono negli artefatti locali ignorati da Git; nessun dato personale reale è incluso nelle fixture versionate.

La variazione storica dell'impronta di `fatture_emesse` non può essere attribuita a una causa certa dal solo digest aggregato. In assenza del precedente contenuto per riga non si presume un aggiornamento fisiologico e non si ripristinano dati. M1 non scrive su tale tabella e non dipende dalla ricostruzione di quella causa per effettuare consultazioni.

## Lettore protetto del personale

La lettura diretta delle prestazioni è sostituita da leggi_maturato_personale_impresa, riservata al titolare attivo tramite le guardie e le appartenenze esistenti. Righe attive e rimosse sono censite separatamente. La copertura e l’impronta sono verificate su ogni pagina; errore, dati mancanti o mutazione invalidano l’intero importo del personale. La tariffa storica non equivale automaticamente al costo contributivo complessivo. La migrazione additiva resta solo locale e richiede un successivo gate Production e autorizzazione all’installazione.
