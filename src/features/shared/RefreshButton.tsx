import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { announce } from '../../components/stage/announce'
import { formatTime } from './dates'
import './shared.css'

/** The one remaining manual refresh: a small quiet icon button. Its title carries the last-updated time. */
export function RefreshButton({ onRefresh, disabled = false, updatedAt }: { onRefresh: () => void; disabled?: boolean; updatedAt?: Date | string | number | null }) {
  const [clickedAt, setClickedAt] = useState<number | null>(null)
  const stamp = updatedAt ?? clickedAt
  const title = stamp ? `Refresh · updated ${formatTime(stamp)}` : 'Refresh'
  // A short turn of the icon and a spoken "Updated" confirm the click even when nothing on the page changed.
  const [spinning, setSpinning] = useState(false)
  useEffect(() => { if (!spinning) return; const t = window.setTimeout(() => setSpinning(false), 700); return () => window.clearTimeout(t) }, [spinning])
  return <button type="button" className="icon-button refresh-button" aria-label="Refresh" title={title} disabled={disabled} data-spinning={spinning || undefined}
    onClick={() => { setClickedAt(Date.now()); setSpinning(true); announce('Updated'); onRefresh() }}><RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" /></button>
}
