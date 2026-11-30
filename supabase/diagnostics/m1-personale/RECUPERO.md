# M1 personale — preparazione locale, non autorizzazione Production

La migrazione aggiunge esclusivamente la funzione di consultazione del titolare. Non cambia tabelle, dati applicativi, policy o accessi diretti. L'EXECUTE sulla nuova funzione non rende leggibile la tabella al chiamante: identità JWT, titolarità attiva e appartenenza all'impresa sono controllate in ogni chiamata. Il portale PIN resta escluso dai costi interni.

Prima di un'installazione futura, autorizzata separatamente:

1. Verificare hash e candidato, definizioni Production reali delle cinque guardie e dipendenze, ACL/schema/proprietari, assenza del nuovo endpoint e compatibilità delle firme. Le fixture locali non sostituiscono questo gate.
2. Eseguire il precheck READ ONLY nel progetto corretto. Conservare il JSON originale, verificare identità/TLS e confrontare le 23 impronte con l'ultima baseline. Le 108 prestazioni sono il conteggio della fotografia precedente, non un valore da forzare se intervengono operazioni legittime.
3. Solo dopo autorizzazione all'apply: eseguire una volta il file atomico; 23 archivi sotto lock, baseline acquisita nella transazione, confronto dati/ACL/RLS/guardie prima del singolo COMMIT. Nessuna operazione amministrativa concorrente su autorizzazioni o definizioni durante l'installazione. Nessuna modifica scheduler.
4. Conservare il JSON originale `ARTECNA_M1_PERSONALE_COMMIT_RETURNED`; eseguire il postcheck indipendente READ ONLY e salvare il JSON originale. Confrontare con `node supabase/validators/m1-personale/verify-evidence.mjs <apply.json> <postcheck.json>`. Un risultato della sola SELECT non prova il ROLLBACK finale di una lettura: lo script contiene ROLLBACK esplicito.
5. Pubblicare il frontend soltanto con ulteriore autorizzazione. Il frontend precedente non usa la nuova RPC e continua a funzionare durante la fase additiva. Il frontend M1 corretto deve seguire l'installazione della RPC: in sua assenza il costo è non determinabile, mai zero.

## Errore o risultato incerto

Prima del COMMIT un errore abortisce la transazione: non reinviare, verificare il rollback con diagnosi READ ONLY. Non assumere che la presenza o assenza di un messaggio dimostri l'esito. In caso di timeout/connessione interrotta o COMMIT incerto, nessun retry; leggere catalogo, ACL e baseline indipendentemente.

Dopo COMMIT non eseguire rollback compensativi automatici. L'eventuale ripristino applicativo torna al frontend precedente senza riaprire accessi ai costi. Prima di ritirare la RPC verificare tutte le dipendenze e assenza di consumer attivi. Una futura rimozione riguarderebbe soltanto questa esatta firma, richiede autorizzazione dedicata e pre/postcheck; nessuna cancellazione di rapportini, prestazioni o storico e nessun ripristino di privilegi anonimi.

## Semantica del costo

Somma esatta di ore × tariffa storica per rapporto; un solo arrotondamento per rapporto. Le righe rimosse rimangono nel censimento ma non producono costo. Nessuna tariffa corrente ricostruita. Bozze indicate come provvisorie, periodi dalla data del rapporto. Il costo interno non è automaticamente il costo previdenziale e contributivo complessivo del dipendente. Pagamenti operai e maturato non si sommano.

Pagine ordinate per UUID e legate a identità/impresa/impronta completa, inclusi contesti e revisioni. Lettura frazionata con verifica del contenuto osservabile, non una transazione MVCC esportata tra richieste. Conteggi, impronta cambiata, duplicati o righe mancanti bloccano l'intero valore del personale senza retry nascosti.

Nessun helper PowerShell previsto o eseguito. Nessuna credenziale di backup, service role, nuovo token, ENV o login necessario per lo sviluppo locale.
