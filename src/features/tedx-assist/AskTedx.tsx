import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { ArrowUp, ExternalLink, MessageCircleQuestion, RotateCcw, Sparkles, Square } from 'lucide-react'
import { Button, CopyButton, Sheet, announce } from '../../components/stage'
import { useShellServices } from '../../app/shellServices'
import { MAX_QUESTION, type AssistFailure, type TedxAssistApi } from './api'
import { Markdown, plainAnswer, splitAnswer } from './answer'
import { createTedxAssistMock } from './mock'
import { ask, closeAskTedx, newChat, openAskTedx, retryLast, setDraft, stopAnswer, takeQueued, useAskTedx, type AssistMessage } from './store'
import './ask-tedx.css'

/*
 * Ask TEDx: a small chat with TEDxAssist, an outside AI for TEDx organizers by Composium.ai.
 * <AskTedxHost/>    mount once in the shell; it owns the sheet (full screen on phones, dialog on desktop).
 * <AskTedxCard/>    the entry point on Help: what it is, example prompts, "Ask a question".
 * <AskTedxLauncher/> optional floating button for wide screens.
 * openAskTedx()     opens it from anywhere (palette, menus).
 */

export const NOTICE = "Answers come from TEDxAssist, an outside AI by Composium.ai, so double-check them with the official TEDx rules and don't share private details."
export const EXAMPLES = [
  'How long can a TEDx talk be?',
  'Can we charge for TEDx tickets?',
  'What are the rules for sponsors at a TEDx event?',
  'Can a speaker promote their book or business?',
]

type WithAssist = { tedxAssist?: TedxAssistApi }
let previewMock: TedxAssistApi | undefined

/** The live api from the gateway; in development without one, the offline mock (persona harness). */
export function useAssistApi(api?: TedxAssistApi): TedxAssistApi | undefined {
  const { gateway } = useShellServices()
  const live = api ?? (gateway as WithAssist | undefined)?.tedxAssist
  if (live) return live
  if (import.meta.env.DEV) return previewMock ??= createTedxAssistMock()
  return undefined
}

function minutes(seconds?: number) {
  const m = Math.max(1, Math.ceil((seconds ?? 60) / 60))
  return m === 1 ? 'a minute' : `${m} minutes`
}
export function failureText(code: AssistFailure, retryAfter?: number): string {
  switch (code) {
    case 'limited': return `You've asked 20 questions this hour. You can ask again in ${minutes(retryAfter)}.`
    case 'busy': return `TEDxAssist is busy right now. Please try again in ${minutes(retryAfter)}.`
    case 'too_long': return `That question is too long, so keep it under ${MAX_QUESTION.toLocaleString('en-US')} characters.`
    case 'denied': return "Ask TEDx is for workspace members. If you are one, sign out and back in, then try again."
    case 'timeout': return 'TEDxAssist took too long to answer. Try again, or ask a shorter question.'
    case 'cut_off': return 'The answer stopped partway through. Please try again.'
    case 'offline': return "You're offline, so connect to the internet and try again."
    default: return "TEDxAssist isn't answering right now. Please try again in a few minutes."
  }
}
const retryable = (code: AssistFailure) => code !== 'limited' && code !== 'too_long' && code !== 'denied'

/* ── Host and sheet ───────────────────────────────────────────────────────────── */

export function AskTedxHost({ api }: { api?: TedxAssistApi }) {
  const { open } = useAskTedx()
  const resolved = useAssistApi(api)
  const field = useRef<HTMLTextAreaElement>(null)
  // Type straight away with a keyboard and mouse; on touch, focus the title so the keyboard stays down.
  const fine = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  return <Sheet open={open} onClose={closeAskTedx} initialFocus={fine ? field : undefined} title={<span className="ask-title"><Sparkles size={18} strokeWidth={1.9} aria-hidden="true" />Ask TEDx</span>}
    className="ask-sheet" footer={<Composer api={resolved} field={field} />}>
    <Conversation api={resolved} />
  </Sheet>
}

