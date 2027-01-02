import type { Voce } from './disposizione'

export function vociRegistro(chiamate: boolean): Voce[] {
  return [
    { id: 'preventivi', nome: 'Preventivi' },
    { id: 'cantieri', nome: 'Cantieri' },
    { id: 'rapportini', nome: 'Rapportini' },
    { id: 'operai', nome: 'Operai' },
    { id: 'timbrature', nome: 'Timbrature' },
    { id: 'pagamenti-operai', nome: 'Pagamenti operai' },
    { id: 'fatture-fornitori', nome: 'Fatture fornitori' },
    { id: 'fatture-emesse', nome: 'Fatture emesse' },
    ...(chiamate ? [
      { id: 'interventi', nome: 'Registro interventi' },
      { id: 'manutenzioni', nome: 'Manutenzioni' },
    ] : []),
  ]
}
