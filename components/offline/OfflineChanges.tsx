"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { Button } from "@/components/ui/button"
import { busyWith } from "@/lib/ui/busyWith"
import type { Op } from "@/lib/offline/outbox"
import { useProjectStatuses } from "@/hooks/useProjectStatuses"
import { useProjectMembers } from "@/hooks/useProjectFields"
import { useStatusLabel } from "@/components/task/taskStatusCell"
import { dueDateOf } from "@/components/task/DueLabel"
import { shortDate } from "@/lib/utils/date/dateWords"
import { NO_PRIORITY, TASK_PRIORITIES } from "@/types/taskScale"

/**
 * The changes made offline that need the member (projects P7-1): a field a
 * teammate changed while they were away (Keep mine / Keep theirs), a change
 * the server kept failing (Retry / Discard), and a change that can't be sent
 * because what it belongs to was never made (Discard). A dialog on a computer; on a phone the shared sheet, its actions
 * in the pinned footer.
 */

const FIELD: Record<string, string> = {
  task_name: "Name",
  task_description: "Description",
  task_status: "Status",
  task_priority: "Priority",
  task_start_date: "Start date",
  task_due_date: "Due date",
  task_assignee: "Assignee",
}

/** A value as the member would say it: in the words the rest of the app uses for it. */
export function FieldValue({ op, value }: { op: Op; value: unknown }) {
    const { t: i18nT } = useTranslation();
  
  const text = value === null || value === undefined ? "" : String(value)
  if (op.field === "task_status") return <StatusWords projectId={op.parent} value={text} />
  if (op.field === "task_assignee") return <PersonWords projectId={op.parent} id={text} />
  if (op.field === "task_priority") return <>{TASK_PRIORITIES.find((p) => p.value === text)?.label ?? NO_PRIORITY.label}</>
  if (op.field === "task_start_date" || op.field === "task_due_date") {
    const d = dueDateOf(text)
    return <>{d ? shortDate(d) : i18nT("noDate")}</>
  }
  if (op.field === "task_description") return <>{wordsOf(text) || i18nT("noneValue")}</>
  return <>{text || i18nT("noneValue")}</>
}

/** A description's words without its markup, its blocks a space apart. */
function wordsOf(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html")
  for (const block of doc.body.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, br")) block.after(" ")
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim()
}

function StatusWords({ projectId, value }: { projectId?: string; value: string }) {
    const { t: i18nT } = useTranslation();
  
  const { options } = useProjectStatuses(projectId)
  const label = useStatusLabel(options.find((o) => o.value === value))
  return <>{label || i18nT("anotherStatus")}</>
}

function PersonWords({ projectId, id }: { projectId?: string; id: string }) {
    const { t: i18nT } = useTranslation();
  
  const { nameOf } = useProjectMembers(id ? projectId : undefined)
  return <>{id ? nameOf(id) ?? i18nT("aMember") : i18nT("noOne")}</>
}

function name(op: Op): string {
  return op.label ? `“${op.label}”` : "A task"
}

export function OfflineChanges({
  conflicts,
  failed,
  held,
  onKeep,
  onRetry,
  onDiscard,
  onClose,
}: {
  conflicts: Op[]
  failed: Op[]
  held: Op[]
  onKeep(seq: number, choice: "mine" | "theirs"): Promise<void>
  onRetry(seq: number): Promise<void>
  onDiscard(seq: number): Promise<void>
  onClose(): void
}) {
    const { t: i18nT } = useTranslation();
  
  const [busy, setBusy] = React.useState<string | null>(null)
  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key)
    try {
      await work()
    } finally {
      setBusy(null)
    }
  }
  const total = conflicts.length + failed.length + held.length
  const one = total === 1 && conflicts.length === 1 ? conflicts[0] : null

  React.useEffect(() => {
    if (total === 0) onClose()
  }, [total, onClose])

  const footer = one ? (
    <>
      <Button variant="outline" {...busyWith(busy, `t${one.seq}`)} onClick={() => void run(`t${one.seq}`, () => onKeep(one.seq!, "theirs"))} data-offline-keep="theirs">
        {i18nT("keepTheirs")}</Button>
      <Button {...busyWith(busy, `m${one.seq}`)} onClick={() => void run(`m${one.seq}`, () => onKeep(one.seq!, "mine"))} data-offline-keep="mine">
        {i18nT("keepMine")}</Button>
    </>
  ) : (
    <Button variant="outline" onClick={onClose}>
      {i18nT("done")}</Button>
  )

  return (
    <ResponsiveDialog
      title={total === 1 ? i18nT("aChangeNeedsYou") : i18nT("changesNeedYou", { value0: (total) })}
      description={i18nT("madeWhileYouWereOffline")}
      onClose={onClose}
      footer={footer}
    >
      <ul className="grid gap-2" data-offline-changes="">
        {conflicts.map((op) => (
          <li key={op.seq} className="grid gap-2 rounded-lg border border-line p-3" data-offline-conflict={op.seq}>
            <p className="text-ui-sm text-ink">
              {name(op)}: <span className="font-medium">{FIELD[op.field ?? ""] ?? i18nT("aField")}</span> {i18nT("wasChangedBySomeoneElse")}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-meta">
              <dt className="text-ink-3">{i18nT("yours2")}</dt>
              <dd className="min-w-0 truncate font-medium text-ink"><FieldValue op={op} value={op.value} /></dd>
              <dt className="text-ink-3">{i18nT("now3")}</dt>
              <dd className="min-w-0 truncate text-ink-2"><FieldValue op={op} value={op.theirs} /></dd>
            </dl>
            {one ? null : (
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="outline" {...busyWith(busy, `t${op.seq}`)} onClick={() => void run(`t${op.seq}`, () => onKeep(op.seq!, "theirs"))}>
                  {i18nT("keepTheirs")}</Button>
                <Button size="sm" {...busyWith(busy, `m${op.seq}`)} onClick={() => void run(`m${op.seq}`, () => onKeep(op.seq!, "mine"))}>
                  {i18nT("keepMine")}</Button>
              </div>
            )}
          </li>
        ))}
        {failed.map((op) => (
          <li key={op.seq} className="grid gap-2 rounded-lg border border-line p-3" data-offline-failed={op.seq}>
            <p className="text-ui-sm text-ink">
              {name(op)}{i18nT("theChangeTo")}{" "}<span className="font-medium">{FIELD[op.field ?? ""] ?? i18nT("aField2")}</span> {i18nT("keepsFailingOnTheServer")}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" {...busyWith(busy, `d${op.seq}`)} onClick={() => void run(`d${op.seq}`, () => onDiscard(op.seq!))}>
                {i18nT("discard")}</Button>
              <Button size="sm" {...busyWith(busy, `r${op.seq}`)} onClick={() => void run(`r${op.seq}`, () => onRetry(op.seq!))}>
                {i18nT("retry")}</Button>
            </div>
          </li>
        ))}
        {held.map((op) => (
          <li key={op.seq} className="grid gap-2 rounded-lg border border-line p-3" data-offline-held={op.seq}>
            <p className="text-ui-sm text-ink">
              {name(op)}{i18nT("thisChangeCanTBe")}</p>
            <div className="flex justify-end">
              <Button size="sm" variant="outline" {...busyWith(busy, `d${op.seq}`)} onClick={() => void run(`d${op.seq}`, () => onDiscard(op.seq!))}>
                {i18nT("discard")}</Button>
            </div>
          </li>
        ))}
      </ul>
    </ResponsiveDialog>
  )
}
