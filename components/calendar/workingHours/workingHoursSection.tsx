"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { ZonePicker } from "@/components/ui/zonePicker"
import { SettingsSection } from "@/components/ui/settingsSection"
import { SavedTick, useSaveStatus } from "@/components/ui/saveStatus"
import { X } from "@/lib/icons"
import { usePreference } from "@/lib/preferences/usePreference"
import { browserTZ } from "@/lib/utils/timeZone"
import { zoneCity, zoneLabel } from "@/lib/utils/zones"
import { MAX_OTHER_ZONES, type OtherZone } from "@/lib/calendar/otherZones"
import { WORKING_WEEK, weekOrder, weekProblem, type Week } from "@/lib/calendar/workingHours"
import { WeekHoursEditor } from "@/components/calendar/workingHours/weekHoursEditor"

/** The longest name a zone's column takes, in characters (the server's maxZoneLabel). */
const MAX_ZONE_NAME = 24
const CLOCKS: { value: "auto" | "12" | "24"; key: string; label: string }[] = [
  { value: "auto", key: "automatic", label: "Automatic" },
  { value: "12", key: "twelveHour", label: "12-hour" },
  { value: "24", key: "twentyFourHour", label: "24-hour" },
]
const WEEK_STARTS: { value: "1" | "0" | "6"; key: string; label: string }[] = [
  { value: "1", key: "monday", label: "Monday" },
  { value: "0", key: "sunday", label: "Sunday" },
  { value: "6", key: "saturday", label: "Saturday" },
]

/**
 * A change kept the moment it's made, with its row's tick, and offered back as
 * every save that ticks is (design-14): back is the value it had (null: the
 * default again).
 */
function keep<T>(save: ReturnType<typeof useSaveStatus>, set: (value: T | null) => Promise<void>, what: string, to: T | null, from: T | null): Promise<boolean> {
  return save.run(() => set(to), { what, undo: () => keep(save, set, what, from, to) })
}

/**
 * The zones your day and week show beside yours (calendar head 6, gcal-3;
 * Person Preferences calendar.zones): up to two, each with the name its
 * column says (its city when none), kept the moment they change, with their
 * tick. The server says why it refuses one (a zone twice).
 */
function OtherZones() {
    const { t: i18nT } = useTranslation();
  
  const [kept, setKept] = usePreference<OtherZone[]>("calendar.zones")
  const save = useSaveStatus()
  const zones = kept ?? []
  const change = (next: OtherZone[], what: string) => void keep(save, setKept, what, next, zones)
  const named = (z: OtherZone, label: string): OtherZone => (label ? { zone: z.zone, label } : { zone: z.zone })
  return (
    <div className="grid gap-1.5" data-other-zones="">
      <div className="flex items-center gap-2 text-ui-sm font-medium text-ink">
        {i18nT("otherTimeZones")}<SavedTick status={save.status} />
      </div>
      {zones.map((z, i) => (
        <div key={z.zone} className="flex min-w-0 flex-wrap items-center gap-2" data-other-zone={z.zone}>
          <ZonePicker
            tz={z.zone}
            label={i18nT("otherTimeZone", { value0: (i + 1) })}
            onTz={(tz) => change(zones.map((o, j) => (j === i ? { ...o, zone: tz } : o)), i18nT("otherTimeZoneChangedToast", { value0: zoneCity(tz) }))}
            className="-ml-2 w-fit max-w-full"
          />
          <ZoneName
            key={z.label ?? ""}
            zone={z}
            onName={(label) => change(zones.map((o, j) => (j === i ? named(o, label) : o)), i18nT("zoneNameChangedToast", { value0: label || zoneCity(z.zone) }))}
          />
          <Button variant="ghost" size="icon-sm" aria-label={i18nT("remove2", { value0: (z.label || zoneCity(z.zone)) })} onClick={() => change(zones.filter((_, j) => j !== i), i18nT("zoneRemovedToast", { value0: z.label || zoneCity(z.zone) }))}>
            <X />
          </Button>
        </div>
      ))}
      {zones.length < MAX_OTHER_ZONES ? (
        <ZonePicker tz="" adds={i18nT("addATimeZone")} onTz={(tz) => change([...zones, { zone: tz }], i18nT("zoneAddedToast", { value0: zoneCity(tz) }))} className="-ml-2 w-fit" />
      ) : null}
      <p className="text-meta text-ink-3">{i18nT("shownBesideYoursOnYour")}</p>
      {save.status.error ? <p className="text-meta text-danger-ink">{save.status.error}</p> : null}
    </div>
  )
}

/** A zone's column name, kept when the field is left or Enter is pressed; its city when left empty. */
function ZoneName({ zone, onName }: { zone: OtherZone; onName: (label: string) => void }) {
    const { t: i18nT } = useTranslation();
  
  const [text, setText] = React.useState(zone.label ?? "")
  const commit = () => {
    const label = text.trim()
    if (label !== (zone.label ?? "")) onName(label)
  }
  return (
    <Input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      maxLength={MAX_ZONE_NAME}
      placeholder={zoneCity(zone.zone)}
      aria-label={i18nT("nameFor", { value0: (zoneCity(zone.zone)) })}
      className="w-40"
    />
  )
}

/**
 * Your time zone, the day your week starts and your working hours (calendar
 * A3; Person Preferences zone, week_start and calendar.working_hours), saved
 * the moment they change, each with its tick. Find a time offers what falls
 * in everyone's hours, the event form says when a time is outside a guest's,
 * and the week draws yours. The zone is never guessed silently: until you
 * keep one, it suggests your browser's in one line.
 */
