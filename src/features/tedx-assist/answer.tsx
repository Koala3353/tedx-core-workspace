import type { ReactNode } from 'react'
import type { AssistSource } from './api'

/*
 * TEDxAssist answers are markdown with a fixed tail:
 *   body … [[1]](url#:~:text=…)
 *   ---  ### Sources  1. [Title](url)
 *   ---  ### Potential Follow-Up Questions  - …
 *   ---  ### Background Reading  - [Title](url) — note
 * splitAnswer() takes the tail apart; <Markdown> renders the body as React elements. Nothing is ever
 * set as HTML, so model output cannot inject markup. Links must be http(s) and open in a new tab.
 */

export type SplitAnswer = { body: string; sources: AssistSource[]; followUps: string[] }

const SECTION = /^\s*(?:#{1,4}\s*|\*\*)?\s*(sources|references|potential follow-up questions|possible follow-up questions|follow-up questions|go deeper|explore deeper|background reading|further reading)\s*:?\s*(?:\*\*)?\s*$/i
const LINK = /\[([^\]\n]{1,300})\]\((\S{1,2000}?)\)/g

export function safeUrl(raw: string): string | null {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.toString()
  } catch { return null }
}
const pageKey = (url: string) => { try { const u = new URL(url); u.hash = ''; return u.toString() } catch { return url } }

export function splitAnswer(text: string, citations: AssistSource[] = []): SplitAnswer {
  const lines = text.replace(/\r\n?/g, '\n').replace(/^(Researched for \d+ seconds\.\s*)+/, '').split('\n')
  const body: string[] = []
  const sources: AssistSource[] = []
  const followUps: string[] = []
  const seen = new Set<string>()
  const addSource = (title: string, url: string | null) => {
    if (!url) return
    const key = pageKey(url)
    if (seen.has(key)) return
    seen.add(key)
    sources.push({ title: title.trim() || new URL(url).hostname, url })
  }
  let section: string | null = null
  for (const line of lines) {
    const head = SECTION.exec(line)
    if (head) { section = head[1].toLowerCase(); continue }
    if (section === null) { body.push(line); continue }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line) || !line.trim()) continue
    if (/sources|references|reading/.test(section)) {
      for (const m of line.matchAll(LINK)) addSource(m[1], safeUrl(m[2]))
    } else {
      const item = line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim()
      if (item && item.length <= 300 && followUps.length < 4) followUps.push(item)
    }
  }
  // Trailing rules left behind by the removed sections.
  while (body.length && /^\s*(-{3,}|\*{3,})?\s*$/.test(body[body.length - 1])) body.pop()
  // The answer's own Sources list is what it cited; the retrieval list is the fallback.
  if (!sources.length) for (const c of citations) addSource(c.title, safeUrl(c.url))
  return { body: body.join('\n'), sources: sources.slice(0, 12), followUps }
}

