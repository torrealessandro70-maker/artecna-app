// Le scansioni inclinate frammentano la riga SOMMANO. Stimiamo la pendenza
// dei bordi dal massimo allineamento dei pixel scuri lungo le righe.
function pendenza(data: Uint8ClampedArray, w: number, h: number) {
  const x: number[] = [], y: number[] = []
  let scuri = 0
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 1] < 130 && scuri++ % 10 === 0) {
      if (scuri > w * h / 3) return 0
      x.push(i % w)
      y.push(Math.floor(i / w))
    }
  }
  if (x.length < 300) return 0
  const passo = Math.max(1, Math.floor(x.length / 40000))
  const margine = Math.ceil(w * 0.05)
  const righe = new Int32Array(h + 2 * margine + 1)
  function misura(m: number) {
    righe.fill(0)
    let somma = 0
    for (let i = 0; i < x.length; i += passo) {
      somma += ++righe[Math.floor(y[i] - m * x[i] + margine)]
    }
    return somma
  }
  let angolo = 0, migliore = misura(0) * 1.045
  for (let i = -50; i <= 50; i++) {
    const valore = misura(i / 1000)
    if (valore > migliore) {
      migliore = valore
      angolo = i / 1000
    }
  }
  return angolo
}

export function raddrizzaTabella(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas
  const angolo = pendenza(ctx.getImageData(0, 0, width, height).data, width, height)
  if (!angolo) return
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.rotate(-Math.atan(angolo))
  ctx.drawImage(ctx.canvas, -width / 2, -height / 2)
  ctx.restore()
  // I bordi delle celle adiacenti ai numeri vengono spesso letti come 1.
  // Cancellare solo i tratti continui molto più lunghi di un singolo carattere.
  const immagine = ctx.getImageData(0, 0, width, height)
  const { data } = immagine
  function rimuoviBordi(lunghezza: number, linee: number, passo: number) {
    const raggio = Math.max(42, Math.floor(lunghezza * 0.035))
    const sommatoria = new Int32Array(lunghezza + 1)
    const maschera = new Uint8Array(lunghezza * linee)
    for (let i = 0; i < linee; i++) {
      const origine = passo === 1 ? i * width : i
      for (let j = 0; j < lunghezza; j++) {
        sommatoria[j + 1] = sommatoria[j] + (data[(origine + j * passo) * 4 + 1] < 175 ? 1 : 0)
      }
      for (let j = 0; j < lunghezza; j++) {
        const a = Math.max(0, j - raggio), b = Math.min(lunghezza, j + raggio)
        if ((sommatoria[b] - sommatoria[a]) / (b - a) < 0.72) continue
        for (let k = Math.max(0, i - 2); k < Math.min(linee, i + 3); k++) {
          maschera[(passo === 1 ? k * width : k) + j * passo] = 1
        }
      }
    }
    for (let i = 0; i < maschera.length; i++) {
      if (maschera[i]) data.fill(255, i * 4, i * 4 + 4)
    }
  }
  rimuoviBordi(width, height, 1)
  rimuoviBordi(height, width, width)
  ctx.putImageData(immagine, 0, 0)
}
