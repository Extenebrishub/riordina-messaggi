import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Flow } from '../types'
import { accesa } from './interruttore'

// Il nome nel file comune degli interruttori (quadro comandi).
const MOD = 'riordina-messaggi'

const IDLE: Flow = {
  phase: 'idle',
  original: '',
  questions: [],
  answers: '',
  brief: '',
  error: '',
}

// Cambiare il tag quando cambiano i campi di Flow: scarta i valori vecchi.
const flow = atom({ plugin: 'riordina-messaggi', key: 'flow' } as const, IDLE, {
  shape: 'flow-1',
})

// Origini che non sono la persona: queste passano sempre senza toccarle.
const NOT_PERSON = new Set([
  'plugin',
  'task-notification',
  'scheduled-trigger',
  'peer',
  'peer-send-message',
  'projects-relay',
  'channel',
  'coordinator',
  'observer',
  'observer-activity',
  'auto-continuation',
])

const MODEL = 'sonnet'

// Messaggi che arrivano con l'origine della persona ("composer") ma non li ha scritti lei.
// Nell'app desktop gli avvisi "la sessione ha finito un turno" arrivano come composer
// e iniziano con <system-reminder>. I messaggi di un'altra chat arrivano come peer
// (già lasciati passare). La frase "Incarico della Regia" in testa è quella con cui una
// chat che coordina le altre apre i suoi incarichi: è una riserva, se l'origine si perde.
// Quando una chat ne apre un'altra senza passarle la conversazione (contesto "fresh"), il
// primo messaggio della chat nuova arriva senza origine e l'app lo fa iniziare con la riga
// "Background (from the session that started this one):", prima del testo dell'incarico.
// Quella riga la scrive l'app, non una persona: basta guardare l'inizio, così un messaggio
// lungo scritto a mano viene ancora trattenuto.
const INIZI_NON_PERSONA = [
  '<system-reminder>',
  '<cross-session-message',
  '<side-sessions-event',
  'Incarico della Regia',
  'Background (from the session that started this one)',
]

export function nonScrittoDallaPersona(text: string): boolean {
  const inizio = text.trimStart()
  return INIZI_NON_PERSONA.some(p => inizio.startsWith(p))
}

const QUESTIONS_SYSTEM = `Sei un assistente che aiuta a trasformare uno sfogo di pensieri (un messaggio lungo e disordinato, spesso dettato a voce) in una richiesta chiara per Claude Code.
Leggi il messaggio e individua i 2 o 3 punti mancanti o ambigui più importanti per svolgere bene il lavoro (per esempio: obiettivo vero, cosa non va toccato, come si capisce che è finito, priorità).
Rispondi SOLO con un array JSON di 2 o 3 domande brevi, in italiano semplice, senza altro testo. Esempio: ["Domanda uno?", "Domanda due?"]
Se il messaggio è già chiarissimo, rispondi [].`

const BRIEF_SYSTEM = `Sei un assistente che riscrive uno sfogo di pensieri (messaggio lungo e disordinato) in una richiesta chiara per Claude Code.
Usa il messaggio originale e le eventuali risposte alle domande. Non inventare requisiti: se qualcosa non è detto, non aggiungerlo.
Scrivi in italiano, in prima persona come se scrivesse l'utente, con esattamente queste quattro sezioni:

**Il lavoro:** cosa va fatto, in modo concreto.
**Il perché:** lo scopo, a cosa serve.
**I paletti:** cosa non toccare, cosa evitare, vincoli.
**Quando è finito:** come si verifica che il lavoro è completo.

Mantieni tutti i dettagli utili dell'originale (nomi di file, cartelle, numeri). Niente introduzioni né conclusioni: solo le quattro sezioni.`

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

function parseQuestions(text: string): string[] | null {
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) return null
  try {
    const list: unknown = JSON.parse(match[0])
    if (!Array.isArray(list)) return null
    return list
      .filter((q): q is string => typeof q === 'string' && q.trim() !== '')
      .slice(0, 3)
  } catch {
    return null
  }
}

