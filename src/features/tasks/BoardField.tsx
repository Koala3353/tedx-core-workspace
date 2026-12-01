import { useEffect, useRef, useState } from 'react'
import { useShellServices } from '../../app/shellServices'
import { Switch, toast } from '../../components/stage'
import { boards as boardConfig } from '../event-boards/boards'
import { BOARD_KEYS, type BoardId, type EventBoardsApi, type ItemBoards } from '../event-boards/api'

/*
 * "Show on board": which event boards (TEDify, the online contest) a task or deliverable appears on.
 * Boards are a field on the item (EventBoardsApi.readItemBoards / setItemBoards), never a title keyword.
 *
 * Two ways to use it:
 * - instant (default): each switch saves on its own and confirms with a toast. Used in the "More" area.
 * - controlled: the editor owns the value and saves it with the rest of the form (see useItemBoards).
 */

const boardHint: Record<BoardId, string> = {
  tedify: 'Shows on the TEDify day board with its date and status.',
  contest: 'Shows on the online contest board with its date and status.',
}
export const boardName = (id: BoardId) => boardConfig[id]?.title ?? id

/** The boards API from the shell, if this workspace has it. */
export function useBoardsApi(): EventBoardsApi | undefined {
  return useShellServices().gateway?.eventBoards
}

/** Loads one item's boards. `value` is undefined while loading and null when boards are not available here. */
export function useItemBoards(api: EventBoardsApi | undefined, id: string | undefined, epoch = 0) {
  const [value, setValue] = useState<ItemBoards | null | undefined>(api && id ? undefined : null)
  useEffect(() => {
    if (!api || !id) { setValue(null); return }
    let live = true
    // A reload keeps the current value on screen until the fresh one lands.
    void api.readItemBoards(id).then(v => { if (live) setValue(v) }).catch(() => { if (live) setValue(null) })
    return () => { live = false }
  }, [api, id, epoch])
  return value
}

/** Save a board list. Resolves the new version, or throws with a plain message. */
export async function saveItemBoards(api: EventBoardsApi, id: string, boards: BoardId[], version: number, key: string) {
  const result = await api.setItemBoards(id, boards, version, key)
  if (!result.ok) throw new Error(result.error.kind === 'stale_version' ? 'Someone else changed the boards. Reload to see their change.' : result.error.message)
  return result.value
}

export function BoardSwitches({ value, onChange, available, disabled, idPrefix }: {
  value: BoardId[]; onChange: (next: BoardId[]) => void; available: BoardId[]; disabled?: boolean; idPrefix: string
}) {
  const list = BOARD_KEYS.filter(k => available.includes(k))
  return <ul className="board-field" aria-label="Show on event boards">
    {list.map(key => {
      const on = value.includes(key)
      return <li key={key} className="board-field__row">
        <span className="board-field__txt"><b id={`${idPrefix}-${key}`}>{boardName(key)} board</b><span>{on ? boardHint[key] : 'Not on this board.'}</span></span>
        <Switch checked={on} disabled={disabled} label={`Show on the ${boardName(key)} board`} describedBy={`${idPrefix}-${key}`}
          onChange={next => onChange(next ? [...value, key] : value.filter(b => b !== key))} />
      </li>
    })}
  </ul>
}

/**
 * Instant-save board switches for a detail page. Pass what useItemBoards loaded (so a Disclosure
 * can show the summary too). Renders nothing when boards don't apply to this item.
 */
export function BoardField({ id, loaded, onReload, onSaved, idPrefix = 'boards' }: { id: string; loaded: ItemBoards | null | undefined; onReload: () => void; onSaved?: (boards: BoardId[]) => void; idPrefix?: string }) {
  const api = useBoardsApi()
  const [shown, setShown] = useState<BoardId[] | null>(null)
  const [busy, setBusy] = useState(false)
  const key = useRef<string | null>(null)
  const version = useRef(0)
  useEffect(() => { if (loaded) { setShown(loaded.boards); version.current = loaded.version } }, [loaded])
  if (!api || !loaded || !loaded.available.length) return null
  async function change(next: BoardId[]) {
    if (!api) return
    const before = shown ?? []
    setShown(next); setBusy(true)
    key.current ??= crypto.randomUUID()
    try {
      const saved = await saveItemBoards(api, id, next, version.current, key.current)
      key.current = null; version.current = saved.version
      onSaved?.(next)
      const added = next.find(b => !before.includes(b)), removed = before.find(b => !next.includes(b))
      toast(added ? `Now on the ${boardName(added)} board.` : removed ? `Off the ${boardName(removed)} board.` : 'Boards saved.')
    } catch (e) {
      key.current = null; setShown(before)
      toast(e instanceof Error ? e.message : 'Couldn\'t update the board. Try again.', { tone: 'error', action: { label: 'Reload', run: onReload } })
    } finally { setBusy(false) }
  }
  return <BoardSwitches idPrefix={idPrefix} value={shown ?? loaded.boards} available={loaded.available} disabled={busy || !loaded.canEdit} onChange={next => void change(next)} />
}

/** Short summary for a Disclosure meta: "TEDify", "TEDify, Online contest", "None". */
export function boardSummary(value: ItemBoards | null | undefined) {
  if (!value) return undefined
  return value.boards.length ? value.boards.map(boardName).join(', ') : 'None'
}
