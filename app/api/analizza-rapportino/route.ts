import { misuraAI } from '../../../lib/misuraAI.server'
import OpenAI from 'openai'
import { NextResponse } from 'next/server'
import { sessioneRapportinoAI } from './sessione'

export async function POST(req: Request) {
  try {
    const accesso = await sessioneRapportinoAI(req)
    if (accesso.status !== 200) {
      return NextResponse.json({ error: accesso.status === 503 ? 'Verifica accesso non disponibile' : 'Accesso aziendale richiesto' }, { status: accesso.status })
    }
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    const { testo, cantieri, operai, modello } = await req.json()

    const modelloUsato = modello || 'gpt-4.1-mini'

    const completion = await openai.chat.completions.create({
      model: modelloUsato,
      messages: [
        {
          role: 'system',
          content: `
Sei un assistente per un gestionale edile.
Dal testo parlato devi estrarre i campi di un rapportino giornaliero.

Rispondi SOLO in JSON valido con questi campi:
{
  "cantiere": "",
  "data": "",
  "ore": "",
  "note": "",
  "operai": "",
  "materiali": "",
  "costoMateriali": ""
}

Se non trovi un dato, lascia stringa vuota.
Usa solo cantieri presenti nella lista se riconosci il nome.
`,
        },
        {
          role: 'user',
          content: `
Testo parlato:
${testo}

Cantieri disponibili:
${cantieri.join(', ')}

Operai disponibili:
${operai.join(', ')}
`,
        },
      ],
      temperature: 0.2,
    })

    misuraAI(accesso.utente)(completion)

    const { error: erroreUtilizzoAi } = await accesso.supabase
      .from('utilizzo_ai')
      .insert([
        {
          tipo: 'rapportino',
          modello: modelloUsato,
          token_input: completion.usage?.prompt_tokens || 0,
          token_output: completion.usage?.completion_tokens || 0,
          costo_stimato: 0,
        },
      ])

    if (erroreUtilizzoAi) console.error('Registrazione utilizzo AI non riuscita')

    const contenuto = completion.choices[0]?.message?.content || '{}'
    const json = JSON.parse(contenuto)

    return NextResponse.json(json)
  } catch {
    return NextResponse.json(
      { error: 'Errore analisi rapportino' },
      { status: 500 }
    )
  }
}