// Il motivo del mancato risultato, detto in italiano.
const MOTIVI: Record<string, string> = {
  'api-error': 'errore del servizio',
  'empty-reply': 'risposta vuota',
  aborted: 'tempo scaduto o annullato',
}

function motivo(reason: string): string {
  return MOTIVI[reason] ?? 'errore sconosciuto'
}

async function reset($: EngineInterface) {
await update($, flow, () => IDLE)
}

async function askQuestions($: EngineInterface) {
  const now = await read($, flow)
  await update($, flow, (f): Flow => ({ ...f, phase: 'asking', error: '' }))
  const reply = await $.model.complete({
    model: MODEL,
    system: QUESTIONS_SYSTEM,
    prompt: now.original,
    maxTokens: 600,
    timeoutMs: 90_000,
  })
  if (!reply.isAnswered) {
    await update($, flow, (f): Flow => ({
      ...f,
      phase: 'offer',
      error: `Il modello non ha risposto (${motivo(reply.reason)}). Riprova o invialo così.`,
    }))
    return
  }
  const questions = parseQuestions(reply.text)
  if (questions === null || questions.length === 0) {
    // Nessuna domanda utile: si passa diretti alla riscrittura.
    await writeBrief($, '')
    return
  }
  await update($, flow, (f): Flow => ({ ...f, phase: 'questions', questions }))
}

async function writeBrief($: EngineInterface, answers: string) {
  const now = await read($, flow)
  await update($, flow, (f): Flow => ({ ...f, phase: 'writing', answers, error: '' }))
  const qa =
    now.questions.length > 0 && answers.trim() !== ''
      ? `\n\nDomande fatte:\n${now.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\nRisposte dell'utente:\n${answers}`
      : ''
  const reply = await $.model.complete({
    model: MODEL,
    system: BRIEF_SYSTEM,
    prompt: `Messaggio originale:\n${now.original}${qa}`,
    maxTokens: 2000,
    timeoutMs: 120_000,
  })
  if (!reply.isAnswered) {
    await update($, flow, (f): Flow => ({
      ...f,
      phase: f.questions.length > 0 ? 'questions' : 'offer',
      error: `Il modello non ha risposto (${motivo(reply.reason)}). Riprova.`,
    }))
    return
  }
  await update($, flow, (f): Flow => ({
    ...f,
    phase: 'review',
    brief: reply.text.trim(),
  }))
}

async function send($: EngineInterface, text: string) {
  await reset($)
  await $.prompt.submit({ text })
}

async function putInBox($: EngineInterface, text: string) {
  const filled = await $.prompt.fill({ text, mode: 'replace' })
  if (filled.isFilled || filled.refusal === 'unanswered') {
    await reset($)
    return
  }
  const copied = await $.ui.copy({ text })
  $.ui.toast(
    copied.isCopied
      ? 'Non riesco a scrivere nella casella: il testo è stato copiato, incollalo tu.'
      : 'Non riesco a scrivere nella casella né a copiare il testo.',
  )
}

