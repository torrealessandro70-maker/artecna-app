export function numeroWhatsApp(tel: string) {
  // Il numero in wa.me deve includere il prefisso internazionale, senza + o 00.
  const internazionale = tel.replace(/^(?:\+|00)/, '')
  const italiano = /^(?:3\d{8,9}|0[1-9]\d{4,9})$/
  if (internazionale === tel && italiano.test(tel)) return '39' + tel
  if (internazionale.startsWith('39')) return italiano.test(internazionale.slice(2)) ? internazionale : ''
  return internazionale !== tel && /^[1-9]\d{6,14}$/.test(internazionale) ? internazionale : ''
}
