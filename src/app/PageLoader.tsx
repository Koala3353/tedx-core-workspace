import { useEffect, useLayoutEffect, useState } from 'react'
import { useDelayedFlag } from '../lib/useDelayedFlag'
import type { LucideIcon } from 'lucide-react'
import { DotShape } from '../components/stage/DotShape'
import './page-loader.css'

/** Pages that open faster than this never show it. */
const WAIT = 180
/** How long the closing fade keeps it mounted. */
const LEAVE = 260
/** On a longer wait, the ring becomes the page's own icon and back, once every this many milliseconds. */
const TURN = 1300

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
export function PageLoader({ active, name, icon }: { active: boolean; name: string; icon?: LucideIcon }) {
  const late = useDelayedFlag(active, WAIT)
  const [held, setHeld] = useState(false)
  // Kept while it fades, because `name` has already moved on by then.
  const [words, setWords] = useState(''), [picture, setPicture] = useState<LucideIcon | undefined>()
  useEffect(() => {
    if (late) { setHeld(true); setWords(name); setPicture(() => icon); return }
    const timer = window.setTimeout(() => setHeld(false), LEAVE)
    return () => clearTimeout(timer)
  }, [late, name, icon])
  return <>
    <span className="visually-hidden" role="status">{late ? name : ''}</span>
    {late || held ? <Curtain leaving={!late} words={late ? name : words} icon={late ? icon : picture} /> : null}
  </>
}

function Curtain({ leaving, words, icon }: { leaving: boolean; words: string; icon?: LucideIcon }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setTurn(n => n + 1), TURN)
    return () => clearInterval(timer)
  }, [])
  const [space, setSpace] = useState(freeSpace)
  useLayoutEffect(() => {
    const fit = () => setSpace(freeSpace())
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return <div className="page-loader" data-leaving={leaving ? '' : undefined} style={space} aria-hidden="true">
    <div className="page-loader__mark"><DotShape picture={icon && turn % 2 ? icon : 'ring'} dots={150} /><p>{words}</p></div>
  </div>
}
