// ARTECNA OS. Inserire qui solo l’impronta SHA-256 della chiave dedicata al mittente.
// La chiave resta nella configurazione riservata del server.
const IMPRONTA = '__IMPRONTA_MITTENTE__'

function risposta_(esito) {
  return ContentService.createTextOutput(JSON.stringify(esito)).setMimeType(ContentService.MimeType.JSON)
}

function doPost(evento) {
  const no = {ok:false}
  try {
    const input = evento && evento.postData && evento.postData.contents
    if (!input || input.length > 1024) return risposta_(no)
    const p = JSON.parse(input)
    if (!p || typeof p.chiave !== 'string' || !/^[0-9a-f]{64}$/.test(p.chiave)) return risposta_(no)
    const impronta = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,p.chiave,Utilities.Charset.UTF_8)
      .map(function(n) { return ('0' + (n & 255).toString(16)).slice(-2) }).join('')
    if (impronta !== IMPRONTA) return risposta_(no)
    if (typeof p.email !== 'string' || p.email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/.test(p.email) ||
        typeof p.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(p.id) ||
        typeof p.otp !== 'string' || !/^[0-9]{8}$/.test(p.otp) ||
        !Number.isSafeInteger(p.istante) || Math.abs(Date.now()-p.istante)>120000) return risposta_(no)
    const blocco = LockService.getScriptLock()
    if (!blocco.tryLock(4000)) return risposta_(no)
    try {
      const inviati = CacheService.getScriptCache()
      if (inviati.get(p.id)) return risposta_({ok:true,id:p.id})
      if (MailApp.getRemainingDailyQuota() < 1) return risposta_(no)
      const prova = p.prova === true
      const testo = prova ?
        'Questa è la prova di invio che hai richiesto per ARTECNA OS. Il servizio di verifica email è raggiungibile. Non è stata attivata alcuna licenza.' :
        'Per attivare ARTECNA OS sul nuovo dispositivo, inserisci questo codice nella finestra di attivazione.\n\n' +
        p.otp + '\n\nIl codice è monouso e scade 10 minuti dopo la richiesta. Non condividerlo con nessuno.\n\n' +
        'Se non hai richiesto questa attivazione, ignora il messaggio. Il dispositivo rimarrà inattivo.'
      MailApp.sendEmail({
        name:'ARTECNA OS', to:p.email,
        subject:prova ? 'ARTECNA OS · Prova di invio' : 'ARTECNA OS · Verifica il nuovo dispositivo',
        body:testo+'\n\nARTECNA OS'
      })
      inviati.put(p.id,'ok',300)
      return risposta_({ok:true,id:p.id})
    } finally {
      blocco.releaseLock()
    }
  } catch (e) {
    return risposta_(no)
  }
}
