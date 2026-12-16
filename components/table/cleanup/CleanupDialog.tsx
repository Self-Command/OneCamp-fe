"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A table's clean-ups (tables G2b; gsheets-grid-01 item 5): remove duplicate
 * rows, trim spaces, split a text column, each over every row of the view,
 * read here or not, as the server runs it (lib/tables/transform). The dialog
 * counts first, with a dry run that writes nothing, so Apply says what it
 * will do; Apply is then one step that one Undo takes back, deleted rows
 * included. Opened from the More menu (over the view's shown fields) or from
 * a column's menu (that column alone). A drawer on a phone, its footer pinned
 * (ResponsiveDialog). A chunk of its own, loaded on the first clean-up.
 */

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useStableCallback } from "@/hooks/useStableCallback"
import { useUndoToast } from "@/components/table/ledger/useUndoToast"
import { cellsText, count, leftText, stepFields, stepRefusal, transformRows, viewNamed, type CleanStep, type TransformInput, type TransformResult } from "@/lib/tables/transform"
import { undoableWrite } from "@/lib/tables/ledger"
import type { CellEdits } from "@/lib/tables/useCellCommit"
import type { ViewRows } from "@/lib/tables/viewRows"
import type { TableField } from "@/services/tableService"

export interface CleanupDialogProps {
  step: CleanStep
  /** The column it was opened from: the step covers it alone. None: the view's shown fields. */
  field?: string
  tableId: string
  /** The fields the view shows, in order. */
  shown: TableField[]
  /** The view as it is now, its rows to be named (lib/tables/viewRows). */
  view: () => Promise<ViewRows>
  /**
   * The page's edit path (useCellCommit's), as the record and the trash take it: its write, the table's undo order (a
   * step is the reader's to undo), and its undo, the toasts' one Undo path (a step's change set back, in that order).
   */
  commit: Pick<CellEdits, "write" | "undo">
  /** Rows were changed: the page reads them again. */
  onChanged: () => void
  onClose: () => void
}

const TITLE_KEYS: Record<CleanStep, string> = {
  dedupe: "cleanupDedupeTitle",
  trim: "cleanupTrimTitle",
  split: "cleanupSplitTitle",
}

type Words = (key: string, options?: Record<string, string | number>) => string

function cellCount(n: number, t?: Words): string {
  return t ? t("cellCount", { count: n, formatted: count(n) }) : `${count(n)} ${n === 1 ? "cell" : "cells"}`
}

function rowCount(n: number, t?: Words): string {
  return t ? t("formattedRowCount", { count: n, formatted: count(n) }) : `${count(n)} ${n === 1 ? "row" : "rows"}`
}

/** What a dry run found, in words, and the Apply button's. */
function said(step: CleanStep, r: TransformResult, t?: Words): { count: string; more?: string; apply: string } {
  if (step === "dedupe") {
    return r.rows
      ? {
          count: t
            ? t("duplicateRowsOfTotal", { count: r.rows, formatted: count(r.rows), total: count(r.walked) })
            : `${count(r.rows)} duplicate ${r.rows === 1 ? "row" : "rows"} of ${count(r.walked)}`,
          apply: t ? t("removeRowsCount", { count: r.rows, formatted: count(r.rows) }) : `Remove ${count(r.rows)} ${r.rows === 1 ? "row" : "rows"}`,
        }
      : {
          count: t
            ? t("noDuplicateRowsIn", { count: r.walked, formatted: count(r.walked) })
            : `No duplicate rows in ${count(r.walked)} ${r.walked === 1 ? "row" : "rows"}`,
          apply: t ? t("removeRows") : "Remove rows",
        }
  }
  if (step === "trim") {
    return r.cells
      ? {
          count: t
            ? t("trimCellsInRows", {
                count: r.cells,
                cells: cellCount(r.cells, t),
                rows: rowCount(r.walked, t),
              })
            : `${cellsText(r.cells)} with spaces to trim, in ${count(r.walked)} ${r.walked === 1 ? "row" : "rows"}`,
          apply: t ? t("trimCellsApply", { cells: cellCount(r.cells, t) }) : `Trim ${cellsText(r.cells)}`,
        }
      : {
          count: t
            ? t("noSpacesToTrim", { count: r.walked, formatted: count(r.walked) })
            : `No spaces to trim in ${count(r.walked)} ${r.walked === 1 ? "row" : "rows"}`,
          apply: t ? t("trimSpaces") : "Trim spaces",
        }
  }
  const over = r.overwrites
    ? t
      ? t("filledCellsOverwrite", { count: r.overwrites, formatted: count(r.overwrites) })
      : `${count(r.overwrites)} filled ${r.overwrites === 1 ? "cell" : "cells"} will be written over`
    : undefined
  if (!r.rows) {
    return {
      count: t
        ? t("nothingToSplitIn", { count: r.walked, formatted: count(r.walked) })
        : `Nothing to split in ${count(r.walked)} ${r.walked === 1 ? "row" : "rows"}`,
      apply: t ? t("split") : "Split",
    }
  }
  const parts = r.max_parts ?? 1
  return {
    count:
      parts > 1
        ? t
          ? t("splitCellsIntoParts", { count: parts, cells: cellCount(r.rows, t) })
          : `Splits ${cellsText(r.rows)} into up to ${count(parts)} parts`
        : t
          ? t("splitCopiesWhole", { cells: cellCount(r.rows, t) })
          : `Copies ${cellsText(r.rows)} whole: none has the separator`,
    more: over,
    apply: t ? t("splitCellsApply", { cells: cellCount(r.rows, t) }) : `Split ${cellsText(r.rows)}`,
  }
}

