// Il Quaderno si apre dal gestionale o da un archivio locale autorizzato.
// Un vecchio collegamento diretto deve passare dalla scelta dell'azienda.
if (window.parent === window) {
  location.replace('/?avvio=scelta')
} else {
  let stessaOrigine = false
  try { stessaOrigine = window.parent.location.origin === location.origin } catch { /* altro sito */ }
  if (stessaOrigine) await import('./avvio.js')
}
