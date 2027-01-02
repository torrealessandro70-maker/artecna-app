'use client'

type Props = {
  dataPresenzaManuale: string
  setDataPresenzaManuale: (v: string) => void
  operaioPresenzaManuale: string
  setOperaioPresenzaManuale: (v: string) => void
  cantierePresenzaManuale: string
  setCantierePresenzaManuale: (v: string) => void
  oraEntrataManuale: string
  setOraEntrataManuale: (v: string) => void
  oraUscitaManuale: string
  setOraUscitaManuale: (v: string) => void
  operaiAnagrafica: any[]
  cantieri: any[]
  aggiungiPresenzaManuale: () => void | Promise<void>
  buttonPrimary: React.CSSProperties
}

export default function PresenzaManualePanel({
  dataPresenzaManuale,
  setDataPresenzaManuale,
  operaioPresenzaManuale,
  setOperaioPresenzaManuale,
  cantierePresenzaManuale,
  setCantierePresenzaManuale,
  oraEntrataManuale,
  setOraEntrataManuale,
  oraUscitaManuale,
  setOraUscitaManuale,
  operaiAnagrafica,
  cantieri,
  aggiungiPresenzaManuale,
  buttonPrimary,
}: Props) {
  return (
    <div className="staff-owner staff-manual-presence" style={{ padding: 12, border: '1px solid var(--ao-divider)', borderRadius: 8, background: 'var(--ao-surface)', marginBottom: 20 }}>
      <h3>Inserisci presenza manuale</h3>

      <label className="staff-form-field"><span>Data presenza</span><input
        type="date" data-festivi-cantiere={cantieri.find(c => c.nome === cantierePresenzaManuale)?.id}
        value={dataPresenzaManuale}
        onChange={(e) => setDataPresenzaManuale(e.target.value)}
      /></label>

      <label className="staff-form-field"><span>Operaio presenza manuale</span><select
        aria-label="Operaio presenza manuale" value={operaioPresenzaManuale}
        onChange={(e) => setOperaioPresenzaManuale(e.target.value)}
      >
        <option value="">Seleziona operaio</option>
        {operaiAnagrafica.map((o, i) => (
          <option key={o.id || i} value={o.nome}>
            {o.nome}
          </option>
        ))}
      </select></label>

      <label className="staff-form-field"><span>Cantiere presenza manuale</span><select
        aria-label="Cantiere presenza manuale" value={cantierePresenzaManuale}
        onChange={(e) => setCantierePresenzaManuale(e.target.value)}
      >
        <option value="">Seleziona cantiere</option>
        {cantieri.map((c, i) => (
          <option key={c.id || i} value={c.nome}>
            {c.nome}
          </option>
        ))}
      </select></label>

      <label className="staff-form-field"><span>Ora entrata manuale</span><input
        type="time"
        value={oraEntrataManuale}
        onChange={(e) => setOraEntrataManuale(e.target.value)}
      /></label>

      <label className="staff-form-field"><span>Ora uscita manuale</span><input
        type="time"
        value={oraUscitaManuale}
        onChange={(e) => setOraUscitaManuale(e.target.value)}
      /></label>

      <button data-visual-action="primary" onClick={aggiungiPresenzaManuale} style={buttonPrimary}>
        Aggiungi presenza
      </button>
    </div>
  )
}