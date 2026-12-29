import { useEffect, useLayoutEffect, useState } from 'react'
import { useDelayedFlag } from '../lib/useDelayedFlag'
import { DotRing } from '../components/stage/DotRing'
import './page-loader.css'

/** Pages that open faster than this never show it. */
const WAIT = 180
/** How long the closing fade keeps it mounted. */
const LEAVE = 260

/** The free space between the header, the bottom bar and the menu: the part of the screen the next page will fill. */
function freeSpace() {
  const header = document.querySelector('.workspace-header')?.getBoundingClientRect()
  const bar = document.querySelector('.spot-bar')?.getBoundingClientRect()
  return { top: Math.max(0, header?.bottom ?? 0), left: Math.max(0, header?.left ?? 0), bottom: bar?.height ? window.innerHeight - bar.top : 0 }
}

/**
 * The next page is taking a moment: the old one clears, and red dots gather into a turning ring in the
 * middle of the space it left. The header, the menu and the bottom bar stay, so a tap elsewhere still works.
 */
export function PageLoader({ active, name }: { active: boolean; name: string }) {
  const late = useDelayedFlag(active, WAIT)
  const [held, setHeld] = useState(false)
  // Kept while it fades, because `name` has already moved on by then.
  const [words, setWords] = useState('')
  useEffect(() => {
    if (late) { setHeld(true); setWords(name); return }
    const timer = window.setTimeout(() => setHeld(false), LEAVE)
    return () => clearTimeout(timer)
  }, [late, name])
  return <>
    <span className="visually-hidden" role="status">{late ? name : ''}</span>
    {late || held ? <Curtain leaving={!late} words={late ? name : words} /> : null}
  </>
}

function Curtain({ leaving, words }: { leaving: boolean; words: string }) {
  const [space, setSpace] = useState(freeSpace)
  useLayoutEffect(() => {
    const fit = () => setSpace(freeSpace())
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return <div className="page-loader" data-leaving={leaving ? '' : undefined} style={space} aria-hidden="true">
    <div className="page-loader__mark"><DotRing /><p>{words}</p></div>
  </div>
}
