# Economia generale: quadratura e riconciliazione massiva

Sviluppo locale nel ramo `codex/economia-quadratura-massiva`, dalla base `6335961a487d9a530461f088aac975cc0e134f4a`. Questo step non esegue connessioni o precheck Production, applicazioni remote, push o deploy.

## Contabilità d’impresa indipendente dai cantieri

Tutte le fatture d’impresa concorrono al saldo documentale del periodo anche senza cantiere. Il cantiere è un’attribuzione gestionale facoltativa. Contratti, SAL, costi di competenza, fatturato documentale, IVA e movimenti finanziari mantengono significati distinti.

Il registro finanziario rimane `artecna_contabilita.incassi_lordi_clienti`, con le quote in `quote_lorde_clienti`. La nuova migrazione aggiunge proprietà d’impresa, identità documentata del cliente, direzione incasso/rimborso e collegamenti gestionali facoltativi. Non crea un secondo registro dei pagamenti. Le nuove tabelle sono anagrafiche di proprietà/accesso, journal tecnico di idempotenza e bozze private.

L’impresa iniziale rappresenta ARTECNA nel progetto indicato dall’utente, senza inventare identificativi fiscali. Gli operatori iniziali derivano dai titolari attivi esistenti. L’appartenenza contabile non basta se l’operatore perde l’autorizzazione aziendale originale. Le RPC verificano impresa e autore; i collegamenti gestionali richiedono anche il permesso esistente sul cantiere. Le policy operative dei cantieri restano invariate. I privilegi tecnici dei trigger invoker consentono soltanto la lettura delle colonne identificative necessarie; importi e scritture restano nelle RPC autorizzate.

Gli incassi storici conservano importi, date, riferimenti e collegamenti. Il metadato iniziale `storico:<UUID>` è un riferimento alla registrazione, non un’identità fiscale verificata. Prima di nuovi abbinamenti occorre una verifica documentale esplicita del cliente. Un riferimento ambiguo non determina una scelta automatica; una nuova registrazione con lo stesso riferimento viene rifiutata anche nei writer precedenti.

## Vista essenziale e dettagli avanzati

La quadratura distingue fatturato documentale lordo con segno, incassato storico dichiarato, incassi verificati, quote finanziarie e disponibilità da attribuire. Gli storici non vengono sommati ai pagamenti. Il credito complessivo resta non determinabile senza evidenze sufficienti. Una quota finanziaria completa può dare residuo zero anche senza SdI.

«Gestisci incassi e fatture d’impresa» permette una conferma cumulativa di più fatture con quattro stati: interamente incassata, parzialmente incassata, non ancora incassata e da verificare. Una dichiarazione priva di evidenza resta una dichiarazione: non genera denaro. Un pagamento documentato richiede identità cliente, data effettiva, importo, modalità, riferimento ed evidenza. Non si deducono pagamenti dalla fattura o dal numero SdI.

Il piano mostra i pagamenti unici proposti o riutilizzati e le quote complessive. Più fatture possono utilizzare lo stesso pagamento; una fattura può ricevere pagamenti parziali successivi. Il controllo del lotto verifica il budget complessivo oltre ai limiti di ogni riga. SQL rivalida tutto sotto lock. I dati mancanti rimangono visibili con guida contestuale; una fattura incompleta non nasconde le altre né viene automaticamente duplicata dall’importatore.

Le sezioni avanzate sono inizialmente chiuse. Conservano provenienza, calcoli, quote, stato fiscale, evidenze SdI, storico e accesso al motore contrattuale esistente. Semplice e avanzato condividono modelli e validazioni. Gli indicatori precedenti, il confronto Excel e i dettagli restano disponibili: la copertura fiscale dei KPI precedenti non sostituisce la riconciliazione finanziaria.

## Importazione e bozze persistenti

Bluenext rimane disponibile in Economia generale e nel Registro, con Drag & Drop multiplo XML/ZIP/XLS/XLSX. XML e report intermediario restano fonti diverse. La numerazione degli acconti registrati e quella degli acconti fatturati sono indipendenti. Le coppie contrattuali documentate continuano a usare il motore unificato precedente; i pagamenti d’impresa, anche senza cantiere, usano lo stesso modulo della gestione massiva.

Le operazioni vengono preparate senza scritture contabili e salvate nella sola conferma complessiva. Le RPC scelte esplicitamente per impresa non dipendono dal numero di appartenenze dell’operatore. Se le fonti cambiano, disponibilità e proposte vengono rilette e le attestazioni azzerate. Dopo una conferma nota, le proposte consumate non vengono ripresentate come nuovi pagamenti. Le fonti originali rimangono nel percorso privato autorizzato esistente.

«Salva bozza privata» conserva originali e scelte nel database privato, per impresa e autore, con revisione concorrente e limite di dimensione. **Salvare prima di lasciare o ricaricare la pagina.** «Riprendi una bozza salvata» recupera il lavoro dopo il ricaricamento. Le attestazioni vengono rimosse sia lato server sia lato client; le proposte devono essere nuovamente analizzate e confermate. L’eliminazione richiede una conferma esplicita e la revisione corrente e non tocca dati finanziari. Nessun file originale viene conservato in localStorage o nel repository.

Il journal locale contiene soltanto l’identificativo della richiesta pendente, distinto per autore e impresa, e impedisce una seconda conferma quando l’esito è incerto. Il journal server consente il recupero dell’esito senza ripetere le operazioni. Il percorso individuale contrattuale mantiene anche la propria bozza temporanea di sessione, senza attestazioni ripristinate.

## Attribuzione successiva, rettifiche e fiscalità

