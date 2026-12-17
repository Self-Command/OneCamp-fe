/**
 * The phone's sort sheets' date orders, in words: sentence case, each named
 * by its date and which come first (My Tasks' sheet and a project's, which
 * puts Manual before them).
 */
export const DATE_SORTS = [
  { id: "task_start_date", desc: false, label: "Start date, earliest first", labelKey: "sortStartEarliest" },
  { id: "task_start_date", desc: true, label: "Start date, latest first", labelKey: "sortStartLatest" },
  { id: "task_due_date", desc: false, label: "Due date, earliest first", labelKey: "sortDueEarliest" },
  { id: "task_due_date", desc: true, label: "Due date, latest first", labelKey: "sortDueLatest" },
  { id: "task_created_date", desc: false, label: "Created, oldest first", labelKey: "sortCreatedOldest" },
  { id: "task_created_date", desc: true, label: "Created, newest first", labelKey: "sortCreatedNewest" },
] as const

type SortWord = (key: string, options?: { defaultValue?: string }) => string

export const dateSortOptions = (t?: SortWord) =>
  DATE_SORTS.map((option) => ({
    id: option.id,
    desc: option.desc,
    label: t ? t(option.labelKey, { defaultValue: option.label }) : option.label,
  }))
