// What a table's undo or redo says once done (tables A2): on the table's first
// load, while the rest of the ledger (lib/tables/ledger) loads on first use.

import type { UndoResult } from "@/lib/tables/ledger"

type Words = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

/** What an undo's or a redo's toast says, and what it left. Pure. */
export function undoneNote(r: UndoResult, redo = false, t?: Words): { title: string; description?: string } {
  const title = redo
    ? t
      ? t("tableRedone", { defaultValue: "Redone" })
      : "Redone"
    : t
      ? t("tableUndone", { defaultValue: "Undone" })
      : "Undone"
  if (!r.skipped) return { title }
  const one = r.skipped === 1
  const description = `${r.skipped.toLocaleString()} ${one ? "change was left as it is: it" : "changes were left as they are: they"} changed again since.`
  return {
    title,
    description: typeof t === "function" ? t(one ? "tableUndoSkippedOne" : "tableUndoSkippedMany", { defaultValue: description, value0: r.skipped }) : description,
  }
}
