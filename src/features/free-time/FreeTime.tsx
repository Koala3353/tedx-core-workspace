import { useState } from 'react'
import { FindTime } from './FindTime'
import { MyHours } from './MyHours'
import type { FreeTimeApi } from './api'
import './free-time.css'

/** Calendar > Free time: a person's own class hours, and for heads and PMs, when their team can meet. */
export function FreeTimePage({ api, termId, leads }: { api: FreeTimeApi; termId: string; leads: boolean }) {
  const [epoch, setEpoch] = useState(0)
  const mine = <MyHours api={api} termId={termId} onSaved={() => setEpoch(n => n + 1)} />
  return <div className="ft" data-leads={leads || undefined}>{leads ? <><FindTime api={api} termId={termId} epoch={epoch} />{mine}</> : mine}</div>
}
