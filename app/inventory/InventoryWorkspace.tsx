'use client'
import { List, LayoutGrid } from 'lucide-react'
import { useSyncExternalStore, type ReactNode } from 'react'
import { inventoryKey, readInventoryView, type InventoryView } from './preferences'
import './inventory.css'
let sessionView: InventoryView = 'list'
const eventName = 'artecna-inventory-view'
function snapshot(): InventoryView { try { return readInventoryView(localStorage.getItem(inventoryKey)) } catch { return sessionView } }
function subscribe(notify: () => void) { window.addEventListener('storage', notify); window.addEventListener(eventName, notify); return () => { window.removeEventListener('storage', notify); window.removeEventListener(eventName, notify) } }
const serverSnapshot = (): InventoryView => 'list'
export default function InventoryWorkspace({ title, site, assigned, unassigned, children }: { title: string; site: string; assigned: number; unassigned: number; children: ReactNode }) {
  const view = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const select = (value: InventoryView) => { sessionView = value; try { localStorage.setItem(inventoryKey, JSON.stringify(value)) } catch { /* Storage denied: keep this session usable. */ } window.dispatchEvent(new Event(eventName)) }
  return <section className="ao-inventory" data-view={view} aria-label={title}>
    <header className="ao-inventory-heading"><div><p className="ao-inventory-eyebrow">CANTIERE · {site}</p><h2>{title}</h2><p>Registrazioni e attribuzioni esistenti, senza stime di giacenza.</p></div><div className="ao-inventory-switch" role="group" aria-label="Visualizzazione registrazioni"><button type="button" aria-pressed={view === 'list'} onClick={() => select('list')}><List size={16} aria-hidden="true" /> Elenco</button><button type="button" aria-pressed={view === 'cards'} onClick={() => select('cards')}><LayoutGrid size={16} aria-hidden="true" /> Schede</button></div></header>
    <div className="ao-inventory-kpis"><div><span>Attribuite al cantiere</span><strong>{assigned}</strong><small>Registrazioni, non quantità fisiche</small></div><div><span>Senza cantiere</span><strong>{unassigned}</strong><small>Nel solo insieme di dati ricevuto</small></div><div><span>Giacenze censite</span><strong>Non disponibili</strong><small>Gli acquisti non attestano le scorte</small></div></div>
    <div className="ao-inventory-content">{children}</div>
    <details className="ao-inventory-scope"><summary>Ambito dei dati e collegamenti</summary><p>Ricerca e ordinamento operano sulle registrazioni del cantiere. I totali originali mantengono il proprio ambito, indicato nel registro. Acquisti aziendali e attribuzioni non vengono sommati. Documenti e azioni conservano i percorsi e i controlli esistenti; l’assenza di un collegamento non genera associazioni automatiche.</p></details>
  </section>
}
