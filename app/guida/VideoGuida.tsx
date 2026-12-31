'use client'

import { useRef, useState } from 'react'
import { CirclePlay } from 'lucide-react'
import { filmati, type Filmato } from './filmati'

function tempo(secondi: number) {
  return Math.floor(secondi / 60) + ':' + String(secondi % 60).padStart(2, '0')
}

function Lettore({ filmato }: { filmato: Filmato }) {
  const lettore = useRef<HTMLVideoElement>(null)
  const [errore, segnalaErrore] = useState(false)
  const [passo, evidenzia] = useState(0)
  const percorso = '/guida/' + filmato.id
  function vaiA(secondo: number) {
    const video = lettore.current
    if (!video) return
    video.currentTime = secondo
    video.scrollIntoView({ block: 'nearest' })
    // Se il browser richiede un gesto sul lettore restano disponibili i comandi nativi.
    void video.play().catch(() => { if (video.error) segnalaErrore(true) })
  }
  return <section className="gv-lettore" aria-label={filmato.titolo}>
    <p>{filmato.introduzione}</p>
    {errore ? <p role="status">Video non disponibile. Puoi seguire tutti i passaggi qui sotto.</p> :
      <video ref={lettore} controls playsInline preload="none" width="1440" height="900"
        aria-label={filmato.titolo + ', video senza audio con istruzioni a schermo'}
        src={percorso + '.mp4'} poster={percorso + '.webp'}
        onTimeUpdate={e => {
          const istante = e.currentTarget.currentTime
          evidenzia(filmato.passi.reduce((ultimo, [s]) => s <= istante ? s : ultimo, 0))
        }}
        onError={() => segnalaErrore(true)} />}
    <h3>{errore ? 'Passaggi' : 'Riparti da un passaggio'}</h3>
    <ol>
      {filmato.passi.map(([secondo, testo]) => <li key={secondo}>
        {errore ? testo : <button type="button" onClick={() => vaiA(secondo)}
          aria-current={secondo === passo ? 'step' : undefined}>
          <b>{tempo(secondo)}</b><span>{testo}</span>
        </button>}
      </li>)}
    </ol>
  </section>
}

export default function VideoGuida() {
  const [scelto, scegli] = useState<Filmato | null>(null)
  return <>
    <p className="gv-nota">Simulazioni con dati di esempio. Puoi guardarle senza modificare i tuoi dati.</p>
    <div className="gv-indice" role="group" aria-label="Scegli un video">
      {filmati.map(f => <button key={f.id} type="button" aria-pressed={scelto === f}
        onClick={() => scegli(f)}>
        <CirclePlay size={22} aria-hidden="true"/>
        <span>{f.titolo}</span><small>{tempo(f.durata)}</small>
      </button>)}
    </div>
    {scelto && <Lettore key={scelto.id} filmato={scelto} />}
  </>
}
