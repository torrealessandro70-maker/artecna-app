import { testataHtml, pngLogo, type Intestazione } from '../../modello/tipi'
import { recapiti } from '../../modello/documenti'

export type DocumentoPiano = {
  tipo: 'pos' | 'pimus'
  cantiere: string
  revisione: string
  pronto?: boolean
  sezioni: { titolo: string; righe: { etichetta: string; valore: string }[] }[]
}

const logo = '/branding/artecna-original.png'
const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

// I campi possono provenire da testo libero, anche incollato da altri documenti.
function escapeXml(s: string) {
  return s.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function contenuto(d: DocumentoPiano, intestazione?: Intestazione) {
  const sigla = d.tipo === 'pos' ? 'POS' : 'PiMUS'
  const titolo = d.tipo === 'pos' ? 'Piano operativo di sicurezza' : 'Piano di montaggio, uso e smontaggio del ponteggio'
  const cantiere = d.cantiere.trim() || 'Cantiere da completare'
  const revisione = d.revisione.trim() || 'Da completare'
  const pronto = d.pronto === true
  const stato = pronto ? 'PIANO PRONTO PER LA VERIFICA DEL TECNICO' : 'IN PREPARAZIONE'
  const avviso = pronto ? 'Controlli documentali completati · In attesa del riscontro tecnico'
    : 'Controlli documentali aperti · Non utilizzare per i lavori'
  const suffisso = pronto ? 'per-verifica-tecnica' : 'bozza'
  const prefisso = !intestazione || intestazione.originale ? 'ARTECNA-' : ''
  const nome = `${prefisso}${sigla}-${cantiere.slice(0, 90)}-rev${revisione.slice(0, 20)}-${suffisso}`.replace(/[^\p{L}\p{N}.-]+/gu, '-')
  return {
    nome, sigla, titolo, stato, avviso,
    riferimento: `${cantiere}   ·   Rev. ${revisione}`,
    sezioni: d.sezioni.map((sezione, i) => ({
      titolo: `${String(i + 1).padStart(2, '0')}   ${sezione.titolo}`,
      righe: sezione.righe.map(({ etichetta, valore }) => ({
        etichetta, valore: valore.trim() || 'Da completare',
        mancante: !valore.trim() || /^\s*\[?(da (completare|compilare|integrare|verificare)|non disponibile)/i.test(valore),
      })),
    })),
  }
}

function html(d: DocumentoPiano, intestazione?: Intestazione) {
  const p = contenuto(d, intestazione)
  const testata = !intestazione || intestazione.originale
    ? `<img src="${logo}" alt="ARTECNA">` : testataHtml(intestazione)
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${escapeXml(p.nome)}</title>
<style>
@page {
  size: A4 portrait; margin: 16mm 18mm 20mm;
  @bottom-left { content: "${p.sigla} · ${p.stato}\\A ${p.avviso}"; white-space: pre-line; font: bold 8pt/1.35 Arial; color: #92410d }
  @bottom-right { content: counter(page) " / " counter(pages); font: 9pt Arial; color: #163353 }
}
body { margin: 0 auto; max-width: 174mm; color: #203449; font: 11pt/1.35 Arial,sans-serif; overflow-wrap: anywhere }
header { display: flex; align-items: center; justify-content: space-between; gap: 5mm; border-bottom: 2pt solid #e67c24; padding-bottom: 3mm }
img { width: 42mm; height: 14mm; object-fit: contain }
aside { text-align: right; color: #92410d; font-size: 10pt }
h1,h2,dt,header { break-after: avoid; break-inside: avoid; color: #163353 }
h1 { margin: 5mm 0 1mm; font-size: 20pt }
p { margin: 0 }
h2 { font-size: 14pt; margin: 6mm 0 2mm; padding-bottom: 1.5mm; border-bottom: 1pt solid #9aafc0 }
dl { margin: 0 }
dt { font-size: 10pt; font-weight: bold; margin-top: 2.5mm }
dd { margin: .5mm 0 0; white-space: pre-wrap; widows: 2; orphans: 2 }
.manca { color: #92410d; font-weight: bold }
footer { margin-top: 6mm; padding-top: 2mm; border-top: 1pt solid #e67c24; font-size: 9pt; color: #92410d; break-before: avoid }
@media screen { body { padding: 5vw } }
</style></head><body>
<header>${testata}<aside><strong>${p.sigla} · ${p.stato}</strong><br>${p.avviso}</aside></header>
<h1>${p.titolo}</h1><p>${escapeXml(p.riferimento)}</p>
${p.sezioni.map(s => `<section><h2>${escapeXml(s.titolo)}</h2><dl>${s.righe.map(r =>
    `<dt>${escapeXml(r.etichetta)}</dt><dd class="${r.mancante ? 'manca' : ''}">${escapeXml(r.valore)}</dd>`
  ).join('')}</dl></section>`).join('')}
<footer><strong>${p.stato}</strong><br>${p.avviso}</footer></body></html>`
}

export function stampaPiano(d: DocumentoPiano, intestazione?: Intestazione): void {
  const pagina = html(d, intestazione)
  const finestra = window.open('', '_blank')
  if (!finestra) throw new Error('Consenti le finestre popup per stampare o salvare il piano in PDF.')
  finestra.opener = null
  finestra.document.open()
  finestra.document.write(pagina)
  finestra.document.close()
  // print() attende il caricamento del documento, compreso il logo.
  finestra.focus()
  finestra.print()
}

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pacchetto = 'http://schemas.openxmlformats.org/package/2006'
const disegno = 'http://schemas.openxmlformats.org/drawingml/2006'

function testo(s: string, dimensione: number, colore: string, grassetto = false) {
  const righe = escapeXml(s).replace(/\r\n?|\n/g, '</w:t><w:br/><w:t xml:space="preserve">')
  return `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${grassetto ? '<w:b/>' : ''}
    <w:color w:val="${colore}"/><w:sz w:val="${dimensione}"/></w:rPr><w:t xml:space="preserve">${righe}</w:t></w:r>`
}

function paragrafo(run: string, prima: number, unisci = false, linea = '') {
  return `<w:p><w:pPr>${unisci ? '<w:keepNext/>' : ''}
    ${linea ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${linea}"/></w:pBdr>` : ''}
    <w:spacing w:before="${prima}" w:after="40"/></w:pPr>${run}</w:p>`
}

function marchio(originale: boolean) {
  const nome = originale ? 'ARTECNA' : 'Logo'
  const misure = originale ? 'cx="1512000" cy="504000"' : 'cx="2016000" cy="504000"'
  return `<w:r><w:drawing><wp:inline xmlns:wp="${disegno}/wordprocessingDrawing" xmlns:a="${disegno}/main" xmlns:pic="${disegno}/picture">
    <wp:extent ${misure}/><wp:docPr id="1" name="${nome}"/>
    <a:graphic><a:graphicData uri="${disegno}/picture"><pic:pic>
      <pic:nvPicPr><pic:cNvPr id="0" name="${nome}.png"/><pic:cNvPicPr/></pic:nvPicPr>
      <pic:blipFill><a:blip r:embed="logo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
      <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${misure}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
    </pic:pic></a:graphicData></a:graphic>
  </wp:inline></w:drawing></w:r>`
}

async function leggiLogo() {
  try {
    const risposta = await fetch(logo, { signal: AbortSignal.timeout(4000) })
    if (risposta.ok && risposta.headers.get('content-type')?.startsWith('image/png')) return await risposta.arrayBuffer()
  } catch {
    // Anche fuori rete il documento può essere scaricato con intestazione testuale.
  }
}

async function creaWord(d: DocumentoPiano, intestazione?: Intestazione) {
  const p = contenuto(d, intestazione)
  const originale = !intestazione || intestazione.originale
  const m = intestazione?.modello
  const png = pngLogo(m ?? null)
  const file = originale ? 'artecna.png' : 'logo.png'
  const [{ default: JSZip }, immagine] = await Promise.all([import('jszip'), originale ? leggiLogo() :
    png ? Uint8Array.from(atob(png.split(',')[1]), c => c.charCodeAt(0)) : undefined])
  const zip = new JSZip()
  const xml = (file: string, contenuto: string) => zip.file(file, '<?xml version="1.0" encoding="UTF-8"?>' + contenuto)
  if (immagine) zip.file('word/media/' + file, immagine)
  xml('[Content_Types].xml', `<Types xmlns="${pacchetto}/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>
    <Override PartName="/word/document.xml" ContentType="${docx}.main+xml"/>
    <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  </Types>`)
  xml('_rels/.rels', `<Relationships xmlns="${pacchetto}/relationships">
    <Relationship Id="main" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`)
  xml('word/_rels/document.xml.rels', `<Relationships xmlns="${pacchetto}/relationships">
    <Relationship Id="footer" Type="${rel}/footer" Target="footer1.xml"/>
    ${immagine ? `<Relationship Id="logo" Type="${rel}/image" Target="media/${file}"/>` : ''}
  </Relationships>`)

  const blu = '163353'
  const ambra = '92410D'
  const testata = originale ? (immagine ? marchio(true) : testo('ARTECNA', 28, blu, true))
    : m ? (immagine ? marchio(false) + '<w:r><w:br/></w:r>' : '') + testo(m.nome, 24, blu, true) +
      (recapiti(m) ? testo('\n' + recapiti(m), 18, blu) : '') : ''
  const corpo = p.sezioni.map(s =>
    paragrafo(testo(s.titolo, 28, blu, true), 300, true, '9AAFC0') +
    s.righe.map(r => paragrafo(testo(r.etichetta, 20, blu, true), 130, true) +
      paragrafo(testo(r.valore, 22, r.mancante ? ambra : '203449', r.mancante), 0)).join('')
  ).join('')
  xml('word/document.xml', `<w:document xmlns:w="${w}" xmlns:r="${rel}"><w:body>
    ${testata ? paragrafo(testata, 0, true, 'E67C24') : ''}
    ${paragrafo(testo(`${p.sigla}   ·   ${p.stato}`, 20, ambra, true), 180, true)}
    ${paragrafo(testo(p.avviso, 19, ambra), 0, true)}
    ${paragrafo(testo(p.titolo, 38, blu, true), 100, true)}
    ${paragrafo(testo(p.riferimento, 22, blu), 0)}
    ${corpo}
    <w:sectPr><w:footerReference w:type="default" r:id="footer"/>
    <w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="960" w:right="1020" w:bottom="1320" w:left="1020" w:header="540" w:footer="580" w:gutter="0"/></w:sectPr>
  </w:body></w:document>`)
  const campo = (nome: string) => `<w:fldSimple w:instr="${nome}" w:dirty="true">${testo('1', 18, blu)}</w:fldSimple>`
  xml('word/footer1.xml', `<w:ftr xmlns:w="${w}"><w:p>
    <w:pPr><w:tabs><w:tab w:val="right" w:pos="9860"/></w:tabs></w:pPr>
    ${testo(`${p.sigla}   ·   ${p.stato}`, 17, ambra, true)}
    <w:r><w:br/></w:r>${testo(p.avviso, 17, ambra)}
    <w:r><w:tab/></w:r>${campo('PAGE')}${testo(' / ', 18, blu)}${campo('NUMPAGES')}
  </w:p></w:ftr>`)
  return { nome: p.nome, blob: await zip.generateAsync({ type: 'blob', mimeType: docx, compression: 'DEFLATE' }) }
}

export async function scaricaWord(d: DocumentoPiano, intestazione?: Intestazione): Promise<void> {
  const { nome, blob } = await creaWord(d, intestazione)
  const link = document.createElement('a')
  link.download = `${nome}.docx`
  link.href = URL.createObjectURL(blob)
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }
}
