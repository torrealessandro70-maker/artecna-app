# Pagamenti fornitori dichiarati — candidato locale

Base: `9f8f25b32bb59864d34e604b4e9daec856cc56bd`. Nessuna installazione remota autorizzata da questo documento.

## Registro e percorso

Si riutilizzano `public.pagamenti_fornitori`, l'unicità su `fattura_id`, `registra_debito_fornitore`, `leggi_debiti_fornitori`, le revisioni e le guardie del titolare attivo. Il dettaglio precedente, comprese scadenze, verifica gestionale e annullamento, rimane disponibile. Nessun nuovo importatore, tabella di pagamenti o collegamento automatico per somiglianza del fornitore.

La migrazione additiva `20261130000100_dichiarazioni_pagamenti_fornitori.sql` è necessaria perché la precedente conferma richiede una scadenza e aggiorna `importo_pagato`/`verificato_at`. Usarla come dichiarazione senza data richiederebbe inventare una scadenza o alterare lo storico. La nuova colonna JSONB conserva separatamente dichiarazione, autore, istante di registrazione, dettagli facoltativi e richieste precedenti. L'istante di registrazione non è una data di pagamento.

La nuova RPC batch riutilizza la creazione del debito esistente, senza cambiare il vecchio contratto RPC o i suoi vincoli. Blocca le fatture in ordine UUID, verifica totale e revisione, applica il cumulativo assoluto, controlla richieste idempotenti e interrompe l'intera transazione al primo errore. Non aggiorna righe fattura, XML, assegnazioni, materiali, cantieri, rettifiche o ciclo attivo.

## Utilizzo

- Economia generale: indicatori fornitori e sezione collassata per le dichiarazioni sulle fatture già archiviate.
- Pagamenti fornitori e dettaglio fattura ricevuta: stessa tabella e stesso motore, con filtro facoltativo per fattura.
- Ricerca, fornitore, periodo e selezione multipla; le fatture completamente pagate non vengono riselezionate dall'azione collettiva.
- Quattro stati. Per il parziale si indica il **totale cumulativo effettivamente pagato**, non un nuovo incremento. Per l'interamente pagato viene proposto il totale documento, che completa il residuo senza sommarlo nuovamente allo storico.
- Data effettiva, modalità e CRO/TRN sono facoltativi nei dettagli chiusi. Nessuna informazione XML di pagamento attesta automaticamente un versamento.
- La conferma è una dichiarazione del titolare. Il vecchio campo `verificato_at` attesta una conferma gestionale, non una contabile bancaria. Pagato verificato documentalmente, riconciliato e debito documentalmente verificabile restano non determinabili senza fonti sufficienti.
- Dichiarazione e cumulativo storico collegato rappresentano lo stesso denaro: il consolidato usa il maggiore valore coerente, non la somma. Una dichiarazione inferiore allo storico richiede una rettifica documentata nel percorso esistente.
- Note di credito, documenti negativi, saldi rettificati/compensazioni e rimborsi non sono trasformati in pagamenti ordinari né compensati automaticamente. Restano visibili e richiedono gestione documentale separata. Non viene aggiunto in questo step un nuovo motore di compensazione/rimborso.
- In caso di risposta incerta non avviene alcun retry automatico. Rileggere e ricostruire la proposta; il cumulativo, l'unicità e le revisioni impediscono l'incremento duplicato. Non usare una vecchia attestazione per simulare una prova documentale.

## Tre storici non attribuibili

L'evidenza Production successivamente fornita dall'utente identifica tre posizioni già associate a fattura, per totali €57,72, €81,80 e €100,91 (complessivamente €240,43). Il cumulativo pagato e la scadenza sono nulli: non sono pagamenti orfani, né pagamenti zero o integralmente avvenuti. La procedura riutilizza lo stesso debito e la sua revisione, conservando UUID e storico, e richiede soltanto la dichiarazione del titolare. I test versionati riproducono questi importi con UUID sintetici; l'evidenza originale con UUID reali rimane locale. Restano testati separatamente anche autentici storici senza collegamento, senza attribuzioni automatiche. `storici-readonly.sql` resta una query diagnostica, non una procedura di modifica.

## Collaudo e pubblicazione futura

La sandbox riproduce le guardie osservate e la definizione versionata del registro. Il test browser usa i 175 XML locali corrispondenti alla precedente evidenza Production; le dichiarazioni vengono confermate **solo nel database locale**. Le 168 fatture positive ammontano a €20.036,86; i sette documenti negativi a −€144,66, quindi gli acquisti documentati rimangono €19.892,20. Nessuna compensazione implicita di questi importi.

Prima di una futura installazione occorreranno autorizzazione separata, precheck delle definizioni e ACL effettivamente installate, baseline delle tabelle, sigillo della migrazione e postcheck indipendente. Non basta applicare la migrazione perché il frontend locale possa essere pubblicato automaticamente. Nessun commit, push o deploy è incluso in questo step.

Il recupero dopo un errore prima del COMMIT è il rollback della singola transazione. Dopo una conferma applicativa non cancellare i debiti né le richieste registrate; consultare lo storico e predisporre una rettifica esplicita. Una futura disinstallazione non deve eliminare le dichiarazioni eventualmente già registrate.
