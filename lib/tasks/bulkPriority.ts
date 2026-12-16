// The selection bar's priorities, apart from lib/bulkTasks, which the task page carries. Pure.
import { tasksCount } from "@/lib/bulkTasks"
import { NO_PRIORITY, TASK_PRIORITIES } from "@/types/taskScale"

/** Most urgent first, then No priority (""), which takes it off. */
export const BULK_PRIORITIES = [...TASK_PRIORITIES, NO_PRIORITY]

type Words = (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number }) => string

/** What a priority set on n tasks says once it's done. */
export const prioritySaid = (n: number, value: string, t?: Words) => {
  const count = tasksCount(n, t)
  if (!value) {
    return t
      ? t("bulkTookPriorityOff", { defaultValue: `Took the priority off ${count}`, value0: count })
      : `Took the priority off ${count}`
  }
  const label = BULK_PRIORITIES.find((p) => p.value === value)?.label ?? value
  const shown = t ? t(value, { defaultValue: label }) : label
  return t
    ? t("bulkSetPriority", { defaultValue: `Set ${count} to ${shown} priority`, value0: count, value1: shown })
    : `Set ${count} to ${shown} priority`
}
