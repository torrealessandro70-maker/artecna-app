// Server PostgreSQL temporaneo per test con connessioni concorrenti. Nessun download durante i test.
// Su Linux x64 senza PostgreSQL installato, dalla radice del progetto si può preparare il solo runtime di prova con
// npm install --prefix .run/pg-economia --no-save @embedded-postgres/linux-x64@17.6.0-beta.15
// ARTECNA_PG_BIN può indicare la cartella di PostgreSQL 17 contenente initdb, postgres e pg_ctl.
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { binPostgres, programma as eseguibile } from './binPostgres.cjs'
import { Client } from 'pg'

async function portaLocale() {
  const server = net.createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()))
  return port
}

export async function postgresLocale(t) {
  const bin = binPostgres()
  const port = await portaLocale()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artecna-ponte-'))
  const log = path.join(dir, 'server.log')
  const dati = path.join(dir, 'dati')
  const password = randomUUID()
  const filePassword = path.join(dir, 'pwfile')
  const clients = []
  function esegui(nome, args) {
    const risultato = spawnSync(path.join(bin, eseguibile(nome)), args,
      { encoding: 'utf8', windowsHide: true, timeout: 30000 })
    if (risultato.status !== 0) {
      const motivo = risultato.error?.message || risultato.stderr || risultato.stdout
      throw Error(`PostgreSQL locale, ${nome} · ${motivo}\n${fs.existsSync(log) ? fs.readFileSync(log, 'utf8').slice(-1200) : ''}`)
    }
  }

  t.after(async () => {
    await Promise.allSettled(clients.map(c => c.end()))
    if (fs.existsSync(path.join(dati, 'postmaster.pid'))) esegui('pg_ctl', ['-D', dati, '-m', 'immediate', '-w', 'stop'])
    if (path.dirname(path.resolve(dir)) !== path.resolve(os.tmpdir()) || !path.basename(dir).startsWith('artecna-ponte-'))
      throw Error('Percorso di pulizia del test non valido')
    fs.rmSync(dir, { recursive: true, force: true })
  })

  // Connessioni solo locali. Ogni test usa una porta, un cluster e una password propri.
  fs.writeFileSync(filePassword, password + '\n', { mode: 0o600 })
  esegui('initdb', ['-D', dati, '-U', 'postgres', '--auth=scram-sha-256', '--pwfile', filePassword, '--encoding=UTF8', '--locale=C'])
  fs.unlinkSync(filePassword)
  esegui('pg_ctl', ['-D', dati, '-l', log, '-o', `-h 127.0.0.1 -p ${port} -c unix_socket_directories= -F`, '-w', 'start'])
  return async function connetti() {
    const client = new Client({ host: '127.0.0.1', port, user: 'postgres', password,
      database: 'postgres', ssl: false, connectionTimeoutMillis: 5000 })
    clients.push(client)
    await client.connect()
    await client.query("SET statement_timeout='15s'")
    return client
  }
}