function Conversation({ api }: { api?: TedxAssistApi }) {
  const { messages, busy, open } = useAskTedx()
  const end = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  // Example prompts and openAskTedx({ ask }) start a question once the sheet is open.
  useEffect(() => {
    if (!open) return
    const queued = takeQueued()
    if (queued) void ask(api, queued)
  }, [open, api])

  // Follow the answer while it streams, unless the person scrolled up to read.
  useEffect(() => {
    const scroller = end.current?.closest('.st-sheet__body')
    if (!scroller) return
    const onScroll = () => { stick.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80 }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [open])
  const last = messages[messages.length - 1]
  const lastSize = last ? (last.final ?? last.text).length + (last.status ?? '').length + last.state.length : 0
  useLayoutEffect(() => {
    if (!stick.current) return
    end.current?.scrollIntoView({ block: 'end', behavior: 'auto' })
  }, [messages.length, lastSize])
  useEffect(() => { if (last?.role === 'user') stick.current = true }, [last?.id, last?.role])

  // One announcement per finished answer, not per token.
  const announced = useRef(0)
  useEffect(() => {
    if (!last || last.role !== 'assistant' || last.state === 'streaming' || announced.current === last.id) return
    announced.current = last.id
    announce(last.state === 'done' ? 'Answer ready' : last.state === 'stopped' ? 'Answer stopped' : failureText(last.error?.code ?? 'unavailable', last.error?.retryAfter))
  }, [last])

  return <div className="ask-chat">
    <p className="ask-notice" role="note">{NOTICE}</p>
    {messages.length === 0
      ? <div className="ask-empty">
        <p className="ask-empty__lead">Ask about TEDx rules, licences, speakers, sponsors and running your event.</p>
        <div className="ask-examples" role="group" aria-label="Example questions">
          {EXAMPLES.map(example => <button key={example} type="button" className="ask-chip press" onClick={() => void ask(api, example)}>{example}</button>)}
        </div>
      </div>
      : <ol className="ask-log" aria-label="Conversation">
        {messages.map((message, i) => <li key={message.id} className={`ask-msg ask-msg--${message.role}`}>
          {message.role === 'user'
            ? <p className="ask-bubble"><span className="visually-hidden">You asked: </span>{message.text}</p>
            : <Answer message={message} api={api} isLast={i === messages.length - 1} busy={busy} />}
        </li>)}
      </ol>}
    <div ref={end} className="ask-end" aria-hidden="true" />
  </div>
}

function Answer({ message, api, isLast, busy }: { message: AssistMessage; api?: TedxAssistApi; isLast: boolean; busy: boolean }) {
  const raw = message.final ?? message.text
  const split = useMemo(() => splitAnswer(raw, message.sources), [raw, message.sources])
  const streaming = message.state === 'streaming'
  return <article className="ask-answer" aria-busy={streaming || undefined} aria-label="TEDxAssist answer">
    {split.body.trim() ? <div className="ask-md"><Markdown text={split.body} /></div> : null}
    {streaming ? <p className="ask-status"><span className="ask-dots" aria-hidden="true"><i /><i /><i /></span>{message.status ?? 'Writing…'}</p> : null}
    {message.state === 'stopped' ? <p className="ask-note">{raw.trim() ? 'Stopped, so this answer may be incomplete.' : 'Stopped.'}</p> : null}
    {message.state === 'error' && message.error ? <div className="ask-error" role="alert">
      <p>{failureText(message.error.code, message.error.retryAfter)}</p>
      {retryable(message.error.code) && isLast ? <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => retryLast(api)}>Try again</Button> : null}
    </div> : null}
    {!streaming && split.sources.length ? <section className="ask-sources" aria-label="Sources">
      <h4>Sources</h4>
      <ol>{split.sources.map(source => <li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          <span className="ask-sources__title">{source.title}</span>
          <span className="ask-sources__host">{hostOf(source.url)}<ExternalLink size={12} aria-hidden="true" /></span>
        </a>
      </li>)}</ol>
    </section> : null}
    {message.state === 'done' && raw.trim() ? <div className="ask-actions">
      <CopyButton value={plainAnswer(split)} label="Copy answer" ariaLabel="Copy answer" spoken="Answer copied" />
    </div> : null}
    {message.state === 'done' && isLast && !busy && split.followUps.length ? <div className="ask-followups" role="group" aria-label="Ask a follow-up">
      {split.followUps.map(q => <button key={q} type="button" className="ask-chip ask-chip--sm press" onClick={() => void ask(api, q)}>{q}</button>)}
    </div> : null}
  </article>
}

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