Un pagamento e una fattura possono essere associati successivamente a un cantiere e, se appropriato, a un acconto. Si modificano soltanto collegamenti gestionali mancanti; le associazioni storiche esistenti non vengono riscritte. Non nasce un secondo pagamento, non cambiano contratto, SAL o imponibile. Le imputazioni contrattuali e la regolarizzazione fiscale restano nel motore unificato, con le relative fonti e autorizzazioni. Le impronte fiscali preservano il contesto originale rispetto alle sole aggiunte di metadati gestionali.

La revoca di una quota conserva il pagamento. Le quote con attribuzione contrattuale usano la revoca già esistente; le quote d’impresa usano il medesimo registro e journal. Una nuova attribuzione richiede una nuova verifica delle disponibilità.

TD04 e documenti negativi emessi/ricevuti rettificano il saldo documentale una sola volta. Il segno documentale non prova un rimborso. Un rimborso effettivo documentato è un movimento distinto di direzione `rimborso`, nello stesso registro, con quote positive collegate al documento negativo. Gli incassi non comprendono i rimborsi come denaro ricevuto.

Il lettore IVA autorizzato usa gli originali XML protetti e, quando sufficienti, i dati persistiti secondo il risolutore già esistente. La UI confronta identità e totale della fotografia documentale. Le fonti ambigue restano non determinabili. Imposta documentale, esigibilità, detraibilità, rettifiche fiscali, SdI e saldo fiscale rimangono distinti. Il saldo fiscale non è una liquidazione definitiva.

## Notifiche e caso di riferimento

Il valutatore fiscale non cambia. Con una fattura collegata, il generatore usa «Fattura presente — verifiche fiscali e collegamenti» e non richiede di ripetere un incasso già riconciliato. Le ricevute originali SdI e le date effettive restano necessarie secondo il motore esistente; il report Excel non diventa una ricevuta originale. Nessuna modifica allo scheduler e nessuna rigenerazione di notifiche durante l’installazione.

La fixture generale separa 17 fatture 2026 per 60.544,83 € dalle sette del 2025; storico dichiarato 22.348,51 €, incassi verificati e quote 15.000 €, disponibilità zero, nove fatture senza cantiere incluse, credito non determinabile. Sette documenti negativi rettificano le ricevute di 144,66 €.

La fixture anonimizzata della fattura n. 17 conserva imponibile 4.545,45 €, IVA 454,55 €, lordo 5.000 €, un solo pagamento e residuo zero. Il totale acconti di 24.210,47 € e la pendenza Economia di 2.000 € restano invariati. Senza evidenza SdI valida, la posizione fiscale resta aperta.

## Migrazioni e gate locali

Ordine previsto:

1. `20261128000200_quadratura_storici_notifiche.sql`: anteprima storici e messaggi notifiche, preservando le funzioni finanziarie precedenti.
2. `20261128000300_incassi_indipendenti_impresa.sql`: proprietà, sicurezza, quote e bozze indipendenti dal cantiere, compatibilità dei reader/writer esistenti.

Ogni migrazione è atomica e confronta 18 fonti storiche sotto lock prima del proprio COMMIT. Nella seconda il confronto esclude esclusivamente le nuove colonne di metadati, senza mascherare variazioni dei dati preesistenti. I lock applicativi seguono l’ordine già utilizzato dal motore unificato. I confronti dei corpi SQL normalizzano simmetricamente CRLF/LF. L’indice Bluenext precedente viene verificato prima di sostituirlo con l’unicità per impresa. Non viene creato o alterato un registro migrazioni remoto.

Precheck e postcheck in `supabase/diagnostics/quadratura-storici/` e `supabase/diagnostics/incassi-indipendenti/` sono READ ONLY con ROLLBACK. Verificano corpi canonici, attributi/parametri delle funzioni, ACL, policy, catalogo e integrità finanziaria. Le fotografie pre/post restano evidenze distinte: il solo marker restituito da un SELECT non prova il ROLLBACK né la preservazione rispetto a una baseline precedente. I test locali controllano anche i tag di protocollo.

Il generatore dei gate usa esclusivamente PostgreSQL locale sintetico. Non costituisce un esecutore Production. Prima di un’installazione occorrono un nuovo precheck Production autorizzato e un nuovo bundle, verificati sugli oggetti realmente installati. I bundle precedenti non devono essere utilizzati. L’eventuale futura installazione congiunta dovrà mantenere una sola transazione e un unico COMMIT nel bundle autorizzato.

Prima del COMMIT un errore causa rollback integrale. Dopo il COMMIT non è previsto un rollback compensativo automatico, DROP delle nuove tabelle o rimozione di dati finanziari: conservare evidenze, fermare nuove conferme e predisporre una diagnosi READ ONLY e un recupero separatamente autorizzato. Il recupero precedente delle sole due funzioni della prima migrazione non è il rollback della nuova architettura.

## Collaudo e consegna

Solo fixture sintetiche, PostgreSQL locale effimero e browser con rete limitata a localhost. Verifiche pertinenti ripetute dopo l’estensione strutturale: dominio, RPC, RLS, isolamento fra imprese/autori, concorrenza, idempotenza, rollback, preservazione delle 18 fonti, desktop/telefono, ripresa bozze, TypeScript, lint differenziale e build.

I risultati finali, gli SHA256 e l’elenco completo dei file vengono registrati nel manifesto diagnostico locale `.run/quadratura/indipendenza-finale/`, escluso da Git. Le evidenze del precedente gate non superato rimangono conservate. Un solo commit locale è consentito dopo tutti i controlli GREEN. Nessuna verifica Production è compresa in questa consegna.
