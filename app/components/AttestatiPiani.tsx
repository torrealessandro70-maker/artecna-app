'use client'

import { useEffect, useRef, useState } from 'react'
import type { Conferme, RegistroPiano } from '../engines/piani-sicurezza/controlli'
import FileDropZone from './FileDropZone'
import { leggiFilePiano } from '../engines/piani-sicurezza/leggi-file'
import { controllaAttestato, leggiAttestato, type SchedaAttestato } from '../engines/piani-sicurezza/attestati'
import type { Bozza, Campi, TipoPiano } from '../engines/piani-sicurezza/piano'
import css from './PianiSicurezza.module.css'

type Props = {
  riepilogo: (v: RegistroPiano) => void, proteggi: (v: boolean) => void, verifica: (v: Conferme) => void,
  tipo: TipoPiano, id: string, utenteId: string, dati: Bozza, occupato: boolean,
  aggiorna: (campi: Campi) => void,
  esegui: (azione: () => Promise<void>, messaggio: string) => Promise<void>
}

const etichette = {
  nominativo: 'Nominativo', mansione: 'Mansione', titolo: 'Titolo del corso',
  ente: 'Ente formatore', ore: 'Durata in ore', data: 'Data', scadenza: 'Scadenza o prossima visita',
  riferimento: 'Riferimento del documento',
}
type Campo = keyof typeof etichette
const chiavi = Object.keys(etichette) as Campo[]
type Voce = { scheda: SchedaAttestato, confermata: boolean }
function pulita(s: SchedaAttestato) {
  const { tipo, nominativo, mansione, data, scadenza, riferimento } = s
  const corso = tipo === 'corso'
  return { tipo, nominativo, mansione, data, scadenza, riferimento, titolo: corso ? s.titolo : '', ente: corso ? s.ente : '', ore: corso ? s.ore : '' }
}
function chiave(s: SchedaAttestato) {
  return JSON.stringify(pulita(s)).trim().toLowerCase()
}
const gg = (data: string) => data.split('-').reverse().join('/')

