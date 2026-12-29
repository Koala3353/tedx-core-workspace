import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, CalendarDays, Check, FileText, Folder, Menu as MenuIcon, MessageCircle, Mic, UserPlus } from 'lucide-react'
import { barIcons, navIcon } from '../../app/navIcons'
import { Avatar, announce } from '../../components/stage'
import { celebrate } from '../../components/celebrate/celebrate'
import { SlideConfirm } from '../../components/stage/SlideConfirm'
import type { Beat, DemoNav, Script, Screen } from './scripts'
import './demo.css'

/** `element` is null when the control already played its own finish (the slider). */
type Press = (id: string, element: HTMLElement | null) => void
type Stage = { next: string | null; done: ReadonlySet<string>; press: Press }

/** One control of the sample portal. The one to press now is lit; the others answer with a nudge towards it. */
function Hit({ id, stage, className, label, children }: { id: string; stage: Stage; className?: string; label?: string; children: ReactNode }) {
  return <button type="button" className={'demo-hit' + (className ? ' ' + className : '')} data-hit={id} data-next={stage.next === id || undefined}
    aria-label={label} onClick={event => stage.press(id, event.currentTarget)}>{children}</button>
}

/** As on the real pages: a button first, and the slider once it is pressed. It only finishes when it is the control to use now. */
function Slide({ id, stage, action, label, doneLabel }: { id: string; stage: Stage; action: string; label: string; doneLabel?: string }) {
  const [asked, setAsked] = useState(false)
  if (!asked) return <button type="button" className="demo-hit demo-btn" data-hit={id} data-next={stage.next === id || undefined}
    onClick={event => { if (stage.next === id) setAsked(true); else stage.press(id, event.currentTarget) }}>{label}</button>
  return <SlideConfirm autoFocus action={action} doneLabel={doneLabel} className="demo-slide" data-hit={id} data-next={stage.next === id || undefined}
    onConfirm={() => { if (stage.next === id) return true; stage.press(id, null); return false }} onDone={() => stage.press(id, null)} />
}

const navScreens: Record<string, Screen> = { files: 'files', approve: 'approve', committee: 'committee', committees: 'committees', setup: 'setup', more: 'more', 'event-info': 'info' }
const navOf = (screen: Screen, nav: DemoNav[]) => {
  const id = screen === 'part' ? 'my-part' : Object.keys(navScreens).find(key => navScreens[key] === screen) ?? 'overview'
  return nav.some(entry => entry.id === id) ? id : 'more'
}

/** The phone bar has its own drawn icons, so the sample shows the same ones there. */
function NavIcon({ id, bar }: { id: string; bar: boolean }) {
  const shapes = bar ? barIcons[id] : undefined, Icon = id === 'more' ? MenuIcon : navIcon(id)
  return shapes ? <svg className="demo-nav__svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    {shapes.map(({ tag: Tag, part, attrs }, index) => <Tag key={index} className={part} {...attrs} />)}
  </svg> : <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
}

/**
 * A small working copy of the portal with made-up content. The person presses the lit control, the
 * sample reacts the way the real page does, and nothing is ever saved.
 */
