export type InventoryView = 'list' | 'cards'
export const inventoryKey = 'artecna.inventory.view.v1'
export function readInventoryView(raw: string | null): InventoryView {
  try { const value: unknown = JSON.parse(raw || 'null'); return value === 'cards' ? 'cards' : 'list' } catch { return 'list' }
}
export function inventoryCounts(rows: readonly { cantiere?: unknown; fornitore?: unknown }[], site: string) {
  return { assigned: rows.filter(row => row.cantiere === site).length, unassigned: rows.filter(row => !String(row.cantiere ?? '').trim()).length }
}

const quantityFormatter = new Intl.NumberFormat('it-IT', { useGrouping: true, maximumSignificantDigits: 21 })
export function formatInventoryQuantity(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'number') return Number.isFinite(value) ? quantityFormatter.format(value) : 'Non determinabile'
  return String(value)
}
