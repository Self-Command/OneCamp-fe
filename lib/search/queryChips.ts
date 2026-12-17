import type { TopModifier } from "@/lib/search/query"

type QueryWord = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number; value2?: string | number },
) => string

const say = (
  t: QueryWord | undefined,
  key: string,
  fallback: string,
  value0?: string | number,
  value1?: string | number,
  value2?: string | number,
) =>
  t
    ? t(key, {
        defaultValue: fallback,
        ...(value0 === undefined ? {} : { value0 }),
        ...(value1 === undefined ? {} : { value1 }),
        ...(value2 === undefined ? {} : { value2 }),
      })
    : fallback

const MONTH_SHORT_KEYS = [
  "dateMonthJan",
  "dateMonthFeb",
  "dateMonthMar",
  "dateMonthApr",
  "dateMonthMay",
  "dateMonthJun",
  "dateMonthJul",
  "dateMonthAug",
  "dateMonthSep",
  "dateMonthOct",
  "dateMonthNov",
  "dateMonthDec",
]

/**
 * The search page's filter chips (docs C2-1): what each modifier in the text
 * reads as on a chip, and the dates a chip offers. Pure, so the words are
 * tested without a page. A chip only ever writes text (lib/search/query.ts):
 * the server reads it, as it reads what is typed.
 */

/** The modifiers that say when something was made or changed: a date chip replaces any of them. */
export const DATE_FIELDS = ["on", "during", "before", "after", "created", "updated"]

/** The dates the Date chip offers, as the modifier each writes. */
export const DATE_PRESETS: { label: string; labelKey: string; field: string; value: string }[] = [
  { label: "Today", labelKey: "today", field: "on", value: "today" },
  { label: "Yesterday", labelKey: "yesterday", field: "on", value: "yesterday" },
  { label: "Past 7 days", labelKey: "past7Days", field: "during", value: "past_7_days" },
  { label: "Past 30 days", labelKey: "past30Days", field: "during", value: "past_30_days" },
  { label: "This year", labelKey: "thisYear", field: "during", value: "this_year" },
]

export const datePresets = (t?: QueryWord) =>
  DATE_PRESETS.map((preset) => ({
    ...preset,
    label: say(t, preset.labelKey, preset.label),
  }))

/** A task field's values as the Task chip offers them: the text written (the server's own synonyms) and the words shown. */
export interface FieldChoice {
  value: string
  label: string
  key: string
}

/** A task's status categories (business/GlobalSearch/taskFields.go), as status: takes them. */
export const STATUS_CHOICES: FieldChoice[] = [
  { value: "backlog", label: "Backlog", key: "backlog" },
  { value: "todo", label: "To do", key: "todo" },
  { value: "in_progress", label: "In progress", key: "inProgress" },
  { value: "in_review", label: "In review", key: "inReview" },
  { value: "done", label: "Done", key: "done" },
  { value: "canceled", label: "Cancelled", key: "canceled" },
]

/** The priorities from the highest down; priority is ordered, so priority:>=high is high or urgent. */
export const PRIORITY_CHOICES: FieldChoice[] = [
  { value: "urgent", label: "Urgent", key: "urgent" },
  { value: "high", label: "High", key: "high" },
  { value: "medium", label: "Medium", key: "medium" },
  { value: "low", label: "Low", key: "low" },
]

/** The is: values a task may be: each finds tasks alone. */
export const TASK_IS_CHOICES: FieldChoice[] = [
  { value: "open", label: "Open tasks", key: "openTasks" },
  { value: "done", label: "Done tasks", key: "doneTasks" },
  { value: "unassigned", label: "Unassigned tasks", key: "unassignedTasks" },
]

export const localizedChoices = (choices: readonly FieldChoice[], t?: QueryWord): FieldChoice[] =>
  choices.map((choice) => ({ ...choice, label: say(t, choice.key, choice.label) }))

/** The task fields the Task chip writes: a chip on any of them reads as the task's. */
export const TASK_FIELDS = ["status", "priority", "assignee", "project"]

const choiceWords = (choices: FieldChoice[], v: string) => {
  const key = v.toLowerCase().replace(/[\s_]/g, "")
  return choices.find((c) => c.value.replace(/_/g, "") === key)?.label ?? v.replace(/_/g, " ")
}

/** An ordered compare as words around the value: priority:>=high is "high or higher". */
const COMPARE_WORDS: Record<string, (v: string) => string> = {
  ">=": (v) => `${v} or higher`,
  "<=": (v) => `${v} or lower`,
  ">": (v) => `above ${v}`,
  "<": (v) => `below ${v}`,
}

const KIND_LABELS: Record<string, string> = {
  message: "messages",
  doc: "docs",
  task: "tasks",
  project: "projects",
  file: "files",
  person: "people",
  channel: "channels",
  board: "boards",
  event: "events",
  transcript: "transcripts",
  team: "teams",
}