/** Plain text for "Copy answer": markdown links become "Title (url)", references become [n]. */
export function plainAnswer(split: SplitAnswer): string {
  const text = split.body
    .replace(/\[\[(\d{1,3})\]\]\((\S+?)\)/g, '[$1]')
    .replace(LINK, (_m, title: string, url: string) => `${title} (${url.replace(/#:~:.*$/, '')})`)
    .replace(/^#{1,6}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\W)[*_](\S[^*_]*?)[*_](?=\W|$)/g, '$1$2').trim()
  const sources = split.sources.length ? '\n\nSources\n' + split.sources.map((s, i) => `${i + 1}. ${s.title}: ${s.url}`).join('\n') : ''
  return text + sources + '\n\nFrom TEDxAssist (Composium.ai). Check with the official TEDx rules.'
}

/* ── Rendering ─────────────────────────────────────────────────────────────── */

type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h'; level: number; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'hr' }

function blocks(source: string): Block[] {
  const out: Block[] = []
  const lines = source.split('\n')
  let para: string[] = []
  const flush = () => { if (para.length) { out.push({ kind: 'p', text: para.join(' ') }); para = [] } }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      flush()
      const code: string[] = []
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i])
      out.push({ kind: 'code', text: code.join('\n') })
      continue
    }
    if (!line.trim()) { flush(); continue }
    const heading = /^\s*(#{1,6})\s+(.*)$/.exec(line)
    if (heading) { flush(); out.push({ kind: 'h', level: heading[1].length, text: heading[2].replace(/\s*#+\s*$/, '') }); continue }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); out.push({ kind: 'hr' }); continue }
    const bullet = /^\s*(?:([-*+])|(\d{1,3})[.)])\s+(.*)$/.exec(line)
    if (bullet) {
      flush()
      const kind = bullet[1] ? 'ul' : 'ol'
      const last = out[out.length - 1]
      if (last && last.kind === kind) last.items.push(bullet[3])
      else out.push({ kind, items: [bullet[3]] })
      continue
    }
    const quote = /^\s*>\s?(.*)$/.exec(line)
    if (quote) { flush(); out.push({ kind: 'quote', text: quote[1] }); continue }
    // A continuation line of a list item.
    const last = out[out.length - 1]
    if (!para.length && last && (last.kind === 'ul' || last.kind === 'ol') && /^\s{2,}\S/.test(line)) { last.items[last.items.length - 1] += ' ' + line.trim(); continue }
    para.push(line.trim())
  }
  flush()
  // No leading or doubled rules.
  return out.filter((b, i, all) => b.kind !== 'hr' || (i > 0 && i < all.length - 1 && all[i - 1].kind !== 'hr'))
}

const INLINE = /\[\[(\d{1,3})\]\]\((\S{1,2000}?)\)|\[([^\]\n]{1,300})\]\((\S{1,2000}?)\)|\*\*([^*\n]+?)\*\*|`([^`\n]+)`|(?<![\w*])[*_]([^*_\n]+?)[*_](?![\w*])|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g

export function Inline({ text }: { text: string }): ReactNode {
  const parts: ReactNode[] = []
  let at = 0, key = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) parts.push(text.slice(at, m.index))
    at = m.index + m[0].length
    const k = key++
    if (m[1]) {
      const url = safeUrl(m[2])
      parts.push(url ? <a key={k} className="ask-ref" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Source ${m[1]}`}>{m[1]}</a> : `[${m[1]}]`)
    } else if (m[3]) {
      const url = safeUrl(m[4])
      parts.push(url ? <a key={k} href={url} target="_blank" rel="noopener noreferrer"><Inline text={m[3]} /></a> : m[3])
    } else if (m[5]) parts.push(<strong key={k}><Inline text={m[5]} /></strong>)
    else if (m[6]) parts.push(<code key={k}>{m[6]}</code>)
    else if (m[7]) parts.push(<em key={k}>{m[7]}</em>)
    else if (m[8]) { const url = safeUrl(m[8]); parts.push(url ? <a key={k} href={url} target="_blank" rel="noopener noreferrer">{new URL(url).hostname}</a> : m[8]) }
  }
  if (at < text.length) parts.push(text.slice(at))
  return <>{parts}</>
}

export function Markdown({ text }: { text: string }) {
  return <>{blocks(text).map((block, i) => {
    switch (block.kind) {
      case 'h': return block.level <= 2 ? <h3 key={i}><Inline text={block.text} /></h3> : <h4 key={i}><Inline text={block.text} /></h4>
      case 'ul': return <ul key={i}>{block.items.map((item, j) => <li key={j}><Inline text={item} /></li>)}</ul>
      case 'ol': return <ol key={i}>{block.items.map((item, j) => <li key={j}><Inline text={item} /></li>)}</ol>
      case 'code': return <pre key={i}><code>{block.text}</code></pre>
      case 'quote': return <blockquote key={i}><Inline text={block.text} /></blockquote>
      case 'hr': return <hr key={i} />
      default: return <p key={i}><Inline text={block.text} /></p>
    }
  })}</>
}
