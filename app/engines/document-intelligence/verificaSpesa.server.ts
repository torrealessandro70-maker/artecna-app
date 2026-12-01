import { createHash } from 'node:crypto'
type Documento = { id: string; storage_path: string; impresa_id: string; revisione: number; byte_size: number; caricato_at: string | null; archiviata_at: string | null }
export type AccessoDocumento = { user: string; documenti: () => Promise<Documento[]>; download: (path: string) => Promise<Blob> }
export function creaVerificaDocumento(deps: { autorizza: (token: string) => Promise<AccessoDocumento>; attesta: (u: string, i: string, d: string, r: number, h: string, s: number) => Promise<unknown> }) {
 return async (request: Request): Promise<Response> => {
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization', 'X-Content-Type-Options': 'nosniff' }
  try {
   const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
   if (!token) return Response.json({ errore: 'Accesso titolare richiesto.' }, { status: 401, headers })
   if (Number(request.headers.get('content-length')) > 256) return Response.json({ errore: 'Richiesta non valida.' }, { status: 413, headers })
   const text = await request.text(); if (text.length > 256) throw Error('payload')
   const body = JSON.parse(text)
   if (Object.keys(body).length !== 1 || typeof body.documento !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.documento)) throw Error('payload')
   const sessione = await deps.autorizza(token), elenco = await sessione.documenti()
   const d = elenco.find(d => d.id === body.documento)
   if (!d || !d.impresa_id || d.archiviata_at || !d.caricato_at || d.storage_path !== `documenti/${d.id}.pdf` || d.byte_size > 10485760) return Response.json({ errore: 'Documento non autorizzato o appartenenza non determinata.' }, { status: 403, headers })
   const blob = await sessione.download(d.storage_path)
   if (blob.size !== d.byte_size || blob.size < 5 || blob.size > 10485760 || blob.type.split(';')[0] !== 'application/pdf') throw Error('bytes')
   const bytes = Buffer.from(await blob.arrayBuffer()); if (bytes.subarray(0, 5).toString() !== '%PDF-') throw Error('bytes')
   const sha = createHash('sha256').update(bytes).digest('hex')
   const result = await deps.attesta(sessione.user, d.impresa_id, d.id, d.revisione, sha, bytes.length)
   return Response.json({ documento: result, sha256: sha }, { headers })
  } catch { return Response.json({ errore: 'Verifica documentale non disponibile. Nessun hash del browser accettato; nessun reinvio automatico.' }, { status: 409, headers }) }
 }
}
