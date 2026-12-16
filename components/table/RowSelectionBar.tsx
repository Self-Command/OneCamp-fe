"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * The bar the grid floats over its rows while some are selected (FloatingBar):
 * how many, Duplicate, Delete and Clear. A chunk of its own (DataTableGrid's
 * SelectionPart), off the table's first screen, warmed when the page is idle
 * or a row's checkbox is reached.
 */

import { Copy, Trash2, X } from "@/lib/icons"
import { FloatingBar, FloatingBarButton, FloatingBarDivider } from "@/components/ui/FloatingBar"
import type { useConfirm } from "@/hooks/useConfirm"
import { batchRows, rowsText, undoableWrite } from "@/lib/tables/ledger"
import { parseRowValues, writableValues, type TableField, type TableRow } from "@/services/tableService"
import type { UndoOrder } from "@/lib/tables/undoOrder"

/** The rows selected and what the bar's actions do with them: the grid's. */
export interface Selection {
  tableId: string
  fields: TableField[]
  rows: TableRow[]
  ids: ReadonlySet<string>
  clear: () => void
  confirm: ReturnType<typeof useConfirm>
  offerUndo: (title: string, undo: () => void) => void
  onChange: () => void
  onCreated?: (rows: TableRow[]) => void
  /** The table's undo order (useCellCommit's write): a delete or a duplicate is the reader's to undo. */
  write: UndoOrder["write"]
  /** The toasts' one Undo path (useCellCommit's undo): a change set back, in the table's order of writes. */
  undo: (set: string) => Promise<unknown>
  /** Official translation callback, when the caller has one. */
  t?: (key: string, options?: Record<string, string | number>) => string
}

/** Deletes the rows selected, once confirmed: one request, one change set, so the whole delete is one Undo, and its rows wait in the table's trash until someone brings them back. */
export function deleteRows({ tableId, ids, clear, confirm, offerUndo, onChange, write, undo, t }: Selection) {
  const del = [...ids]
  confirm({
    title:
      del.length === 1
        ? t
          ? t("deleteSelectedRowTitle")
          : "Delete the selected row?"
        : t
          ? t("deleteSelectedRowsTitle", { count: del.length })
          : `Delete ${del.length} selected rows?`,
    description:
      del.length === 1
        ? t
          ? t("deleteSelectedRowDesc")
          : "It's removed for everyone, and kept in the table's trash."
        : t
          ? t("deleteSelectedRowsDesc")
          : "They're removed for everyone, and kept in the table's trash.",
    confirmText: t ? t("deleteSelected") : "Delete selected",
    destructive: true,
    onConfirm: async () => {
      try {
        // Its answer names its change set (V-360); none: someone else's delete got there first, or an Undo pressed on
        // its way took it back already (V-381), and there's nothing for a toast to take back.
        const { set } = await undoableWrite(write, "delete", () => batchRows(tableId, { delete: del }))
        clear()
        if (set) {
          offerUndo(
            del.length === 1
              ? t
                ? t("rowDeletedUndo")
                : "Row deleted"
              : t
                ? t("rowsDeletedUndo", { count: del.length, formatted: del.length.toLocaleString() })
                : `${rowsText(del.length)} deleted`,
            () => undo(set),
          )
        }
      } catch {
        // surfaced
      } finally {
        onChange()
      }
    },
  })
}

/** Copies the rows selected after every row, in the order shown, in one request: one change set, one Undo. */
export async function duplicateRows({ tableId, fields, rows, ids, clear, offerUndo, onChange, onCreated, write, undo, t }: Selection) {
  const picked = rows.filter((r) => ids.has(r.id))
  let made: TableRow[] = []
  try {
    const { answer: done, set } = await undoableWrite(write, "duplicate", () => batchRows(tableId, { create: picked.map((r) => ({ values: writableValues(fields, parseRowValues(r)) })) }))
    made = done.created ?? []
    clear()
    if (set) {
      offerUndo(
        picked.length === 1
          ? t
            ? t("rowDuplicatedUndo")
            : "Row duplicated"
          : t
            ? t("rowsDuplicatedUndo", { count: picked.length, formatted: picked.length.toLocaleString() })
            : `${rowsText(picked.length)} duplicated`,
        () => undo(set),
      )
    }
  } catch {
    // surfaced
  } finally {
    const added = made.filter((r) => r?.id)
    if (onCreated && added.length) onCreated(added)
    else onChange()
  }
}

export function RowSelectionBar({ count, onDuplicate, onDelete, onClear }: { count: number; onDuplicate: () => void; onDelete: () => void; onClear: () => void }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <FloatingBar label={i18nT("selectedRows")} className="pointer-events-auto" onEscape={onClear}>
      <span className="px-2 text-ui-sm font-medium text-ink">
        {i18nT("rowCount", { count })}
      </span>
      <FloatingBarDivider />
      <FloatingBarButton label={i18nT("duplicate")} onClick={onDuplicate}>
        <Copy className="size-4" />
      </FloatingBarButton>
      <FloatingBarButton label={i18nT("delete")} onClick={onDelete} className="text-danger-ink">
        <Trash2 className="size-4" />
      </FloatingBarButton>
      <FloatingBarDivider />
      <FloatingBarButton label={i18nT("clearTheSelection")} onClick={onClear}>
        <X className="size-4" />
      </FloatingBarButton>
    </FloatingBar>
  )
}
