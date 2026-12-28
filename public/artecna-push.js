// Solo notifiche. Non intercetta la navigazione, le API o i file dell'azienda.
const categorie = new Set([
  'licenze', 'foto', 'consegne', 'agenda', 'sopralluoghi', 'scadenziario',
  'pagamenti_fornitori', 'fatture_da_emettere', 'rapportini', 'riepilogo', 'prova',
])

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

async function mostra(evento) {
  let dati
  try { dati = evento.data?.json() } catch { /* Mostra comunque un avviso generico */ }
  const prova = dati?.categoria === 'prova'
  // Nessun dato del messaggio finisce sullo schermo bloccato o nel link.
  const avviso = self.registration.showNotification('ARTECNA OS', {
    body: prova ? 'Notifica di prova ricevuta su questo dispositivo.' : 'Apri ARTECNA per leggere gli avvisi.',
    tag: prova ? 'artecna-prova' : 'artecna-avvisi',
    icon: '/branding/artecna-192.png',
    lang: 'it',
  })
  await Promise.all([avviso, aggiornaIcona(dati), aggiornaFinestre().catch(() => {})])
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
