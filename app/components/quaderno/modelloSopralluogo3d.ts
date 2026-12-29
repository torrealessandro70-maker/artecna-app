// La prima pagina ospita i metadati del documento. Il modello non appartiene
// alla pagina e resta fuori da copia, annulla e riordino del disegno 2D.
export type Modello3D = { versione: 1; revisione: string; json: string }

export function creaModello(json: string): Modello3D {
  if (new Blob([json]).size > 16e6) throw Error('Modello oltre 16 MB. Riduci il disegno.')
  const dati = JSON.parse(json)
  if (dati?.formato !== 'ARTECNA-MODELLO-3' || !Array.isArray(dati.scene?.items) || typeof dati.scene.name !== 'string')
    throw Error('Modello 3D non valido.')
  return { versione: 1, revisione: crypto.randomUUID(), json }
}

export function leggiModello(pagine: unknown): unknown {
  return Array.isArray(pagine) ? pagine[0]?.quaderno3D : undefined
}

export function conModello<T>(pagine: T[], modello: unknown): T[] {
  if (modello !== undefined && !pagine.length) throw Error('Manca la pagina del sopralluogo.')
  return pagine.map((pagina, i) => {
    if (!pagina || typeof pagina !== 'object') return pagina
    if (i === 0 && modello !== undefined) return { ...pagina, quaderno3D: modello }
    if (!('quaderno3D' in pagina)) return pagina
    const copia: T & { quaderno3D?: unknown } = { ...pagina }
    delete copia.quaderno3D
    return copia
  })
}

export function verificaModello(nota: { id: string; updated_at: string; user_id?: string; sopralluogo_id?: string; disegni?: unknown },
    utente: string, sopralluogo: string, modello: Modello3D) {
  const copia = leggiModello(nota?.disegni) as Partial<Modello3D> | undefined
  if (!nota?.id || !nota.updated_at || nota.user_id !== utente || nota.sopralluogo_id !== sopralluogo ||
      copia?.versione !== 1 || copia.revisione !== modello.revisione || copia.json !== modello.json)
    throw Error('Salvataggio 3D non confermato. Riapri il sopralluogo per verificare.')
}

type Disegno3D = Modello3D & { id: string; nome: string; aggiornato: string }
export type Raccolta3D = { versione: 2; disegni: Disegno3D[] }

const idValido = (id: string) => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
const chiaveNome = (nome: string) => nome.trim().normalize('NFC').toLocaleLowerCase('it-IT')
const illeggibile = () => Error('Raccolta 3D non leggibile. I disegni esistenti sono protetti.')

function nomeScena(json: string): string {
  let dati
  try { dati = JSON.parse(json) } catch { throw illeggibile() }
  if (dati?.formato !== 'ARTECNA-MODELLO-3' || !Array.isArray(dati.scene?.items)) throw illeggibile()
  const nome = dati.scene.name
  if (typeof nome !== 'string' || !nome.trim() || nome.length > 90 || [...nome].some(c => c.charCodeAt(0) < 32))
    throw Error('Scegli un nome valido di massimo 90 caratteri.')
  return nome.trim()
}

// L'identità del primo disegno resta stabile anche quando cambia nome o revisione.
// La lettura non produce scritture. Solo il primo salvataggio passa alla versione 2.
function disegniEsistenti(valore: unknown): Disegno3D[] {
  if (valore === undefined) return []
  const raccolta = valore as Modello3D | Raccolta3D
  if (raccolta?.versione === 1 && Object.keys(raccolta).length === 3 &&
      typeof raccolta.revisione === 'string' && raccolta.revisione.trim() && typeof raccolta.json === 'string')
    return [{ ...raccolta, id: 'originale', nome: nomeScena(raccolta.json), aggiornato: '' }]
  if (raccolta?.versione !== 2 || Object.keys(raccolta).length !== 2 || !Array.isArray(raccolta.disegni))
    throw illeggibile()
  const ids = new Set<string>(), nomi = new Set<string>()
  for (const d of raccolta.disegni) {
    if (d?.versione !== 1 || Object.keys(d).length !== 6 || (d.id !== 'originale' && !idValido(d.id)) ||
        typeof d.revisione !== 'string' || !d.revisione.trim() || typeof d.json !== 'string' ||
        d.nome !== nomeScena(d.json) || typeof d.aggiornato !== 'string' ||
        (!(d.id === 'originale' && d.aggiornato === '') && !Number.isFinite(Date.parse(d.aggiornato))) ||
        ids.has(d.id.toLowerCase()) || nomi.has(chiaveNome(d.nome))) throw illeggibile()
    ids.add(d.id.toLowerCase())
    nomi.add(chiaveNome(d.nome))
  }
  return raccolta.disegni
}

