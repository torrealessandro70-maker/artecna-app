import fs from 'node:fs'
import path from 'node:path'

// Usa il browser installato sul PC oppure un Chromium locale scelto per il collaudo.
export function opzioniBrowser() {
  const eseguibile = process.env.ARTECNA_CHROMIUM
  if (eseguibile) return { executablePath: path.resolve(eseguibile) }
  return process.platform === 'win32' ? { channel: 'msedge' } : {}
}

export function cartellaProva(prefisso) {
  const root = path.join(process.cwd(), '.run')
  fs.mkdirSync(root, { recursive: true })
  return fs.mkdtempSync(path.join(root, prefisso))
}

export async function apriDettagli(page, titolo) {
  const sommario = page.getByText(titolo, { exact: true }).and(page.locator('summary'))
  await sommario.waitFor({ state: 'visible' })
  if (await sommario.locator('..').getAttribute('open') === null) await sommario.click()
}

export async function richiediRiconciliazione(page) {
  await apriDettagli(page, 'Riconciliazione contrattuale facoltativa')
  await page.getByLabel(/Riconcilia anche le sole coppie/).check()
}
