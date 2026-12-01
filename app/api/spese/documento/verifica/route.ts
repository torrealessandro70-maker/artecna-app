import { createClient } from '@supabase/supabase-js'
import { creaVerificaDocumento, type AccessoDocumento } from '../../../../engines/document-intelligence/verificaSpesa.server'
import { attestaDocumentoFiscalePostgres } from '../../../../engines/rapportini/adapterPortalePostgres.server'
export const runtime = 'nodejs'
export const POST = creaVerificaDocumento({
 async autorizza(token) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw Error('Configurazione assente')
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
  const user = await client.auth.getUser(token); if (user.error || !user.data.user) throw Error('Accesso richiesto')
  return { user: user.data.user.id,
   async documenti() { const r = await client.rpc('elenca_documenti_fiscali'); if (r.error || !Array.isArray(r.data)) throw Error('Documenti non disponibili'); return r.data as Awaited<ReturnType<AccessoDocumento['documenti']>> },
   async download(path) { const r = await client.storage.from('documenti-fiscali-privati').download(path); if (r.error || !r.data) throw Error('PDF non disponibile'); return r.data },
  }
 },
 attesta: attestaDocumentoFiscalePostgres,
})
