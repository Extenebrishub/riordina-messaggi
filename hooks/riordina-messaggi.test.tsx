import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const BAND = {
  plugin: 'riordina-messaggi',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

// Un messaggio scritto dalla persona nella casella.
const typed = (text: string) => ({
  text,
  wait: false,
  origin: { kind: 'composer' } as const,
})

const LONG = Array.from({ length: 130 }, (_, i) => `parola${i}`).join(' ')

test('un messaggio corto passa senza fermarsi', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit(typed('ciao, come va?'))
  expect('text' in r && r.text).toBe('ciao, come va?')
})

test('il giro completo: trattiene, domanda, riscrive, invia', async ($, on) => {
  interruttori(on, null)
  const sent: string[] = []
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })
  let calls = 0
  on('model.complete', () => {
    calls += 1
    return { value: calls === 1
      ? { isAnswered: true, text: '["Cosa non devo toccare?", "Come capisco che è finito?"]', usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }
      : { isAnswered: true, text: '**Il lavoro:** X\n**Il perché:** Y\n**I paletti:** Z\n**Quando è finito:** W', usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } }
  })

  const held = await $.prompt.submit(typed(LONG))
  expect('drop' in held).toBe(true)
  expect(sent.length).toBe(0)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /130 parole/ }))?.text).toContain('trattenuto')
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'ordina' })
  await ui.unmount()

  const ui2 = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui2.find({ type: 'Text', text: /non devo toccare/ }))?.text).toContain('1.')
  await ui2.unmount()

  // Le risposte scritte nella casella vengono catturate, non inviate.
  const answers = await $.prompt.submit(typed('la cartella dati; quando i test passano'))
  expect('drop' in answers).toBe(true)
  expect(sent.length).toBe(0)

  // La riscrittura gira in sottofondo dopo l'invio delle risposte: si aspetta che la barra la mostri.
  let ui3 = await $.ui.mount({ ...BAND, surface: 'terminal' })
  for (let i = 0; i < 20 && !(await ui3.find({ type: 'Text', text: /Il perché/ })); i += 1) {
    await ui3.unmount()
    ui3 =await $.ui.mount({ ...BAND, surface: 'terminal' })
  }
  expect((await ui3.find({ type: 'Text', text: /Il perché/ }))?.text).toContain('Il lavoro')
  await ui3.press({ key: 'invia' })
  await ui3.unmount()

  expect(sent).toEqual(['**Il lavoro:** X\n**Il perché:** Y\n**I paletti:** Z\n**Quando è finito:** W'])

  // Dopo l'invio la barra sparisce e i messaggi corti passano di nuovo.
  const after = await $.prompt.submit(typed('grazie'))
  expect('text' in after && after.text).toBe('grazie')
})

test('Invialo così manda il testo originale', async ($, on) => {
  const sent: string[] = []
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })
  await $.prompt.submit(typed(LONG))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'cosi' })
  await ui.unmount()
  expect(sent).toEqual([LONG])
})

test('la soglia si può cambiare', { options: { minWords: 5 } }, async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit(typed('uno due tre quattro cinque sei'))
  expect('drop' in r).toBe(true)
})

// L'interruttore del quadro comandi (~/.claude/mod-italiane/interruttori.json).

function interruttori(on: On, testo: string | null) {
  mock.env(on, { USERPROFILE: '/casa' })
  on('fs.read', (_, e) => {
    const p = e.path.replace(/^[A-Za-z]:/, '').replace(/\\/g, '/')
    return (p === '/casa/.claude/mod-italiane/interruttori.json' && testo !== null
      ? { value: testo }
      : { deny: `ENOENT ${p}` }) as never
  })
}

test('spenta dal quadro comandi: il messaggio lungo passa, niente barra né modello', async ($, on) => {
  interruttori(on, '{"riordina-messaggi": false, "impegno-giusto": true}')
  let chiamate = 0
  on('model.complete', () => {
    chiamate += 1
    return { value: { isAnswered: true, text: '[]', usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } } as never
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit(typed(LONG))
  expect('text' in r && r.text).toBe(LONG)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /trattenuto/ })).toBeUndefined()
  await ui.unmount()
  expect(chiamate).toBe(0)
})

test('spenta: /riordina lo dice', async ($, on) => {
  interruttori(on, '{"riordina-messaggi": false}')
  on('command.register', () => ({ value: { command: 'riordina' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = JSON.stringify(await $.command.run({ command: 'riordina', args: 'un testo' } as never))
  expect(r).toContain('spenta dal quadro comandi')
})

test('riaccesa (true nel file): il messaggio lungo torna a fermarsi', async ($, on) => {
  interruttori(on, '{"riordina-messaggi": true}')
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit(typed(LONG))
  expect('drop' in r).toBe(true)
})

// Messaggi lunghi che non sono della persona.

test('un messaggio lungo di un’altra chat (peer) passa', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const testo = `<cross-session-message from="local_x" from-name="Coordinamento">\n${LONG}\n</cross-session-message>`
  const r = await $.prompt.submit({ text: testo, wait: false, isMeta: true, origin: { kind: 'peer' } } as never)
  expect('text' in r && r.text).toBe(testo)
})

test('l’avviso automatico di fine turno (composer + system-reminder) passa', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const testo = `<system-reminder>\nThe session "Una chat" you started finished a turn. ${LONG}\n</system-reminder>`
  const r = await $.prompt.submit(typed(testo))
  expect('text' in r && r.text).toBe(testo)
})

test('un messaggio lungo che inizia con la frase della chat di coordinamento passa', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const testo = `Incarico della Regia 99: ${LONG}`
  const r = await $.prompt.submit(typed(testo))
  expect('text' in r && r.text).toBe(testo)
})

test('il primo messaggio di una chat aperta da un’altra (riga Background, senza origine) passa', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const testo = `Background (from the session that started this one):\nUn incarico affidato.\n\nTask:\n${LONG}`
  const r = await $.prompt.submit({ text: testo, wait: false } as never)
  expect('text' in r && r.text).toBe(testo)
})

test('un messaggio lungo della persona si ferma ancora, anche se cita la riga Background a metà', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit(
    typed(`Ti spiego il problema. Background (from the session that started this one): ${LONG}`),
  )
  expect('drop' in r).toBe(true)
})

test('un messaggio lungo senza origine e senza inizi speciali si ferma ancora', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit({ text: LONG, wait: false } as never)
  expect('drop' in r).toBe(true)
})

test('un messaggio lungo della persona si ferma ancora, anche se cita la frase a metà', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit(typed(`Ho letto l'Incarico della Regia e penso che ${LONG}`))
  expect('drop' in r).toBe(true)
})
