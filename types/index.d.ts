export type Phase =
  | 'idle'
  | 'offer'
  | 'asking'
  | 'questions'
  | 'writing'
  | 'review'

export type Flow = {
  phase: Phase
  original: string
  questions: string[]
  answers: string
  brief: string
  error: string
}

declare module 'claude-code' {
  interface PluginState {
    'riordina-messaggi': { flow: Shaped<Flow> }
  }
}
