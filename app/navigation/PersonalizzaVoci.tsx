'use client'

import { useRef } from 'react'
import { ArrowDown, ArrowUp, RotateCcw, Settings2, X } from 'lucide-react'
import { ordina, sposta, useDisposizione, type Voce } from './disposizione'
import css from './PersonalizzaVoci.module.css'

export default function PersonalizzaVoci({ area, voci }: { area: 'menu' | 'registro'; voci: Voce[] }) {
  const { prefs, save, reset, ready, message } = useDisposizione(area)
  const dialogo = useRef<HTMLDialogElement>(null)
  const pulsante = useRef<HTMLButtonElement>(null)
  const menu = area === 'menu'
  const nome = menu ? 'Menu' : 'Registro'
  const titolo = 'Personalizza ' + nome
  const nascosta = (v: Voce) => prefs.nascoste.includes(v.id)

  function mostra(voce: Voce, attiva: boolean) {
    const nascoste = new Set(prefs.nascoste)
    if (attiva) {
      nascoste.delete(voce.id)
      // Se il gruppo è vuoto, riattivalo con tutte le sue voci.
      // Altrimenti conserva la selezione precedente.
      if (voce.figli?.every(nascosta)) voce.figli.forEach(v => nascoste.delete(v.id))
    } else nascoste.add(voce.id)
    save({ ...prefs, nascoste: [...nascoste] })
  }

  function elenco(fratelli: Voce[], gruppo: string) {
    const ordinate = ordina(fratelli, prefs)
    return <ol aria-label={gruppo} className={css.elenco}>
      {ordinate.map((voce, i) => {
        const figli = voce.figli ?? []
        const vuoto = figli.length > 0 && figli.every(nascosta)
        const attiva = !nascosta(voce) && !vuoto
        return <li key={voce.id}>
          <div className={css.riga}>
            <label>
              <input type="checkbox" checked={attiva} onChange={e => mostra(voce, e.target.checked)} />
              <span>{voce.nome}</span>
            </label>
            {([-1, 1] as const).map(delta => {
              const Freccia = delta === -1 ? ArrowUp : ArrowDown
              const azione = (delta === -1 ? 'Sposta su ' : 'Sposta giù ') + voce.nome
              return <button key={delta} type="button" aria-label={azione} title={azione}
                disabled={i + delta < 0 || i + delta >= ordinate.length}
                onClick={e => {
                  const comando = e.currentTarget
                  save(sposta(fratelli, prefs, voce.id, delta))
                  // Dopo lo spostamento la freccia al bordo diventa disabilitata.
                  requestAnimationFrame(() => {
                    if (!dialogo.current?.open) return
                    const destinazione = comando.disabled ? comando.parentElement?.querySelector('input') : comando
                    destinazione?.focus()
                    destinazione?.scrollIntoView({ block: 'nearest' })
                  })
                }}><Freccia size={17} aria-hidden="true" /></button>
            })}
          </div>
          {!!figli.length && !nascosta(voce) && <>
            {vuoto && <p>Gruppo nascosto. Seleziona le voci da mostrare oppure spunta il gruppo per riattivarle tutte.</p>}
            {elenco(figli, voce.nome)}
          </>}
        </li>
      })}
    </ol>
  }

  return <>
    <button ref={pulsante} type="button" data-nav-item={menu ? 'personalizza' : undefined}
      data-guida={menu ? undefined : 'personalizza-registro'}
      className={menu ? undefined : css.apri} title={titolo} aria-label={titolo} aria-haspopup="dialog"
      disabled={!ready} onClick={() => dialogo.current?.showModal()}>
      <Settings2 className={menu ? 'ao-nav-icon' : undefined} size={menu ? 19 : 16} aria-hidden="true" />
      <span className={menu ? 'ao-nav-text' : undefined}>{titolo}</span>
    </button>
    <dialog ref={dialogo} className={css.dialogo} aria-label={titolo} onClose={() => pulsante.current?.focus()}>
      <header>
        <h2>{titolo}</h2>
        <button type="button" aria-label={'Chiudi personalizzazione ' + nome} onClick={() => dialogo.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className={css.corpo}>
        <p>Spunta le voci da mostrare e usa le frecce per riordinarle. Le scelte si salvano automaticamente in questo browser.</p>
        {elenco(voci, nome)}
      </div>
      <footer>
        {message && <p role="status">{message}</p>}
        <button type="button" onClick={() => reset()}>
          <RotateCcw size={16} aria-hidden="true" /> Ripristina disposizione originale
        </button>
      </footer>
    </dialog>
  </>
}
