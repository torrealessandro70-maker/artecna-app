'use client'

import BrandLogo from '../branding/BrandLogo'
import { IconaApp } from '../design/IconaApp'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { supabase } from '../../lib/supabaseClient'

type Props = {
  emailLogin: string
  passwordLogin: string
  mostraPassword: boolean
  inputStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
  setEmailLogin: (value: string) => void
  setPasswordLogin: (value: string) => void
  setMostraPassword: (value: boolean) => void
  login: () => void
  registrati: () => void
}

export default function LoginForm({
  emailLogin,
  passwordLogin,
  mostraPassword,
  inputStyle,
  buttonPrimary,
  buttonSecondary,
  setEmailLogin,
  setPasswordLogin,
  setMostraPassword,
  login,
  registrati,
}: Props) {
  const [recuperoPassword, setRecuperoPassword] = useState(false)
  const [emailRecupero, setEmailRecupero] = useState('')
  const [invioRecupero, setInvioRecupero] = useState(false)
  const [messaggioRecupero, setMessaggioRecupero] = useState('')
  const [erroreRecupero, setErroreRecupero] = useState('')

  const apriRecuperoPassword = () => {
    setEmailRecupero(emailLogin)
    setMessaggioRecupero('')
    setErroreRecupero('')
    setRecuperoPassword(true)
  }

  const tornaAlLogin = () => {
    setRecuperoPassword(false)
    setMessaggioRecupero('')
    setErroreRecupero('')
  }

  const inviaRecuperoPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = emailRecupero.trim()

    if (!email) {
      setErroreRecupero('Inserisci il tuo indirizzo email.')
      return
    }

    setInvioRecupero(true)
    setErroreRecupero('')
    setMessaggioRecupero('')

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email)
      if (error) {
        setErroreRecupero('Non è stato possibile inviare il link. Riprova tra poco.')
        return
      }

      setMessaggioRecupero(
        'Se l’email è registrata, riceverai un link per reimpostare la password.'
      )
    } catch {
      setErroreRecupero('Non è stato possibile inviare il link. Riprova tra poco.')
    } finally {
      setInvioRecupero(false)
    }
  }

  const stileCampo: CSSProperties = {
    ...inputStyle,
    width: '100%',
    minHeight: 50,
    margin: 0,
    padding: '12px 14px',
    border: '1px solid var(--ao-border)',
    borderRadius: 'var(--ao-radius-small)',
    background: 'var(--ao-surface)',
    color: 'var(--ao-text)',
    fontSize: 'max(16px, 1rem)',
  }

  return (
    <main className="ao-portale">
      <section className="ao-portale-scheda" aria-labelledby="titolo-login">
        <header className="ao-portale-testata">
          <BrandLogo />
          <h1 id="titolo-login"><IconaApp nome="Lock" /> ARTECNA OS</h1>
          <p>Sistema operativo per imprese edili</p>
        </header>

        {recuperoPassword ? (
          <form onSubmit={(event) => void inviaRecuperoPassword(event)}>
            <h2 className="ao-portale-recupero"><IconaApp nome="Lock" /> Recupera password</h2>
            <p style={{ margin: '0 0 18px', color: 'var(--ao-muted)', lineHeight: 1.5 }}>
              Inserisci l’email associata al tuo account.
            </p>

            <label style={{ display: 'grid', gap: 7, fontWeight: 700 }}>
              Email
              <input
                type="email"
                value={emailRecupero}
                onChange={(event) => setEmailRecupero(event.target.value)}
                autoComplete="email"
                autoFocus
                required
                style={stileCampo}
              />
            </label>

            {messaggioRecupero && (
              <div
                role="status"
                style={{
                  marginTop: 16,
                  padding: 12,
                  border: '1px solid var(--ao-positive)',
                  borderRadius: 10,
                  background: 'var(--ao-positive-bg)',
                  color: 'var(--ao-positive)',
                  lineHeight: 1.45,
                }}
              >
                {messaggioRecupero}
              </div>
            )}

            {erroreRecupero && (
              <div
                role="alert"
                style={{
                  marginTop: 16,
                  padding: 12,
                  border: '1px solid var(--ao-negative)',
                  borderRadius: 10,
                  background: 'var(--ao-negative-bg)',
                  color: 'var(--ao-negative)',
                }}
              >
                {erroreRecupero}
              </div>
            )}

            <button
              type="submit"
              disabled={invioRecupero}
              className="ao-portale-primario"
              style={{ ...buttonPrimary, marginTop: 18 }}
            >
              {invioRecupero ? 'Invio in corso...' : 'Invia link di recupero'}
            </button>

            <button
              type="button"
              onClick={tornaAlLogin}
              className="ao-portale-secondario"
              style={{ ...buttonSecondary, marginTop: 10 }}
            >
              Torna al login
            </button>
          </form>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              login()
            }}
          >
            <div style={{ display: 'grid', gap: 16 }}>
              <label style={{ display: 'grid', gap: 7, fontWeight: 700 }}>
                Email
                <input
                  type="email"
                  value={emailLogin}
                  onChange={(event) => setEmailLogin(event.target.value)}
                  autoComplete="email"
                  required
                  style={stileCampo}
                />
              </label>

              <label style={{ display: 'grid', gap: 7, fontWeight: 700 }}>
                Password
                <div style={{ position: 'relative' }}>
                  <input
                    type={mostraPassword ? 'text' : 'password'}
                    value={passwordLogin}
                    onChange={(event) => setPasswordLogin(event.target.value)}
                    autoComplete="current-password"
                    required
                    style={{ ...stileCampo, paddingRight: 62 }}
                  />
                  <button
                    type="button"
                    onClick={() => setMostraPassword(!mostraPassword)}
                    className="ao-portale-occhio"
                    aria-label={mostraPassword ? 'Nascondi password' : 'Mostra password'}
                    style={{
                      position: 'absolute',
                      top: '50%',
                      right: 6,
                      width: 46,
                      height: 46,
                      transform: 'translateY(-50%)',
                      border: 0,
                      borderRadius: 10,
                      background: 'transparent',
                      color: 'var(--ao-muted)',
                      fontSize: 20,
                      cursor: 'pointer',
                    }}
                  >
                    {mostraPassword ? <IconaApp nome="EyeOff" /> : <IconaApp nome="Eye" />}
                  </button>
                </div>
              </label>
            </div>

            <button
              type="button"
              className="ao-portale-link"
              onClick={apriRecuperoPassword}
              style={{
                display: 'block',
                margin: '12px 0 0 auto',
                padding: '8px 2px',
                border: 0,
                background: 'transparent',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Password dimenticata?
            </button>

            <button
              type="submit"
              className="ao-portale-primario"
              style={{ ...buttonPrimary, marginTop: 12 }}
            >
              Accedi
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                margin: '14px 0',
                color: 'var(--ao-muted)',
                fontSize: 13,
              }}
            >
              <span style={{ height: 1, flex: 1, background: 'var(--ao-divider)' }} />
              oppure
              <span style={{ height: 1, flex: 1, background: 'var(--ao-divider)' }} />
            </div>

            <button
              type="button"
              onClick={registrati}
              className="ao-portale-secondario"
              style={{ ...buttonSecondary }}
            >
              Registrati
            </button>
          </form>
        )}
      </section>
    </main>
  )
}
