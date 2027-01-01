'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { leggiFonte } from '../engines/contabilita-ditta/lettura'
import { fontiInCaricamento } from '../engines/contabilita-ditta/riepilogo'
import PagamentiFornitoriSemplici from './PagamentiFornitoriSemplici'

export default function PagamentiFornitoriDichiarazioni({ fatturaId }: { fatturaId?: string }) {
  const [fonti, setFonti] = useState(fontiInCaricamento), [revisione, setRevisione] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const richiesta = { fatturaId, signal: controller.signal }
    void Promise.all([
      leggiFonte(supabase, 'fatture_fornitori', 'pagamenti', richiesta),
      leggiFonte(supabase, 'pagamenti_fornitori', 'pagamenti', richiesta),
    ]).then(([fatture, pagamenti]) => {
      if (!controller.signal.aborted) setFonti({ ...fontiInCaricamento(),
        fatture_fornitori: { ...fatture, righe: fatturaId ? fatture.righe.filter(r => r.id === fatturaId) : fatture.righe },
        pagamenti_fornitori: { ...pagamenti, righe: fatturaId ? pagamenti.righe.filter(r => r.fattura_id === fatturaId || !r.fattura_id) : pagamenti.righe },
      })
    })
    return () => controller.abort()
  }, [fatturaId, revisione])
  return <PagamentiFornitoriSemplici key={revisione} fonti={fonti} client={supabase} onAggiornato={() => { setFonti(fontiInCaricamento()); setRevisione(r => r + 1) }} />
}
