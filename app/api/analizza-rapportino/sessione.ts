import 'server-only'
import { createClient } from '@supabase/supabase-js'

export async function sessioneRapportinoAI(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{20,8192})$/i)?.[1]
  if (!token) return { status: 401 } as const
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return { status: 503 } as const
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: 'Bearer ' + token } },
  })
  const { data: { user }, error } = await supabase.auth.getUser(token)
  if (error || !user || user.is_anonymous) return { status: 401 } as const
  const controllo = await supabase.rpc('accesso_aziendale_artecna')
  if (controllo.error || controllo.data !== true) {
    return { status: controllo.error && controllo.error.code !== '42501' ? 503 : 403 } as const
  }
  return { status: 200, supabase, utente: user.id } as const
}