function Composer({ api, field }: { api?: TedxAssistApi; field: RefObject<HTMLTextAreaElement | null> }) {
  const { draft, busy, messages } = useAskTedx()
  const over = draft.length > MAX_QUESTION
  const send = () => { if (!busy && draft.trim() && !over) void ask(api, draft) }
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send() }
  }
  // Grow with the text up to about five lines.
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 140) + 'px'
  }, [draft, field])
  return <div className="ask-composer">
    <div className="ask-input">
      <label className="visually-hidden" htmlFor="ask-tedx-question">Your question</label>
      <textarea id="ask-tedx-question" ref={field} rows={1} value={draft} placeholder="Ask about TEDx rules or planning" enterKeyHint="send"
        maxLength={MAX_QUESTION + 200} aria-invalid={over || undefined} aria-describedby={over || draft.length > MAX_QUESTION - 150 ? 'ask-tedx-count' : undefined}
        onChange={e => setDraft(e.target.value)} onKeyDown={keys} />
      {busy
        ? <button key="stop" type="button" className="ask-send ask-send--stop" onClick={stopAnswer} aria-label="Stop answer"><Square size={16} fill="currentColor" aria-hidden="true" /></button>
        : <button key="send" type="button" className="ask-send" onClick={send} disabled={!draft.trim() || over} aria-label="Send question"><ArrowUp size={20} strokeWidth={2.2} aria-hidden="true" /></button>}
    </div>
    <div className="ask-composer__meta">
      {messages.length ? <button type="button" className="ask-link" onClick={() => { newChat(); field.current?.focus() }}>New chat</button> : <span />}
      {draft.length > MAX_QUESTION - 150
        ? <span id="ask-tedx-count" className={`ask-count tnum${over ? ' ask-count--over' : ''}`} aria-live="polite">{draft.length.toLocaleString('en-US')} of {MAX_QUESTION.toLocaleString('en-US')}</span>
        : <span className="ask-composer__hint">Chats aren't stored, so they're gone when you reload.</span>}
    </div>
  </div>
}

/* ── Entry points ─────────────────────────────────────────────────────────────── */

/** For Help: what Ask TEDx is, three example prompts and the button that opens it. */
export function AskTedxCard() {
  return <section className="ask-card" aria-labelledby="ask-card-title">
    <div className="ask-card__head">
      <span className="ask-card__icon" aria-hidden="true"><MessageCircleQuestion size={22} strokeWidth={1.8} /></span>
      <div>
        <h2 id="ask-card-title">Ask TEDx</h2>
        <p>Quick answers about TEDx rules and running an event, from TEDxAssist, an outside AI by Composium.ai.</p>
      </div>
    </div>
    <div className="ask-examples" role="group" aria-label="Example questions">
      {EXAMPLES.slice(0, 3).map(example => <button key={example} type="button" className="ask-chip ask-chip--sm press" onClick={() => openAskTedx({ ask: example })}>{example}</button>)}
    </div>
    <Button variant="secondary" block icon={<Sparkles size={18} />} onClick={() => openAskTedx()}>Ask a question</Button>
    <p className="ask-card__note">Double-check answers with the official TEDx rules, and don't share private details.</p>
  </section>
}

/** Floating "Ask TEDx" button, bottom right on every screen (hidden while the sheet is open). */
export function AskTedxLauncher() {
  const { open } = useAskTedx()
  const hidden = useHideOnScrollDown()
  if (open) return null
  return <button type="button" className="ask-launcher press" data-hidden={hidden || undefined} onClick={() => openAskTedx()} aria-label="Ask TEDx, an outside AI">
    <Sparkles size={20} strokeWidth={1.9} aria-hidden="true" /><span className="ask-launcher__lbl">Ask TEDx</span>
  </button>
}

/**
 * Phones only (under 48rem): true except at the end of the page (where the bottom padding leaves it
 * clear of content). Larger screens always show it.
 */
function useHideOnScrollDown() {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const phone = window.matchMedia('(max-width: 47.99rem)')
    let frame = 0
    const update = () => {
      frame = 0
      const end = Math.max(0, window.scrollY) + window.innerHeight >= document.documentElement.scrollHeight - 24
      // Anywhere else it sits on top of cards and row buttons (UX simulation 2026-12), so on phones it
      // only shows at the end of the page, where the bottom padding leaves it clear. Ask TEDx is also
      // on Requests and in Find.
      setHidden(phone.matches && !end)
    }
    const check = () => { if (!frame) frame = requestAnimationFrame(update) }
    // Pages grow after their data loads without a scroll, so watch the page size too.
    const resize = new ResizeObserver(check)
    resize.observe(document.body)
    check()
    window.addEventListener('scroll', check, { passive: true })
    phone.addEventListener('change', check)
    return () => { window.removeEventListener('scroll', check); phone.removeEventListener('change', check); resize.disconnect(); cancelAnimationFrame(frame) }
  }, [])
  return hidden
}
