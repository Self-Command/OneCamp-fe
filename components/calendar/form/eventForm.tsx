"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { SwitchRow } from "@/components/ui/settingsSection"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { DateField } from "@/components/ui/date-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { mayAddEventTo, useCalendarList } from "@/lib/calendar/calendarList"
import { projectHue } from "@/lib/projectHue"
import { ZonePicker } from "@/components/ui/zonePicker"
import { HUE_CLASS } from "@/components/ui/graphics/hues"
import { OWN_HUE } from "@/components/calendar/calendarTones"
import { RepeatControl } from "@/components/calendar/repeat/repeatControl"
import { FindTimeSuggestions } from "@/components/calendar/findTimeSuggestions"
import { AwayCheckbox, EventOptionCheckbox, FocusTimeCheckbox } from "@/components/calendar/FocusTimeCheckbox"
import { GuestRows } from "@/components/calendar/form/guestRows"
import { ReminderRows } from "@/components/calendar/form/reminderRows"
import { defaultRemindersFor } from "@/lib/calendar/reminders"
import { HueRow } from "@/components/calendar/form/hueRow"
import { FilesRow } from "@/components/calendar/form/filesRow"
import { RoomRows } from "@/components/calendar/form/roomRows"
import { useMayBookRooms } from "@/hooks/useRooms"
import { roomIds } from "@/lib/calendar/rooms"
import { fieldLabel, fieldRow, inlineChoice } from "@/lib/ui/fieldRow"
import { cn } from "@/lib/utils/helpers/cn"
import { mayAddToGoogle, problemNow, meets, roomSpan, withAllDay, withEndZone, withStart, withZone, type EventFormValues, type FormProblem, type OOODecline } from "@/lib/calendar/eventForm"
import { keepsOtherZone } from "@/lib/calendar/ownZone"
import { onDeviceClock, wallOf } from "@/lib/utils/date/wallTime"
import { browserTZ } from "@/lib/utils/timeZone"
import { inHours, theirTime, usePeopleHours, zoneDiffers } from "@/lib/calendar/peopleHours"
import { AlertTriangle, Globe, ListTodo, Pin, X } from "@/lib/icons"
import { ToggleChip } from "@/components/ui/toggleChip"
import { format } from "date-fns"
import { clockRange, clockTime } from "@/lib/utils/date/clock"
import { zoneCity } from "@/lib/utils/zones"
import { Button } from "@/components/ui/button"
import { StatusGlyph } from "@/components/ui/graphics/glyphs"
import { taskGlyphStatus } from "@/components/calendar/HueBlock"
import { PickTask } from "@/components/task/lazyTaskFinder"
import { blockDueBy, blockTaskOf } from "@/lib/calendar/taskBlock"
import { BlockWaits } from "@/components/calendar/blockWaits"
import type { CalendarEventTask } from "@/types/calendar"

export interface EventFormProps {
  values: EventFormValues
  onChange: (next: EventFormValues) => void
  /**
   * The calendar keeps its own events here (the one store): repeats, guests
   * by email and their roles, place, colour, zones, busy or free, who may see
   * it and the reader's reminders. Off on a server that keeps the old stores.
   */
  full: boolean
  /** The organiser: what guests may do, and "Email me when guests answer". */
  organiser: boolean
  /** People never offered as guests: whoever fills it in. */
  exclude?: string[]
  /** A new event: free times to pick from, and a copy in Google Calendar. */
  creating?: boolean
  googleConnected?: boolean
  /** The reader's default reminders per calendar, for a new event's. */
  defaultReminders?: unknown
  /** What stopped a save (its host says it when Create or Save is pressed); from then on the form says, at its field, what stops a save as the form stands. */
  problem?: FormProblem | null
  /** The own time, by kind, a save keeping the event's guests can't make it, in the server's words (its read's own_time_refused): offered off, saying why. */
  ownTimeRefused?: Partial<Record<string, string>>
  /** The title's look where the form sits: the dialog's, or the panel's. */
  titleClassName?: string
  autoFocusTitle?: boolean
  /**
   * Its rows' columns: the dialog's own (a 96 px label), or the panel's
   * (lib/ui/fieldRow), so a field opens for editing where its value was.
   */
  layout?: "dialog" | "panel"
}

