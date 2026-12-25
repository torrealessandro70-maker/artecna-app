// Un solo elenco per il riepilogo, le singole righe e la selezione multipla.
export const CATEGORIE_FATTURA = [
  { categoria: 'materiale_cantiere', nome: 'Materiali cantiere', icona: 'Package' },
  { categoria: 'attrezzo_ditta', nome: 'Attrezzi ditta', icona: 'Wrench' },
  { categoria: 'magazzino', nome: 'Magazzino', icona: 'Warehouse' },
  { categoria: 'spesa_generale', nome: 'Spese generali', icona: 'Files' },
  { categoria: 'storno_escluso', nome: 'Storni esclusi', icona: 'Ban' },
] as const

export type CategoriaFattura = typeof CATEGORIE_FATTURA[number]['categoria']
