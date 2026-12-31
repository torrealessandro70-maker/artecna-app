'use client'

import { useMemo, useState, type FormEvent } from 'react'
import Image from 'next/image'
import { Check, PenTool, RotateCcw, Save, Upload } from 'lucide-react'
import type { Modello } from './tipi'
import { creaLogo, leggiLogo, palette } from './logo'
import css from './Editor.module.css'

type Props = {
  iniziale: Modello
  originale: boolean
  locale?: boolean
  salvato: boolean
  onSalva: (modello: Modello | null) => Promise<void>
  onChiudi: () => void
}

const testoErrore = (e: unknown) => e instanceof Error ? e.message : 'Operazione non riuscita. Riprova.'

export default function Editor({ iniziale, originale, locale, salvato, onSalva, onChiudi }: Props) {
  const [m, imposta] = useState(iniziale)
  const [caricato, immagine] = useState(iniziale.origine === 'carica' ? iniziale.png : '')
  const [stato, attesa] = useState('')
  const [errore, segnala] = useState('')
  const crea = m.origine === 'crea'
  const nome = m.nome.trim()
  const colori = palette[m.colori]
  const ripristino = locale ? 'Usa il profilo aziendale' : originale ? 'Ripristina modello ARTECNA' : 'Ripristina modello neutro'

  const logo = useMemo(() => {
    if (!m.usaLogo) return { png: '', errore: '' }
    if (m.origine === 'carica') return { png: caricato, errore: '' }
    if (typeof document === 'undefined') return { png: '', errore: '' }
    const stessoLogo = iniziale.origine === 'crea' && m.nome.trim() === iniziale.nome &&
      m.sottotitolo.trim() === iniziale.sottotitolo && m.simbolo === iniziale.simbolo &&
      m.carattere === iniziale.carattere && m.colori === iniziale.colori
    if (stessoLogo && iniziale.png) return { png: iniziale.png, errore: '' }
    try { return { png: creaLogo(m), errore: '' } }
    catch (e) { return { png: '', errore: testoErrore(e) } }
  }, [m, caricato, iniziale])

  function cambia(campi: Partial<Modello>) {
    imposta(prima => ({ ...prima, ...campi }))
    segnala('')
  }

  async function carica(file: File) {
    attesa('Preparazione del logo…')
    segnala('')
    try {
      immagine(await leggiLogo(file))
      cambia({ usaLogo: true })
    } catch (e) {
      segnala(testoErrore(e))
    } finally { attesa('') }
  }

  async function salva(modello: Modello | null) {
    if (stato) return
    attesa('Salvataggio in corso…')
    segnala('')
    try { await onSalva(modello) }
    catch (e) { segnala(testoErrore(e)) }
    finally { attesa('') }
  }

  function conferma(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!nome) return segnala('Inserisci la ragione sociale dell’impresa.')
    // Il profilo dell’archivio può contenere recapiti più lunghi di quelli del modello.
    for (const campo of e.currentTarget.querySelectorAll<HTMLInputElement>('input[maxlength]')) {
      if (campo.value.length <= campo.maxLength) continue
      campo.focus()
      return segnala('Riduci il campo «' + campo.labels?.[0]?.textContent + '» a ' + campo.maxLength + ' caratteri per il modello.')
    }
    if (m.usaLogo && !logo.png) return segnala(logo.errore || 'Scegli un’immagine oppure togli la spunta a «Usa il logo nell’intestazione».')
    void salva({
      ...m, nome, sottotitolo: m.sottotitolo.trim(), indirizzo: m.indirizzo.trim(),
      piva: m.piva.trim(), telefono: m.telefono.trim(), email: m.email.trim(),
      png: crea ? logo.png : caricato,
    })
  }

  function ripristina() {
    const domanda = locale ? 'Rimuovere il modello e tornare all’intestazione del profilo aziendale?' : originale
      ? 'Rimuovere la personalizzazione e tornare al modello ARTECNA originale?'
      : 'Rimuovere la personalizzazione e tornare al modello neutro?'
    if (window.confirm(domanda)) void salva(null)
  }

  return <form className={css.editor} onSubmit={conferma} autoComplete="off" aria-busy={!!stato}>
    <h2>Modello aziendale</h2>
    <fieldset disabled={!!stato} className={css.corpo}>
      {locale && <small>Il modello resta in questo archivio e nelle sue copie di backup. L’anteprima è un esempio. I preventivi si creano nel gestionale online.</small>}
      <div className={css.modalita} role="group" aria-label="Origine del logo">
        <button type="button" aria-pressed={crea} onClick={() => cambia({ origine: 'crea', usaLogo: true })}>
          <PenTool size={17} aria-hidden /> Crea il tuo logo
        </button>
        <button type="button" aria-pressed={!crea} onClick={() => cambia({ origine: 'carica', usaLogo: true })}>
          <Upload size={17} aria-hidden /> Carica logo
        </button>
      </div>
      <div className={css.campi}>
        <label>Ragione sociale
          <input required maxLength={100} value={m.nome} onChange={e => cambia({ nome: e.target.value })} placeholder="Nome dell’impresa" />
        </label>
        <label>Sottotitolo
          <input maxLength={80} value={m.sottotitolo} onChange={e => cambia({ sottotitolo: e.target.value })} placeholder="Es. Costruzioni e restauri" />
        </label>
      </div>
      {crea ? <div className={css.campi}>
        <div className={css.sceltalogo}>
          <label>Simbolo
            <select value={m.simbolo} onChange={e => cambia({ simbolo: e.target.value as Modello['simbolo'], usaLogo: true })}>
              <option value="iniziali">Iniziali</option><option value="casa">Casa</option>
              <option value="edificio">Edificio</option><option value="testo">Solo testo</option>
            </select>
          </label>
          <label>Carattere
            <select value={m.carattere} onChange={e => cambia({ carattere: e.target.value as Modello['carattere'], usaLogo: true })}>
              <option value="moderno">Moderno</option><option value="classico">Classico</option><option value="tecnico">Tecnico</option>
            </select>
          </label>
        </div>
        <div className={css.gruppo}>Colori del logo
          <div className={css.colori} role="group" aria-label="Colori del logo">
            {palette.map((p, i) => <button key={p.nome} type="button" aria-label={p.nome} title={p.nome}
              aria-pressed={m.colori === i} onClick={() => cambia({ colori: i, usaLogo: true })}>
              <span style={{ background: 'linear-gradient(125deg,' + p.base + ' 56%,' + p.accento + ' 56%)' }}>
                {m.colori === i && <Check size={16} strokeWidth={3} aria-hidden />}
              </span>
            </button>)}
          </div>
        </div>
      </div> : <label>Logo dell’impresa · PNG, JPG o WebP fino a 5 MB
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void carica(file)
        }} />
      </label>}
      <div className={css.campi}>
        <label>Indirizzo<input maxLength={150} value={m.indirizzo} onChange={e => cambia({ indirizzo: e.target.value })} /></label>
        <label>Partita IVA<input maxLength={24} value={m.piva} onChange={e => cambia({ piva: e.target.value })} /></label>
        <label>Telefono<input type="tel" maxLength={35} value={m.telefono} onChange={e => cambia({ telefono: e.target.value })} /></label>
        <label>Email<input type="email" maxLength={120} value={m.email} onChange={e => cambia({ email: e.target.value })} /></label>
      </div>
      <section>
        <div className={css.riga}>
          <strong>Anteprima del preventivo</strong>
          <label className={css.spunta}><input type="checkbox" checked={m.usaLogo} onChange={e => cambia({ usaLogo: e.target.checked })} />
            Usa il logo nell’intestazione
          </label>
        </div>
        <div className={css.foglio} aria-live="polite">
          <div className={css.testata}>
            {logo.png ? <Image unoptimized src={logo.png} width={800} height={200} alt={'Logo ' + nome} /> :
              <strong>{nome || 'Nome dell’impresa'}</strong>}
            <div className={css.dati}>
              {logo.png && <b>{nome}</b>}
              {(!crea || !logo.png) && m.sottotitolo.trim() && <div>{m.sottotitolo}</div>}
              {m.indirizzo.trim() && <div>{m.indirizzo}</div>}
              {m.piva.trim() && <div>P. IVA {m.piva}</div>}
              <div>{[m.telefono.trim(), m.email.trim()].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div className={css.linea} style={{ background: crea && logo.png
            ? 'linear-gradient(to right,' + colori.accento + ' 19%,' + colori.base + ' 19%)' : '#3a5065' }} />
          <div className={css.riga}><b>Preventivo n. 01</b><span>Esempio</span></div>
        </div>
      </section>
      {stato && <div role="status">{stato}</div>}
      {(errore || logo.errore) && <div role="alert">{errore || logo.errore}</div>}
      <div className={css.azioni}>
        {salvato && <button className={css.ripristina} type="button" onClick={ripristina}><RotateCcw size={16} aria-hidden />{ripristino}</button>}
        <button type="button" onClick={onChiudi}>Annulla</button>
        <button className={css.salva} type="submit"><Save size={17} aria-hidden /> Salva come modello aziendale</button>
      </div>
    </fieldset>
  </form>
}
