'use client'

import { useState } from 'react'
import { ChevronRight, ListChecks } from 'lucide-react'
import ModelloPiani from './ModelloPiani'
import { potrebbeEssereSanitario } from '../engines/piani-sicurezza/attestati'
import FileDropZone from './FileDropZone'
import { schede, fase, rilieviDocumento, type Bozza, type TipoPiano } from '../engines/piani-sicurezza/piano'
import { domanda, univoci, type Proposte } from '../engines/piani-sicurezza/suggerimenti'
import { estraiCampi } from '../engines/piani-sicurezza/estrai'
import { leggiFilePiano } from '../engines/piani-sicurezza/leggi-file'
import css from './PianiSicurezza.module.css'

type Props = {
  utenteId: string
  tipo: TipoPiano
  dati: Bozza
  proposte: Proposte
  occupato: boolean
  aggiorna: (valori: Partial<Bozza>) => void
  esegui: (azione: () => Promise<void>, messaggio: string) => Promise<void>
}

export default function AssistentePiani({ tipo, utenteId, dati, proposte, occupato, aggiorna, esegui }: Props) {
  const [avvio, leggo] = useState('')
  const guida = tipo === 'pos' ? 'po-' : 'pi-'
  const [esiti, mostra] = useState<string[]>([])
  const [passo, vai] = useState('')
  const [risposta, scrivi] = useState('')
  const [esclusi, escludi] = useState<string[]>([])
  const insieme = univoci(dati, proposte)
  const multiplo = Object.keys(insieme).length > 1
  const inseribili = univoci(dati, proposte, esclusi)
  const numero = Object.keys(inseribili).length
  const letture = dati.letture || []
  const campi = schede[tipo].flatMap(s => s.campi.map(([k, nome]) => ({
    k, nome, titolo: s.titolo, indice: -1, id: k, valore: dati.campi[k],
  })))
  const voci = [...campi, ...dati.fasi.flatMap((f, i) => fase.campi.map(([k, nome]) => ({
    k, nome, titolo: 'Fase di lavoro ' + (i + 1), indice: i, id: 'fase-' + i + '-' + k, valore: f[k],
  })))]
  const vuoti = voci.filter(v => !v.valore?.trim())
  const proposti = campi.filter(v => !v.valore?.trim() && proposte[v.k]?.length)
  const diversi = campi.filter(v => v.valore?.trim() && proposte[v.k]?.length)
  const attuale = vuoti.find(v => v.id === passo)
  const suggerite = attuale && attuale.indice < 0 ? proposte[attuale.k] || [] : []
  const inizia = (id = '') => { scrivi(''); vai(id) }
  function avanti(scelta?: string) {
    if (!attuale) return
    const valore = scelta?.trim()
    if (valore) {
      if (attuale.indice < 0) inserisci(attuale.k, valore)
      else aggiorna({ fasi: dati.fasi.map((f, i) => attuale.indice === i ? { ...f, [attuale.k]: valore } : f) })
    }
    inizia(vuoti[vuoti.indexOf(attuale) + 1]?.id)
  }
  function inserisci(k: string, valore: string) {
    if (dati.campi[k]?.trim() && !window.confirm('Sostituire il valore già compilato con questo suggerimento?')) return
    aggiorna({ campi: { ...dati.campi, [k]: valore } })
  }
  async function importa(files: File[]) {
    const nuove = [...letture]
    const note: string[] = []
    mostra([])
    inizia()
    try {
      if (files.length + nuove.length > 30) {
        mostra(['Sono consentiti fino a 30 documenti per bozza. Aggiungi meno file o rimuovi una lettura.'])
        return
      }
      for (const [indice, file] of files.entries()) {
        const stato = (s: string) => leggo((indice + 1) + '/' + files.length + ' · ' + file.name + ' · ' + s)
        stato('Leggo il documento…')
        try {
          const lettura = await leggiFilePiano(file, stato)
          if (potrebbeEssereSanitario(lettura.testo)) {
            note.push('Per i documenti del medico competente usa Corsi e visite. Nessun campo importato.')
            continue
          }
          const risultato = estraiCampi(tipo, lettura.testo, dati.campi)
          const avvisi = [...lettura.avvisi, ...risultato.avvisi]
          if (risultato.conflitto) {
            note.push(file.name + ' — Cantiere non corrispondente. Nessun campo importato. ' + avvisi.join(' '))
            continue
          }
          if (!Object.keys(risultato.valori).length && !rilieviDocumento.some(([, a]) => avvisi.includes(a))) {
            note.push(file.name + ' — Nessun campo riconosciuto. ' + avvisi.join(' '))
            continue
          }
          const candidato = { nome: file.name, valori: risultato.valori, avvisi }
          if (nuove.some(d => d.nome === file.name && JSON.stringify(d.valori) === JSON.stringify(candidato.valori) &&
            JSON.stringify(d.avvisi) === JSON.stringify(avvisi))) {
            note.push(file.name + ' — Documento già letto.')
            continue
          }
          const prova = { ...dati, letture: [...nuove, candidato] }
          if (new Blob([JSON.stringify(prova)]).size > 4600000) {
            note.push(file.name + ' — Troppi dati per la copia locale. Importa un estratto.')
            continue
          }
          nuove.push(candidato)
        } catch (e) {
          note.push(file.name + ' — ' + (e instanceof Error ? e.message : 'Lettura non riuscita.'))
        }
      }
      if (nuove.length !== letture.length) aggiorna({ letture: nuove })
      mostra(note)
    } finally { leggo('') }
  }

  return <section className={css.carta} aria-label="Compilazione assistita">
    <div className={css.riga}>
      <h3>Completiamo il piano</h3>
      <span className={css.stato}>{voci.length - vuoti.length} campi compilati · {proposti.length} con suggerimenti</span>
    </div>
    <ModelloPiani tipo={tipo} utenteId={utenteId} dati={dati} occupato={occupato} esegui={esegui} aggiorna={aggiorna} />
    <div data-guida={guida + 'documenti'}>
      <FileDropZone title="Importa documenti" accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" disabled={occupato}
        onFiles={files => void esegui(() => importa(files), 'Non ho potuto leggere i documenti. Riprova.')}>
        <p className={css.nota}>Per i documenti di questo cantiere, come PSC, nomine, libretto, POS o PiMUS. PDF, Word DOCX, TXT e immagini JPG, PNG e WebP fino a 15 MB ciascuno. I file vengono letti sul dispositivo e restano fuori dall’AI.</p>
      </FileDropZone>
    </div>
    <div role="status">{avvio || esiti.map((n, i) => <p className={css.avvisi} key={i}>{n}</p>)}</div>
    {letture.map((d, i) => <div key={i} className={css.documento}>
      <div className={css.riga}>
        <strong>{d.nome} · {Object.keys(d.valori).length === 1 ? '1 campo riconosciuto' : Object.keys(d.valori).length + ' campi riconosciuti'}</strong>
        <button type="button" disabled={occupato} aria-label={'Rimuovi ' + d.nome} onClick={() => {
          aggiorna({ letture: letture.filter((_, n) => n !== i) })
          mostra(['Lettura rimossa. I valori che hai già confermato restano nel piano.'])
        }}>Rimuovi</button>
      </div>
      {d.avvisi.map((a, n) => <p key={n} className={css.nota}>{a}</p>)}
    </div>)}
    <p>Nei campi vuoti fai doppio clic sul testo grigio o premi <strong>Usa</strong>. Solo i dati confermati entrano nel documento. Verifica le proposte sulle fonti originali.</p>
    {proposti.length > 0 && <details open={letture.length > 0}>
      <summary data-guida={guida + 'suggerimenti'}>Suggerimenti da confermare ({proposti.length})</summary>
      {multiplo && <p>Controlla i valori sui documenti e togli la spunta a quelli che vuoi lasciare in sospeso. I campi già compilati e i valori discordanti sono esclusi.</p>}
      {proposti.map(v => <div key={v.k} className={css.voce}>
        {multiplo && insieme[v.k] ? <label className={css.spunta}>
          <input type="checkbox" disabled={occupato} checked={!!inseribili[v.k]}
            onChange={e => escludi(e.target.checked ? esclusi.filter(k => k !== v.k) : [...esclusi, v.k])} />
          <strong>{v.nome}</strong>
        </label> : <strong>{v.nome}</strong>}
        {proposte[v.k].map((p, i) => <div key={i} className={css.riga}>
          <div className={css.estratto}><span className={css.nota}>{p.fonte}</span><p className={css.testo}>{p.valore}</p></div>
          <button data-guida={guida + 'usa'} type="button" disabled={occupato} aria-label={'Usa per ' + v.nome} onClick={() => inserisci(v.k, p.valore)}>Usa</button>
        </div>)}
      </div>)}
      {multiplo && <button data-guida={guida + 'selezionati'} type="button" className={css.primario} disabled={occupato || !numero} onClick={() => {
        aggiorna({ campi: { ...dati.campi, ...inseribili } })
        escludi([])
        inizia()
        mostra([numero === 1 ? 'Un dato inserito nella bozza.' : numero + ' dati inseriti nella bozza.'])
      }}>Inserisci dati selezionati ({numero})</button>}
    </details>}
    {diversi.length > 0 && <details className={css.avvisi}>
      <summary data-guida={guida + 'diversi'}>Dati diversi da quelli compilati ({diversi.length})</summary>
      {diversi.map(v => <div key={v.k} className={css.voce}>
        <strong>{v.nome}</strong>
        <p className={css.testo}>Nel piano · {v.valore}</p>
        {proposte[v.k].map((p, i) => <div key={i} className={css.riga}>
          <div className={css.estratto}><span className={css.nota}>{p.fonte}</span><p className={css.testo}>{p.valore}</p></div>
          <button data-guida={guida + 'sostituisci'} type="button" disabled={occupato} onClick={() => inserisci(v.k, p.valore)}>Sostituisci</button>
        </div>)}
      </div>)}
    </details>}
    {!attuale && vuoti.length > 0 && <div className={css.azioni}>
      <button data-guida={guida + 'completa'} type="button" disabled={occupato} onClick={() => inizia(vuoti[0].id)}><ListChecks />Completa i campi</button>
      <span className={css.nota}>Rispondi a una domanda per volta. Puoi saltare quelle non pertinenti.</span>
    </div>}
    {attuale && <div className={css.proposta}>
      <div className={css.riga}><strong>{attuale.titolo}</strong><span>{vuoti.length} campi vuoti</span></div>
      <label>{domanda(attuale.k, attuale.nome)}
        <textarea data-guida={guida + 'risposta'} rows={3} value={risposta} disabled={occupato}
          placeholder={suggerite.length === 1 ? suggerite[0].valore : 'Scrivi la risposta o salta la domanda'}
          onDoubleClick={() => { if (!risposta && suggerite.length === 1) avanti(suggerite[0].valore) }}
          onChange={e => scrivi(e.target.value)} />
      </label>
      {suggerite.map((p, i) => <div key={i} className={css.riga}>
        <div className={css.estratto}><span className={css.nota}>{p.fonte}</span><p className={css.testo}>{p.valore}</p></div>
        <button data-guida={guida + 'usa-continua'} type="button" disabled={occupato} onClick={() => avanti(p.valore)}>Usa e continua</button>
      </div>)}
      <div className={css.azioni}>
        <button data-guida={guida + 'continua'} type="button" disabled={occupato} onClick={() => avanti(risposta)}>{risposta.trim() ? 'Conferma e continua' : 'Salta'}<ChevronRight /></button>
        <button data-guida={guida + 'chiudi-domande'} type="button" disabled={occupato} onClick={() => inizia()}>Chiudi domande</button>
      </div>
    </div>}
  </section>
}
