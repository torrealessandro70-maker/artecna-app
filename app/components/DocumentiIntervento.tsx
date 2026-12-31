'use client'

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { IconaApp } from '../design/IconaApp'
import { prezzoMateriale, validaRigaDocumento, type RigaDocumento } from '../engines/interventi/chiamate'
import css from './InterventiChiamata.module.css'
import stile from './DocumentiIntervento.module.css'

type Props = {
  righe: readonly RigaDocumento[]
  onRighe: (r: RigaDocumento[]) => void
  onBozza: (attiva: boolean) => void
  disabled: boolean
}
type Documento = Pick<RigaDocumento, 'tipo' | 'riferimento' | 'impronta'> & {
  file?: File; avviso?: string; testo?: string; modifica?: string; proposte: Proposta[]
}
type Proposta = Pick<RigaDocumento, 'id' | 'riga' | 'descrizione' | 'unita'> & {
  scelta: boolean; costo: string; quantita: string; ricarico: string
}
const maxRighe = 100
// Il lettore riserva gli indici superiori a 900000 alle righe inserite a mano.
const baseManuali = 900000
const titolo = (n: number) => n > baseManuali ? 'Riga manuale ' + (n - baseManuali) : 'Riga ' + n
const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const testo = (n: number) => Number.isFinite(n) ? String(n).replace('.', ',') : ''
const decimale = (v: string, q = false) => (q ? /^\d+([.,]\d{1,6})?$/ : /^\d+([.,]\d{1,2})?$/).test(v.trim())
  ? Number(v.trim().replace(',', '.')) : NaN
const chiave = (r: RigaDocumento) => r.impronta.toLowerCase() + '-' + r.riga
const totale = (righe: readonly RigaDocumento[], prezzo = false) =>
  euro(righe.reduce((s, r) => s + Math.round(100 * (prezzo ? prezzoMateriale(r) : r.costo)), 0) / 100)

function proposta(r: Pick<RigaDocumento, 'riga' | 'descrizione' | 'unita' | 'quantita' | 'costo'>, modifica?: RigaDocumento): Proposta {
  return {
    id: modifica?.id ?? crypto.randomUUID(), scelta: !!modifica, riga: r.riga, descrizione: r.descrizione,
    unita: r.unita, quantita: testo(r.quantita), costo: testo(r.costo), ricarico: testo(modifica?.ricarico ?? 0),
  }
}

function daConfermare(d: Documento, p: Proposta): RigaDocumento {
  return {
    id: p.id, tipo: d.tipo, riferimento: d.riferimento.trim(), impronta: d.impronta, riga: p.riga,
    descrizione: p.descrizione.trim(), unita: p.unita.trim(), quantita: decimale(p.quantita, true),
    costo: decimale(p.costo), ricarico: decimale(p.ricarico),
  }
}

function controlla(r: RigaDocumento) {
  if (!r.descrizione || r.descrizione.length > 350) return 'Indica la descrizione in massimo 350 caratteri.'
  if (!(r.quantita > 0 && r.quantita <= 1000000)) return 'Indica una quantità positiva fino a 1.000.000, con massimo 6 decimali.'
  if (!r.unita || r.unita.length > 16) return 'Indica l’unità di misura in massimo 16 caratteri.'
  if (!(r.costo >= 0 && r.costo <= 999999999.99)) return 'Controlla il costo totale. Usa un importo positivo o zero, con massimo due decimali.'
  if (!(r.ricarico >= 0 && r.ricarico <= 1000)) return 'Indica un ricarico da 0 a 1.000%, con massimo due decimali.'
  return ''
}

function Foto({ file }: { file: File }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (img.current) img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <details>
    <summary>Controlla la foto originale</summary>
    {/* eslint-disable-next-line @next/next/no-img-element -- Blob locale temporaneo, mai passato a un server di immagini. */}
    <img ref={img} className={stile.foto} alt="Foto del documento da confrontare con le righe lette" />
  </details>
}

