'use client'

import BrandLogo from '../branding/BrandLogo'
import { IconaApp } from '../design/IconaApp'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '../../lib/supabaseClient'

type Cantiere = {
  id?: string
  nome: string
}

type Operaio = {
  id?: string
  nome: string
  pin?: string
}

type Timbratura = {
  id?: string
  operaio_nome: string
  cantiere_id?: string
  cantiere: string
  data: string
  ora_entrata?: string
  ora_uscita?: string
  stato?: string
  created_at?: string
}

function TimbraContent() {
  const [pin, setPin] = useState('')
  const [tipo, setTipo] = useState<'entrata' | 'uscita'>('entrata')
  const [cantieri, setCantieri] = useState<Cantiere[]>([])
  const [cantiere, setCantiere] = useState('')

  const searchParams = useSearchParams()

  const oggi = new Date().toISOString().slice(0, 10)

  const ora = () => {
    const now = new Date()
    return now.toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

 useEffect(() => {
  caricaCantieri()
}, [])

useEffect(() => {
  const cantiereDaUrl = searchParams.get('cantiere')
  if (!cantiereDaUrl || cantieri.length === 0) return

  const valoreUrl = decodeURIComponent(cantiereDaUrl).trim().toLowerCase()

  const cantiereTrovato = cantieri.find(
    (c) => c.nome.trim().toLowerCase() === valoreUrl
  )

  if (cantiereTrovato) {
    setCantiere(cantiereTrovato.nome)
  }
}, [searchParams, cantieri])
  const caricaCantieri = async () => {
    const { data, error } = await supabase.from('cantieri').select('*').order('nome')

    if (error) {
      alert('Errore caricamento cantieri: ' + error.message)
      return
    }

    setCantieri((data || []) as Cantiere[])
  }

  const timbra = async () => {
    if (!pin) {
      alert('Inserisci PIN')
      return
    }

    if (!cantiere) {
      alert('Seleziona cantiere')
      return
    }

const cantiereSelezionato = cantieri.find(
  (item) => item.nome === cantiere
)

if (!cantiereSelezionato?.id) {
  alert('Impossibile identificare il cantiere selezionato')
  return
}

    const { data: operai, error: erroreOperai } = await supabase
      .from('operai')
      .select('*')
      .eq('pin', pin)

    if (erroreOperai) {
      alert('Errore ricerca operaio: ' + erroreOperai.message)
      return
    }

    if (!operai || operai.length === 0) {
      alert('PIN non valido')
      return
    }

    const operaio = operai[0] as Operaio

    if (tipo === 'entrata') {
      const { data: aperte, error: errCheck } = await supabase
        .from('timbrature')
        .select('*')
        .eq('operaio_nome', operaio.nome)
        .eq('cantiere_id', cantiereSelezionato.id)
        .eq('data', oggi)
        .eq('stato', 'aperto')

      if (errCheck) {
        alert('Errore controllo timbratura: ' + errCheck.message)
        return
      }

      if (aperte && aperte.length > 0) {
        alert('Esiste già una timbratura aperta per questo operaio')
        return
      }

      const { error } = await supabase.from('timbrature').insert([
       {
  operaio_nome: operaio.nome,
  cantiere_id: cantiereSelezionato.id,
  cantiere: cantiereSelezionato.nome,
  data: oggi,
  ora_entrata: ora(),
  stato: 'aperto',
},
      ])

      if (error) {
        alert('Errore timbratura: ' + error.message)
        return
      }
    } else {
      const { data: aperte, error: errFind } = await supabase
        .from('timbrature')
        .select('*')
        .eq('operaio_nome', operaio.nome)
        .eq('cantiere_id', cantiereSelezionato.id)
        .eq('data', oggi)
        .eq('stato', 'aperto')
        .order('created_at', { ascending: false })

      if (errFind) {
        alert('Errore ricerca timbratura aperta: ' + errFind.message)
        return
      }

      if (!aperte || aperte.length === 0) {
        alert('Nessuna entrata aperta trovata')
        return
      }

      const timbraturaAperta = aperte[0] as Timbratura

      const { error } = await supabase
        .from('timbrature')
        .update({
          ora_uscita: ora(),
          stato: 'chiuso',
        })
        .eq('id', timbraturaAperta.id)

      if (error) {
        alert('Errore timbratura: ' + error.message)
        return
      }
    }

    alert(`Timbratura ${tipo} registrata`)
    setPin('')
  }

  return (
    <main className="ao-portale">
      <section className="ao-portale-scheda" aria-labelledby="titolo-timbratura">
        <header className="ao-portale-testata">
          <BrandLogo />
          <h1 id="titolo-timbratura"><IconaApp nome="Clock3" /> Timbratura operai</h1>
        </header>
        <div className="ao-portale-campi">
          <label>
            Cantiere
            <select value={cantiere} onChange={(e) => setCantiere(e.target.value)}>
              <option value="">Seleziona cantiere</option>
              {cantieri.map((c) => (
                <option key={c.id} value={c.nome}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            PIN operaio
            <input placeholder="PIN operaio" value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          <label>
            Tipo di timbratura
            <select value={tipo} onChange={(e) => setTipo(e.target.value as 'entrata' | 'uscita')}>
              <option value="entrata">Entrata</option>
              <option value="uscita">Uscita</option>
            </select>
          </label>
          <button onClick={timbra} className="ao-portale-primario">
            TIMBRA
          </button>
        </div>
        <details className="ao-portale-dettagli">
          <summary>Dettagli del cantiere</summary>
          <p>Parametro URL cantiere: {searchParams.get('cantiere') || 'nessuno'}</p>
          <p>Cantiere selezionato: {cantiere || 'nessuno'}</p>
        </details>
      </section>
    </main>
  )
}
export default function TimbraPage() {
  return (
    <Suspense fallback={<div>Caricamento...</div>}>
      <TimbraContent />
    </Suspense>
  )
}