'use client'

import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { visibili, useDisposizione, type Voce } from './disposizione'
import { vociRegistro } from './vociRegistro'
import { aiutiMenu } from '../guida/menu'

const sezioni = [
  ['Panoramica', ['home']],
  ['Operatività', ['interventi','sopralluoghi','cantieri','operai','rapportini']],
  ['Amministrazione', ['pagamenti','economia','registro']],
  ['Strumenti e pianificazione', ['strumenti','agenda','attivita']],
  ['Spazio di lavoro', ['multiple']],
] as const
const gruppi:Partial<Record<string,string[]>> = {
  cantieri:['elenco','scheda','analisi','fascicolo'],
  operai:['anagrafica','timbrature','presenze'],
  pagamenti:['pagamentiOperai','fornitori'],
  strumenti:['creaPreventivo','creaPos','creaPimus','quaderno','quaderno3D','prezzari'],
}
const voce = (id:string):Voce => ({id,nome:aiutiMenu['menu-'+id][0]})
const sezioniPerId = new Map<string,string>(sezioni.flatMap(([titolo,ids])=>ids.map(id=>[id,titolo] as const)))

export function vociMenu(consentita:(id:string)=>boolean, chiamate:boolean):Voce[] {
  return Array.from(sezioniPerId.keys())
    .filter(id=>id==='interventi' ? chiamate : consentita(id))
    .map(id=>{
      const figli = gruppi[id]
      if (!figli) return voce(id)
      const opzioni = id==='strumenti' ? figli.filter(consentita) : figli
      return {...voce(id),figli:opzioni.map(voce)}
    })
}

export function useVociPersonali(consentita:(id:string)=>boolean, chiamate:boolean) {
  const menu = useDisposizione('menu')
  const registro = useDisposizione('registro')
  const voci = vociMenu(consentita,chiamate)
  const elenco = visibili(voci,menu.prefs)
  const gruppo = (id:string)=>elenco.find(v=>v.id===id)?.figli ?? []
  function ingressoRegistro(corrente:string) {
    const schede = visibili(vociRegistro(chiamate),registro.prefs).filter(v=>consentita(v.id))
    return schede.some(v=>v.id===corrente) ? corrente : schede[0]?.id ?? 'registro'
  }
  return {voci,elenco,gruppo,ingressoRegistro}
}

// Riordina solo i comandi effettivamente forniti dalla pagina, mantenendo
// i loro gestori, badge, permessi, stato dei gruppi e ordine di tabulazione.
export default function VociMenu({voci,children,principale=false}:{
  voci:Voce[]; children:ReactNode; principale?:boolean
}) {
  const comandi = new Map<string,ReactNode>()
  Children.forEach(children, el=>{
    if (!isValidElement<{'data-nav-item'?:string;'data-menu-id'?:string}>(el)) return
    const id = el.props['data-nav-item'] ?? el.props['data-menu-id']
    if (id) comandi.set(id,el)
  })
  const elenco = voci.filter(v=>comandi.has(v.id))
  const sezioni = elenco.map(v=>sezioniPerId.get(v.id))
  // Se si alternano voci di aree diverse, evita di ripetere le intestazioni.
  const blocchi = sezioni.filter((s,i)=>s!==sezioni[i-1])
  const titoli = principale && new Set(blocchi).size===blocchi.length
  return <>{elenco.map(({id},i)=><Fragment key={id}>
    {titoli && sezioni[i]!==sezioni[i-1] && <span className="ao-nav-area">{sezioni[i]}</span>}
    {comandi.get(id)}
  </Fragment>)}</>
}
