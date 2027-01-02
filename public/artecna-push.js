// Solo notifiche. Non intercetta la navigazione, le API o i file dell'azienda.
const categorie = new Set([
  'licenze', 'foto', 'consegne', 'agenda', 'sopralluoghi', 'scadenziario',
  'pagamenti_fornitori', 'fatture_da_emettere', 'rapportini', 'interventi', 'manutenzioni', 'riepilogo', 'prova',
])
const cacheDiagnosi = 'artecna-diagnosi-notifiche-v1'
const percorsoRicezione = '/__artecna_diagnosi_notifiche__/ricezione/'

self.addEventListener('install', evento => evento.waitUntil(self.skipWaiting()))
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()))

async function finestre() {
  const elenco = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return elenco.filter(finestra => {
    const url = new URL(finestra.url)
    return url.origin === self.location.origin && url.pathname === '/' && finestra.frameType !== 'nested'
  })
}

async function aggiornaFinestre() {
  for (const finestra of await finestre()) {
    try { finestra.postMessage({ tipo: 'aggiorna-avvisi' }) } catch { /* Finestra già chiusa */ }
  }
}

async function aggiornaIcona(dati) {
  if (!categorie.has(dati?.categoria) || dati.categoria === 'prova'
    || !Number.isSafeInteger(dati.numero) || dati.numero < 0) return
  try { await self.navigator.setAppBadge?.(dati.numero) } catch { /* Indicatore non disponibile */ }
}

async function registraProva(id, esito) {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return
  try {
    const cache = await caches.open(cacheDiagnosi)
    await cache.put(percorsoRicezione + id, new Response(esito))
    const ricevute = (await cache.keys()).filter(voce => new URL(voce.url).pathname.startsWith(percorsoRicezione))
    await Promise.all(ricevute.slice(0, -10).map(voce => cache.delete(voce)))
  } catch { /* Il riscontro locale è facoltativo per la consegna. */ }
}

async function mostra(evento) {
  let dati
  try { dati = evento.data?.json() } catch { /* Mostra comunque un avviso generico */ }
  const prova = dati?.categoria === 'prova'
  // Nessun dato del messaggio finisce sullo schermo bloccato o nel link.
  const avviso = self.registration.showNotification('ARTECNA OS', {
    body: prova ? 'Notifica di prova ricevuta su questo dispositivo.' : 'Apri ARTECNA per leggere gli avvisi.',
    tag: prova ? 'artecna-prova' : 'artecna-avvisi',
    // Anche quando il primo avviso è ancora nella tendina, segnala il richiamo.
    ...(['interventi','manutenzioni','riepilogo'].includes(dati?.categoria) ? { renotify: true } : {}),
    icon: '/branding/artecna-192.png',
    lang: 'it',
  })
  const aggiorna = () => aggiornaFinestre().catch(() => {})
  if (prova) {
    await avviso.then(
      () => registraProva(dati.id, 'accettata'),
      errore => registraProva(dati.id, 'rifiutata').then(() => { throw errore }),
    ).finally(aggiorna)
  } else {
    await Promise.all([avviso, aggiornaIcona(dati), aggiorna()])
  }
}

self.addEventListener('push', evento => evento.waitUntil(mostra(evento)))

// L'app installata può rimanere su /?avvio=app dopo l'accesso online.
// Solo la dashboard attiva conferma di aver aperto il centro notifiche.
function apriQui(finestra, attesa) {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    const timer = setTimeout(() => termina(false), attesa)
    function termina(ok) {
      clearTimeout(timer)
      port1.close()
      resolve(ok)
    }
    port1.onmessage = evento => termina(evento.data === true)
    try { finestra.postMessage({ tipo: 'apri-avvisi' }, [port2]) } catch { termina(false) }
  })
}

async function apriAvvisi() {
  // Attesa complessiva breve per conservare il gesto del clic anche se una
  // scheda non risponde. Non sostituire mai una pagina con lavoro in corso.
  const limite = Date.now() + 800
  const elenco = await finestre().catch(() => [])
  for (const finestra of elenco) {
    const attesa = Math.min(350, limite - Date.now())
    if (attesa <= 0) break
    try {
      if (await apriQui(finestra, attesa)) {
        await finestra.focus()
        return
      }
    } catch { /* Finestra non più disponibile */ }
  }
  await self.clients.openWindow('/?avvio=online&avvisi=1')
}

self.addEventListener('notificationclick', evento => {
  evento.notification.close()
  evento.waitUntil(apriAvvisi())
})