/** What a step did, for its toast. */
function done(step: CleanStep, r: TransformResult, t?: Words): string {
  if (step === "dedupe") {
    return t
      ? t("removedDuplicateRows", { count: r.deleted, formatted: count(r.deleted) })
      : `Removed ${count(r.deleted)} duplicate ${r.deleted === 1 ? "row" : "rows"}`
  }
  return step === "trim"
    ? t
      ? t("trimmedSpacesIn", { cells: cellCount(r.cells, t) })
      : `Trimmed spaces in ${cellsText(r.cells)}`
    : t
      ? t("splitCellsDone", { cells: cellCount(r.rows, t) })
      : `Split ${cellsText(r.rows)}`
}

type Named = Awaited<ReturnType<typeof viewNamed>>

export function CleanupDialog({ step, field, tableId, shown, view, commit, onChanged, onClose }: CleanupDialogProps) {
    const { t: i18nT } = useTranslation();
  
  const texts = stepFields(shown)
  const [source, setSource] = React.useState(() => field ?? texts[0]?.id ?? "")
  const [separator, setSeparator] = React.useState(",")
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(() => new Set())
  const [found, setFound] = React.useState<{ r: TransformResult; named: Named } | null>(null)
  // The dry run's count in flight (the step waits for it), and the step's own write (its button busy).
  const [counting, setCounting] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState<string | null>(null)
  // Bumped when a write changed nothing: the dry run counts again.
  const [round, setRound] = React.useState(0)
  const offerUndo = useUndoToast(onChanged)
  const viewNow = useStableCallback(view)

  // The fields it covers: a column alone when opened from one; else a dedupe compares every shown field, a trim tidies the text ones.
  const fields = step === "split" ? [source].filter(Boolean) : field ? [field] : (step === "dedupe" ? shown : texts).map((f) => f.id)
  // A split's parts go to the text fields picked, the first part to the first, in the table's order.
  const targets = texts.filter((f) => f.id !== source)
  const into = targets.filter((f) => picked.has(f.id)).map((f) => f.id)
  const asked: TransformInput = { step, fields, ...(step === "split" ? { separator, into } : {}) }
  const key = JSON.stringify(asked)
  const ready = fields.length > 0 && (step !== "split" || (into.length > 0 && separator !== ""))
  const hint =
    step === "split" && targets.length
      ? !into.length
        ? i18nT("cleanupPickTargets")
        : separator
          ? ""
          : i18nT("cleanupEnterSeparator")
      : ""

  React.useEffect(() => {
    setFound(null)
    if (!ready) return
    const ask = new AbortController()
    const wait = setTimeout(async () => {
      setCounting(true)
      try {
        const named = await viewNamed(await viewNow())
        const r = await transformRows(tableId, { ...(JSON.parse(key) as TransformInput), dry_run: true, ...named }, ask.signal)
        setFound({ r, named })
        setNote(null)
      } catch (e) {
        if (ask.signal.aborted) return
        setNote(stepRefusal(e))
      } finally {
        if (!ask.signal.aborted) setCounting(false)
      }
    }, 250)
    return () => {
      clearTimeout(wait)
      ask.abort()
    }
  }, [key, ready, round, tableId, viewNow])

  const words = found ? said(step, found.r, i18nT) : null
  const some = !!found && (step === "dedupe" ? found.r.rows : step === "trim" ? found.r.cells : found.r.rows) > 0

  // The step itself, over the rows the dry run counted: one Undo takes all of it back.
  const apply = async () => {
    if (!found) return
    setBusy(true)
    try {
      // set: none when an Undo pressed on its way took it back already, so no toast offers it again (V-381).
      const { answer: r, set } = await undoableWrite(commit.write, "clean-up", () => transformRows(tableId, { ...asked, ...found.named }, undefined), (t) => t.change_sets[0] ?? null)
      onChanged()
      if (!r.change_sets.length) {
        setNote(leftText(r) ?? i18nT("cleanupNothingChanged"))
        setRound((n) => n + 1)
        return
      }
      if (set) offerUndo(done(step, r, i18nT), () => commit.undo(set), leftText(r))
      onClose()
    } catch (e) {
      setNote(stepRefusal(e))
    } finally {
      setBusy(false)
    }
  }

  const from = field ? shown.find((f) => f.id === field)?.name : undefined
  const description =
    step === "dedupe"
      ? from
        ? i18nT("cleanupDedupeDescField", { field: from })
        : i18nT("cleanupDedupeDescAll")
      : step === "trim"
        ? from
          ? i18nT("cleanupTrimDescField", { field: from })
          : i18nT("cleanupTrimDescAll")
        : i18nT("cleanupSplitDesc")
  const footer = (
    <>
      <Button type="button" variant="ghost" onClick={onClose}>
        {i18nT("cancel")}</Button>
      <Button type="button" busy={busy} disabled={counting || !some} onClick={() => void apply()}>
        {words?.apply ?? (step === "dedupe" ? i18nT("removeRows") : step === "trim" ? i18nT("trimSpaces") : i18nT("split"))}
      </Button>
    </>
  )
  return (
    <ResponsiveDialog title={i18nT(TITLE_KEYS[step])} description={description} footer={footer} onClose={onClose}>
      <div className="flex min-w-0 flex-col gap-4 text-ui-sm" data-cleanup={step}>
        {step === "split" ? (
          <>
            {field ? null : texts.length ? (
              <label className="flex flex-col gap-1.5">
                <span className="text-meta font-medium text-ink-2">{i18nT("columnToSplit")}</span>
                <Select
                  value={source}
                  onValueChange={(id) => {
                    setSource(id)
                    setPicked((p) => new Set([...p].filter((x) => x !== id)))
                  }}
                >
                  <SelectTrigger aria-label={i18nT("columnToSplit")} className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {texts.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ) : (
              <p className="text-ink-2">{i18nT("thisViewShowsNoText")}</p>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-meta font-medium text-ink-2">{i18nT("separator")}</span>
              <Input value={separator} onChange={(e) => setSeparator(e.target.value)} aria-label={i18nT("separator")} maxLength={20} className="h-9 w-24 font-mono" />
            </label>
            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className="mb-1.5 text-meta font-medium text-ink-2">{i18nT("into")}</legend>
              {targets.length ? (
                targets.map((f) => (
                  <label key={f.id} className="flex min-h-8 items-center gap-2 text-ink">
                    <Checkbox
                      checked={picked.has(f.id)}
                      onCheckedChange={(v) => setPicked((p) => (v === true ? new Set([...p, f.id]) : new Set([...p].filter((x) => x !== f.id))))}
                      aria-label={f.name}
                    />
                    <span className="min-w-0 truncate">{f.name}</span>
                  </label>
                ))
              ) : (
                <p className="text-ink-2">{i18nT("addATextColumnFor")}</p>
              )}
            </fieldset>
          </>
        ) : null}
        <div className="flex min-h-10 flex-col justify-center gap-0.5">
          <p role="status" className="font-medium text-ink">
            {words?.count ?? (ready ? (note ? "" : i18nT("counting")) : hint)}
          </p>
          {words?.more ? <p className="text-meta text-warning-ink">{words.more}</p> : null}
        </div>
        {note ? (
          <p role="alert" className="text-meta text-danger-ink">
            {note}
          </p>
        ) : null}
      </div>
    </ResponsiveDialog>
  )
}