export function aggiornaRaccolta(precedente: unknown, json: string, id: string, base?: string): Raccolta3D {
  const disegni = disegniEsistenti(precedente)
  const { corrente, nuovo } = preparaDisegno(disegni, precedente !== undefined, json, id, base)
  return { versione: 2, disegni: corrente ? disegni.map(d => d === corrente ? nuovo : d) : [...disegni, nuovo] }
}

export function verificaRaccolta(nota: Parameters<typeof verificaModello>[0],
    utente: string, sopralluogo: string, raccolta: Raccolta3D) {
  const copia = leggiModello(nota?.disegni) as Raccolta3D | undefined
  // PostgreSQL può riordinare i campi JSONB. L'ordine dell'elenco e il contenuto
  // di tutti i disegni, compresi quelli non modificati, devono invece coincidere.
  if (!nota?.id || !nota.updated_at || nota.user_id !== utente || nota.sopralluogo_id !== sopralluogo ||
      copia?.versione !== 2 || Object.keys(copia).length !== 2 || !Array.isArray(copia.disegni) ||
      copia.disegni.length !== raccolta.disegni.length || raccolta.disegni.some((d, i) => {
        const ricevuto = copia.disegni[i]
        return ricevuto?.versione !== 1 || Object.keys(ricevuto).length !== 6 || ricevuto.id !== d.id ||
          ricevuto.nome !== d.nome || ricevuto.aggiornato !== d.aggiornato ||
          ricevuto.revisione !== d.revisione || ricevuto.json !== d.json
      })) throw Error('Salvataggio 3D non confermato. Riapri il sopralluogo per verificare.')
}

type Voce3D = Omit<Disegno3D, 'json'>
type Indice3D = { versione: 'indice'; disegni: Voce3D[]; bloccato?: boolean }
export type Invio3D = { indice: Indice3D; disegno: Disegno3D; base?: string; errore?: string }

function preparaDisegno(disegni: Voce3D[], esiste: boolean, json: string, id: string, base?: string) {
  if (id !== 'originale' && !idValido(id)) throw Error('Identificativo del disegno non valido.')
  const corrente = disegni.find(d => d.id.toLowerCase() === id.toLowerCase())
  // Solo la prima bozza locale può inizializzare l'ID riservato.
  if (corrente?.revisione !== base || (id === 'originale' && !corrente && esiste))
    throw Error('Conflitto. Riapri il sopralluogo per leggere il disegno aggiornato.')
  const modello = creaModello(json)
  const nome = nomeScena(json)
  if (disegni.some(d => d !== corrente && chiaveNome(d.nome) === chiaveNome(nome)))
    throw Error('Esiste già un disegno con questo nome. Scegli un altro nome.')
  const nuovo = { ...modello, id: corrente?.id ?? id, nome, aggiornato: new Date().toISOString() }
  return { corrente, nuovo }
}

// La lista rimane leggera anche dopo molti cambi di disegno. Solo la singola
// voce inviata al server contiene la scena e l'eventuale planimetria.
export function preparaInvio(valore: unknown, json: string, id: string, base?: string): Invio3D {
  const indice = valore as Indice3D | undefined
  if (valore !== undefined && (indice?.versione !== 'indice' || indice.bloccato || !Array.isArray(indice.disegni)))
    throw illeggibile()
  const elenco = indice?.disegni ?? []
  const { corrente, nuovo } = preparaDisegno(elenco, indice !== undefined, json, id, base)
  const voce = { id: nuovo.id, nome: nuovo.nome, versione: nuovo.versione, aggiornato: nuovo.aggiornato, revisione: nuovo.revisione }
  const disegni = corrente ? elenco.map(d => d === corrente ? voce : d) : [...elenco, voce]
  return { disegno: nuovo, base, indice: { versione: 'indice', disegni } }
}
