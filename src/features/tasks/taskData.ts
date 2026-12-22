import type { TaskItem } from './api'

/** The fields update_task needs, from the current copy. */
export function updateData(item: TaskItem) {
  return { title: item.title, summary: item.summary, body: item.body, leadUnitId: item.leadUnitId, dueOn: item.dueAt ? null : item.dueOn, dueAt: item.dueAt,
    classification: item.classification, taskType: item.taskType, assigneeId: item.assigneeId, assignedUnitId: item.assignedUnitId, collaborators: item.collaborators, checklist: item.checklist }
}