function Anteprima({ documento, righe, disabled, conferma, scarta }: Pick<Props, 'righe' | 'disabled'> & {
  documento: Documento; conferma: (lista: RigaDocumento[]) => void; scarta: () => void
}) {
  const [d, setD] = useState(documento)
  const [ricarico, setRicarico] = useState('0')
  const nuova = useRef<string>('')
  const riferimento = d.riferimento.trim()
  const esistenti = righe.filter(r => r.id !== d.modifica)
  const stesse = esistenti.filter(r => r.impronta === d.impronta)
  const presenti = new Set(esistenti.map(chiave))
  const voci = d.proposte.map(p => {
    const r = daConfermare(d, p)
    return { p, r, errore: controlla(r), doppia: presenti.has(chiave(r)) }
  })
  const scelte = voci.filter(v => v.p.scelta)
  const aggiunte = scelte.map(v => v.r)
  const lista = d.modifica ? righe.map(r => r.id === d.modifica ? aggiunte[0] : r) : [...righe, ...aggiunte]
  const doppie = new Set(lista.map(chiave)).size !== lista.length ||
    new Set(lista.map(r => r.id.toLowerCase())).size !== lista.length
  const valide = scelte.length > 0 && !doppie && lista.length <= maxRighe &&
    scelte.every(v => !v.errore && !v.doppia) && lista.every(validaRigaDocumento) &&
    (!d.modifica || righe.some(r => r.id === d.modifica))
  const prossimo = Math.max(baseManuali, ...stesse.map(r => r.riga), ...d.proposte.map(p => p.riga)) + 1
  const cambia = (p: Proposta, v: Partial<Proposta>) =>
    setD({ ...d, proposte: d.proposte.map(x => x.id === p.id ? { ...p, ...v } : x) })
  function aggiungi() {
    const p = proposta({ riga: prossimo, descrizione: '', quantita: 1, unita: 'pz', costo: NaN })
    nuova.current = p.id
    setD({ ...d, proposte: [...d.proposte, { ...p, scelta: true }] })
  }
  return <div className={stile.anteprima}>
    <div className={css.testata}>
      <h4>{d.modifica ? 'Modifica riga' : 'Anteprima del documento'}</h4>
      <button type="button" onClick={scarta}>Esci senza confermare</button>
    </div>
    {d.file && <p className={css.nota}>{d.file.name}</p>}
    {d.avviso && <p role="status" className={css.avviso}>{d.avviso}</p>}
    {d.file && /^image\/(jpeg|png|webp)$/i.test(d.file.type) && <Foto file={d.file} />}
    {d.testo && <details><summary>Testo letto dal documento</summary><pre className={stile.testo}>{d.testo}</pre></details>}
    <fieldset className={stile.campi} disabled={disabled} aria-label="Riferimento e righe del documento">
      <div className={css.campi}>
        <label>Tipo documento<select value={d.tipo} onChange={e => setD({ ...d, tipo: e.target.value as Documento['tipo'] })}>
          <option value="scontrino">Scontrino</option><option value="fattura">Fattura</option>
        </select></label>
        <label>Riferimento (data, fornitore e numero)
          <input value={d.riferimento} maxLength={180} placeholder="Data · Fornitore · N. documento"
            aria-invalid={!riferimento || riferimento.length > 180} onChange={e => setD({ ...d, riferimento: e.target.value })} /></label>
      </div>
      {(!riferimento || riferimento.length > 180) && <p className={css.avviso}>Inserisci un riferimento di massimo 180 caratteri.</p>}
      {!d.modifica && <>
        {!!stesse.length && <p className={css.avviso}>Voci di questo file già presenti nell’intervento ({stesse.length}). Aggiungi solo le righe mancanti.</p>}
        <p>{voci.length ? 'Spunta solo le righe usate per questo lavoro. Controlla quantità e importi.' :
          'Nessuna riga riconosciuta. Puoi riportare le voci dal documento con «Aggiungi riga».'}</p>
      </>}
      <p className={css.nota}>Inserisci il costo totale di ciascuna riga, già moltiplicato per la quantità. Il ricarico si applica al prezzo per il cliente.</p>
      {voci.map(({ p, r, errore, doppia }) =>
        <div className={stile.voce} data-scelta={p.scelta} key={p.id}>
          {d.modifica ? <strong>{titolo(p.riga)}</strong> :
            <label className={stile.scelta}>
              <input type="checkbox" checked={p.scelta} disabled={doppia} aria-label={'Seleziona ' + titolo(p.riga)}
                onChange={e => cambia(p, { scelta: e.target.checked })} />
              <span><strong>{titolo(p.riga)}</strong> · {p.descrizione || 'Da completare'}
                {doppia && <b> · Già inserita</b>}</span>
              <strong>{r.costo >= 0 && Number.isFinite(r.costo) ? euro(r.costo) : '—'}</strong>
            </label>}
          {p.scelta && <div className={stile.campi} role="group" aria-label={titolo(p.riga)}>
            <label>Descrizione<input value={p.descrizione} maxLength={350}
              ref={el => { if (el && nuova.current === p.id) { nuova.current = ''; el.focus() } }}
              onChange={e => cambia(p, { descrizione: e.target.value })} /></label>
            <div className={css.importi}>
              <label>Quantità<input inputMode="decimal" value={p.quantita} maxLength={16} onChange={e => cambia(p, { quantita: e.target.value })} /></label>
              <label>U.M.<input value={p.unita} maxLength={16} placeholder="pz, m, kg" onChange={e => cambia(p, { unita: e.target.value })} /></label>
              <label>Costo totale riga (€)<input inputMode="decimal" value={p.costo} maxLength={14} onChange={e => cambia(p, { costo: e.target.value })} /></label>
              <label>Ricarico (%)<input inputMode="decimal" value={p.ricarico} maxLength={8} onChange={e => cambia(p, { ricarico: e.target.value })} /></label>
            </div>
            {errore ? <p role="alert">{errore}</p> : <p>Prezzo al cliente <strong>{euro(prezzoMateriale(r))}</strong></p>}
          </div>}
        </div>)}
      {!d.modifica && <div className={css.azioni}>
        <button type="button" disabled={prossimo > 1000000 || scelte.length + righe.length >= maxRighe} onClick={aggiungi}>
          <IconaApp nome="Plus" /> Aggiungi riga</button>
        {scelte.length > 1 && <>
          <label>Ricarico comune (%)<input inputMode="decimal" value={ricarico} maxLength={8} onChange={e => setRicarico(e.target.value)} /></label>
          <button type="button" disabled={!(decimale(ricarico) >= 0 && decimale(ricarico) <= 1000)}
            onClick={() => setD({ ...d, proposte: d.proposte.map(p => p.scelta ? { ...p, ricarico } : p) })}>Applica alle selezionate</button>
        </>}
      </div>}
      {lista.length > maxRighe && <p role="alert">Puoi inserire fino a 100 righe per intervento. Deseleziona {lista.length - maxRighe === 1 ? 'una voce' : (lista.length - maxRighe) + ' voci'}.</p>}
      {doppie && <p role="alert">La stessa riga compare due volte. Togli la selezione dalla ripetizione.</p>}
      <p role="status" className={css.nota}>{scelte.length === 1 ? '1 riga selezionata' : scelte.length + ' righe selezionate'}
        {valide && <> · Costo {totale(aggiunte)} · Al cliente {totale(aggiunte, true)}</>}</p>
      <div className={css.azioni}>
        <button type="button" data-visual-action="primary" disabled={!valide} onClick={() => valide && conferma(lista)}>
          <IconaApp nome="Check" /> {d.modifica ? 'Conferma modifica' : 'Conferma righe selezionate'}</button>
        <button type="button" onClick={scarta}>{d.modifica ? 'Annulla modifica' : 'Scarta anteprima'}</button>
      </div>
    </fieldset>
    <p className={css.nota}>Le righe confermate restano in bozza fino a «Salva intervento».</p>
  </div>
}