const Layout = React.createContext<"dialog" | "panel">("dialog")

/** A working location's quick places (head 5d); any other is typed as its title. */
const PLACES = ["Home", "Office"]

/**
 * The one Event Form (calendar FORM; PROGRAM.md A7): the full dialog, the
 * right panel and the phone's page edit an event with it, every field once,
 * as property rows (a label column, then the value). Controlled: the host
 * holds the values and saves them (components/calendar/form/saveEvent).
 * Rows that don't apply aren't drawn: focus time, time off and time for a
 * task have no guests and don't repeat; a server with the old stores keeps
 * the fields it has. A new event can be made time for one of your tasks (B1).
 */
export function EventForm({ values: v, onChange, full, organiser, exclude = [], creating, googleConnected, defaultReminders, problem: said, ownTimeRefused, titleClassName, autoFocusTitle, layout = "dialog" }: EventFormProps) {
    const { t: i18nT } = useTranslation();
  
  const id = React.useId()
  const set = (patch: Partial<EventFormValues>) => onChange({ ...v, ...patch })
  const meeting = meets(v)
  // Once a save was stopped, the problem is said as the form stands, for every host: put right, the alert goes (DB-51).
  const problem = problemNow(v, said)
  // Rooms are a member's to book (gcal-6): a guest or a bot is never offered one.
  const rooms = useMayBookRooms() && full && meeting
  // Focus time and time for a task run from a time to a time.
  const timed = v.kind === "focus" || v.kind === "task_block"
  // A block is named for its task until it's given a name; it has nobody on it.
  const pickTask = (task: CalendarEventTask) =>
    set({ kind: "task_block", task, allDay: false, guests: [], rule: "", ...(!v.title.trim() ? { title: task.task_name ?? "" } : {}) })
  const [otherEndZone, setOtherEndZone] = React.useState(!!v.endZone)
  const length = Math.round((v.end.getTime() - v.start.getTime()) / 60000) || 30
  // Its times are read and picked on its own zones' clocks (V-642), the reader's own under them where those read otherwise.
  const endZone = v.endZone || v.zone
  const here = browserTZ()
  const yours = keepsOtherZone(v.zone, endZone, here) ? `${clockRange(v.start, v.end)} your time` : ""
  const endSaid = [problem?.field === "end" && `${id}-problem`, yours && `${id}-yours`].filter(Boolean).join(" ")

  return (
    <Layout.Provider value={layout}>
    <div className="grid" data-event-form="">
      <div className="pb-3">
        <input
          value={v.title}
          onChange={(e) => set({ title: e.target.value })}
          autoFocus={autoFocusTitle}
          aria-label={i18nT("title")}
          aria-invalid={problem?.field === "title" || undefined}
          aria-describedby={problem?.field === "title" ? `${id}-problem` : undefined}
          placeholder={v.kind === "focus" ? i18nT("focusTime") : v.kind === "out_of_office" ? i18nT("away") : v.kind === "working_location" ? i18nT("whereYouReWorking") : v.kind === "task_block" ? v.task?.task_name || i18nT("timeForATask") : i18nT("eventTitle")}
          className={cn("w-full bg-transparent font-display text-title-2 font-semibold text-ink outline-none placeholder:text-ink-3", titleClassName)}
        />
        {problem?.field === "title" ? (
          <p id={`${id}-problem`} role="alert" className="pt-1 text-meta text-danger-ink">
            {problem.message}
          </p>
        ) : null}
      </div>

      {v.kind === "task_block" ? (
        <TaskRow
          task={v.task}
          creating={!!creating}
          dueBy={blockDueBy(v.start)}
          problem={problem?.field === "task" ? problem.message : undefined}
          problemId={id}
          onPick={pickTask}
          onClear={() => set({ kind: "event", task: null })}
        />
      ) : null}

      {full && !timed ? (
        // One 44 px row, its switch at the end, on a phone's sheet and a dialog alike (the shared SwitchRow).
        <SwitchRow
          id={`${id}-allday`}
          label={i18nT("allDay")}
          checked={v.allDay}
          onChange={(on) => onChange(withAllDay(v, on))}
          className="min-h-11 px-0 py-1 hover:bg-transparent"
        />
      ) : null}
      {v.allDay ? (
        <>
          <Row label={i18nT("starts")} htmlFor={`${id}-start`}>
            <DateField id={`${id}-start`} aria-label={i18nT("start")} value={v.startDate} onChange={(d) => d && set({ startDate: d, lastDate: d > v.lastDate ? d : v.lastDate })} dense />
          </Row>
          <Row label={i18nT("ends")} htmlFor={`${id}-end`}>
            <DateField id={`${id}-end`} aria-label={i18nT("end")} min={v.startDate} value={v.lastDate} onChange={(d) => d && set({ lastDate: d })} dense aria-invalid={problem?.field === "end" || undefined} />
            {problem?.field === "end" ? <Problem id={id} message={problem.message} /> : null}
          </Row>
        </>
      ) : (
        <>
          <Row label={i18nT("starts")} htmlFor={`${id}-start`}>
            <DateTimePicker id={`${id}-start`} aria-label={i18nT("start")} zone={v.zone} named={keepsOtherZone(v.zone, v.zone, here)} value={v.start} onChange={(d) => onChange(withStart(v, d))} />
          </Row>
          <Row label={i18nT("ends")} htmlFor={`${id}-end`}>
            <DateTimePicker
              id={`${id}-end`}
              aria-label={i18nT("end")}
              zone={endZone}
              named={keepsOtherZone(endZone, endZone, here)}
              since={v.start}
              value={v.end}
              onChange={(d) => set({ end: d })}
              aria-invalid={problem?.field === "end" || undefined}
              aria-describedby={endSaid || undefined}
            />
            {problem?.field === "end" ? <Problem id={id} message={problem.message} /> : null}
            {yours ? (
              <p id={`${id}-yours`} className="pt-1.5 text-meta tabular-nums text-ink-3" data-your-time="">
                {yours}
              </p>
            ) : null}
            {meeting ? <GuestHours guests={v.guests} start={v.start} end={v.end} saidYours={!!yours} /> : null}
          </Row>
          {full ? (
            <Row label={i18nT("timeZone")}>
              {/* Two zones say which is which before each picker, in this form's chunk, not the shared picker's (the booking page loads that); each picker's name says it too. */}
              <div className={cn("grid gap-0.5", otherEndZone && "grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1")}>
                {otherEndZone ? <ZoneSays>{i18nT("startsIn")}</ZoneSays> : null}
                <ZonePicker tz={v.zone} onTz={(zone) => onChange(withZone(v, zone))} label={otherEndZone ? i18nT("startsIn") : undefined} className={cn("w-fit max-w-full", !otherEndZone && "-ml-2")} />
                {otherEndZone ? (
                  <>
                    <ZoneSays>{i18nT("endsIn")}</ZoneSays>
                    <ZonePicker tz={endZone} onTz={(zone) => onChange(withEndZone(v, zone))} label={i18nT("endsIn")} className="w-fit max-w-full" />
                  </>
                ) : (
                  <button type="button" onClick={() => setOtherEndZone(true)} className="w-fit text-meta text-ink-3 hover:text-ink-2 hover:underline" data-touch-target="">
                    {i18nT("endsInAnotherTimeZone")}</button>
                )}
              </div>
            </Row>
          ) : null}
        </>
      )}

      {full && (meeting || v.kind === "working_location") ? (
        <Row label={i18nT("repeat")} htmlFor={`${id}-repeat`}>
          <RepeatControl id={`${id}-repeat`} start={v.allDay ? new Date(`${v.startDate}T12:00:00`) : onDeviceClock(wallOf(v.start, v.zone))} rule={v.rule} onChange={(rule) => set({ rule })} />
        </Row>
      ) : null}

      {meeting ? (
        <Row label={i18nT("guests")} htmlFor={`${id}-guests`} align="start">
          <GuestRows
            id={`${id}-guests`}
            guests={v.guests}
            onChange={(guests) => set({ guests })}
            allowEmail={full}
            exclude={exclude}
            {...(full && organiser
              ? {
                  permissions: { modify: v.guestsCanModify, invite: v.guestsCanInvite, seeGuests: v.guestsCanSeeGuests },
                  onPermissions: (p) => set({ guestsCanModify: p.modify, guestsCanInvite: p.invite, guestsCanSeeGuests: p.seeGuests }),
                }
              : {})}
          />
        </Row>
      ) : null}

      {rooms ? (
        <Row label={i18nT("rooms")} htmlFor={`${id}-rooms`} align="start">
          <RoomRows
            id={`${id}-rooms`}
            rooms={v.rooms}
            onChange={(next) => set({ rooms: next })}
            {...roomSpan(v)}
            capacity={v.guests.length + 1}
            problem={problem?.field === "rooms" ? problem : null}
          />
        </Row>
      ) : null}

      {creating && meeting && !v.allDay ? (
        <Row label={i18nT("freeTimes")}>
          <FindTimeSuggestions
            participants={v.guests.filter((g) => g.uuid).map((g) => g.uuid)}
            rooms={rooms ? roomIds(v.rooms) : undefined}
            durationMinutes={length}
            selected={v.start}
            onPick={(start, end) => set({ start, end })}
          />
        </Row>
      ) : null}

      {full && v.kind !== "working_location" ? (
        <Row label={i18nT("place")} htmlFor={`${id}-place`}>
          <Input id={`${id}-place`} value={v.location} onChange={(e) => set({ location: e.target.value })} placeholder={i18nT("addAnAddressOrA")} />
        </Row>
      ) : null}

      {full && meeting ? (
        <Row label={i18nT("linked")} align="start">
          <FilesRow files={v.files} onChange={(files) => set({ files })} />
        </Row>
      ) : null}

      <Row label={i18nT("notes")} htmlFor={`${id}-notes`} align="start">
        <textarea
          id={`${id}-notes`}
          rows={3}
          value={v.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder={i18nT("agendaACallLinkAnything")}
          className="w-full resize-none rounded-lg bg-raised px-2.5 py-2 text-ui text-ink shadow-e1 outline-none placeholder:text-ink-3 focus-visible:focus-halo"
        />
      </Row>

      {full && v.kind !== "working_location" ? (
        <Row label={i18nT("reminders")} htmlFor={`${id}-reminders`} align="start">
          <ReminderRows
            id={`${id}-reminders`}
            reminders={v.reminders}
            email={v.reminderEmail}
            defaults={v.reminderDefaults ? { minutes: v.reminderDefaults, email: v.reminderEmail } : defaultRemindersFor(defaultReminders, v.calendarId, v.allDay)}
            allDay={v.allDay}
            onChange={(reminders, reminderEmail) => set({ reminders, reminderEmail })}
          />
        </Row>
      ) : null}

      <CalendarRow value={v.calendarId} editing={!creating || !full} onChange={(calendarId) => set({ calendarId })} problem={problem?.field === "calendar" ? problem.message : undefined} problemId={id} />
      {full && meeting ? (
        <>
          <Row label={i18nT("colour")}>
            <HueRow value={v.hue} onChange={(hue) => set({ hue })} sample={v.title} />
          </Row>
          <Row label={i18nT("showAs")} htmlFor={`${id}-show-as`}>
            <div className="flex min-w-0 flex-wrap items-center gap-1">
              <Select value={v.showAs} onValueChange={(showAs) => set({ showAs: showAs as EventFormValues["showAs"] })}>
                <SelectTrigger id={`${id}-show-as`} className={inlineChoice} aria-label={i18nT("showAs")} dense>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="busy">{i18nT("busy")}</SelectItem>
                  <SelectItem value="free">{i18nT("free2")}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={v.visibility} onValueChange={(visibility) => set({ visibility: visibility as EventFormValues["visibility"] })}>
                <SelectTrigger className={inlineChoice} aria-label={i18nT("whoCanSeeIt")} dense>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">{i18nT("visibleAsTheCalendarIs")}</SelectItem>
                  <SelectItem value="public">{i18nT("public")}</SelectItem>
                  <SelectItem value="private">{i18nT("private")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </Row>
        </>
      ) : null}

      <div className="mt-2 border-t border-line pt-1">
        {v.kind === "task_block" ? null : (
          <>
            <FocusTimeCheckbox
              checked={v.kind === "focus"}
              refused={ownTimeRefused?.focus}
              hint={i18nT("pauseYourNotificationsWhileThis")}
              onChange={(on) =>
                set({
                  kind: on ? "focus" : "event",
                  // A block with no name yet is named for what it is; focus time is yours, and runs from a time to a time.
                  ...(on && !v.title.trim() ? { title: i18nT("focusTime") } : {}),
                  ...(on ? { allDay: false } : {}),
                })
              }
            />
            <AwayCheckbox
              checked={v.kind === "out_of_office"}
              refused={ownTimeRefused?.out_of_office}
              onChange={(on) => set({ kind: on ? "out_of_office" : "event", ...(on && !v.title.trim() ? { title: i18nT("away") } : {}) })}
            />
            {full && v.kind === "out_of_office" ? (
              // Out of office declines for you while you're away (head 5b, gcal-9b): its rows sit right under
              // the Away switch, indented as its children, so they show where the switch was flipped (DB-25).
              <div className="mb-1 ml-1 border-l-2 border-line pl-3" data-away-rows="">
                <Row label={i18nT("invitations")} htmlFor={`${id}-ooo-decline`}>
                  <Select value={v.oooDecline} onValueChange={(oooDecline) => set({ oooDecline: oooDecline as OOODecline })}>
                    <SelectTrigger id={`${id}-ooo-decline`} className={inlineChoice} aria-label={i18nT("whileYouReAway")} dense data-ooo-decline="">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{i18nT("donTDecline")}</SelectItem>
                      <SelectItem value="new">{i18nT("declineNewInvitations")}</SelectItem>
                      <SelectItem value="all">{i18nT("declineNewAndExisting")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Row>
                {v.oooDecline !== "none" ? (
                  <Row label={i18nT("message2")} htmlFor={`${id}-ooo-message`} align="start">
                    <Textarea
                      id={`${id}-ooo-message`}
                      value={v.oooMessage}
                      maxLength={500}
                      rows={2}
                      placeholder={i18nT("iMAwayAndBack")}
                      aria-label={i18nT("messageWithEachDecline")}
                      onChange={(e) => set({ oooMessage: e.target.value })}
                    />
                  </Row>
                ) : null}
              </div>
            ) : null}
            {full ? (
              <EventOptionCheckbox
                label={i18nT("workingLocation")}
                hint={i18nT("whereYouWorkThatDay")}
                checked={v.kind === "working_location"}
                refused={ownTimeRefused?.working_location}
                onChange={(on) => onChange(on ? withAllDay({ ...v, kind: "working_location" }, true) : { ...v, kind: "event" })}
              />
            ) : null}
            {full && v.kind === "working_location" ? (
              // Its quick places sit right under its switch, indented as its children, as the away rows do.
              <div className="mb-1 ml-1 border-l-2 border-line pl-3" data-place-rows="">
                <Row label={i18nT("place")}>
                  <div className="flex flex-wrap gap-1.5">
                    {PLACES.map((place) => (
                      <ToggleChip key={place} tone="neutral" pressed={v.title.trim() === place} onPressedChange={(on) => set({ title: on ? place : "" })}>
                        {place}
                      </ToggleChip>
                    ))}
                  </div>
                </Row>
              </div>
            ) : null}
          </>
        )}
        {/* Own time of any kind isn't time for a task, so only an event offers one (DB-50's rule, for every kind). */}
        {creating && full && meeting ? <BlockTimeOption dueBy={blockDueBy(v.start)} onPick={pickTask} /> : null}
        {full && meeting && organiser && v.guests.length > 0 ? (
          <EventOptionCheckbox label={i18nT("emailMeWhenGuestsAnswer")} hint={i18nT("youReToldInOneCamp")} checked={v.emailOnAnswers} onChange={(emailOnAnswers) => set({ emailOnAnswers })} />
        ) : null}
        {creating && googleConnected && mayAddToGoogle(v) ? (
          <EventOptionCheckbox label={i18nT("addToGoogleCalendarToo")} hint={i18nT("itGoesOnYourGoogle")} checked={v.syncToGoogle} onChange={(syncToGoogle) => set({ syncToGoogle })} />
        ) : null}
      </div>
    </div>
    </Layout.Provider>
  )
}

/** "Starts in" / "Ends in" before a zone picker, quiet; the picker's own name says it to a screen reader. */
function ZoneSays({ children }: { children: string }) {
  return (
    <span className="text-ui-sm text-ink-3" aria-hidden="true">
      {children}
    </span>
  )
}

/** One property: a label on the left and its value on the right (stacked on a phone), in the columns of where the form sits. */
function Row({ label, htmlFor, align = "center", children }: { label: string; htmlFor?: string; align?: "center" | "start"; children: React.ReactNode }) {
  const layout = React.useContext(Layout)
  if (layout === "panel") {
    return (
      <div className={fieldRow(align, "mb-2 space-y-0")} data-property-row="">
        <label htmlFor={htmlFor} className={cn(fieldLabel, "sm:flex sm:h-8 sm:items-center")}>
          {label}
        </label>
        <div className="min-w-0">{children}</div>
      </div>
    )
  }
  return (
    <div className={cn("grid gap-1 py-1.5 sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-3", align === "start" ? "items-start" : "items-center")} data-property-row="">
      <label htmlFor={htmlFor} className="flex items-center text-ui-sm text-ink-3 sm:h-8">
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/**
 * The time at each guest's end (calendar A3), for those who keep hours: one
 * quiet line, "10:00 your time · 05:30 for Jonas (London)", when a guest's
 * clock reads otherwise (its "your time" left to the line above where the
 * form already said it, V-642); where they work that day, by their working
 * locations (head 5d); then who it is outside the working hours of,
 * "That's 21:00 for Jonas, outside their working hours", three at most and
 * then how many more. Notes, not refusals: the event can still be saved.
 */
function GuestHours({ guests, start, end, saidYours }: { guests: EventFormValues["guests"]; start: Date; end: Date; saidYours: boolean }) {
    const { t: i18nT } = useTranslation();
  
  const members = guests.filter((g) => g.uuid)
  const people = usePeopleHours(members.map((g) => g.uuid), format(start, "yyyy-MM-dd"))
  if (!people || end <= start) return null
  const { hours, where } = people
  const first = (g: { name: string }) => g.name.split(" ")[0] || g.name
  const elsewhere = members.filter((g) => hours[g.uuid] && zoneDiffers(start, hours[g.uuid].tz))
  const outside = members.filter((g) => hours[g.uuid] && !inHours(hours[g.uuid], start, end))
  const placed = members.filter((g) => where[g.uuid])
  if (!elsewhere.length && !outside.length && !placed.length) return null
  return (
    <div className="grid gap-0.5 pt-1.5">
      {elsewhere.length ? (
        <p className="flex items-start gap-1.5 text-meta text-ink-3" data-guest-times="">
          <Globe className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {[...(saidYours ? [] : [`${clockTime(start)} your time`]), ...elsewhere.slice(0, 3).map((g) => `${theirTime(start, hours[g.uuid].tz)} for ${first(g)} (${zoneCity(hours[g.uuid].tz)})`)].join(" · ")}
            {elsewhere.length > 3 ? i18nT("more6", { value0: (elsewhere.length - 3) }) : ""}
          </span>
        </p>
      ) : null}
      {placed.length ? (
        <p className="flex items-start gap-1.5 text-meta text-ink-3" data-guest-where="">
          <Pin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {placed.slice(0, 3).map((g) => `${first(g)}: ${where[g.uuid]}`).join(" · ")}
            {placed.length > 3 ? i18nT("more6", { value0: (placed.length - 3) }) : ""}
          </span>
        </p>
      ) : null}
      {outside.length ? (
        <div className="grid gap-0.5" role="status" data-outside-hours="">
          {outside.slice(0, 3).map((g) => (
            <p key={g.uuid} className="flex items-start gap-1.5 text-meta text-ink-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning-ink" aria-hidden="true" />
              {i18nT("thatS")}{" "}{theirTime(start, hours[g.uuid].tz)} for {first(g)}{i18nT("outsideTheirWorkingHours")}</p>
          ))}
          {outside.length > 3 ? <p className="pl-5 text-meta text-ink-3">{i18nT("and3")}{" "}{outside.length - 3} {i18nT("more2")}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * The task a block is time for (calendar B1): picked from your tasks while the
 * block is new, with where it stands and its project. A block keeps its task
 * once made; taking it off a new one makes it an event again.
 */
function TaskRow({ task, creating, dueBy, problem, problemId, onPick, onClear }: { task: CalendarEventTask | null; creating: boolean; dueBy: Date; problem?: string; problemId: string; onPick: (task: CalendarEventTask) => void; onClear: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const shown = task ? (
    <>
      <StatusGlyph status={taskGlyphStatus(task.task_status)} size={16} className="shrink-0" />
      <span className="min-w-0 truncate text-ui-sm text-ink-2">
        <span className="font-medium text-ink">{task.task_name || i18nT("aTaskYouCanNo")}</span>
        {task.project_name ? <span className="text-ink-3"> · {task.project_name}</span> : null}
      </span>
    </>
  ) : null
  return (
    <Row label={i18nT("task")}>
      <div className="flex min-w-0 items-center gap-1" data-form-task="">
        {!creating ? (
          <span className="grid min-w-0">
            <span className="flex min-h-8 min-w-0 items-center gap-2">{shown}</span>
            {task ? <BlockWaits task={task} /> : null}
          </span>
        ) : (
          <>
            <PickTask dueBy={dueBy} onPick={(t) => onPick(blockTaskOf(t))}>
              {task ? (
                <button
                  type="button"
                  aria-label={i18nT("timeForChangeTheTask", { value0: (task.task_name || i18nT("timeForChangeTheTaskATask")) })}
                  data-touch-target=""
                  className="-ml-2 flex min-h-8 min-w-0 items-center gap-2 rounded-lg px-2 text-left outline-none transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {shown}
                </button>
              ) : (
                <Button type="button" variant="ghost" size="sm" className="-ml-2" aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${problemId}-problem` : undefined}>
                  <ListTodo aria-hidden="true" />
                  {i18nT("chooseATask")}</Button>
              )}
            </PickTask>
            {task ? (
              <Button type="button" variant="ghost" size="icon-xs" aria-label={i18nT("notForATask")} onClick={onClear}>
                <X />
              </Button>
            ) : null}
          </>
        )}
      </div>
      {problem ? <Problem id={problemId} message={problem} /> : null}
    </Row>
  )
}

/** Making a new event time for one of your tasks: an option beside focus time and time off. */
function BlockTimeOption({ dueBy, onPick }: { dueBy: Date; onPick: (task: CalendarEventTask) => void }) {
    const { t: i18nT } = useTranslation();
  
  const id = React.useId()
  return (
    <PickTask dueBy={dueBy} onPick={(t) => onPick(blockTaskOf(t))}>
      <button
        type="button"
        aria-label={i18nT("blockTimeForATask")}
        aria-describedby={`${id}-hint`}
        data-event-option=""
        className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-4 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="grid gap-0.5">
          <span className="text-ui font-medium text-ink">{i18nT("blockTimeForATask")}</span>
          <span id={`${id}-hint`} className="text-meta leading-snug text-ink-3">
            {i18nT("timeOnYourCalendarFor")}</span>
        </span>
        <ListTodo aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
      </button>
    </PickTask>
  )
}

function Problem({ id, message }: { id: string; message: string }) {
  return (
    <p id={`${id}-problem`} role="alert" className="pt-1 text-meta text-danger-ink">
      {message}
    </p>
  )
}

/**
 * Which calendar it goes on (calendar A6): your own, or a project's you may
 * add to, in its colour. A new event chooses; an event already made says
 * where it is (moving it to another calendar isn't here yet). One Google or
 * Outlook lets OneCamp only read is no choice (V-594); a save the server
 * refused for that says so here, in its words, brought into view (above a
 * dialog's footer) with the focus on the picker, so another is a key away.
 */
function CalendarRow({ value, editing, onChange, problem, problemId }: { value: string; editing: boolean; onChange: (id: string) => void; problem?: string; problemId: string }) {
    const { t: i18nT } = useTranslation();
  
  const list = useCalendarList()
  const picker = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (!problem) return
    document.getElementById(`${problemId}-problem`)?.closest("[data-property-row]")?.scrollIntoView({ block: "nearest" })
    picker.current?.focus({ preventScroll: true })
  }, [problem, problemId])
  const writable = list.filter((c) => c.kind !== "personal" && mayAddEventTo(c))
  const hueOfCal = (c?: { container_kind?: string; container_id?: string }) => (c?.container_kind === "project" && c.container_id ? projectHue(c.container_id) : OWN_HUE)
  const current = list.find((c) => c.id === value)
  const swatch = (hue: string) => <span aria-hidden="true" className={cn(HUE_CLASS[hue as keyof typeof HUE_CLASS], "size-2 shrink-0 rounded-[3px] bg-hue")} />
  if (editing || writable.length === 0) {
    return (
      <Row label={i18nT("calendar")}>
        <span className="flex h-8 items-center gap-2 text-ui text-ink">
          {swatch(hueOfCal(current))}
          {current && current.kind !== "personal" ? current.name : i18nT("oneCampPersonal")}
        </span>
        {problem ? <Problem id={problemId} message={problem} /> : null}
      </Row>
    )
  }
  return (
    <Row label={i18nT("calendar")} htmlFor="event-calendar">
      <Select value={value || "own"} onValueChange={(id) => onChange(id === "own" ? "" : id)}>
        <SelectTrigger ref={picker} id="event-calendar" className={inlineChoice} aria-label={i18nT("calendar")} dense aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${problemId}-problem` : undefined}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="own">
            <span className="flex items-center gap-2">{swatch(OWN_HUE)}{i18nT("oneCampPersonal")}</span>
          </SelectItem>
          {writable.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              <span className="flex items-center gap-2">{swatch(hueOfCal(c))}{c.name}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {problem ? <Problem id={problemId} message={problem} /> : null}
    </Row>
  )
}

