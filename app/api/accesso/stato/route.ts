import { verificaConnessioneAccesso } from '../../../../lib/supabaseClient'

export const dynamic = 'force-dynamic'

// Sonda fissa del servizio pubblico. Nessun parametro o header del browser
// viene inoltrato e la risposta espone solo l'esito della verifica.
export async function GET() {
  const disponibile = await verificaConnessioneAccesso().catch(() => false)
  return Response.json({ disponibile }, {
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