export default function DocumentiIntervento({ righe, onRighe, onBozza, disabled }: Props) {
  const archivio = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const richiesta = useRef<AbortController | null>(null)
  const [lettura, setLettura] = useState(false)
  const [documento, setDocumento] = useState<Documento>()
  const [rimozione, setRimozione] = useState<RigaDocumento>()
  const [errore, setErrore] = useState('')
  const [esito, setEsito] = useState('')
  useEffect(() => () => richiesta.current?.abort(), [])

  function chiudi() {
    richiesta.current?.abort()
    richiesta.current = null
    setLettura(false)
    setDocumento(undefined)
    setRimozione(undefined)
    onBozza(false)
  }

  async function importa(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || richiesta.current || documento || disabled || righe.length >= maxRighe) return
    setEsito('')
    setErrore('')
    if (!file.size || file.size > 12 * 1024 * 1024) {
      setErrore('Scegli un documento non vuoto di massimo 12 MB.')
      return
    }
    const controller = new AbortController()
    richiesta.current = controller
    onBozza(true)
    setLettura(true)
    try {
      const { leggiDocumento } = await import('../engines/interventi/leggiDocumento')
      if (controller.signal.aborted) return
      const letto = await leggiDocumento(file, controller.signal)
      if (controller.signal.aborted) return
      if (!/^[0-9a-f]{64}$/.test(letto.impronta)) throw Error('Documento non verificabile. Scegli nuovamente il file.')
      setDocumento({ file, tipo: letto.tipo, riferimento: letto.riferimento, impronta: letto.impronta,
        testo: letto.testo, avviso: letto.avviso, proposte: letto.righe.map(r => proposta(r)) })
    } catch (e) {
      if (!controller.signal.aborted) {
        setErrore(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Lettore non disponibile. Riprova o riapri la scheda.')
        onBozza(false)
      }
    } finally {
      if (richiesta.current === controller) {
        richiesta.current = null
        setLettura(false)
      }
    }
  }

  function conferma(lista: RigaDocumento[]) {
    if (disabled) return
    onRighe(lista)
    setEsito((rimozione ? 'Riga rimossa.' : documento?.modifica ? 'Riga modificata.' : 'Righe aggiunte.') +
      ' Modifica in bozza. Premi «Salva intervento» per registrarla.')
    chiudi()
  }

  function correggi(r: RigaDocumento, elimina: boolean) {
    setEsito('')
    setErrore('')
    onBozza(true)
    if (elimina) setRimozione(r)
    else setDocumento({ tipo: r.tipo, riferimento: r.riferimento, impronta: r.impronta, modifica: r.id, proposte: [proposta(r, r)] })
  }

  return <section className={css.pannello} aria-label="Materiali da scontrini e fatture">
    <h3><IconaApp nome="ReceiptText" /> Importa scontrino o fattura</h3>
    <p className={css.nota}>Il file resta sul dispositivo. Si salvano solo i dati delle righe confermate.
      Per evitare doppi costi, importa solo documenti che non sono già nel Registro fatture.</p>
    {lettura ? <div className={css.testata}>
      <p role="status">Lettura in corso… Le foto e i PDF scansionati possono richiedere più tempo.</p>
      <button type="button" onClick={chiudi}>Annulla lettura</button>
    </div> : documento ? <Anteprima documento={documento} righe={righe} disabled={disabled} conferma={conferma} scarta={chiudi} />
      : rimozione ? <div className={stile.campi}>
        <p>Rimuovere «{rimozione.descrizione}» di {euro(rimozione.costo)} da questo intervento?</p>
        <div className={css.azioni}>
          <button type="button" onClick={chiudi}>Mantieni riga</button>
          <button type="button" data-visual-action="destructive" disabled={disabled}
            onClick={() => conferma(righe.filter(r => r.id !== rimozione.id))}>Conferma rimozione</button>
        </div>
      </div> : <>
        {righe.length < maxRighe ? <>
          <div className={css.azioni}>
            <input hidden ref={archivio} type="file" aria-label="Documento da leggere" disabled={disabled}
              accept=".jpg,.jpeg,.png,.webp,.pdf,.xml,image/jpeg,image/png,image/webp,application/pdf,application/xml,text/xml" onChange={importa} />
            <input hidden ref={camera} type="file" aria-label="Foto del documento" disabled={disabled} capture="environment" accept="image/*" onChange={importa} />
            <button type="button" disabled={disabled} onClick={() => archivio.current?.click()}><IconaApp nome="FolderOpen" /> Scegli file</button>
            <button type="button" disabled={disabled} onClick={() => camera.current?.click()}><IconaApp nome="Camera" /> Scatta foto</button>
          </div>
          <p className={css.nota}>Foto JPG, PNG o WebP, PDF e fatture XML · Fino a 12 MB per documento</p>
        </> : <p className={css.avviso}>Hai raggiunto le 100 righe per intervento. Rimuovi una riga per aggiungerne un’altra.</p>}
        {errore && <p role="alert">{errore}</p>}
        {esito && <p role="status" className={css.conferma}>{esito}</p>}
        {righe.length > 0 && <>
          <p><strong>Righe da documenti ({righe.length})</strong> · Costo {totale(righe)} · Al cliente {totale(righe, true)}</p>
          <ul className={css.elenco}>{righe.map(r => <li className={stile.confermata} key={r.id}>
            <div>
              <strong>{r.descrizione}</strong> · {testo(r.quantita)} {r.unita}
              <div className={css.nota}>{r.tipo === 'fattura' ? 'Fattura' : 'Scontrino'} · {r.riferimento} · {titolo(r.riga)}</div>
              <p>Costo {euro(r.costo)} · Ricarico {testo(r.ricarico)}% · Al cliente <b>{euro(prezzoMateriale(r))}</b></p>
            </div>
            <div className={css.azioni}>
              <button type="button" disabled={disabled} aria-label={'Modifica riga ' + r.descrizione} onClick={() => correggi(r, false)}>Modifica</button>
              <button type="button" disabled={disabled} aria-label={'Rimuovi riga ' + r.descrizione} onClick={() => correggi(r, true)}>Rimuovi</button>
            </div>
          </li>)}</ul>
        </>}
      </>}
  </section>
}
