'use client'
import { useModulo } from './avvio/ModuliAbbonamento'
import { moduloPagina } from '../hooks/useNavigazionePiano'
import { useChiamate } from '../hooks/useChiamate'
import PersonalizzaVoci from '../navigation/PersonalizzaVoci'
import { useDisposizione, visibili } from '../navigation/disposizione'
import { vociRegistro } from '../navigation/vociRegistro'
import { IconaApp } from '../design/IconaApp'
import { FileText, Building2, ClipboardList, Users, Clock3, CreditCard, ReceiptText, Phone, CalendarClock, type LucideIcon } from 'lucide-react'

import type { CSSProperties } from 'react'

const icone: Record<string, LucideIcon> = {
  preventivi: FileText, cantieri: Building2, rapportini: ClipboardList, operai: Users,
  timbrature: Clock3, 'pagamenti-operai': CreditCard, 'fatture-fornitori': FileText,
  'fatture-emesse': ReceiptText, interventi: Phone, manutenzioni: CalendarClock,
}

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
  const incluso = useModulo()
  const voci = vociRegistro(!!chiamate?.abilitato && !chiamate.errore.includes('titolare')).filter(v => incluso(moduloPagina(v.id)))
  const { prefs, save } = useDisposizione('registro')
  const elenco = visibili(voci, prefs)
  const nascosta = voci.find(v => v.id === registroTab && prefs.nascoste.includes(v.id))
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}><IconaApp nome="BookOpen" /> Registro dati</h2>
        <PersonalizzaVoci area="registro" voci={voci} />
      </div>
      {nascosta ? (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <span role="status">La voce «{nascosta.nome}» è nascosta. La scheda è aperta per questa visita.</span>
          <button type="button" style={buttonSecondary} onClick={() => save({
            ...prefs, nascoste: prefs.nascoste.filter(id => id !== nascosta.id),
          })}>Mostra nel Registro</button>
        </div>
      ) : elenco.length === 0 ? (
        <p role="status">Tutte le voci sono nascoste. Usa «Personalizza Registro» per scegliere quali mostrare.</p>
      ) : registroTab === 'registro' && <p role="status">Scegli una voce del Registro.</p>}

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
        {elenco.map(({ id: key, nome: label }) => {
          const Icon = icone[key]
          return <button type="button"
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
        })}
      </div>

      {!['registro', 'operai', 'fatture-emesse', 'interventi', 'manutenzioni'].includes(registroTab) && <div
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