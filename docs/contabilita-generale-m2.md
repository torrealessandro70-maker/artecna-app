# M2 — Spese aziendali autonome

Base applicativa: `baa3f705932db17a91afb1abb98d22bc395e4b5b`. Sviluppo locale, senza installazione o pubblicazione autorizzata in questo step.

## Diagnosi M1 completata in sola lettura

La lettura aggregata nel SQL Editor distingue i rapportini con prestazioni attive da quelli con sole prestazioni rimosse. Questi ultimi non sono movimenti di maturato attivo perduti. Le prestazioni in bozza rimangono provvisorie; il costo interno non è il costo contributivo complessivo. I risultati numerici e le evidenze Production rimangono negli artefatti operativi locali esclusi da Git.

I controlli distinguono presenze legacy non quantificabili, classificazioni di acquisti con importi sorgente oltre due decimali e note di credito da gestire separatamente. Le classificazioni non si sommano agli acquisti; nessun importo sorgente viene corretto o arrotondato da M2. La UI raggruppa le segnalazioni e conserva ogni dettaglio.

Il desktop M1 è stato collaudato dal titolare ed è stato riaperto in lettura durante questo step. Il collaudo manuale telefono M1 rimane aperto, distinto dal collaudo responsive locale M2.

## Registro e migrazione

Lo scadenziario fiscale esistente richiede una scadenza e usa tipi e annotazioni di pagamento che non rappresentano integralmente una spesa senza scadenza, con periodo economico, categoria personalizzata e appartenenza esplicita a un'impresa. Non viene riutilizzata impropriamente `public.spese_impresa`, che classifica acquisti già conteggiati.

La migrazione `20261201000100_spese_aziendali_autonome.sql` aggiunge, nello schema contabile esistente:

- `spese_autonome`: unico registro delle nuove spese, non copia dei registri esistenti;
- `categorie_spese`: categorie personalizzate per impresa; quelle predefinite sono modelli del dominio;
- `spese_storico`: audit delle versioni precedenti di spese e categorie, non un secondo registro finanziario;
- `gestisci_spese_aziendali`: unica RPC con operazioni esplicite di lettura, salvataggio, archiviazione e gestione categorie;
- trigger che impediscono la cancellazione di originali ancora referenziati, senza concedere diritti di cancellazione o modificare le guardie precedenti.

La migrazione non aggiorna righe degli archivi precedenti, ACL/RLS legacy, scheduler o notifiche. Le nuove tabelle hanno RLS forzata e nessun accesso diretto per PUBLIC, anon, authenticated o service_role. Il solo endpoint pubblico è eseguibile da authenticated e controlla ogni volta titolare attivo, JWT effettivo, guardie esistenti, impresa corrente e appartenenza contabile attiva. Le funzioni interne hanno ACL riservate, proprietario postgres e search_path protetto.

L'installazione è transazionale e rifiuta collisioni e ACL inattese. Un eventuale futuro rilascio richiede precheck Production dedicato delle definizioni reali e dei trigger; non è autorizzato dal presente gate locale. Il catalogo di cancellazione non viene riscritto né privato dei controlli esistenti. Non si aggiungono FK ai registri legacy: la protezione degli originali è affidata ai nuovi trigger e ai lock sulle righe durante il collegamento, collaudati contro cancellazioni concorrenti.

## Regole contabili

- Importo in centesimi esatti; somme oltre la precisione sicura diventano non determinabili.
- Quattro stati: da verificare, non pagata, parzialmente pagata, interamente pagata. Il pagato è cumulativo, non incrementale.
- Il pagamento è una dichiarazione del titolare, mai prova bancaria o fiscale. La data mancante rimane nulla. Una singola data facoltativa non ricostruisce una cronologia di bonifici.
- Costo gestionale, tributo/contributo e importo da classificare restano distinti. Nessuna deducibilità o IVA detraibile viene dedotta dalla categoria.
- I collegamenti a fattura, pagamento operaio, scadenza o spesa/F24 sono annotazioni escluse dai nuovi totali: non modificano il pagato della fonte originale.
- I riferimenti a fatture e pagamenti legacy privi di impresa sono ammessi soltanto quando il contesto è univoco a singola impresa. Nel caso multi-impresa vengono rifiutati, senza inventare un'appartenenza o ampliare permessi.
- Scadenze e documenti legacy richiedono provenienza aziendale verificabile tramite l'autore e l'appartenenza contabile. Documenti di altri titolari della stessa impresa sono ammessi quando la provenienza è univoca; riferimenti tra imprese sono negati.
- Le componenti F24 possono riferirsi alla spesa principale; non aggiungono importi. La voce principale non è archiviabile finché ha componenti attive.
- I periodi a cavallo dei filtri rimangono consultabili, ma non vengono attribuiti integralmente a più anni. Nessuna ripartizione mensile arbitraria: gli intervalli non giornalieri rimangono separati dai subtotali mensili.
- Le scadenze inserite sulle spese autonome confluiscono nelle previsioni M1, per la data di scadenza, anche quando il riferimento economico è di un altro anno. Le fonti già collegate allo scadenziario non vengono sommate nuovamente.

## Interfaccia e documenti

Il pulsante Nuova spesa aziendale è nella VistaOperativa. La tabella usa il periodo condiviso con Economia generale. Importi, pagato, residuo, scadenza e stato sono visibili; riferimenti bancari, note, attribuzione al cantiere, fonti, allegati e storico sono nei dettagli inizialmente chiusi.

Gli allegati PDF riutilizzano il registro documentale fiscale privato e il suo motore di prenotazione, upload e conferma. Nessuna service role nel browser, nessun bucket nuovo. L'upload è un'azione esplicita distinta dal salvataggio della spesa; se il salvataggio fallisce il documento resta nel registro protetto, senza cancellazioni automatiche. Dopo un esito incerto occorre rileggere il registro documentale prima di riprovare.

Ogni salvataggio richiede UUID stabile e revisione attesa. Il server serializza le operazioni dell'impresa e blocca le righe originali collegate; il client impedisce il doppio invio e verifica la rilettura prima di dichiarare successo. Una risposta incompleta o un errore non diventano zero. Non ci sono retry automatici.

Le categorie personalizzate si possono rinominare e archiviare; le spese conservano il nome storico e le versioni precedenti rimangono nell'audit. I limiti espliciti del reader (5.000 spese, 500 categorie, 10.000 versioni storiche) provocano STOP, mai troncamento silenzioso.

## Predisposizione M3

Una ricorrenza futura sarà un modello separato dalle spese effettive: intervallo N giorni/settimane/mesi/anni, importo fisso o da confermare, prima scadenza, fine/numero occorrenze e sospensione. Ogni occorrenza avrà identità stabile e unicità modello/occorrenza, riutilizzerà questa RPC e il motore M1. Non è previsto alcun pagamento automatico. Integrazione con notifiche e scadenziario andrà autorizzata e collaudata nel relativo micro-step; M2 non crea job.

## Recupero

Prima del COMMIT un errore richiede ROLLBACK integrale; non ripetere una migrazione con esito incerto. Dopo una futura installazione, verificare gli oggetti in READ ONLY. Finché nessuna spesa è stata registrata, un'eventuale disinstallazione autorizzata potrà rimuovere soltanto gli oggetti nuovi, verificando le dipendenze; dopo l'uso del registro non eliminare le tabelle o l'audit per tornare alla UI precedente. Un rollback applicativo mantiene i dati e richiede un percorso di consultazione compatibile. Nessun recupero automatico modifica storici, allegati o permessi legacy.
