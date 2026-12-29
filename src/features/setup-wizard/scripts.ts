import type { LearnerRole } from '../onboarding/role'

/**
 * The try-it demo as data: which screen of the small sample portal shows, the one line that says what
 * to do, and the control that does it. Everything in it is made up, and nothing is saved.
 */
export type Screen = 'today' | 'task' | 'files' | 'more' | 'approve' | 'committee' | 'committees' | 'setup' | 'part' | 'info'
export type Beat = {
  screen: Screen
  /** One short instruction, read out as it changes. */
  say: string
  /** The control to press. "nav:files" is an entry in the menu. */
  target: string
  /** Set on the press that finishes something: the reaction line, and the big tick. */
  cheer?: string
  /** This press moves the goal list on by one. */
  goal?: boolean
}
export type Script = { goals: string[]; beats: Beat[]; done: string }
export type DemoNav = { id: string; label: string }

/** Opens `id` from the menu. On a phone, places that are not on the bar sit one press away under More. */
function open(nav: DemoNav[], from: Screen, id: string, label: string, wide: boolean, lead: string): Beat[] {
  if (wide || nav.some(entry => entry.id === id)) return [{ screen: from, say: `${lead}. ${wide ? 'Press' : 'Tap'} ${nav.find(entry => entry.id === id)?.label ?? label}.`, target: 'nav:' + id }]
  return [
    { screen: from, say: `${lead}. Tap More to get to it.`, target: 'nav:more' },
    { screen: 'more', say: `Now tap ${label}.`, target: 'more:' + id },
  ]
}

/** (d) Everyone's places: a task, finishing it, and the committee's folder. */
export function placesScript(role: LearnerRole, nav: DemoNav[], wide: boolean, head: string | null): Script {
  const tap = wide ? 'Press' : 'Tap'
  if (role === 'guest') return {
    goals: ['See what we need', 'Send it', 'Check where to be'],
    beats: [
      { screen: 'part', say: `${tap} the first thing we need from you.`, target: 'need', goal: true },
      { screen: 'part', say: `Now ${tap.toLowerCase()} Send.`, target: 'send', goal: true, cheer: 'Sent. Your contact sees it right away.' },
      { screen: 'part', say: `The place and time are under Event info. ${tap} it.`, target: 'nav:event-info', goal: true },
    ],
    done: 'That is all there is to it. My part shows what we need, and Event info shows where to be.',
  }
  return {
    goals: ['Open a task', 'Finish it', 'Find your folder'],
    beats: [
      { screen: 'today', say: `Today shows what needs you. ${tap} the task that is due.`, target: 'task', goal: true },
      { screen: 'task', say: `Say the tags are printed. ${tap} Mark done, then slide to finish it.`, target: 'done', goal: true, cheer: `Done. ${head ?? 'Your head'} sees it without you having to message.` },
      ...open(nav, 'today', 'files', 'Files and links', wide, 'Your committee keeps its folder in Files'),
      { screen: 'files', say: `${tap} the Drive folder.`, target: 'folder', goal: true, cheer: 'It opens in Google Drive, in your committee\'s folder.' },
    ],
    done: 'That is most of what you will do here: open a task, finish it, find a file.',
  }
}

/** What heads, reviewers and PMs do on top of that. Null for people without a role tool. */
export function leadScript(role: LearnerRole, nav: DemoNav[], wide: boolean): Script | null {
  const tap = wide ? 'Press' : 'Tap'
  const approve: Beat[] = [
    ...open(nav, 'today', 'approve', 'To approve', wide, 'Pia sent you finished work to check'),
    { screen: 'approve', say: `It looks right. ${tap} Accept, then slide to confirm. You could also send it back with a note.`, target: 'accept', goal: true, cheer: 'Accepted. Pia hears about it right away.' },
  ]
  if (role === 'checker') return { goals: ['Check finished work'], beats: approve, done: 'Anything waiting for your OK lands in To approve, and Today reminds you too.' }
  if (role === 'head') return {
    goals: ['Check finished work', 'Give out a task', 'Add a date'],
    beats: [
      ...approve,
      ...open(nav, 'approve', 'committee', 'Your committee', wide, wide ? 'Your committee has its own page, listed under its name in the menu' : 'Your committee has its own page'),
      { screen: 'committee', say: `This one has nobody on it. ${tap} Ana to give it to her.`, target: 'assign', goal: true, cheer: 'It is on Ana\'s Today now.' },
      { screen: 'committee', say: `Tasks without a date never remind anyone. ${tap} Friday.`, target: 'date', goal: true, cheer: 'Dated. The reminder takes care of itself.' },
    ],
    done: 'Those are the three things heads do here most.',
  }
  if (role === 'pm') return {
    goals: ['See every committee', 'Check finished work', 'Set things up'],
    beats: [
      ...open(nav, 'today', 'committees', 'All committees', wide, wide ? 'Every committee is on one page, listed under All committees in the menu' : 'Every committee is on one page'),
      { screen: 'committees', say: `The one that needs you is on top. ${tap} Logistics.`, target: 'unit', goal: true, cheer: 'You see who is late and can message the head from there.' },
      ...open(nav, 'committees', 'approve', 'To approve', wide, 'Pia sent you finished work to check'),
      { screen: 'approve', say: `It looks right. ${tap} Accept, then slide to confirm. You could also send it back with a note.`, target: 'accept', goal: true, cheer: 'Accepted. Pia hears about it right away.' },
      ...open(nav, 'approve', 'setup', 'Checklist', wide, 'What is left to set up is listed under Setup in the menu'),
      { screen: 'setup', say: `${tap} what is still missing.`, target: 'setup-item', goal: true, cheer: 'Each line opens the place that fixes it.' },
    ],
    done: 'Project managers spend most of their time on those three pages.',
  }
  return null
}
