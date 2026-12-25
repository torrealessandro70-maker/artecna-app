// Il browser applica l'orientamento EXIF durante la decodifica. Il canvas
// ricodifica solo i pixel orientati, senza copiare metadati o posizione GPS.
export async function creaAnteprima(foto: Blob): Promise<Blob> {
  if (!foto.size || !/^image\/(?:jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff)$/i.test(foto.type))
    throw new Error('Formato non supportato per l’anteprima.')
  if (typeof document === 'undefined' || typeof Image === 'undefined')
    throw new Error('Creazione anteprima non disponibile su questo dispositivo.')

  const immagine = new Image()
  const tela = document.createElement('canvas')
  const url = URL.createObjectURL(foto)
  try {
    await new Promise<void>((resolve, reject) => {
      immagine.onload = () => resolve()
      immagine.onerror = () => reject(new Error('Immagine non decodificabile per l’anteprima.'))
      immagine.src = url
    })
    const w = immagine.naturalWidth, h = immagine.naturalHeight
    if (!w || !h) throw new Error('Dimensioni non valide per l’anteprima.')
    const lato = Math.max(w, h)
    for (const limite of [480, 360, 240]) {
      const scala = Math.min(1, limite / lato)
      tela.width = Math.max(1, Math.round(w * scala))
      tela.height = Math.max(1, Math.round(h * scala))
      const ctx = tela.getContext('2d')
      if (!ctx) throw new Error('Creazione anteprima non disponibile.')
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, tela.width, tela.height)
      ctx.drawImage(immagine, 0, 0, tela.width, tela.height)
      for (const qualita of [0.84, 0.70, 0.55]) {
        const jpeg = await new Promise<Blob | null>(resolve => tela.toBlob(resolve, 'image/jpeg', qualita))
        if (!jpeg || jpeg === foto || jpeg.type !== 'image/jpeg' || !jpeg.size)
          throw new Error('Codifica JPEG dell’anteprima non riuscita.')
        if (jpeg.size <= 100_000) return jpeg
      }
    }
    throw new Error('Anteprima non riducibile entro 100 KB.')
  } finally {
    URL.revokeObjectURL(url)
    tela.width = tela.height = 0
  }
}