export const register: Register = (on, options) => {
  const configured = Number((options as { minWords?: unknown })?.minWords)
  const minWords =
    Number.isFinite(configured) && configured > 0 ? configured : 120

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'riordina',
      description:
        'Riordina il prossimo messaggio anche se è corto (scrivi /riordina seguito dal testo)',
    })
    return next(e)
  })

  on('command.run', { command: 'riordina' }, async ($, e) => {
    if (!(await accesa($, MOD))) {
      return { text: 'Riordina messaggi è spenta dal quadro comandi: riaccendila con /quadro.' }
    }
    const text = e.args.trim()
    if (text === '') {
      return {
        text: 'Scrivi /riordina seguito dal messaggio da riordinare.',
      }
    }
    await update($, flow, (): Flow => ({ ...IDLE, phase: 'offer', original: text }))
    void askQuestions($)
    return { text: 'Messaggio trattenuto: preparo le domande.' }
  })

  on('prompt.submit', async ($, e, next) => {
    if (
      e.command ||
      e.isMeta ||
      NOT_PERSON.has(e.origin?.kind ?? '') ||
      nonScrittoDallaPersona(e.text)
    ) {
      return next(e)
    }

    const now = await read($, flow)
    const acceso = await accesa($, MOD)

    // Fase domande: quello che la persona scrive sono le risposte.
    if (now.phase === 'questions' && acceso) {
      void writeBrief($, e.text)
      return { drop: 'Riordino: risposte ricevute, sto riscrivendo il messaggio.' }
    }

    // Spenta dal quadro comandi: il messaggio passa così com'è, nessuna chiamata al modello.
    if (!acceso) {
      if (now.phase !== 'idle') await reset($)
      return next(e)
    }

    // Occupato a chiamare il modello: lascio passare e chiudo il giro.
    if (now.phase !== 'idle') {
      await reset($)
    }

    if (countWords(e.text) < minWords) {
      return next(e)
    }

    await update($, flow, (): Flow => ({ ...IDLE, phase: 'offer', original: e.text }))
    return {
      drop: 'Riordino: messaggio lungo trattenuto. Scegli cosa fare nella barra sopra la casella.',
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const f = await read($, flow)
    if (f.phase === 'idle' || e.props.hasSurvey || !(await accesa($, MOD))) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const words = countWords(f.original)

    const error = f.error !== '' && <Text color="red">{f.error}</Text>

    if (f.phase === 'offer') {
      return (
        <Box flexDirection="column">
          <Text bold>Riordino: messaggio lungo trattenuto ({words} parole)</Text>
          <Text dimColor>
            Posso farti 2-3 domande e riscriverlo in quattro parti chiare.
          </Text>
          {error}
          <Box flexDirection="row" gap={1}>
            <Button key="ordina" label="Riordinalo" hotkey="1" onPress={() => askQuestions($)} />
            <Button key="cosi" label="Invialo così" hotkey="2" onPress={() => send($, f.original)} />
            <Button
              key="annulla"
              label="Rimettilo nella casella"
              hotkey="3"
              onPress={() => putInBox($, f.original)}
            />
          </Box>
        </Box>
      )
    }

    if (f.phase === 'asking' || f.phase === 'writing') {
      return (
        <Box flexDirection="column">
          <Text bold>
            Riordino: {f.phase === 'asking' ? 'preparo le domande…' : 'riscrivo il messaggio…'}
          </Text>
          <Button key="annulla" label="Annulla" onPress={() => putInBox($, f.original)} />
        </Box>
      )
    }

    if (f.phase === 'questions') {
      return (
        <Box flexDirection="column">
          <Text bold>Riordino: rispondi nella casella e premi Invio</Text>
          {f.questions.map((q, i) => (
            <Text>
              {i + 1}. {q}
            </Text>
          ))}
          <Text dimColor>Puoi rispondere a tutte insieme, anche in poche parole.</Text>
          {error}
          <Box flexDirection="row" gap={1}>
            <Button key="salta" label="Salta le domande" hotkey="1" onPress={() => writeBrief($, '')} />
            <Button key="cosi" label="Invia l'originale" hotkey="2" onPress={() => send($, f.original)} />
            <Button
              key="annulla"
              label="Annulla"
              hotkey="3"
              onPress={() => putInBox($, f.original)}
            />
          </Box>
        </Box>
      )
    }

    // Fase di controllo del messaggio riscritto.
    return (
      <Box flexDirection="column">
        <Text bold>Riordino: ecco il messaggio riordinato</Text>
        <Text>{f.brief}</Text>
        <Box flexDirection="row" gap={1}>
          <Button key="invia" label="Invia" hotkey="1" onPress={() => send($, f.brief)} />
          <Button
            key="modifica"
            label="Modificalo nella casella"
            hotkey="2"
            onPress={() => putInBox($, f.brief)}
          />
          <Button key="cosi" label="Invia l'originale" hotkey="3" onPress={() => send($, f.original)} />
          <Button
            key="annulla"
            label="Annulla"
            hotkey="4"
            onPress={() => putInBox($, f.original)}
          />
        </Box>
      </Box>
    )
  })
}
