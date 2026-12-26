import type { TemplateValues } from './api'

const set = (name: string, about: string, ...steps: [day: number, title: string, notes?: string][]): TemplateValues =>
  ({ name, about, steps: steps.map(([day, title, notes]) => ({ day, title, ...(notes ? { notes } : {}) })) })

/** Ready-made sets for a committee that has none yet. Heads change anything before the tasks are created. */
export const starters: TemplateValues[] = [
  set('Committee meeting', 'Everything around one meeting, from the agenda to the follow-up.',
    [0, 'Pick a time and add it to the calendar', 'Free time in the calendar shows when most of the committee can make it.'], [2, 'Write the agenda and send it out'], [5, 'Book a room or make the call link'], [7, 'Take notes during the meeting'], [8, 'Turn the notes into tasks']),
  set('Invite a speaker', 'From the first message to a confirmed talk title.',
    [0, 'Research the speaker and find a contact'], [2, 'Draft the invitation'], [4, 'Send the invitation'], [9, 'Follow up if there is no answer'], [14, 'Hold an introduction call'], [18, 'Confirm the talk title and the date'], [21, 'Collect the bio, photo and requirements']),
  set('Publicity post', 'One post, from the brief to the day it goes out.',
    [0, 'Write the brief: goal, audience and date'], [2, 'Write the caption'], [4, 'Make the first draft of the design'], [6, 'Get the draft checked'], [7, 'Make the final changes'], [8, 'Schedule the post'], [10, 'Note how the post did']),
  set('Venue booking', 'Reserve a space on campus and get it ready.',
    [0, 'List what the space needs: seats, power and time'], [1, 'Check which rooms are free'], [3, 'Send the reservation request'], [8, 'Confirm the approval in writing'], [12, 'Visit the room and check the equipment'], [14, 'Share the floor plan with the team']),
  set('Get a quote and buy', 'Compare suppliers before spending anything.',
    [0, 'Write down exactly what is needed'], [3, 'Ask at least three suppliers for quotes'], [6, 'Compare the quotes and pick one'], [7, 'Ask Finance for approval'], [10, 'Place the order'], [17, 'Check the delivery and file the receipt']),
]

const dayMs = 86_400_000
const shift = (date: string, days: number) => new Date(Date.parse(date + 'T00:00:00Z') + days * dayMs).toISOString().slice(0, 10)
/** The due date of each step, counting from a first day or back from a last day. */
export function stepDates(steps: { day: number }[], anchor: 'start' | 'end', date: string): (string | null)[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return steps.map(() => null)
  const last = Math.max(0, ...steps.map(s => s.day))
  return steps.map(s => shift(date, anchor === 'start' ? s.day : s.day - last))
}
/** "5 tasks over 9 days" */
export function shape(steps: { day: number }[]): string {
  const days = Math.max(0, ...steps.map(s => s.day)) + 1
  return `${steps.length} ${steps.length === 1 ? 'task' : 'tasks'}${days > 1 ? ` over ${days} days` : ' on one day'}`
}
