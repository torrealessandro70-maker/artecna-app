'use client'
import { useChiamate } from '../hooks/useChiamate'
import { IconaApp } from '../design/IconaApp'
import { FileText, Building2, ClipboardList, Users, Clock3, CreditCard, ReceiptText, Phone, CalendarClock } from 'lucide-react'

import type { CSSProperties } from 'react'

type Props = {
  registroTab: string
  azzeraFiltriFornitori?: () => void
  setRegistroTab: (value: string) => void
  registroCerca: string
  setRegistroCerca: (value: string) => void
  registroFiltroDataDa: string
  setRegistroFiltroDataDa: (value: string) => void
  registroFiltroDataA: string
  setRegistroFiltroDataA: (value: string) => void
  setRegistroFiltroNome: (value: string) => void
  registroFiltroCantiere: string
  setRegistroFiltroCantiere: (value: string) => void
  cantieriRegistroDisponibili: readonly string[]
  buttonSecondary: CSSProperties
}

export default function RegistroHeaderToolbar({
  registroTab,
  azzeraFiltriFornitori,
  setRegistroTab,
  registroCerca,
  setRegistroCerca,
  registroFiltroDataDa,
  setRegistroFiltroDataDa,
  registroFiltroDataA,
  setRegistroFiltroDataA,
  setRegistroFiltroNome,
  registroFiltroCantiere,
  setRegistroFiltroCantiere,
  cantieriRegistroDisponibili,
  buttonSecondary,
}: Props) {
  const chiamate = useChiamate()
  return (
    <>
      <h2><IconaApp nome="BookOpen" /> Registro dati</h2>

      <div className="e9-registry-tools"
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 20,
          overflowX: 'auto',
          paddingBottom: 6,
        }}
      >
        {([
          ['preventivi', 'Preventivi', FileText],
          ['cantieri', 'Cantieri', Building2],
          ['rapportini', 'Rapportini', ClipboardList],
          ['operai', 'Operai', Users],
          ['timbrature', 'Timbrature', Clock3],
          ['pagamenti-operai', 'Pagamenti operai', CreditCard],
          ['fatture-fornitori', 'Fatture fornitori', FileText],
          ['fatture-emesse', 'Fatture emesse', ReceiptText],
          ...(chiamate?.abilitato && !chiamate.errore.includes('titolare') ? [
            ['interventi', 'Registro interventi', Phone],
            ['manutenzioni', 'Manutenzioni', CalendarClock],
          ] as const : []),
        ] as const).map(([key, label, Icon]) => (
          <button
            aria-pressed={registroTab === key}
            key={key}
            onClick={() => setRegistroTab(key)}
            style={{
              ...buttonSecondary,
              backgroundColor: registroTab === key ? '#2563eb' : '#f8fafc',
              color: registroTab === key ? '#fff' : '#111827',
              whiteSpace: 'nowrap',
            }}
          >
            <Icon size={16} aria-hidden="true" />{label}
          </button>
        ))}
      </div>

      {!['fatture-emesse', 'interventi', 'manutenzioni'].includes(registroTab) && <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 20,
          alignItems: 'center',
        }}
      >
        <input data-guida={registroTab === 'preventivi' ? 'pr-ricerca-registro' : undefined}
          aria-label={registroTab === 'fatture-fornitori' ? 'Cerca fatture fornitori' : undefined}
          placeholder={registroTab === 'fatture-fornitori' ? 'Fornitore, numero, file o spesa' : registroTab === 'timbrature' ? 'Cerca operaio o cantiere...' : 'Ricerca libera...'}
          value={registroCerca}
          onChange={(e) => setRegistroCerca(e.target.value)}
          style={{
            padding: 10,
            borderRadius: 8,
            border: '1px solid var(--ao-border)',
            minWidth: 220,
          }}
        />

        {registroTab !== 'timbrature' && registroTab !== 'fatture-fornitori' && <input data-guida={registroTab === 'preventivi' ? 'pr-filtro-file' : undefined}
          placeholder={
            registroTab === 'preventivi'
              ? 'Cantiere / File'
              : registroTab === 'cantieri'
              ? 'Nome cantiere'
              : registroTab === 'rapportini'
              ? 'Operai / Cantiere'
              : registroTab === 'operai'
              ? 'Nome operaio'
              : registroTab === 'timbrature'
              ? 'Operaio / Cantiere'
              : registroTab === 'pagamenti-operai'
              ? 'Operaio / Metodo'
              : 'Filtro specifico'
          }
        />}

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>Da</span>

          <input data-guida={registroTab === 'preventivi' ? 'pr-filtro-data' : undefined}
            type="date"
            aria-label={registroTab === 'fatture-fornitori' ? 'Data fattura dal' : undefined}
            value={registroFiltroDataDa}
            onChange={(e) => setRegistroFiltroDataDa(e.target.value)}
            style={{
              padding: 10,
              borderRadius: 8,
              border: '1px solid var(--ao-border)',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>A</span>

          <input data-guida={registroTab === 'preventivi' ? 'pr-filtro-data' : undefined}
            type="date"
            aria-label={registroTab === 'fatture-fornitori' ? 'Data fattura al' : undefined}
            value={registroFiltroDataA}
            onChange={(e) => setRegistroFiltroDataA(e.target.value)}
            style={{
              padding: 10,
              borderRadius: 8,
              border: '1px solid var(--ao-border)',
            }}
          />
        </div>

        {registroTab === 'timbrature' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            Cantiere
            <select
              value={registroFiltroCantiere}
              onChange={(e) => setRegistroFiltroCantiere(e.target.value)}
              style={{ padding: 10, borderRadius: 8, border: '1px solid var(--ao-border)' }}
            >
              <option value="">Tutti i cantieri</option>
              {cantieriRegistroDisponibili.map((cantiere) => (
                <option key={cantiere} value={cantiere}>{cantiere}</option>
              ))}
            </select>
          </label>
        )}

        <button data-guida={registroTab === 'preventivi' ? 'pr-reset' : undefined} data-visual-action="secondary"
          onClick={() => {
            if (registroTab === 'fatture-fornitori' && azzeraFiltriFornitori) return azzeraFiltriFornitori()
            setRegistroCerca('')
            setRegistroFiltroNome('')
            setRegistroFiltroDataDa('')
            setRegistroFiltroDataA('')
            setRegistroFiltroCantiere('')
          }}
          style={buttonSecondary}
        >
          Reset filtri
        </button>
      </div>}
    </>
  )
}