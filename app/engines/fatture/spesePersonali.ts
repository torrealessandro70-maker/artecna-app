import type { SupabaseClient } from '@supabase/supabase-js'

export type SceltaPersonale = {
  tipo: 'personale' | 'promiscuo' | 'da_verificare' | 'ripristina'
  riferimento: string
  quota: number | null
  iva: number | null
  costo: number | null
  uscita: number | null
  motivo: string
}
export type SpesaPersonale = SceltaPersonale & {
  riga_id: string; fattura_id: string; revisione: number; data: string
  totale: number; descrizione: string; storico?: SpesaPersonale[]
}
export const nomeUso = {
  personale: 'Spese personali', promiscuo: 'Uso promiscuo', da_verificare: 'Da verificare', ripristina: 'Ripristinata',
}
export const attiva = (s?: SpesaPersonale) => s && s.tipo !== 'ripristina' ? s : undefined
type Client = Pick<SupabaseClient, 'rpc'>
const uuid = (id: unknown) => typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)
const valido = (n: unknown, max = 100): n is number => typeof n === 'number' && n >= 0 && n <= max && Number(n.toFixed(2)) === n

export function coerente(s: SceltaPersonale) {
  if (!s || typeof s.riferimento !== 'string' || typeof s.motivo !== 'string' ||
      !s.riferimento.trim() || s.riferimento.length > 100 || !s.motivo.trim() || s.motivo.length > 250 ||
      (s.uscita !== null && !valido(s.uscita, 999999999.99))) return false
  switch (s.tipo) {
    case 'personale': return s.quota === 0 && s.costo === 0 && s.iva === 0
    case 'da_verificare': return s.quota === 0 && s.costo === null && s.iva === null
    case 'promiscuo': return valido(s.quota) && s.quota > 0 && s.quota < 100 && valido(s.costo) && valido(s.iva)
    case 'ripristina': return s.quota === null && s.costo === null && s.iva === null && s.uscita === null
    default: return false
  }
}
function riga(v: unknown): v is SpesaPersonale {
  const s = v as SpesaPersonale
  return coerente(s) && uuid(s.riga_id) && uuid(s.fattura_id) && Number.isSafeInteger(s.revisione) && s.revisione > 0 &&
    typeof s.data === 'string' && Number.isFinite(Date.parse(s.data)) && typeof s.descrizione === 'string' &&
    Number.isFinite(s.totale) && s.totale > 0
}
export async function leggiPersonali(client: Client, fattura: string | null = null) {
  const {data, error} = await client.rpc('leggi_spese_personali', {p_fattura: fattura})
  if (error || !Array.isArray(data)) throw Error('Archivio personale non disponibile. Ricarica le fatture o verifica i permessi.')
  const risultati = new Map<string, SpesaPersonale>()
  for (const s of data) {
    if (!riga(s) || risultati.has(s.riga_id) || (fattura && s.fattura_id !== fattura) ||
        (s.storico != null && (!Array.isArray(s.storico) || s.storico.some(h => !riga(h) || h.riga_id !== s.riga_id || h.fattura_id !== s.fattura_id)))) {
      throw Error('Storico personale incoerente. Ricarica le fatture.')
    }
    risultati.set(s.riga_id, s)
  }
  return risultati
}

export type AttesaPersonale = {fattura: string; id: string; revisione: number; totale: number; assegnata: number; categoria: string | null}
export async function salvaPersonale(client: Client, a: AttesaPersonale, s: SceltaPersonale): Promise<SpesaPersonale> {
  if (!coerente(s) || !uuid(a.fattura) || !uuid(a.id) || !Number.isSafeInteger(a.revisione) || a.revisione < 0 ||
      !Number.isFinite(a.totale) || a.totale <= 0 || !Number.isFinite(a.assegnata) || a.assegnata < 0 ||
      (s.tipo === 'ripristina' && !a.revisione)) throw Error('Controlla dati e importi prima di confermare.')
  const {data, error} = await client.rpc('salva_spesa_personale', {
    p_fattura:a.fattura, p_riga:a.id, p_revisione:a.revisione, p_totale:a.totale,
    p_assegnata:a.assegnata, p_categoria:a.categoria, p_tipo:s.tipo, p_riferimento:s.riferimento.trim(),
    p_quota:s.quota, p_iva:s.iva, p_costo:s.costo, p_uscita:s.uscita, p_motivo:s.motivo.trim()
  })
  if (error) {
    if (['40001','55P03','23505'].includes(error.code)) throw Error('Riga cambiata o in uso. Chiudi e riapri la fattura per controllare lo storico.')
    if (error.code === '42501') throw Error('Richiesto accesso del titolare autorizzato.')
    if (/^(P|22|23)/.test(error.code)) throw Error(error.message)
    throw Error('Esito non verificato. Riapri la fattura prima di riprovare.')
  }
  if (!riga(data) || data.riga_id !== a.id || data.fattura_id !== a.fattura || data.revisione !== a.revisione+1 ||
      data.tipo !== s.tipo || data.quota !== s.quota || data.iva !== s.iva || data.costo !== s.costo ||
      data.uscita !== s.uscita || data.riferimento !== s.riferimento.trim() || data.motivo !== s.motivo.trim()) {
    throw Error('Risposta non verificabile. Riapri la fattura prima di riprovare.')
  }
  return data
}

// Ripartizione al centesimo. L’importo privato è il complemento, mai un secondo costo.
// Gli importi XML possono avere otto decimali. Lavorare su interi evita
// di perdere mezzo centesimo già al passaggio da euro a centesimi.
const unitaXml = (n: number) => BigInt(n.toFixed(8).replace('.', ''))
const arrotondaXml = (n: bigint) => Number((n + BigInt(500000)) / BigInt(1000000))

export function ripartizione(s: Pick<SpesaPersonale, 'totale'|'tipo'|'quota'>) {
  const cent = arrotondaXml(unitaXml(s.totale))
  const impresa = Math.round(cent * Math.round((s.quota ?? 100) * 100) / 10000)
  const sospeso = s.tipo === 'da_verificare' ? cent : 0
  return { impresa, personale: cent - impresa - sospeso, sospeso }
}

// I file XML possono contenere frazioni di centesimo. Per i totali per fattura
// arrotondiamo la somma del documento, non i singoli prezzi già mostrati in euro.
export function totaliPersonali(elenco: readonly SpesaPersonale[]) {
  const fatture = new Map<string,{totale:bigint; impresa:number; sospesa:bigint}>()
  let ignote=0, uscite=0, righe=0
  for(const s of elenco) {
    if(!attiva(s))continue
    const f=fatture.get(s.fattura_id) ?? {totale:BigInt(0),impresa:0,sospesa:BigInt(0)}
    const q=ripartizione(s)
    const valore=unitaXml(s.totale)
    f.totale+=valore
    if(s.tipo==='da_verificare') f.sospesa+=valore
    else {
      f.impresa+=q.impresa
      righe+=q.personale
    }
    fatture.set(s.fattura_id,f)
    if(s.uscita===null)ignote++
    else uscite+=Math.round(s.uscita*100)
  }
  let personale=0, azienda=0, sospeso=0
  for(const f of fatture.values()) {
    const attesa=arrotondaXml(f.sospesa)
    personale+=arrotondaXml(f.totale)-attesa-f.impresa
    azienda+=f.impresa
    sospeso+=attesa
  }
  return {personale,azienda,sospeso,ignote,uscite,arrotondamento:personale-righe}
}