export function WorkingHoursSection() {
    const { t: i18nT } = useTranslation();
    const clockOptions = CLOCKS.map((c) => ({ value: c.value, label: i18nT(c.key, { defaultValue: c.label }) }))
    const weekStartOptions = WEEK_STARTS.map((w) => ({ value: w.value, label: i18nT(w.key, { defaultValue: w.label }) }))
  
  const [zone, setZone] = usePreference<string | null>("zone")
  const [weekStart, setWeekStart] = usePreference<number>("week_start")
  const [clock, setClock] = usePreference<"auto" | "12" | "24">("clock")
  const clockSave = useSaveStatus()
  const [hours, setHours] = usePreference<Week | null>("calendar.working_hours")
  const zoneSave = useSaveStatus()
  const startSave = useSaveStatus()
  const hoursSave = useSaveStatus()
  // The hours as being edited: a range can be half typed (09:00 to 08:00) while
  // the server would refuse it, so what's shown runs ahead of what's kept.
  const [draft, setDraft] = React.useState<Week | null | undefined>(undefined)
  const shown = draft === undefined ? hours : draft
  const problem = shown ? weekProblem(shown, (key, options) => i18nT(key, options)) : null
  const guess = browserTZ()

  const keepHours = (next: Week | null) => {
    setDraft(next)
    if (next && weekProblem(next)) return
    const what = !next
      ? i18nT("workingHoursOffToast")
      : hours
        ? i18nT("workingHoursChangedToast")
        : i18nT("workingHoursOnToast")
    void keep(hoursSave, setHours, what, next, hours ?? null).then((ok) => ok && setDraft(undefined))
  }
  const keepZone = (tz: string) => void keep(zoneSave, setZone, i18nT("timeZoneChangedToast", { value0: zoneLabel(tz) }), tz, zone ?? null)
  const order = weekOrder(typeof weekStart === "number" ? weekStart : 1)

  return (
    <div className="space-y-8" data-working-hours="">
      <SettingsSection id="profile-time" title={i18nT("timeAndDate")} description={i18nT("howTimesAreWrittenFor")}>
        <div className="grid gap-5">
          <div className="grid gap-1.5" data-hours-zone="">
            <div className="flex items-center gap-2 text-ui-sm font-medium text-ink">
              {i18nT("timeZone")}<SavedTick status={zoneSave.status} />
            </div>
            {zone ? (
              <ZonePicker tz={zone} onTz={keepZone} className="-ml-2 w-fit max-w-full" />
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-ui-sm text-ink-2" data-zone-suggested="">
                <span>{i18nT("yourTimeZoneLooksLikeValue", { value0: zoneLabel(guess) })}</span>
                <Button size="sm" variant="secondary" onClick={() => keepZone(guess)}>
                  {i18nT("useIt")}</Button>
                <ZonePicker tz={guess} onTz={keepZone} label={i18nT("pickAnotherTimeZone")} className="w-fit max-w-full" />
              </div>
            )}
            {zoneSave.status.error ? <p className="text-meta text-danger-ink">{zoneSave.status.error}</p> : null}
          </div>

          <OtherZones />

          <div className="grid gap-1.5">
            <div id="week-start-label" className="flex items-center gap-2 text-ui-sm font-medium text-ink">
              {i18nT("weekStartsOn")}<SavedTick status={startSave.status} />
            </div>
            <SegmentedControl
              aria-labelledby="week-start-label"
              value={String(typeof weekStart === "number" ? weekStart : 1) as "1" | "0" | "6"}
              onValueChange={(v) => void keep(startSave, setWeekStart, i18nT("weekStartsOnToast", { value0: weekStartOptions.find((w) => w.value === v)?.label ?? v }), Number(v), typeof weekStart === "number" ? weekStart : null)}
              options={weekStartOptions}
              className="w-fit"
            />
          </div>

          <div className="grid gap-1.5">
            <div id="clock-label" className="flex items-center gap-2 text-ui-sm font-medium text-ink">
              {i18nT("clock")}<SavedTick status={clockSave.status} />
            </div>
            <SegmentedControl aria-labelledby="clock-label" value={clock ?? "auto"} onValueChange={(v) => void keep(clockSave, setClock, i18nT("clockChangedToast", { value0: clockOptions.find((c) => c.value === v)?.label ?? v }), v, clock ?? null)} options={clockOptions} className="w-fit" />
            <p className="text-meta text-ink-3">{i18nT("onEveryDeviceAutomaticFollows")}</p>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection id="profile-hours" title={i18nT("workingHours")} description={i18nT("whenPeopleCanFindA")}>
        <div className="grid gap-5">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="hours-on" className="flex items-center gap-2 text-ui-sm font-medium text-ink">
                {i18nT("setWorkingHours")}<SavedTick status={hoursSave.status} />
              </label>
              <Switch id="hours-on" checked={!!shown} onCheckedChange={(on) => keepHours(on ? WORKING_WEEK : null)} />
            </div>
            {!shown ? (
              <p className="text-meta text-ink-3">{i18nT("withoutThemPeopleCanAsk")}</p>
            ) : (
              <div className="grid gap-1" data-hours-week="">
                <WeekHoursEditor week={shown} order={order} onWeek={keepHours} />
                {problem ? (
                  <p role="alert" className="text-meta text-danger-ink">
                    {problem}
                  </p>
                ) : hoursSave.status.error ? (
                  <p className="text-meta text-danger-ink">{hoursSave.status.error}</p>
                ) : zone ? (
                  <p className="text-meta text-ink-3">{i18nT("workingHoursUseZone", { value0: zoneLabel(zone) })}</p>
                ) : (
                  <p className="text-meta text-ink-3">{i18nT("keepATimeZoneAbove")}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </SettingsSection>
    </div>
  )
}
