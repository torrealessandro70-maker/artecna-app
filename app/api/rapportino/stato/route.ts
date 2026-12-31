import { NextResponse } from 'next/server'
import { rapportinoV0Postgres } from '../../../engines/rapportini/adapterPortalePostgres.server'
import { ErroreServizioRapportini, tokenSessioneRapportino, verificaOrigineRapportino } from '../../../engines/rapportini/servizioRapportini.server'
import { leggiStatoRapportinoPortale, leggiStatoRapportinoPortaleV2 } from '../../../engines/rapportini/servizioLetturaPortale.server'
import type { StatoRapportinoV2 } from '../../../engines/rapportini/contrattoMaterialiRapportino'
import type { StatoRapportinoPortale, RapportinoStatoLegacy, TimbraturaStatoLegacy } from '../../../engines/rapportini/contrattoLetturaPortale'

const risposta = (body: StatoRapportinoPortale | StatoRapportinoV2 | { error: string }, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  try {
    verificaOrigineRapportino(req)
    let body
    try { body = await req.json() } catch {
      return risposta({ error: 'Richiesta non valida' }, 400)
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return risposta({ error: 'Richiesta non valida' }, 400)
    }
    // Conserva il fallback esistente soltanto quando la data è omessa/vuota.
    const dataRichiesta = typeof body.data === 'string' ? body.data.trim() : body.data
    if (Object.prototype.hasOwnProperty.call(body, 'versione_lettura')) {
      if (body.versione_lettura !== 2) return risposta({ error: 'Versione lettura non supportata' }, 400)
      return risposta(await leggiStatoRapportinoPortaleV2(req, {
        cantiere_id: body.cantiereId,
        data: dataRichiesta == null || dataRichiesta === '' ? new Date().toISOString().slice(0, 10) : dataRichiesta,
        rapportino_id: body.rapportinoId,
      }))
    }
    const lettura = await leggiStatoRapportinoPortale(req, {
      cantiere_id: body.cantiereId,
      data: dataRichiesta == null || dataRichiesta === '' ? new Date().toISOString().slice(0, 10) : dataRichiesta,
      rapportino_id: body.rapportinoId,
    })
    if (lettura.versione_prestazioni === null) {
      return risposta({ data: lettura.data, presente: false, versione_prestazioni: null, rapportino: null, timbrature: [] })
    }
    if (lettura.versione_prestazioni === 1) {
      return risposta({
        data: lettura.data, presente: true, versione_prestazioni: 1,
        rapportino: { id: lettura.rapportino_id, data: lettura.data },
        strutturato: lettura.dettaglio, timbrature: [],
      })
    }

    // Soltanto V0: il riferimento è deciso dalla RPC, mai da una query legacy.
    const sessione = tokenSessioneRapportino(req.headers.get('cookie'))
    if (!sessione) return risposta({ error: 'Accedi nuovamente al portale' }, 401)
    const { rapportino, timbrature } = await rapportinoV0Postgres(sessione, 'leggi', {
      rapportino_id: lettura.rapportino_id, cantiere_id: lettura.cantiere_id, data: lettura.data,
    }) as {
      rapportino: RapportinoStatoLegacy & { cantiere_id: string; versione_prestazioni: number }
      timbrature: TimbraturaStatoLegacy[]
    }
    if (!rapportino || rapportino.id !== lettura.rapportino_id || rapportino.cantiere_id !== lettura.cantiere_id
      || rapportino.data !== lettura.data || rapportino.versione_prestazioni !== 0) {
      return risposta({ error: 'UUID o contesto Rapportino incoerente: ripeti il controllo' }, 409)
    }
    if (!Array.isArray(timbrature)) return risposta({ error: 'Timbrature non disponibili' }, 503)
    return risposta({
      data: lettura.data, presente: true, versione_prestazioni: 0,
      rapportino: {
        id: rapportino.id, data: rapportino.data, created_at: rapportino.created_at ?? null,
        note: rapportino.note || '', operai: rapportino.operai || '', ore: rapportino.ore || '',
        materiali: rapportino.materiali || '', quantita_materiali: rapportino.quantita_materiali || '',
      },
      timbrature: timbrature.map(({ operaio_id, operaio_nome, ora_entrata, ora_uscita }) => ({
        operaio_id, operaio_nome, ora_entrata, ora_uscita,
      })),
    })
  } catch (error) {
    if (error instanceof ErroreServizioRapportini) return risposta({ error: error.message }, error.status)
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null
    if (code === 'PR401') return risposta({ error: 'Sessione scaduta, accedi nuovamente' }, 401)
    if (code === '42501' || code === 'PR403') return risposta({ error: 'Accesso al rapportino non consentito' }, 403)
    if (code === 'PR409') return risposta({ error: 'Rapportino cambiato, aggiorna i dati' }, 409)
    return risposta({ error: 'Servizio stato Rapportini non disponibile' }, 503)
  }
}