const KIND_KEYS: Record<string, string> = {
  message: "searchPluralMessages",
  doc: "searchPluralDocs",
  task: "searchPluralTasks",
  project: "searchPluralProjects",
  file: "searchPluralFiles",
  person: "searchPluralPeople",
  channel: "searchPluralChannels",
  board: "searchPluralBoards",
  event: "searchPluralEvents",
  transcript: "searchPluralTranscripts",
  team: "searchPluralTeams",
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A date value as a chip says it: 1 Oct 2026, past 7 days, this year, friday. */
function dateWords(value: string, t?: QueryWord): string {
  if (DAY.test(value)) {
    const d = new Date(`${value}T00:00:00Z`)
    if (!Number.isNaN(d.getTime())) {
      const fallback = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d)
      if (!t) return fallback
      const month = t(MONTH_SHORT_KEYS[d.getUTCMonth()], { defaultValue: fallback })
      return t("dateShortWithYear", {
        defaultValue: fallback,
        value0: d.getUTCDate(),
        value1: month,
        value2: d.getUTCFullYear(),
      })
    }
  }
  const fallback = value.replace(/_/g, " ").toLowerCase()
  const preset = DATE_PRESETS.find((p) => p.value === value)
  return preset ? say(t, preset.labelKey, preset.label) : fallback
}

const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s)

/** What a modifier reads as on its chip: From @sam, In #launch, Past 7 days, Not from @ana. */
export function modifierLabel(m: TopModifier, t?: QueryWord): string {
  const field = m.field.toLowerCase()
  const values = m.values.length ? m.values : [""]
  const orSeparator = say(t, "queryOrSeparator", " or ")
  const or = (vs: string[]) => vs.join(orSeparator)
  let label: string
  switch (field) {
    case "from":
      label = say(t, "queryFrom", `From ${or(values)}`, or(values))
      break
    case "in":
      label = say(t, "queryIn", `In ${or(values)}`, or(values))
      break
    case "type": {
      const list = values.map((v) => {
        const key = KIND_KEYS[v.toLowerCase()]
        const fallback = KIND_LABELS[v.toLowerCase()] ?? v
        return key ? say(t, key, fallback) : fallback
      })
      const kinds = list.length > 1
        ? say(t, "listAnd", `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`, list.slice(0, -1).join(say(t, "listSeparator", ", ")), list[list.length - 1])
        : list[0] ?? ""
      return m.negated ? say(t, "queryNo", `No ${kinds}`, kinds) : say(t, "queryOnly", `Only ${kinds}`, kinds)
    }
    case "on": {
      const v = values[0].toLowerCase()
      const date = dateWords(values[0], t)
      label = v === "today" || v === "yesterday" ? date : say(t, "queryOn", `On ${date}`, date)
      break
    }
    case "during":
      label = dateWords(values[0], t)
      break
    case "before":
    case "after":
    case "created":
    case "updated": {
      const date = dateWords(values[0], t)
      const key = { before: "queryBefore", after: "queryAfter", created: "queryCreated", updated: "queryUpdated" }[field]
      label = say(t, key, `${upperFirst(field)} ${date}`, date)
      break
    }
    case "title":
      label = say(t, "queryTitleHas", `Title has ${or(values.map((v) => `“${v}”`))}`, or(values.map((v) => `“${v}”`)))
      break
    case "status":
      label = say(
        t,
        "queryStatus",
        `Status ${or(values.map((v) => choiceWords(STATUS_CHOICES, v).toLowerCase()))}`,
        or(values.map((v) => lowerFirst(localizedChoices(STATUS_CHOICES, t).find((c) => c.value === v)?.label ?? v))),
      )
      break
    case "priority": {
      const rawWords = or(values.map((v) => choiceWords(PRIORITY_CHOICES, v).toLowerCase()))
      const words = or(values.map((v) => lowerFirst(localizedChoices(PRIORITY_CHOICES, t).find((c) => c.value === v)?.label ?? v)))
      const compareKey =
        m.op === ">=" ? "queryOrHigher" : m.op === "<=" ? "queryOrLower" : m.op === ">" ? "queryAbove" : m.op === "<" ? "queryBelow" : ""
      const compare = m.op && COMPARE_WORDS[m.op]
        ? say(t, compareKey, COMPARE_WORDS[m.op](words), words)
        : words
      label = say(t, "queryPriority", `Priority ${COMPARE_WORDS[m.op]?.(rawWords) ?? rawWords}`, compare)
      break
    }
    case "assignee":
    case "assigned":
      label = say(t, "queryAssignedTo", `Assigned to ${or(values)}`, or(values))
      break
    case "project":
      label = say(t, "queryProject", `Project ${or(values)}`, or(values))
      break
    case "is": {
      const task = values.every((v) => TASK_IS_CHOICES.some((c) => c.value === v.toLowerCase()))
      const localized = localizedChoices(TASK_IS_CHOICES, t)
      label = task
        ? or(values.map((v) => localized.find((c) => c.value === v.toLowerCase())?.label ?? v))
        : say(t, "queryIs", `Is ${or(values)}`, or(values))
      break
    }
    case "has":
      label = say(t, "queryHas", `Has ${or(values)}`, or(values))
      break
    default:
      label = `${m.field}: ${or(values)}`
  }
  return m.negated ? say(t, "queryNot", `Not ${lowerFirst(label)}`, lowerFirst(label)) : label
}

/** Whether a text already says when (any date modifier, negated or not). */
export function hasDate(mods: TopModifier[]): boolean {
  return mods.some((m) => DATE_FIELDS.includes(m.field.toLowerCase()))
}