export function Demo({ script, nav, committee, onDone }: { script: Script; nav: DemoNav[]; committee: string; onDone: () => void }) {
  const [at, setAt] = useState(0)
  const [cheer, setCheer] = useState('')
  const [nudge, setNudge] = useState(0)
  const frame = useRef<HTMLDivElement>(null)
  const beat: Beat | undefined = script.beats[at]
  const past = script.beats.slice(0, at)
  const done = new Set(past.map(b => b.target))
  const goals = past.filter(b => b.goal).length
  const last = script.beats[script.beats.length - 1]
  // After the last press a menu entry shows the page it opened, so the demo ends where it led.
  const screen: Screen = beat?.screen ?? (last.target.startsWith('nav:') ? navScreens[last.target.slice(4)] ?? last.screen : last.screen)

  // The control under the finger or the keyboard focus goes away with each press, so focus moves to the next one.
  useEffect(() => {
    if (!at) return
    const next = frame.current?.querySelector<HTMLElement>('[data-next]')
    next?.focus({ preventScroll: true })
    next?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const press: Press = (id, element) => {
    if (!beat) return
    if (id !== beat.target) { setNudge(n => n + 1); announce(beat.say); return }
    if (beat.cheer) void celebrate(element, at === script.beats.length - 1 ? 'send' : 'create')
    setCheer(beat.cheer ?? '')
    setAt(at + 1)
    if (at === script.beats.length - 1) onDone()
  }
  const stage: Stage = { next: beat?.target ?? null, done, press }

  return <div className="demo">
    <ol className="demo-goals" aria-label="What you will try">
      {script.goals.map((goal, index) => <li key={goal} data-done={index < goals || undefined} data-now={index === goals || undefined}>
        <span className="demo-goals__mark" aria-hidden="true">{index < goals ? <Check size={14} strokeWidth={3} /> : index + 1}</span>
        <span>{goal}{index < goals ? <span className="visually-hidden"> (done)</span> : null}</span>
      </li>)}
    </ol>
    <p className="demo-say" role="status" key={'say' + at}>
      {cheer ? <span className="demo-say__cheer"><Check size={16} strokeWidth={2.5} aria-hidden="true" />{cheer}</span> : null}
      <span>{beat ? beat.say : script.done}</span>
    </p>
    <div className="demo-app" data-finish-stage ref={frame} data-nudge={nudge ? nudge % 2 ? 'a' : 'b' : undefined} role="group" aria-label="Sample portal, nothing here is real">
      <p className="demo-app__tag" aria-hidden="true">Sample</p>
      <div className="demo-app__page" key={screen}><Page screen={screen} stage={stage} committee={committee} nav={nav} /></div>
      <div className="demo-nav">
        {nav.map(entry => <Hit key={entry.id} id={'nav:' + entry.id} stage={stage} className={'demo-nav__item' + (navOf(screen, nav) === entry.id ? ' is-current' : '')}>
            <NavIcon id={entry.id} bar={nav.some(item => item.id === 'more')} /><span>{entry.label}</span>
          </Hit>)}
      </div>
    </div>
  </div>
}

function Line({ icon, title, meta, tone, struck, children }: { icon?: ReactNode; title: string; meta: string; tone?: 'warn'; struck?: boolean; children?: ReactNode }) {
  return <>
    {icon ? <span className="demo-line__icon" aria-hidden="true">{icon}</span> : null}
    <span className="demo-line__text"><b data-struck={struck || undefined}>{title}</b><span data-tone={tone}>{meta}</span></span>
    {children}
  </>
}
const Dot = ({ done }: { done?: boolean }) => <span className="demo-dot" data-done={done || undefined}>{done ? <Check size={12} strokeWidth={3} /> : null}</span>

function Page({ screen, stage, committee, nav }: { screen: Screen; stage: Stage; committee: string; nav: DemoNav[] }) {
  const { done } = stage
  switch (screen) {
    case 'today': {
      const finished = done.has('done')
      return <>
        <h3>Today</h3>
        <Hit id="task" stage={stage} className="demo-line"><Line icon={<Dot done={finished} />} title="Print the name tags" meta={finished ? 'Done just now' : 'Due Friday'} tone={finished ? undefined : 'warn'} struck={finished} /></Hit>
        <div className="demo-line"><Line icon={<Dot />} title="Count the chairs" meta="Due next Tuesday" /></div>
        <div className="demo-line"><Line icon={<CalendarDays size={18} strokeWidth={1.75} />} title="Weekly meeting" meta="Monday, 7:00 PM" /></div>
      </>
    }
    case 'task': return <>
      <h3>Print the name tags</h3>
      <p className="demo-note">Due Friday, for {committee}</p>
      <p>Eighty tags in the sample layout, cut and sorted by surname.</p>
      <div className="demo-actions"><Slide id="done" stage={stage} action="mark done" label="Mark done" /><Hit id="stuck" stage={stage} className="demo-btn demo-btn--quiet">I'm stuck</Hit></div>
    </>
    case 'files': return <>
      <h3>Files and links</h3>
      <Hit id="folder" stage={stage} className="demo-line"><Line icon={<Folder size={18} strokeWidth={1.75} />} title={committee + ' Drive folder'} meta={done.has('folder') ? 'Opened' : 'Everything your committee saves'}>{done.has('folder') ? <Check className="demo-line__end is-ok" size={18} strokeWidth={2.5} aria-hidden="true" /> : <ArrowUpRight className="demo-line__end" size={18} strokeWidth={1.75} aria-hidden="true" />}</Line></Hit>
      <div className="demo-line"><Line icon={<FileText size={18} strokeWidth={1.75} />} title="Budget tracker" meta="Google Sheet" /></div>
      <div className="demo-line"><Line icon={<MessageCircle size={18} strokeWidth={1.75} />} title="Group chat" meta="Messenger" /></div>
    </>
    case 'more': return <>
      <h3>All pages</h3>
      {([['files', 'Files and links', 'Drive folders, trackers and group chats'], ['setup', 'Checklist', 'What still needs setting up'], ['people', 'People', 'Everyone in the core team']] as const)
        .filter(([id]) => !nav.some(entry => entry.id === id) && (id !== 'setup' || nav.some(entry => entry.id === 'committees')))
        .map(([id, title, meta]) => { const Icon = navIcon(id); return <Hit key={id} id={'more:' + id} stage={stage} className="demo-line"><Line icon={<Icon size={18} strokeWidth={1.75} />} title={title} meta={meta} /></Hit> })}
    </>
    case 'approve': {
      const accepted = done.has('accept')
      return <>
        <h3>To approve</h3>
        <div className="demo-line"><Line icon={<Avatar name="Pia Sample" size="sm" />} title="Stage plan, second draft" meta={accepted ? 'Accepted just now' : 'Pia sent this an hour ago'} struck={accepted}>{accepted ? <Check className="demo-line__end is-ok" size={18} strokeWidth={2.5} aria-hidden="true" /> : null}</Line></div>
        {accepted ? null : <div className="demo-actions"><Slide id="accept" stage={stage} action="accept" label="Accept" doneLabel="Accepted" /><Hit id="back" stage={stage} className="demo-btn demo-btn--quiet">Send back</Hit></div>}
      </>
    }
    case 'committee': {
      const given = done.has('assign'), dated = done.has('date')
      return <>
        <h3>{committee}</h3>
        <div className="demo-line demo-line--tall"><Line icon={given ? <Avatar name="Ana Sample" size="sm" /> : <UserPlus size={18} strokeWidth={1.75} />} title="Book the loading dock" meta={given ? 'Ana has this one' : 'Needs a person'} tone={given ? undefined : 'warn'} />
          {given ? null : <span className="demo-picks"><Hit id="assign" stage={stage} className="demo-btn demo-btn--sm">Ana</Hit><Hit id="assign-other" stage={stage} className="demo-btn demo-btn--quiet demo-btn--sm">Leo</Hit></span>}</div>
        <div className="demo-line demo-line--tall"><Line icon={<CalendarDays size={18} strokeWidth={1.75} />} title="Write the house rules" meta={dated ? 'Due Friday' : 'No due date'} tone={dated ? undefined : 'warn'} />
          {dated ? null : <span className="demo-picks"><Hit id="date" stage={stage} className="demo-btn demo-btn--sm">Friday</Hit><Hit id="date-other" stage={stage} className="demo-btn demo-btn--quiet demo-btn--sm">Pick a day</Hit></span>}</div>
      </>
    }
    case 'committees': return <>
      <h3>All committees</h3>
      <Hit id="unit" stage={stage} className="demo-line"><Line title="Logistics" meta="2 tasks are late" tone="warn" /></Hit>
      <div className="demo-line"><Line title="Finance" meta="On time, 6 open" /></div>
      <div className="demo-line"><Line title="Stage Management" meta="On time, 4 open" /></div>
    </>
    case 'setup': return <>
      <h3>Setup</h3>
      <Hit id="setup-item" stage={stage} className="demo-line"><Line icon={<Dot done={done.has('setup-item')} />} title="Give every committee a head" meta={done.has('setup-item') ? 'Opened' : 'One committee has none yet'} tone={done.has('setup-item') ? undefined : 'warn'} /></Hit>
      <div className="demo-line"><Line icon={<Dot done />} title="Add the team calendar" meta="Done" /></div>
      <div className="demo-line"><Line icon={<Dot done />} title="Add the core team" meta="Done" /></div>
    </>
    case 'part': {
      const sent = done.has('send'), opened = done.has('need')
      return <>
        <h3>What we need from you</h3>
        <Hit id="need" stage={stage} className="demo-line"><Line icon={<Dot done={sent} />} title="The title of your talk" meta={sent ? 'Sent just now' : 'Due Friday'} tone={sent ? undefined : 'warn'} struck={sent} /></Hit>
        {opened && !sent ? <div className="demo-actions demo-actions--field"><span className="demo-field">The sample talk title</span><Hit id="send" stage={stage} className="demo-btn">Send</Hit></div> : null}
        <div className="demo-line"><Line icon={<Mic size={18} strokeWidth={1.75} />} title="A short bio" meta="Due in two weeks" /></div>
      </>
    }
    case 'info': return <>
      <h3>Event info</h3>
      <div className="demo-line"><Line icon={<CalendarDays size={18} strokeWidth={1.75} />} title="Event day" meta="Saturday, 17 April 2027" /></div>
      <div className="demo-line"><Line icon={<MessageCircle size={18} strokeWidth={1.75} />} title="Your contact" meta="One person who answers your questions" /></div>
    </>
  }
}
