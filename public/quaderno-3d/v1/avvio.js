import {q,icon,esc,modal,dirty,toast} from './ui.js'
import {defaultRoom,showRoom,currentRoom,scegliStanza,validRoom} from './room.js'
import {stanzeDaFogli} from './import-stanza.js'
import {studio} from './editor/studio.js'

const integrato=window.parent!==window
const avvisa=(tipo,dati)=>{if(integrato)window.parent.postMessage({tipo,...dati},location.origin)}
const termina=()=>{dirty.clear();avvisa('quaderno3d:chiuso')}
let collegato=false
async function esci(){
  const dialog=q('dialog[open]:not(#cadLevels):not(#cadPhases)')
  if(dialog){if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();return}
  if(q('#lab').classList.contains('expanded')){q('#expand').click();return}
  if(collegato)await editor.inviaModello()
  if(!dirty.size)return termina()
  if(collegato)return modal('Chiudere il 3D?','<p>Alcune modifiche non sono salvate nel sopralluogo. Puoi tornare al disegno e riprovare o conservare una copia da Organizza → Archivio 3D.</p>','Esci senza salvare',termina)
  modal('Chiudere il 3D?','<p>Ci sono modifiche non salvate. Usa <strong>Salva</strong> per conservare il progetto sul dispositivo prima di uscire. Il Quaderno originale resterà invariato.</p>','Esci senza salvare',termina)
}
q('#esci').hidden=!integrato
q('#esci').innerHTML=icon('x',17)+'Chiudi 3D'
q('#esci').onclick=esci
q('#help').innerHTML=icon('circle-question-mark')
q('#help').onclick=()=>modal('Quaderno 3D · Strumenti',
  '<h3>Dal rilievo al preventivo</h3><p>In Disegna importa la pianta PDF, calibrala e premi Riconosci muri. Verifica la proposta prima di inserirla. In Modifica trovi Modellazione per lavorare su muri e solidi. Per più materiali sulla stessa faccia usa Dividi faccia.</p>'+
  '<p>In Organizza trovi Ambienti, Tavole, Preventivo e Archivio 3D. Rivedi le misure e i prezzi prima di trasferire il computo. Dal sopralluogo puoi consultare i listini. Apri dal cantiere per preparare una variante. Apri Disegni 3D per scegliere un disegno del sopralluogo. Con Nuovo disegno parti da zero, con Salva con nome crei una copia indipendente. Importa da file aggiunge il modello con un nome a tua scelta. Per rinominare il disegno aperto premi la matita sul titolo. Quando leggi Salvato, puoi riaprire il disegno con lo stesso account da PC, tablet o telefono. Archivio conserva la cronologia locale e permette di esportare una copia.</p>'+
  '<p>In Visualizza usa Foto e rilievo per ricostruire una stanza con misure note o confrontare le finiture. Rendering apre il visore con luci e materiali.</p>'+
  '<h3>Apri SketchUp</h3><p>Da Apri da file o dalla cartella in alto scegli un file .skp fino a 32 MB. Seleziona un oggetto per spostarlo, ruotarlo o modificarne il colore. Puoi usare Spingi/Tira sulle facce adatte. Il Quaderno importa solidi, superfici e linee con colori di base. Muri e infissi restano geometrie. Le copie dei componenti sono indipendenti. Texture, quote, scene e funzioni dinamiche di SketchUp non vengono trasferite. Se il modello supera i limiti del Quaderno, esporta una parte alla volta da SketchUp.</p>'+
  '<h3>Salva con nome</h3><p>Nella barra in alto premi Salva con nome (Ctrl + Maiusc + S). Scrivi il nome e scegli il formato. Il file viene scaricato sul dispositivo. Scegli JSON per riaprire il progetto completo in ARTECNA, SKP per SketchUp, DAE per COLLADA, DXF per il CAD o IFC per il BIM. Esportando in un altro formato conserva anche il JSON. Nel sopralluogo usa Disegni 3D → Salva con nome per creare una copia condivisa.</p>'+
  '<h3>Barre mobili</h3><p>Trascina i puntini o apri Barre in alto. Avvicina le finestre a un bordo o tra loro per agganciarle. Sposta la prima per muovere il gruppo. Alt disattiva la calamita durante il trascinamento. Un doppio clic sul titolo rimette la barra al suo posto.</p>'+
  '<p>Per un altro monitor scegli Finestra esterna e trascina il titolo della finestra di sistema. Se necessario consenti i popup di ARTECNA. Chiudendo la finestra la barra torna nel Quaderno. Il browser ricorda solo la disposizione interna.</p>'+
  '<h3>Barra degli strumenti</h3><p>Apri Tutti → Personalizza barra. Seleziona i comandi da tenere a vista. Trascina le righe della lista o usa le frecce e premi Salva barra. Puoi anche trascinare i pulsanti direttamente sulla barra con il mouse. Tutti resta accessibile e Ripristina recupera la disposizione iniziale.</p>'+
  '<h3>Trasforma in muro</h3><p>In Pianta 2D usa Seleziona e trascina un riquadro, oppure attiva Multipla e tocca le pareti una per volta. In presenza di una linea sopra un solido, Alt permette di scegliere la linea. La conferma vale per tutta la selezione. I muri obliqui mantengono le estremità inclinate e i tratti di ritorno. Le aperture devono stare fra i due spigoli più interni del tratto. Le forme rosse restano invariate e puoi ritrovarle con Da verificare. Rettifica e trasforma corregge gli scarti entro 5 mm per vertice con una variazione massima del 2% di area. </p><p>Seleziona una o più linee, facce o pareti estruse e scegli Trasforma in muro nella barra di selezione o in Modifica. Controlla in anteprima i tratti e le misure. Gli elementi non riconosciuti restano invariati. In alternativa tocca la parete con Porta o Finestra e indica la distanza del centro del vano dal punto A. Con Ctrl+Z annulli tutta la trasformazione.</p><h3>Apertura della porta</h3><p>In Pianta 2D scegli Seleziona e tocca la porta o il suo arco. Nelle proprietà della porta scegli Anta per passare da Piena a Vetro trasparente o Vetro satinato. Puoi scegliere anche prima della posa. Nella barra o nelle proprietà usa Inverti direzione per cambiare il verso e Cerniere DX/SX per spostare il perno sull’altro stipite. Puoi combinare i due comandi. Il modello e la stampa conservano entrambe le scelte.</p><h3>Metro e guide</h3><p>Con Metro (T) misura fra due punti. Con Crea quota o Quota (N), aggancia i punti alla geometria per seguirne le modifiche. I punti liberi e le vecchie annotazioni senza riferimento restano fissi. In Struttura puoi verificare gli agganci. Con Metro guida (Maiusc + T) indica la partenza, punta nella direzione voluta e digita una distanza, ad esempio 60cm. Invio crea una guida perpendicolare alla fine del tratto. Scegli Lungo il tratto prima di confermare per prolungare invece la linea misurata. Entrambi gli strumenti mostrano Orto ON/OFF in alto a destra. Premi il pulsante o F8 anche fra il primo e il secondo punto. Le guide si salvano con il modello.</p>'+
  '<p>Per misurare in altezza indica la partenza e scegli Z o premi ↑. Se sei in pianta si apre la vista 3D. Scrivi ad esempio 60cm e premi Invio. Perpendicolare crea una guida orizzontale a quella quota. Lungo il tratto crea una verticale. Per scendere digita una misura negativa, ad esempio -30cm. Puoi scegliere Z anche per spostare, copiare o ripetere una guida orizzontale a diverse altezze.</p>'+
  '<p>Seleziona la guida tratteggiata e trascinala. Con Ctrl premuto ottieni una copia. Puoi anche scegliere Sposta o Copia, indicare il lato e digitare la distanza. Con Serie imposta il passo e il numero di copie, poi fai clic sul lato desiderato. Per decidere il numero trascinando, scegli Trascina a passo e trascina verso il lato voluto. Ctrl+Z annulla tutta la serie. Trovi le guide anche in Struttura → Quote e guide.</p>'+
  '<h3>Finestra nel muro</h3><p>In Disegna scegli Finestra (F) oppure vai in Libreria, scegli una finestra rettangolare e premi Inserisci nel muro. Tocca in pianta il centro del vano. Il davanzale è la distanza tra la base del muro e il bordo inferiore della finestra. In Proprietà puoi cambiare modello, misure e posizione. Con Posa libera crei un oggetto indipendente senza forare la parete.</p>'+
  '<h3>Apertura della finestra</h3><p>Seleziona la finestra nel muro. Nella barra o in Proprietà, Inverti direzione cambia il verso e Cerniere DX/SX cambia il lato. In Pianta 2D l’arco indica l’anta principale e il suo movimento. Sul vasistas le cerniere restano in basso e puoi invertire il verso, indicato dalla punta del simbolo.</p>'+
  '<h3>Porte e portoni</h3><p>In Libreria → Infissi scegli una porta, una scorrevole o un portone per il garage. Regola misure, materiale, colore e tipo di anta. Con Inserisci nel muro indica il centro del vano. Posa libera crea una copia senza foro. Sulla porta posata nel muro puoi cambiare modello nelle proprietà. La freccia delle scorrevoli indica lo spostamento, i due archi indicano il doppio battente.</p>'+
  '<h3>Rivestire un solo lato</h3><p>In Vista 3D tocca la faccia da rivestire. In Pianta 2D tocca il bordo desiderato del muro. In Proprietà materiale o Materiali scegli Applica sul muro per passare a Interno, Esterno, Entrambi i lati o Tutto il muro. Se l’interno è incerto indicalo da A verso B. Il diagramma mostra il muro in pianta e il lato scelto in arancione. Tutto il muro sostituisce le finiture anche su testate, sommità e spallette.</p>'+
  '<h3>Dividi faccia</h3><p>Seleziona un fianco del muro e premi Dividi faccia. Traccia la linea con due punti o trascina sul muro in 3D. In pianta si apre il prospetto. Scegli Libera, Orizzontale o Verticale. La traccia si prolunga fino ai bordi e le misure sono modificabili prima di applicare. Per un bagno puoi scegliere Orizzontale a 120 cm, poi modificare separatamente il rivestimento sotto e l’intonaco sopra. La quota si misura dalla base del muro.</p>'+
  '<p>La divisione riguarda la finitura di una faccia. In 3D clicca sulla parte da modificare. In pianta usa Parte da rivestire. Con Modifica divisione puoi spostare la linea, sostituirla o rimuoverla scegliendo la finitura da mantenere.</p>'+
  '<h3>Dividi muro</h3><p>Seleziona il muro, scegli Modifica → Dividi muro e traccia una linea attraverso il suo asse in pianta. Puoi anche cliccare sul punto di taglio o digitare la distanza da A. Il taglio perpendicolare crea due tratti indipendenti e conserva la fase. Evita i vani e lascia almeno 10 cm per tratto. Per vedere solo una sezione orizzontale usa Visualizza → Piano di sezione.</p>'+
  '<h3>Foro vuoto</h3><p>Con Foro muro (F2) indica due angoli opposti in 3D e controlla le misure. Il vano nasce vuoto. Selezionalo in pianta, in 3D o in Elementi per inserire una porta o una finestra. Lascia foro vuoto toglie solo l’infisso. Elimina chiude il vano.</p>'+
  '<h3>Proprietà materiale</h3><p>Seleziona un pavimento, una parete o un solido e apri Proprietà → Proprietà materiale. Modifica formato del modulo, colore, fuga in millimetri, verso in gradi e schema di posa. L’ingombro e lo spessore restano invariati. Puoi anche selezionare più superfici insieme. Disattiva Raggi X per vedere la finitura. Nella scheda Materiali prepara il campione da usare con Riempi.</p>'+
  '<h3>Finiture e oggetti</h3><p>Per rivestire una parete o un pavimento seleziona prima la superficie, poi scegli Pavimenti, Rivestimenti o Marmi in Libreria e premi Applica finitura alla selezione. Posiziona nel disegno crea invece un modulo separato con le misure indicate. Un modulo raggruppato si computa in m². Per i modelli composti scegli Parti da modificare per cambiare per esempio solo le pedate della scala lasciando il parapetto in vetro.</p>'+
  '<p>Trovi gli altri modelli sotto Scale, Coperture, Tegole e coppi, Bagno e Arredi. Le dimensioni delle scale indicano il dislivello tra le pedate di partenza e arrivo. Puoi invertire il lato. Le geometrie di libreria servono per la rappresentazione e le misure preliminari.</p>'+
  '<h3>La tua libreria</h3><p>Cerca per nome o categoria e imposta le misure prima della posa. Tocca la stella per salvare un preferito. Per riusare un disegno, seleziona gli elementi e scegli Libreria → Salva selezione. In I miei oggetti puoi modificare le misure di ogni copia, tranne per gruppi con muri o vani. La libreria personale rimane in questo browser. Conserva anche il file del progetto.</p>'+
  '<h3>Importa modello</h3><p>In Libreria scegli Importa modello. Puoi aprire DWG e modelli BIM in formato IFC, IFCZIP con un solo IFC o dotbim (.bim) fino a 32 MB anche dopo la decompressione. In alternativa apri OBJ, STL, GLB, glTF con dati incorporati o DXF ASCII fino a 12 MB.</p>'+
  '<p>Per i DWG puoi scegliere il layer, per i BIM la categoria. Puoi anche inserire un solo elemento. Si importa la geometria. Le proprietà BIM, i testi, le quote e i solidi DWG ACIS non sono supportati. Le curve DWG diventano polilinee. Controlla le esclusioni in anteprima. I file nativi RVT, RFA e PLN non sono leggibili.</p>'+
  '<p>Controlla l’unità del file e l’asse verticale. Imposta una dimensione nota con Mantieni proporzioni, oppure disattivalo per regolare i lati separatamente. Scegli Posiziona per una copia nel disegno o Salva in I miei oggetti per conservarlo. I file restano sul dispositivo.</p>'+
  '<p>Usa oggetti statici semplificati, senza animazioni o texture esterne. Ogni solido chiuso può avere fino a 2.048 facce e 2.048 vertici. Le superfici aperte restano senza volume. Per il DXF sono supportati linee, polilinee, cerchi, archi, facce e blocchi semplici. Controlla eventuali esclusioni nell’anteprima.</p>'+
  '<p>La barra, i preferiti e gli oggetti personali rimangono nel browser di questo dispositivo. Cancellando i dati del sito puoi perderli. Per conservare anche una copia delle geometrie, salva il modello in un file.</p>'+
  '<h3>Solidi a filo</h3><p>Attiva Aggancio e trascina una faccia con Spingi/Tira. Avvicinati alla quota di un altro solido o, tenendo premuto, punta direttamente la sommità o il fianco parallelo di un solido distante. La linea verde tratteggiata unisce le due facce. Rilascia quando leggi “A filo” per confermare la misura esatta. Tieni premuto Alt per oltrepassarla.</p>'+
  '<h3>Allineamento con un altro punto</h3><p>Con Linea e Aggancio attivi, indica il primo punto. Passa senza cliccare sul vertice da usare come riferimento, poi spostati fino alla guida viola tratteggiata. Fai clic per confermare. Puoi anche bloccare X, Y o Z prima di allinearti. Alt sospende gli agganci.</p>'+
  '<h3>Pianta PDF in scala</h3><p>In Disegna scegli Pianta PDF e seleziona la pagina. Traccia un segmento fra gli estremi di una quota nota, con due tocchi o trascinando. Scrivi la distanza reale, ad esempio 4,20 m, e premi Applica scala. Controlla una seconda quota con Metro prima di disegnare i muri. Il primo punto indica l’origine sul piano XY.</p>'+
  '<p>Da Misura → Calibra pianta PDF puoi correggere la scala del solo sfondo. Nascondi la pianta per escluderla anche da PNG e stampa. Il modello salvato contiene l’immagine della pagina scelta, anche se nascosta. Rimuovila prima di condividere il modello se vuoi escluderla.</p>'+
  '<h3>Unità di misura</h3><p>Accanto allo zoom puoi scegliere cm, m o mm. Si parte dai centimetri e il browser ricorda la scelta. Puoi sempre aggiungere un suffisso. Le misure 25cm, 250mm e 0,25m sono equivalenti.</p>'+
  '<h3>Area e perimetro</h3><p>Apri Misura → Area e perimetro o premi Maiusc+M. Punta una faccia in 2D o in 3D e toccala per fissare i valori. Tocca dove vuoi incollare il testo, oppure usa Copia testo per portarlo negli appunti. Sui fianchi dei muri con aperture, Area netta esclude porte e finestre e Vuoto per pieno le comprende. Il perimetro segue solo il bordo esterno. Le misure si riferiscono alla faccia intera, anche in sezione.</p><p>Trascina il testo per spostarlo. Se lo selezioni, puoi copiarlo o eliminarlo. I nuovi testi rimangono collegati alla faccia. Se modifichi il muro o i vani si aggiornano anche area e perimetro. Se elimini il riferimento si rimuove anche la relativa annotazione. Puoi annullare con Ctrl+Z.</p>'+
  '<h3>Stampa ed esporta la vista attuale</h3><p>Inquadra il disegno in 2D o in 3D. Premi Stampa o Ctrl+P. In Vista attuale scegli Stampa, Esporta PDF o Esporta PNG. Il foglio contiene il riquadro di lavoro con lo stesso zoom e senza i comandi. Per una vista pulita, prima deseleziona gli oggetti e disattiva la griglia. PNG in alto salva subito il riquadro. Per aggiungere il titolo usa Visualizza → PNG con titolo.</p>'+
  '<h3>Stampa in scala</h3><p>Scegli Stampa → Pianta in scala o Misura → Scala di stampa. Controlla la pianta in anteprima e scegli 1:1, 1:20, 1:50, 1:100 o una scala personalizzata. Per mantenere la scala, stampa al 100% nel formato indicato, con “Adatta alla pagina” disattivato. Lo strumento Scala modifica invece le dimensioni degli oggetti.</p>'+
  '<h3>Disegno</h3><p>Apri Nuovo disegno in alto e scegli Stanza. Tocca due angoli opposti o digita 4,20m × 350cm e premi Invio per indicare le misure interne. Con Linea premi Orto accanto a X Y Z o F8. Orto OFF lascia libera la direzione in pianta, Orto ON vincola agli assi. Per sbloccare un singolo asse ripremi la sua lettera. Maiusc vincola la direzione solo mentre lo tieni premuto.</p>'+
  '<h3>Griglia e agganci</h3><p>In basso, Griglia mostra il reticolo. Scatto griglia (F9) vincola il movimento al passo impostato in Misura → Imposta assi. Snap oggetti aggancia punti, spigoli e guide. Al primo avvio lo scatto è spento. Il browser ricorda le due scelte di aggancio e il passo. Tieni premuto Alt per sospendere entrambi gli agganci.</p>'+
  '<h3>Lato del muro · M</h3><p>Scegli Sinistra, Centro o Destra nel verso in cui tracci la linea. Centro divide lo spessore a metà. In pianta, tracciando da sinistra a destra, Sinistra mette il muro sopra la linea e Destra sotto. La fascia azzurra mostra l’ingombro e la freccia indica il verso. Il browser ricorda l’ultimo lato scelto. Premi Orto accanto a Destra oppure F8 anche durante il tracciamento. Per chiudere una stanza torna al primo punto. Per chiudere in diagonale usa Orto OFF.</p>'+
  '<h3>Spingi/Tira sui muri · E</h3><p>Trascina la sommità per cambiare altezza, uno dei fianchi per lo spessore o una testata per la lunghezza. La faccia opposta resta ferma. Per una misura esatta, fai clic sulla faccia e digita il valore finale, per esempio 25cm. Premi Invio. Puoi farlo anche dopo aver trascinato.</p>'+
  '<p>Con Aggancio attivo, avvicinati al muro adiacente. Rilascia quando vedi «A filo» e il punto verde. In altezza agganci la sommità vicina. Tieni premuto Alt durante il movimento per sospendere l’aggancio.</p>'+
  '<h3>Linea e assi</h3><p>Premi L e indica il primo punto. In Vista 3D segui la guida rossa X, verde Y o blu Z. Blocca la direzione con i pulsanti X, Y, Z o le frecce →, ←, ↑. Per liberarla premi ↓. Puoi digitare la lunghezza e premere Invio. Esc, Termina, tasto destro o cambio strumento conservano i segmenti già tracciati. Ctrl+Z toglie l’ultimo tratto.</p>'+
  '<h3>Creare una faccia</h3><p>Con Linea puoi tornare su un vertice intermedio, raggiungere un lato o attraversarlo. Puoi usare come confine anche il bordo di una faccia piana già creata. Disegna gli altri tre lati per aggiungere una stanza adiacente, oppure unisci due bordi per dividerla. Il tratto che chiude un contorno sullo stesso piano, anche verticale o inclinato, crea una faccia in m² e lascia libere le parti esterne. Attiva lo snap oggetti per agganciarti alle linee precedenti. Usa Chiudi faccia per tornare al primo punto. Se ci sono più percorsi possibili, seleziona i lati del solo contorno desiderato e scegli Crea faccia in Proprietà. Ctrl+Z annulla la creazione.</p>'+
  '<h3>Seleziona, copia e incolla</h3><p>Con Seleziona trascina direttamente un riquadro blu o verde. Multipla o Maiusc aggiungono altri elementi e riquadri alla selezione. Per ruotare usa Orbita o trascina con la rotella premuta. Per spostare la vista premi W. Per muovere una porta o finestra usa Sposta. Da sinistra a destra selezioni gli elementi interamente compresi, da destra a sinistra includi quelli toccati. Ctrl+A seleziona tutto. Per copiare porte e finestre seleziona il muro.</p>'+
  '<p>Apri Modifica → Copia e poi Incolla, oppure premi Ctrl+C e Ctrl+V. Per scegliere tu l’origine usa Copia con punto. Con Aggancio attivo avvicina la presa a un vertice, un punto medio, uno spigolo o una faccia. Conferma con un clic o annulla con Esc. Le copie restano disponibili finché il Quaderno 3D rimane aperto.</p>'+
  '<p>Con Sposta trascina oppure indica due punti. Nella vista 3D i solidi seguono anche la quota del bersaglio. La pianta conserva le altezze e i muri restano sul piano di base. Alt sospende gli agganci.</p>'+
  '<h3>Modellazione</h3><p>Disegna un rettangolo o chiudi una linea sul primo punto. Con Spingi/Tira alza la faccia trascinando o digita la misura. Con Su faccia indica due angoli e scegli la profondità dello scavo o lo spessore del rilievo. Usa Foro muro per disegnare una porta o finestra in 3D. Per uno zoccolino traccia una Linea, premi Termina e scegli Modifica → Seguimi. Offset crea un contorno parallelo o una cornice.</p>'+
  '<h3>Seleziona e trasforma</h3><p>Con Multipla o Maiusc seleziona più oggetti. Sottrai scava il primo solido con il secondo. Sposta accetta anche tre distanze come 1m × -50cm × 200mm. Con Ruota, gli assi colorati indicano il centro e il goniometro segue la rotazione nel piano XY. Trascina un punto lontano dal centro, tieni premuto Maiusc per scatti di 15° o digita i gradi e premi Invio. Scala usa un fattore. Con la matita in Struttura modifica un componente, poi premi Aggiorna istanze per riportare le modifiche sulle copie.</p>'+
  '<h3>Esplora</h3><p>Usa la rotella o due dita per lo zoom. Trascina sullo sfondo per orbitare o spostarti in pianta. Cammina ti porta dentro il modello. In Visualizza trovi ombre, sezione orizzontale, scene e rendering. La Vista arredata è dedicata alla singola stanza rettangolare.</p>'+
  '<h3>Aggancio del muro</h3><p>In pianta aggancia il vertice interno o esterno. Nella vista 3D puoi anche puntare uno spigolo in alto. Il punto verde indica il vertice e il tratteggio scende fino alla base del nuovo muro sul piano di disegno.</p>'+
  '<h3>Modifica → Offset</h3><p>Seleziona una linea, un muro o un contorno. Inserisci una distanza positiva e premi Invio. Sposta il puntatore per vedere l’anteprima e fai clic sul lato desiderato. Per un contorno chiuso fai clic dentro o fuori. Per i muri la distanza è fra gli assi. Esc annulla. Le opzioni avanzate permettono di creare anche cornici e muri lungo il contorno.</p>'+
  '<h3>Raggi X su tutto il disegno</h3><p>Premi Raggi X accanto a Vista 3D per vedere attraverso muri, porte, finestre, pavimenti e solidi. Vale anche per gli elementi che disegni dopo. Il browser ricorda la scelta per i nuovi disegni su questo dispositivo. Premi di nuovo per rivedere gli stili originali.</p>'+
  '<h3>Trasparenza</h3><p>Seleziona un elemento o più elementi e premi Trasparenza nella barra o in Visualizza. Trascina il cursore o scegli una percentuale. Lo 0% ripristina i materiali. Dal menu puoi anche scegliere tutti i muri, i pavimenti, le porte, le finestre, i solidi o l’intero modello. Porte e finestre si regolano indipendentemente dal muro. Per ritrovare un elemento trasparente usa l’elenco Elementi.</p>'+
  '<h3>Visualizza → Stile solidi</h3><p>Scegli Selezione o Tutti i solidi. Regola la trasparenza o scegli Raggi X per vedere gli spigoli posteriori tratteggiati. Materiali ripristina la finitura originale. Gli stili e la trasparenza si salvano nel modello e si vedono nel disegno e nel PNG. Il rendering usa le finiture reali.</p>'+
  '<h3>Fasi di lavoro</h3><p>Apri Fasi accanto a Livelli. I disegni precedenti partono come esistenti. Seleziona uno o più elementi e scegli Da demolire o Nuova costruzione. Per tornare indietro scegli Esistente. In Confronto il giallo indica le demolizioni, il rosso le aggiunte. Stato di fatto e Progetto mostrano la situazione prima e dopo i lavori.</p>'+
  '<p>Seleziona un muro esistente e premi Demolisci un tratto tra due punti. Clicca due volte sul muro oppure inserisci due distanze da A nella barra delle misure, una alla volta con Invio. Ogni tratto deve essere lungo almeno 10 cm. Il taglio può arrivare allo stipite. Porte e finestre seguono la fase del muro. Ctrl+Z annulla il taglio.</p>'+
  '<p>Con Disegna come → Nuova costruzione marchi automaticamente i nuovi elementi. La finestra riporta le quantità del piano attivo. Computo comprende i piani e le categorie attivi e permette di impostare i prezzi delle lavorazioni. Salva il modello per conservare le fasi assegnate.</p>'+
  '<h3>Livelli</h3><p>Apri Livelli accanto a Libreria. Puoi lasciarlo aperto mentre disegni. Trascina il titolo per spostarlo e l’angolo in basso a destra per ridimensionarlo. Chiudi con la X o premendo di nuovo Livelli. In Piani crea un piano e indica la quota rispetto allo zero. Attiva cambia il piano di lavoro. Seleziona lo attiva e seleziona i suoi elementi visibili. Premi Assegna su un altro piano per trasferirvi la selezione, compresi i gruppi e i vani dei muri. Le misure in verticale partono dalla quota del piano. Vista edificio riunisce i piani accesi in 3D. Le guide e le quote di riferimento sono condivise tra i piani. In Livelli → Pianta PDF scegli il piano e la categoria e premi Assegna PDF. Per visualizzarla ovunque scegli Tutti i piani e Nessuna categoria.</p>'+
  '<h3>Categorie</h3><p>In Livelli → Categorie premi Seleziona per scegliere gli elementi della categoria visibili sul piano attivo. Puoi cambiare scheda mantenendo la selezione. Assegna aggiunge gli elementi alla categoria senza togliere le altre assegnazioni. Rimuovi toglie solo il collegamento. Le categorie corrispondono ai tag di Struttura. Il computo considera tutti i piani accesi ed esclude le categorie nascoste.</p>'+
  '<h3>Nascondi e Mostra</h3><p>Seleziona gli elementi e premi Nascondi. Per recuperarli usa Mostra o Mostra tutto nel menu Visualizza. La visibilità manuale è salvata nel modello. Gli elementi nascosti manualmente restano nel computo.</p>'+
  '<h3>Computo e salvataggio</h3><p>Le finiture seguono le facce dei muri e i relativi raccordi. In Computo scegli Netto dei vani, Vuoto per pieno o una soglia in m² per singolo vano. Nel Dettaglio delle facce confronti lordo, netto e quantità in computo. Gli imbotti sono calcolati una sola volta per lo spessore del muro. Puoi conteggiarli per i vani detratti, per tutti o escluderli. Le sovrapposizioni fra elementi dello stesso tipo e fase sullo stesso piano si detraggono automaticamente per le superfici piane, le murature e i solidi estrusi. Verifica gli incroci tra mesh importate. Premi Applica modifiche e salva il modello per conservare i criteri e i prezzi. Apri importa un modello JSON o una stanza rettangolare calibrata da un file .artecna. Salva aggiorna il sopralluogo con il modello, le quote, le scene e i prezzi. Fuori dal sopralluogo scarica il file sul dispositivo. Per le fotocamere del visore usa la sua esportazione.</p>'+
  '<h3>Tastiera</h3><p>V seleziona, L traccia, Q crea un rettangolo, E attiva Spingi/Tira, Esc interrompe. Usa le frecce destra e sinistra per bloccare X e Y. Con Linea e Sposta, la freccia su blocca Z. Freccia giù libera gli assi. Ctrl+Z annulla, Ctrl+Y ripete, Ctrl+D duplica e Ctrl+S salva. Il tasto Tutti mostra gli altri strumenti.</p>')
