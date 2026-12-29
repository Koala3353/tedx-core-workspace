/*
 * Buttons that sit side by side often share one "busy" flag, so all of them turned into a loader when one
 * was pressed. Buttons whose flag goes up in the same moment are treated as one group here, and only the
 * one pressed last shows the loader. The others just wait. If none of them was pressed, for example when a
 * page loads something by itself, they all show it.
 */
type Member = { pressedAt: () => number; show: () => void }
let group: Member[] = []
/** Presses whose own work is still running, for buttons that wait on a promise and take no flag. */
const running = new Set<number>()

export function trackPress(at: number): () => void {
  running.add(at)
  return () => { running.delete(at) }
}

export function joinGroup(member: Member): () => void {
  if (!group.length) queueMicrotask(settle)
  group.push(member)
  return () => { group = group.filter(other => other !== member) }
}

function settle() {
  const members = group
  group = []
  const last = Math.max(0, ...members.map(member => member.pressedAt()))
  // The press that raised the flag may belong to a button outside the group, which already shows its own loader.
  if (Math.max(0, ...running) > last) return
  for (const member of members) if (!last || member.pressedAt() === last) member.show()
}
