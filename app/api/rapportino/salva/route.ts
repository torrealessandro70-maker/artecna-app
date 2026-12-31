import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { ErroreServizioRapportini, tokenSessioneRapportino, verificaOrigineRapportino } from '../../../engines/rapportini/servizioRapportini.server'
import { rapportinoV0Postgres } from '../../../engines/rapportini/adapterPortalePostgres.server'
import { buildPhotoRecordsWithStorage } from '../../../engines/photo-storage/photo-manager'

const risposta = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const testo = (valore: unknown) => typeof valore === 'string' ? valore.trim() : ''

function esitoErrore(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null
  if (code === 'PR401') return risposta({ error: 'Sessione scaduta, accedi nuovamente' }, 401)
  if (code === '42501' || code === 'PR403') return risposta({ error: 'Accesso al rapportino non consentito' }, 403)
  if (code === 'PR412') return risposta({ error: 'Rapportino non appartenente alla data selezionata' }, 409)
  if (code === 'PR409' || code === '23505') return risposta({ error: 'Rapportino cambiato o già presente, aggiorna i dati' }, 409)
  if (['22023', '22P02', '22007', '22008', '23514', '23503'].includes(String(code))) {
    return risposta({ error: 'Verifica la data, gli operai e gli orari' }, 400)
  }
  return null
}

export async function POST(req: Request) {
  try {
    verificaOrigineRapportino(req)
    const sessione = tokenSessioneRapportino(req.headers.get('cookie'))
    if (!sessione) return risposta({ error: 'Accedi nuovamente al portale' }, 401)
    const body = await req.json().catch(() => null)
    const cantiere_id = testo(body?.cantiereId)
    const data = testo(body?.data)
    const rapportino_id = testo(body?.rapportinoId) || null
    if (!cantiere_id || !data || (body.rapportinoId != null && typeof body.rapportinoId !== 'string')
      || !Array.isArray(body.operai) || !body.operai.length || (body.foto != null && !Array.isArray(body.foto))) {
      return risposta({ error: 'Dati del rapportino incompleti' }, 400)
    }

    // Nessun nome, costo, ora totale, URL o identificativo del compilatore dal client.
    const contesto = { cantiere_id, data, rapportino_id }
    const operai = body.operai.map((op: Record<string, unknown> | null) => ({
      id: testo(op?.id), ora_inizio: testo(op?.ora_inizio), ora_fine: testo(op?.ora_fine),
      pausa_minuti: op?.pausa_minuti ?? 0,
    }))
    const documento = {
      ...contesto, operai, note: testo(body.note), materiali: testo(body.materiali),
      quantita_materiali: String(body.quantitaMateriali ?? '').trim(),
    }
    const immagini: unknown[] = body.foto ?? []
    let foto: Array<{ file_path: string; file_url: string }> = []
    let nuovo_id: string | null = null
    let annullaUpload: (() => Promise<void>) | undefined
    if (immagini.length) {
      const dataUrls = immagini.filter((s): s is string =>
        typeof s === 'string' && /^data:image\/(?:jpeg|jpg|png|webp|gif|heic|heif|bmp|tiff);base64,[A-Za-z0-9+/]+=*$/i.test(s))
      if (dataUrls.length !== immagini.length) return risposta({ error: 'Formato foto non valido' }, 400)

      // Solo Storage continua a utilizzare il client precedente. La funzione privata
      // verifica la sessione prima dell'upload e di nuovo nella transazione di scrittura.
      const esito = await rapportinoV0Postgres(sessione, 'prepara_foto', contesto) as { id: string; cantiere: string }
      if (!esito?.id || !esito.cantiere || (rapportino_id && esito.id !== rapportino_id)) {
        return risposta({ error: 'Contesto rapportino non disponibile' }, 409)
      }
      if (!rapportino_id) nuovo_id = esito.id
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (!url || !key) return risposta({ error: 'Servizio foto non disponibile' }, 503)
      const storage = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
      const upload = await buildPhotoRecordsWithStorage(storage, {
        cantiere: esito.cantiere, categoria: 'rapportino', dataFoto: data, rapportinoId: esito.id,
        dataUrls, bucket: 'preventivi', folder: `rapportini/${esito.id}`,
      })
      if (!upload.success) return risposta({ error: 'Caricamento foto non riuscito' }, 503)
      foto = upload.photos.map(({ file_path, file_url }) => ({ file_path, file_url }))
      annullaUpload = async () => { await storage.storage.from('preventivi').remove(upload.uploadedPaths) }
    }

    try {
      const rapportino = await rapportinoV0Postgres(sessione, 'salva', { ...documento, nuovo_id, foto }) as {
        id: string; cantiere: string; data: string
      }
      if (!rapportino?.id || !rapportino.cantiere || rapportino.data !== data
        || ((rapportino_id || nuovo_id) && rapportino.id !== (rapportino_id || nuovo_id))) {
        return risposta({ error: 'Esito non confermato, rileggi il rapportino' }, 503)
      }
      return risposta({ success: true, rapportino: { id: rapportino.id, cantiere: rapportino.cantiere, data } })
    } catch (error) {
      // Un errore di rete può seguire un commit riuscito. Rimuovi solo gli upload
      // di questa richiesta in caso di rifiuto esplicito da PostgreSQL.
      if (annullaUpload && esitoErrore(error)) await annullaUpload().catch(() => {})
      throw error
    }
  } catch (error) {
    if (error instanceof ErroreServizioRapportini) return risposta({ error: error.message }, error.status)
    return esitoErrore(error) ?? risposta({ error: 'Servizio non disponibile, rileggi il rapportino' }, 503)
  }
}
