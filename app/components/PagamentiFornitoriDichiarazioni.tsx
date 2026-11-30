'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { leggiFonte } from '../engines/contabilita-ditta/lettura'
import { fontiInCaricamento } from '../engines/contabilita-ditta/riepilogo'
import PagamentiFornitoriSemplici from './PagamentiFornitoriSemplici'

export default function PagamentiFornitoriDichiarazioni({ fatturaId }: { fatturaId?: string }) {
  const [fonti, setFonti] = useState(fontiInCaricamento), [revisione, setRevisione] = useState(0)
  useEffect(() => {
    let attiva = true
    void Promise.all([leggiFonte(supabase, 'fatture_fornitori'), leggiFonte(supabase, 'pagamenti_fornitori')]).then(([fatture, pagamenti]) => {
      if (attiva) setFonti({ ...fontiInCaricamento(),
        fatture_fornitori: { ...fatture, righe: fatturaId ? fatture.righe.filter(r => r.id === fatturaId) : fatture.righe },
        pagamenti_fornitori: { ...pagamenti, righe: fatturaId ? pagamenti.righe.filter(r => r.fattura_id === fatturaId || !r.fattura_id) : pagamenti.righe },
      })
    })
    return () => { attiva = false }
  }, [fatturaId, revisione])
  return <PagamentiFornitoriSemplici key={revisione} fonti={fonti} client={supabase} onAggiornato={() => { setFonti(fontiInCaricamento()); setRevisione(r => r + 1) }} />
}
