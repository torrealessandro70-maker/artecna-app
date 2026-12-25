export type Cartella = FileSystemDirectoryHandle & {
  queryPermission: (opzioni: {mode: 'readwrite'}) => Promise<PermissionState>
  requestPermission: (opzioni: {mode: 'readwrite'}) => Promise<PermissionState>
}

type Finestra = Window & {
  showDirectoryPicker?: (opzioni: {mode: 'readwrite'; id: string}) => Promise<Cartella>
}

const nomeArchivio = 'artecna-backup-foto'
const registro = 'cartelle'

export function supportaCartelle() {
  return typeof window !== 'undefined' && window.isSecureContext &&
    typeof (window as Finestra).showDirectoryPicker === 'function' && !!navigator.locks && !!window.indexedDB
}

// Il selettore richiede un gesto della persona che usa il PC.
export async function scegliCartella() {
  const finestra = window as Finestra
  if (!finestra.showDirectoryPicker) throw new Error('Selettore non disponibile')
  return finestra.showDirectoryPicker({ mode: 'readwrite', id: nomeArchivio })
}

export type Destinazione = { cartella: Cartella; revisione: string }

// L'handle è locale a questo profilo del browser. Qui non transitano immagini o credenziali.
export function destinazione(utente: string, valore?: Destinazione | null) {
  return new Promise<Destinazione | undefined>((resolve, reject) => {
    const apertura = indexedDB.open(nomeArchivio, 1)
    apertura.onupgradeneeded = () => apertura.result.createObjectStore(registro)
    apertura.onerror = () => reject(apertura.error)
    apertura.onsuccess = () => {
      const db = apertura.result
      try {
        const tx = db.transaction(registro, valore === undefined ? 'readonly' : 'readwrite')
        const store = tx.objectStore(registro)
        const richiesta = valore === undefined ? store.get(utente)
          : valore === null ? store.delete(utente) : store.put(valore, utente)
        tx.oncomplete = () => resolve(valore === undefined ? richiesta.result : valore ?? undefined)
        tx.onabort = () => reject(tx.error)
      } catch (errore) {
        reject(errore)
      } finally {
        db.close()
      }
    }
  })
}
