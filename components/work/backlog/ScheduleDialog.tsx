"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { DateField } from "@/components/ui/date-field"
import { Label } from "@/components/ui/label"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { Switch } from "@/components/ui/switch"
import { localDay } from "@/lib/utils/timeZone"
import type { CycleSchedule } from "@/lib/work/backlog"

/**
 * The cycle schedule (B3b, PROGRAM.md D-PJ-6): a project's cycles run
 * themselves. How long each runs, a week off between them or not, how many
 * are kept ready ahead, whether unfinished tasks move on when one ends, and
 * when the first starts. Saving makes the cycles it keeps ready; stopping
 * leaves the cycles made where they are.
 */
const LENGTHS = ["1", "2", "3", "4", "6", "8"] as const
const AHEAD = ["1", "2", "3", "4", "6"] as const
// A track the width of the dialog, its choices sharing it equally; the unit follows it.
const TRACK = "flex min-w-0 flex-1 flex-nowrap"

export function ScheduleDialog({
  schedule,
  firstDay,
  onClose,
  onSave,
  onStop,
}: {
  schedule?: CycleSchedule | null
  /** The day offered for the first cycle when there's no schedule yet. */
  firstDay: string
  onClose: () => void
  onSave: (s: CycleSchedule) => void
  onStop: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const [weeks, setWeeks] = useState(String(schedule?.weeks ?? 2))
  const [cooldown, setCooldown] = useState((schedule?.cooldown_weeks ?? 0) > 0)
  const [ahead, setAhead] = useState(String(schedule?.upcoming ?? 2))
  const [rollOver, setRollOver] = useState(schedule?.roll_over ?? true)
  const [addStarted, setAddStarted] = useState(schedule?.add_started ?? false)
  const [start, setStart] = useState(schedule ? localDay(new Date(schedule.starts_at)) : firstDay)
  // Stopping changes what happens every cycle, so it asks first, in place.
  const [stopping, setStopping] = useState(false)
  const ids = {
    weeks: useId(),
    ahead: useId(),
    cooldown: useId(),
    roll: useId(),
    started: useId(),
    start: useId(),
  }
  // A schedule kept more ready than the choices offer still shows its own number.
  const aheadOptions = (AHEAD as readonly string[]).includes(ahead) ? AHEAD : [...AHEAD, ahead]
  return (
    <ResponsiveDialog
      title={schedule ? i18nT("cycleSchedule") : i18nT("runCyclesAutomatically")}
      description={i18nT("eachCycleStartsAndEnds")}
      onClose={onClose}
      wide
      footer={
        stopping ? (
          <>
            <p className="text-ui-sm text-foreground sm:mr-auto" data-stop-confirm="">
              {i18nT("stopRunningCyclesTheOnes")}</p>
            <Button variant="ghost" size="sm" onClick={() => setStopping(false)}>
              {i18nT("keepThemRunning")}</Button>
            <Button variant="destructive" size="sm" onClick={onStop}>
              {i18nT("stop")}</Button>
          </>
        ) : (
          <>
            {schedule ? (
              <Button variant="ghost" size="sm" className="text-danger-ink sm:mr-auto" onClick={() => setStopping(true)}>
                {i18nT("stopRunningThem")}</Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={onClose}>
              {i18nT("cancel")}</Button>
            <Button
              size="sm"
              disabled={!start}
              onClick={() =>
                onSave({
                  weeks: Number(weeks),
                  cooldown_weeks: cooldown ? 1 : 0,
                  upcoming: Number(ahead),
                  roll_over: rollOver,
                  add_started: addStarted,
                  starts_at: start,
                })
              }
            >
              {schedule ? i18nT("save") : i18nT("runThem")}
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-4 pb-2" data-schedule-form="">
        <div className="grid gap-1.5">
          <Label id={ids.weeks}>{i18nT("weeksEachCycleRuns")}</Label>
          <div className="flex items-center gap-2">
            <SegmentedControl
              aria-labelledby={ids.weeks}
              value={weeks}
              onValueChange={setWeeks}
              className={TRACK}
              itemClassName="flex-1"
              options={LENGTHS.map((w) => ({
                value: w,
                label: <span aria-label={w === "1" ? i18nT("t1Week") : i18nT("weeks3", { value0: (w) })}>{w}</span>,
              }))}
            />
            <span aria-hidden className="text-meta text-ink-3">
              weeks
            </span>
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.start}>{i18nT("theFirstOneStarts")}</Label>
          <DateField id={ids.start} aria-label={i18nT("theFirstOneStarts")} value={start} onChange={setStart} required />
        </div>
        <div className="grid gap-1.5">
          <Label id={ids.ahead}>{i18nT("cyclesReadyAhead")}</Label>
          <div className="flex items-center gap-2">
            <SegmentedControl
              aria-labelledby={ids.ahead}
              value={ahead}
              onValueChange={setAhead}
              className={TRACK}
              itemClassName="flex-1"
              options={aheadOptions.map((n) => ({
                value: n,
                label: <span aria-label={n === "1" ? i18nT("t1Cycle") : i18nT("cycles3", { value0: (n) })}>{n}</span>,
              }))}
            />
            <span aria-hidden className="text-meta text-ink-3">
              cycles
            </span>
          </div>
        </div>
        <div className="grid">
          <label htmlFor={ids.cooldown} className="flex min-h-11 cursor-pointer sm:min-h-10 items-center justify-between gap-3 text-ui-sm text-foreground">
            {i18nT("aWeekOffBetweenCycles")}<Switch id={ids.cooldown} aria-label={i18nT("aWeekOffBetweenCycles")} checked={cooldown} onCheckedChange={setCooldown} />
          </label>
          <label htmlFor={ids.roll} className="flex min-h-11 cursor-pointer sm:min-h-10 items-center justify-between gap-3 text-ui-sm text-foreground">
            {i18nT("moveUnfinishedTasksToThe")}<Switch id={ids.roll} aria-label={i18nT("moveUnfinishedTasksToThe")} checked={rollOver} onCheckedChange={setRollOver} />
          </label>
          <label htmlFor={ids.started} className="flex min-h-11 cursor-pointer sm:min-h-10 items-center justify-between gap-3 text-ui-sm text-foreground">
            {i18nT("addTasksToTheRunning")}<Switch id={ids.started} aria-label={i18nT("addTasksToTheRunning")} checked={addStarted} onCheckedChange={setAddStarted} />
          </label>
        </div>
      </div>
    </ResponsiveDialog>
  )
}