export default function AttestatiPiani({ tipo, riepilogo, proteggi, verifica, id, utenteId, dati, occupato, aggiorna, esegui }: Props) {
  const [voci, imposta] = useState<Voce[]>([])
  const guida = tipo === 'pos' ? 'po-' : 'pi-'
  const [avviso, mostra] = useState('')
  const [pendente, pendenti] = useState(false)
  const apri = useRef<HTMLInputElement>(null)
  const presenze = dati.campi.presenze || ''
  useEffect(() => { proteggi(pendente) }, [pendente, proteggi])
  useEffect(() => {
    const esiti = voci.map(v => controllaAttestato(v.scheda, presenze))
    const aperti = voci.filter((v, i) => !v.confermata || esiti[i].some(a =>
      /scaduto|incoerenti|futura|ambiguo|non compare|validità delle date|durata del corso/i.test(a))).length
    riepilogo({ totale: voci.length, aperti, avvisi: esiti.filter(v => v.length > 0).length })
    verifica({})
  }, [voci, presenze, riepilogo, verifica])
  useEffect(() => {
    if (!pendente) return
    const avvisa = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', avvisa)
    return () => window.removeEventListener('beforeunload', avvisa)
  }, [pendente])

  function cambia(n: number, voce?: Voce) {
    imposta(voce ? voci.map((v, i) => n === i ? voce : v) : voci.filter((_, i) => i !== n))
    pendenti(!!voce || voci.length > 1)
    mostra('')
  }
  async function importa(files: File[]) {
    if (files.length > 30) { mostra('Importa fino a 30 documenti per volta.'); return }
    const nuove = [...voci], messaggi: string[] = []
    for (const [i, file] of files.entries()) {
      const nome = 'Documento ' + (i + 1)
      mostra(nome + ' di ' + files.length + '…')
      try {
        const { testo, avvisi } = await leggiFilePiano(file, m => mostra(nome + ' · ' + m))
        const s = pulita(leggiAttestato(testo))
        if (s.tipo === 'altro' && !chiavi.some(k => !!s[k])) { messaggi.push(nome + ' non riconosciuto.'); continue }
        if (nuove.some(v => chiave(v.scheda) === chiave(s))) {
          messaggi.push(nome + ' uguale a una scheda presente. Controlla se è un duplicato.')
          continue
        }
        nuove.push({ scheda: s, confermata: false })
        for (const a of avvisi) messaggi.push(nome + ' · ' + a)
      } catch {
        messaggi.push(nome + ' non acquisito. Usa una singola attestazione leggibile, senza dati clinici e riferita a una sola persona.')
      }
    }
    if (nuove.length > voci.length) { imposta(nuove); pendenti(true) }
    mostra([nuove.length - voci.length + ' schede nuove da verificare.', ...messaggi].join('\n'))
  }
  function salva() {
    const schede = voci.filter(v => v.confermata).map(v => pulita(v.scheda))
    if (!schede.length || !window.confirm('Scaricare le sole schede confermate in un file JSON non cifrato? Contiene dati personali e scadenze. Conservalo in una cartella riservata.')) return
    const a = document.createElement('a')
    a.download = 'Registro-riservato-' + id.slice(-8) + '.json'
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ registro: 1, id, utenteId, schede })], { type: 'application/json' }))
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    pendenti(schede.length < voci.length)
    mostra('Scaricate ' + schede.length + ' schede confermate. Le schede da verificare restano solo in questa schermata.')
  }
  async function riprendi(f: File) {
    try {
      if (f.size > 2000000) throw Error()
      const r = JSON.parse(await f.text())
      if (r?.registro !== 1 || r.id !== id || r.utenteId !== utenteId || !Array.isArray(r.schede)) throw Error()
      const tutte = [...voci]
      for (const s of r.schede) {
        if (!s || !['visita', 'corso', 'altro'].includes(s.tipo) || chiavi.some(k => typeof s[k] !== 'string' || s[k].length > 260)) throw Error()
        if (!tutte.some(v => chiave(v.scheda) === chiave(s))) tutte.push({ scheda: pulita(s), confermata: false })
      }
      imposta(tutte)
      mostra('Registro riaperto. Verifica le schede importate prima di confermarle.')
    } catch { mostra('Apri un registro riservato dello stesso account e cantiere, fino a 2 MB.') }
  }
  const confermate = voci.filter(v => v.confermata).length
  return <section className={css.carta} aria-label="Corsi e visite">
    <h3 data-guida={guida + 'attestati'}>Corsi e visite</h3>
    <p>Un documento per persona e per attività. Per le visite usa solo l’attestazione destinata all’impresa, senza diagnosi o referti. Si controllano i riferimenti e le date, senza stabilire l’idoneità al lavoro.</p>
    <FileDropZone title="Importa attestati e visite" accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" disabled={occupato}
      onFiles={files => void esegui(() => importa(files), 'Lettura degli attestati non riuscita.')} />
    <p className={css.nota}>I file restano sul dispositivo. Nessun invio all’AI. Le visite restano fuori dai piani. Prima di cambiare cantiere scarica il registro separato e riservato. Puoi riaprirlo sia dal POS sia dal PiMUS dello stesso cantiere.</p>
    <div className={css.azioni}>
      <input hidden type="file" accept=".json" ref={apri} onChange={e => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void esegui(() => riprendi(f), 'Registro non disponibile.')
      }} />
      <button data-guida={guida + 'apri-registro'} type="button" disabled={occupato} onClick={() => apri.current?.click()}>Apri registro riservato</button>
      {voci.length > 0 && <button data-guida={guida + 'salva-registro'} type="button" disabled={!confermate || occupato} onClick={salva}>Scarica registro riservato ({confermate})</button>}
    </div>
    <p role="status" className={css.testo}>{avviso}</p>
    {voci.map(({ scheda: s, confermata }, i) => {
      const avvisi = controllaAttestato(s, dati.campi.presenze || '')
      const etichetta = s.tipo === 'corso' ? 'Corso' : s.tipo === 'visita' ? 'Visita' : 'Da identificare'
      const correggi = (valori: Partial<SchedaAttestato>) => cambia(i, { scheda: pulita({ ...s, ...valori }), confermata: false })
      const k = tipo === 'pos' ? 'formazione' : 'allegati'
      const riferimento = [s.titolo, s.nominativo, s.ente, s.ore && s.ore + ' ore', gg(s.data), s.riferimento, s.scadenza && 'scadenza ' + gg(s.scadenza)].filter(Boolean).join(' · ')
      const riportato = !!dati.campi[k]?.split('\n').includes(riferimento)
      return <details key={i} open={!confermata} className={css.gruppo}>
        <summary>{etichetta} · {s.nominativo || 'Nome mancante'} · {confermata ? 'Scheda confermata' : 'Da verificare'}{avvisi.length > 0 && ' · ' + avvisi.length + ' avvisi'}</summary>
        <div className={css.griglia}>
          <label>Tipo di documento
            <select disabled={occupato || s.tipo !== 'altro'} value={s.tipo} onChange={e => correggi({ tipo: e.target.value as SchedaAttestato['tipo'] })}>
              <option value="altro">Da identificare</option><option value="corso">Corso</option><option value="visita">Visita</option>
            </select>
          </label>
          {chiavi.filter(c => s.tipo === 'corso' || !['ente', 'titolo', 'ore'].includes(c)).map(c => <label key={c}>{etichette[c]}
            <input disabled={occupato} type={c === 'data' || c === 'scadenza' ? 'date' : 'text'}
              value={s[c]} maxLength={240} placeholder="Da verificare" onChange={e => correggi({ [c]: e.target.value })} />
          </label>)}
        </div>
        {!!avvisi.length && <ul className={css.avvisi}>{avvisi.map(a => <li key={a}>{a}</li>)}</ul>}
        <div className={css.azioni}>
          {!confermata && <button data-guida={guida + 'conferma-scheda'} type="button" disabled={occupato || !s.nominativo.trim() || s.tipo === 'altro'}
            onClick={() => cambia(i, { scheda: s, confermata: true })}>Conferma scheda</button>}
          {confermata && s.tipo === 'corso' && <button data-guida={guida + 'inserisci-corso'} type="button" disabled={occupato || riportato || !s.titolo || !s.data ||
            avvisi.some(a => /scaduto|incoerenti|futura|ambiguo|non compare|validità delle date/i.test(a))}
            onClick={() => aggiorna({ [k]: [dati.campi[k], riferimento].filter(Boolean).join('\n') })}>
            {riportato ? 'Riferimento inserito' : 'Inserisci riferimento del corso nel piano'}</button>}
          <button type="button" disabled={occupato} onClick={() => {
            if (window.confirm('Rimuovere la scheda da questo elenco? I riferimenti già inseriti nella bozza restano invariati.')) cambia(i)
          }}>Rimuovi scheda</button>
        </div>
      </details>
    })}
  </section>
}
