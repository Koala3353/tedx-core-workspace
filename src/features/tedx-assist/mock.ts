import { TedxAssistError, type AssistTurn, type TedxAssistApi } from './api'

// Offline stand-in for the persona harness and local preview: streams canned answers in TEDxAssist's
// format. URL flags: &fail=error (service down), &fail=conflict (hourly limit), &slow=1500 (ms per step).
// Ask a question containing "limit", "busy" or "cut" to see those states.

const RULES = 'https://ted.com/tedx/before-you-apply/tedx-rules'
const answers: Array<{ match: RegExp; text: string }> = [
  { match: /ticket|charge|price|fee/i, text: `TEDx events can charge for tickets, as long as the money only covers the cost of running the event [[1]](${RULES}#:~:text=attendance%20fee).

### Summary

- **Ticket income pays for the event**, not for profit. Venue, production and catering are fair costs [[1]](${RULES}).
- **Keep prices reasonable** for your audience. TED asks organizers not to use high prices to make the event exclusive [[2]](https://help.ted.com/hc/en-us).
- Offering free or discounted seats for students is common and encouraged.

---
### Sources
1. [TEDx Rules](${RULES})
2. [TEDx organizer help](https://help.ted.com/hc/en-us)

---

### Potential Follow-Up Questions

- Can we sell merchandise at a TEDx event?
- How should we report ticket income to TED?
- Can sponsors buy blocks of tickets?
` },
  { match: /.*/, text: `TEDx talks should be **18 minutes or less** [[1]](${RULES}#:~:text=18%20minutes). Many strong talks run between 10 and 15 minutes.

### Summary

1. The 18 minute limit is a firm rule for every TEDx talk [[1]](${RULES}).
2. Shorter talks are welcome. Performances can be shorter still.
3. Plan rehearsals so speakers finish on time, with a visible countdown on the day.

> Tip: share the limit with speakers in your first email so they write to it.

---
### Sources
1. [TEDx Rules](${RULES})
2. [TEDx Speaker Guide](https://www.ted.com/participate/organize-a-local-tedx-event/tedx-organizer-guide/speakers-program/prepare-your-speaker)

---

### Potential Follow-Up Questions

- Can a TEDx event include a panel discussion?
- What are the rules for speaker slides?
` },
]

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(new DOMException('Stopped', 'AbortError')); return }
  const timer = window.setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { window.clearTimeout(timer); reject(new DOMException('Stopped', 'AbortError')) }, { once: true })
})

export function createTedxAssistMock(search: string = typeof location === 'undefined' ? '' : location.search): TedxAssistApi {
  const params = new URLSearchParams(search)
  const step = Math.min(5000, Math.max(0, Number(params.get('slow')) || 0))
  const fail = params.get('fail')
  return {
    async ask(turns: AssistTurn[], { signal, onEvent }) {
      const question = turns[turns.length - 1]?.content ?? ''
      await wait(300 + step, signal)
      if (fail === 'error' || /\bbusy\b/i.test(question)) throw new TedxAssistError(fail === 'error' ? 'unavailable' : 'busy', 60)
      if (fail === 'conflict' || /\blimit\b/i.test(question)) throw new TedxAssistError('limited', 1260)
      onEvent({ type: 'status', text: 'Searching the curated library…' })
      await wait(500 + step, signal)
      onEvent({ type: 'status', text: 'Ranking the most relevant findings…' })
      await wait(400 + step, signal)
      onEvent({ type: 'sources', sources: [{ title: 'TEDx Rules', url: RULES }] })
      const text = (answers.find(a => a.match.test(question)) ?? answers[answers.length - 1]).text
      const pieces = text.match(/[\s\S]{1,24}/g) ?? []
      for (let i = 0; i < pieces.length; i++) {
        if (/\bcut\b/i.test(question) && i > pieces.length / 3) throw new TedxAssistError('cut_off')
        onEvent({ type: 'delta', text: pieces[i] })
        await wait(28 + step / 20, signal)
      }
    },
  }
}
