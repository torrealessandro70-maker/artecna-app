'use client'

import BrandLogo from '../branding/BrandLogo'
import { IconaApp } from '../design/IconaApp'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'

type Cantiere = { id: string; nome: string }

function TimbraContent() {
  const [pin, setPin] = useState('')
  const [tipo, setTipo] = useState<'entrata' | 'uscita'>('entrata')
  const [cantieri, setCantieri] = useState<Cantiere[]>([])
  const [cantiere, setCantiere] = useState('')
  const [invio, setInvio] = useState(false)
  const [messaggio, setMessaggio] = useState('')
  const suggerito = useSearchParams().get('cantiere')?.trim().toLowerCase()
  const verificato = cantieri.length > 0

  function azzera() {
    setPin('')
    setCantiere('')
    setCantieri([])
    setTipo('entrata')
    setMessaggio('')
  }

  useEffect(() => {
    if (!verificato || invio) return
    const scadenza = window.setTimeout(azzera, 120000)
    window.addEventListener('pagehide', azzera)
    return () => {
      window.clearTimeout(scadenza)
      window.removeEventListener('pagehide', azzera)
    }
  }, [verificato, invio])

  async function timbra() {
    if (invio || !pin.trim() || (verificato && !cantiere)) return
    setInvio(true)
    setMessaggio('')
    try {
      const risposta = await fetch('/api/timbra', {
        method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(verificato ? { pin, azione: tipo, cantiere } : { pin, azione: 'elenco' }),
      })
      const esito = await risposta.json()
      if (!risposta.ok) {
        if (risposta.status !== 409) azzera()
        setMessaggio(esito.error || 'Timbratura non disponibile.')
        return
      }
      if (!verificato && Array.isArray(esito.cantieri)) {
        const elenco: Cantiere[] = esito.cantieri
        if (!elenco.length) {
          azzera()
          setMessaggio('Nessun cantiere disponibile.')
          return
        }
        setCantieri(elenco)
        const trovati = elenco.filter(c => c.nome.trim().toLowerCase() === suggerito || c.id === suggerito)
        setCantiere(trovati.length === 1 ? trovati[0].id : '')
      } else if (verificato && esito.ok === true) {
        azzera()
        setMessaggio(tipo === 'entrata' ? 'Entrata registrata.' : 'Uscita registrata.')
      } else {
        throw new Error()
      }
    } catch {
      azzera()
      setMessaggio(verificato ? 'Conferma non ricevuta. Verifica la timbratura con il titolare.' : 'Verifica del PIN non riuscita. Riprova.')
    } finally {
      setInvio(false)
    }
  }

  return (
    <main className="ao-portale">
      <section className="ao-portale-scheda" aria-labelledby="titolo-timbratura">
        <header className="ao-portale-testata">
          <BrandLogo />
          <h1 id="titolo-timbratura"><IconaApp nome="Clock3" /> Timbratura operai</h1>
          <p>{verificato ? 'Scegli il cantiere e conferma l’entrata o l’uscita.' : 'Inserisci il tuo PIN per scegliere il cantiere.'}</p>
        </header>
        <form className="ao-portale-campi" onSubmit={e => { e.preventDefault(); void timbra() }}>
          {!verificato ? (
            <label>
              PIN operaio
              <input type="password" autoComplete="off" maxLength={100} placeholder="PIN operaio"
                value={pin} disabled={invio} onChange={e => { setPin(e.target.value); setMessaggio('') }} />
            </label>
          ) : (
            <>
              <label>
                Cantiere
                <select value={cantiere} disabled={invio} onChange={e => { setCantiere(e.target.value); setMessaggio('') }}>
                  <option value="">Seleziona cantiere</option>
                  {cantieri.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
              <label>
                Tipo di timbratura
                <select value={tipo} disabled={invio} onChange={e => {
                  setTipo(e.target.value === 'uscita' ? 'uscita' : 'entrata')
                  setMessaggio('')
                }}>
                  <option value="entrata">Entrata</option>
                  <option value="uscita">Uscita</option>
                </select>
              </label>
            </>
          )}
          {messaggio && <div role="status">{messaggio}</div>}
          <button type="submit" className="ao-portale-primario" disabled={invio || !pin.trim() || (verificato && !cantiere)}>
            {invio ? 'Attendi…' : verificato ? 'TIMBRA' : 'Continua'}
          </button>
          {verificato && <button type="button" className="ao-portale-secondario" disabled={invio} onClick={azzera}>
            Annulla
          </button>}
        </form>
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
