import ExcelJS from 'exceljs'
import { leggiLogo } from './logo'
import type { SupabaseClient } from '@supabase/supabase-js'
import { modelloValido, vuoto, type Modello, type Intestazione } from './tipi'

export type Registro = {
  versione: number
  modello: Modello | null
  base: {nome: string; piva: string} | null
}
export type Impresa = {account: string; chiave: string; titolare: boolean}
export type Scrittura = { versione: number; modello: Modello | null }

export function propria(i: Impresa) {
  return i.titolare && i.chiave === 'a:' + i.account
}
export function intestazione(i: Impresa, r: Registro | null): Intestazione {
  return { originale: propria(i) && !r?.modello, modello: r?.modello ?? null }
}

const verifica = 'Modello aziendale non disponibile. Riprova.'
export async function leggiRegistro(db: SupabaseClient, i: Impresa, nota?: number, salva?: Scrittura): Promise<Registro | undefined> {
  if (salva?.modello && !modelloValido(salva.modello)) throw Error('Verifica i dati aziendali e il logo.')
  const p = {account:i.account, chiave:i.chiave, ...(salva ? {azione:'salva', ...salva} : {azione:'leggi', nota})}
  const {data, error} = await db.rpc('modello_aziendale_v1', {p}).abortSignal(AbortSignal.timeout(10000))
  if (error || !data) throw Error(verifica)
  if (data.errore === 'conflitto')
    throw Error('Il modello è stato modificato su un altro dispositivo. Annulla e riapri il modello aggiornato.')
  if (data.errore === 'accesso') throw Error('L’azienda o i permessi sono cambiati. Riapri la pagina.')
  if (data.errore === 'dati') throw Error('Verifica la lunghezza dei campi e il formato del logo.')
  if (data.chiave !== i.chiave || !Number.isSafeInteger(data.versione) || data.versione < 0 ||
      (salva && data.versione !== salva.versione + 1)) throw Error(verifica)
  if (!salva && data.versione === nota && !Object.hasOwn(data,'modello')) return
  if (data.modello !== null && !modelloValido(data.modello)) throw Error(verifica)
  const base = data.base && typeof data.base.nome === 'string' && typeof data.base.piva === 'string'
    ? {nome:data.base.nome, piva:data.base.piva} : null
  return {modello:data.modello, versione:data.versione, base}
}

// Il modello originale rimane nel file Excel del titolare. Leggilo soltanto
// quando il titolare apre per la prima volta la personalizzazione.
export async function bozza(r: Registro, originale: boolean): Promise<Modello> {
  if (r.modello) return r.modello
  if (!originale) return { ...vuoto, ...r.base }
  const risposta = await fetch('/templates/preventivo-template.xlsx')
  if (!risposta.ok) throw Error('Lettura del modello ARTECNA non riuscita. Riprova.')
  const file = new ExcelJS.Workbook()
  await file.xlsx.load(await risposta.arrayBuffer())
  const foglio = file.getWorksheet(1)
  if (!foglio) throw Error('Modello ARTECNA non disponibile.')
  const [nome, sottotitolo = ''] = foglio.getCell('A4').text.split(' - ')
  const logo = await fetch('/branding/artecna-original.png')
  if (!logo.ok) throw Error('Logo ARTECNA non disponibile.')
  const png = await leggiLogo(new File([await logo.blob()],'artecna.png',{type:'image/png'}))
  return {...vuoto, origine:'carica', png, nome, sottotitolo, indirizzo:foglio.getCell('A5').text,
    piva:foglio.getCell('A6').text.replace(/^P\.IVA\s*/i,''),
    telefono:foglio.getCell('A7').text.replace(/^Cell\.\s*/i,'')}
}
