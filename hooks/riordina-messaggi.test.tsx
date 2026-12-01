import { expect, test } from 'claude-code/testing'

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

  const ui3 = await $.ui.mount({ ...BAND, surface: 'terminal' })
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
