/**
 * What a found thing is, on the right of its row in muted ink: "Task",
 * "Project", "Doc", "Board". The word is the kind itself (lib/search/hitRef),
 * its first letter in capitals, so there is no second list of kinds to words.
 * The space before it keeps it a word of its own where a row is named by what
 * it says (the entity-link search's "Book the venue task"), so a screen reader
 * tells a task from a doc of the same name. The table's relation picker and
 * the entity-link search write it.
 */
import { useTranslation } from "@/lib/utils/i18n"

const KIND_KEYS: Record<string, string> = {
  doc: "doc",
  board: "board",
  task: "task",
  project: "project",
  channel: "channel",
}

export function HitKindWord({ kind }: { kind: string }) {
  const { t: i18nT } = useTranslation()
  const key = KIND_KEYS[kind]
  return (
    <>
      {" "}
      <span className="text-meta text-ink-3 first-letter:uppercase">{key ? i18nT(key, { defaultValue: kind }) : kind}</span>
    </>
  )
}
