"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ErrorState } from "@/components/ui/error-state"
import { TimeField } from "@/components/ui/date-field"
import { Label } from "@/components/ui/label"
import { useCheckIns } from "@/hooks/useCheckIns"
import { useToast } from "@/hooks/use-toast"
import { Loader2, Pause, Play, Plus, Trash2 } from "@/lib/icons"
import { DAY_LABELS, SUGGESTED_QUESTIONS, describeSchedule, nextLabel, type CheckIn, type CheckInInput } from "@/lib/checkins"
import { cn } from "@/lib/utils/helpers/cn"
import { zoneLabel } from "@/lib/utils/zones"
import { browserTZ } from "@/lib/utils/timeZone"
import { clockTime } from "@/lib/utils/date/clock"

const DAY_KEYS = ["weekdayMon", "weekdayTue", "weekdayWed", "weekdayThu", "weekdayFri", "weekdaySat", "weekdaySun"]

/** Setting up a check-in, or changing one: the question, the days and the time. */
function CheckInForm({ editing, onSave, onCancel }: { editing?: CheckIn; onSave: (input: CheckInInput) => Promise<unknown>; onCancel: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const [question, setQuestion] = useState(editing?.question ?? "")
  const [days, setDays] = useState<number[]>(editing?.days ?? [1, 2, 3, 4, 5])
  const [time, setTime] = useState(editing?.time ?? "17:00")
  const [busy, setBusy] = useState(false)
  const tz = editing?.tz ?? browserTZ()
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])

  const save = async () => {
    if (!question.trim() || days.length === 0 || busy) return
    setBusy(true)
    try {
      await onSave({ question, days, time, tz })
      onCancel()
    } catch {
      // The server's message is shown already.
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="grid gap-3 rounded-lg border border-border/70 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      aria-label={editing ? i18nT("changeTheCheckIn") : i18nT("setUpACheckIn")}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="checkin-question">{i18nT("question")}</Label>
        <Input
          id="checkin-question"
          value={question}
          maxLength={300}
          autoFocus
          placeholder={i18nT("whatDidYouWorkOn")}
          onChange={(e) => setQuestion(e.target.value)}
        />
        {!editing && !question && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((s) => (
              <button
                key={s.question}
                type="button"
                className="rounded-full border border-border/70 px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => {
                  setQuestion(s.question)
                  setDays(s.days)
                  setTime(s.time)
                }}
              >
                {i18nT(s.questionKey, { defaultValue: s.question })}
              </button>
            ))}
          </div>
        )}
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-sm font-medium">{i18nT("askedOn")}</legend>
        <div className="flex flex-wrap gap-1" role="group" aria-label={i18nT("askedOn")}>
          {DAY_LABELS.map((label, i) => {
            const on = days.includes(i + 1)
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(i + 1)}
                className={cn(
                  "h-8 w-11 rounded-md border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70",
                  on ? "border-transparent bg-primary text-primary-foreground" : "border-border/70 text-muted-foreground hover:bg-accent",
                )}
              >
                {i18nT(DAY_KEYS[i], { defaultValue: label })}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-time">{i18nT("atTime")}</Label>
          <TimeField id="checkin-time" value={time} onChange={setTime} className="h-9 w-32" required />
        </div>
        <p className="pb-2 text-xs text-muted-foreground">{zoneLabel(tz)}</p>
      </div>
      <p className="text-xs text-muted-foreground">
        {i18nT("everyoneInTheChannelIs")}</p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          {i18nT("cancel")}</Button>
        <Button type="submit" size="sm" disabled={!question.trim() || days.length === 0} busy={busy}>
          {editing ? i18nT("save") : i18nT("setUpCheckIn")}
        </Button>
      </div>
    </form>
  )
}

/**
 * A channel's automatic check-ins: a question asked on a schedule, answered in
 * its thread. Everyone in the channel sees them; its admins set them up. Shown
 * in its own dialog, from the channel's ⋯ menu.
 */
