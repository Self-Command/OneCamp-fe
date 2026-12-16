"use client"

// What a table's change says once it's made (tables A2): the shared toast
// with Undo, which reverses that change set alone or brings back what went to
// the trash, and says what an undo left as it changed again since.

import { useUndoToast as useChangeUndoToast } from "@/components/ui/undoToast"
import type { UndoResult } from "@/lib/tables/ledger"
import { undoneNote } from "@/lib/tables/undoneNote"
import { useCallback } from "react"
import { useTranslation } from "@/lib/utils/i18n"

/** offerUndo(title, undo); onDone after every Undo (the page reads the table again). */
export function useUndoToast(onDone: () => void) {
  const { t: i18nT } = useTranslation()
  const noteOf = useCallback(
    (r: unknown) => (r && typeof r === "object" && "skipped" in r ? undoneNote(r as UndoResult, false, i18nT) : undefined),
    [i18nT],
  )
  return useChangeUndoToast(onDone, noteOf)
}