let original=null,hasPage=false,loading=false
function choose(data){
  scegliStanza(data,r=>{
    try{return editor.importRoom(r)}
    catch(e){q('#importError').textContent=e.message;return false}
  },collegato)
}
async function preview(r){
  if(loading)return
  loading=true
  original=JSON.stringify(r)
  q('#pagina').hidden=true
  q('#studio').hidden=true
  q('#lab').hidden=false
  try{
    await showRoom(r);q('#torna').hidden=false;window.scrollTo(0,0)
  }catch{
    back();toast('Vista arredata non disponibile.')
  }finally{loading=false}
}
function back(){
  q('#torna').hidden=true
  q('#pagina').hidden=!hasPage
  q('#lab').hidden=true
  if(q('#lab').classList.contains('expanded'))q('#expand').click()
  dirty.delete('room')
  editor.resume();window.scrollTo(0,0)
}
q('#torna').onclick=()=>{
  const r=currentRoom()
  if(r&&JSON.stringify(r)===original){back();return}
  if(!r){
    modal('Controlla le misure','<p>Le misure nella vista arredata non sono valide. Correggile oppure torna al disegno precedente.</p>','Torna senza modifiche',back)
    return
  }
  modal('Torna al disegno','<p>Vuoi riportare la stanza modificata nel disegno? Verranno ricreati muri, aperture e pavimento. Gli arredi di esempio restano nella vista arredata. Puoi annullare l’operazione dal disegno.</p><button id="discardRoom" class="plain">Torna senza modifiche</button>','Applica e torna',()=>{
    try{editor.applyRoom(r);back()}catch(e){toast(e.message);return false}
  })
  q('#discardRoom').onclick=()=>{q('#modal').close();back()}
}
const editor=studio({initial:defaultRoom(),preview,choose,validRoom})
let ricevuto=false
if(integrato)window.addEventListener('message',async event=>{
  if(event.origin!==location.origin||event.source!==window.parent)return
  const {tipo,fogli}=event.data||{}
  if(tipo==='quaderno3d:esci')return esci()
  if(tipo!=='quaderno3d:apri'||ricevuto)return
  ricevuto=true
  if(event.data.fileLocale && !event.data.sopralluogo && !event.data.archivio && !fogli){
    try{
      await editor.apriFileLocale(event.data.fileLocale)
      avvisa('quaderno3d:pronto',{fileAperto:true})
    }catch(e){
      avvisa('quaderno3d:pronto',{erroreFile:e instanceof SyntaxError?'JSON non valido. Scegli un modello 3D ARTECNA.':e.message})
    }
    return
  }
  let proposta=false
  if(event.data.sopralluogo&&event.data.archivio){
    collegato=!!event.data.archivio.sincronizza
    try{proposta=await editor.collega(event.data.archivio)}
    catch{
      avvisa('quaderno3d:pronto')
      modal('Impossibile aprire il modello','<p>Il 3D salvato non è leggibile con questa versione. Il salvataggio è bloccato per conservare l’originale. Aggiorna la pagina e riprova.</p>','Torna al 2D').addEventListener('close',termina,{once:true})
      return
    }
  }
  avvisa('quaderno3d:pronto')
  if(event.data.sopralluogo){
    const pausa=document.createElement('button')
    pausa.id='passa2d';pausa.className='soft';pausa.textContent='Passa al 2D'
    pausa.title='Torna agli appunti mantenendo aperto il modello'
    pausa.onclick=async()=>{
      if(event.data.archivio?.sincronizza){
        pausa.disabled=true
        const ok=await editor.inviaModello()
        pausa.disabled=false
        if(!ok)return
      }
      window.parent.postMessage({tipo:'quaderno3d:pausa',daSalvare:dirty.size>0},location.origin)
    }
    q('#esci').before(pausa)
    let stanze=0;try{if(fogli?.length)stanze=stanzeDaFogli(fogli).stanze.length}catch{toast('Impossibile leggere il foglio. Puoi usare il disegno 3D.')}
    if(!stanze)return
  }
  if(!Array.isArray(fogli))return
  const mostra=()=>{
    try{choose(stanzeDaFogli(fogli))}
    catch(e){modal('Verifica il disegno','<p>'+esc(e.message)+'</p>')}
  }
  hasPage=true
  q('#pagina').hidden=false
  q('#pagina').onclick=mostra
  if(!proposta&&!event.data.archivio?.modello)mostra()
})
// Il canale è pronto anche se l'immagine del marchio sta ancora caricando.
avvisa('quaderno3d:disponibile')