export function ChannelCheckIns({ channelId }: { channelId: string }) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const { checkIns, canEdit, isLoading, failed, retry, create, edit, setPaused, remove, askNow } = useCheckIns(channelId)
  const [form, setForm] = useState<{ editing?: CheckIn } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  // The check-in a request is running for: its buttons wait, so a double
  // click can't ask everyone twice.
  const [pending, setPending] = useState<string | null>(null)

  // The failure first: SWR's own retries load again with nothing held.
  if (failed) {
    return <ErrorState subject="check-ins" subjectKey="errorLoadCheckIns" onRetry={retry} retrying={isLoading} />
  }
  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label={i18nT("loadingCheckIns")} />
      </div>
    )
  }

  const run = (id: string, fn: () => Promise<unknown>, done: string) => () => {
    if (pending) return
    setPending(id)
    void fn()
      .then(() => toast({ title: done }))
      .catch(() => {})
      .finally(() => setPending(null))
  }

  return (
    <section className="grid gap-3" aria-label={i18nT("checkInsTitle")}>
      {checkIns.length === 0 && !form && (
        <p className="text-sm text-muted-foreground">
          {canEdit
            ? i18nT("askTheChannelAQuestion", { value0: (clockTime("17:00")) })
            : i18nT("thisChannelHasNoCheck")}
        </p>
      )}
      {canEdit && !form && (
        <div>
          <Button size="sm" variant={checkIns.length === 0 ? "default" : "outline"} onClick={() => setForm({})}>
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            {i18nT("newCheckIn")}</Button>
        </div>
      )}
      {form && !form.editing && <CheckInForm onSave={create} onCancel={() => setForm(null)} />}
      <ul className="grid gap-2">
        {checkIns.map((c) =>
          form?.editing?.id === c.id ? (
            <li key={c.id}>
              <CheckInForm editing={c} onSave={(input) => edit(c.id, input)} onCancel={() => setForm(null)} />
            </li>
          ) : (
            <li key={c.id} className="grid gap-1.5 rounded-lg border border-border/60 p-3">
              <p className="text-sm font-medium">{c.question}</p>
              <p className="text-xs text-muted-foreground">
                {describeSchedule(c.days, c.time, i18nT)} ({zoneLabel(c.tz)}){c.paused ? i18nT("paused2") : nextLabel(c.next_run_at, i18nT) ? i18nT("next4", { value0: (nextLabel(c.next_run_at, i18nT)) }) : ""}
              </p>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-1">
                  {confirming === c.id ? (
                    <>
                      <span className="text-xs text-muted-foreground">{i18nT("deleteItPastAnswersStay")}</span>
                      <Button size="sm" variant="ghost" className="h-7" onClick={() => setConfirming(null)}>
                        {i18nT("keep")}</Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7"
                        disabled={pending === c.id}
                        onClick={run(c.id, () => remove(c.id), i18nT("checkInDeleted"))}
                      >
                        {i18nT("delete")}</Button>
                    </>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        disabled={pending === c.id}
                        onClick={run(c.id, () => askNow(c.id), i18nT("checkInAsked"))}
                      >
                        {i18nT("askNow")}</Button>
                      <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={pending === c.id} onClick={() => setForm({ editing: c })}>
                        {i18nT("edit")}</Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label={c.paused ? i18nT("resumeTheCheckIn") : i18nT("pauseTheCheckIn")}
                        disabled={pending === c.id}
                        onClick={run(c.id, () => setPaused(c.id, !c.paused), c.paused ? i18nT("checkInResumed") : i18nT("checkInPaused"))}
                      >
                        {c.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label={i18nT("deleteTheCheckIn")}
                        disabled={pending === c.id}
                        onClick={() => setConfirming(c.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              )}
            </li>
          ),
        )}
      </ul>
    </section>
  )
}
