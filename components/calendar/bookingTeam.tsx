"use client"
import { useTranslation } from "@/lib/utils/i18n";

// A booking page's hosts (gcal-7 H4w), in its owner's editor: the page is
// theirs alone, booked with members together, or theirs and members' in turn.
// Members are added with the shared picker and listed as chips with their
// state; the server asks each one, checks everything, and keeps the hosts a
// save leaves out (lib/booking/team.ts teamToSave).

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { PeoplePicker, type PickedPerson } from "@/components/common/peoplePicker"
import { X } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"
import { andList } from "@/lib/utils/andList"
import { MAX_HOSTS, TEAM_MODES, activeHosts, hostStateWord, type BookingHost, type TeamMode } from "@/lib/booking/team"

const STATE_TONE: Record<BookingHost["state"], string> = { accepted: "text-brand-text", invited: "text-ink-3", left: "text-ink-3 line-through" }

export function BookingTeam({
  mode,
  hosts,
  opened,
  ownerId,
  onMode,
  onHosts,
}: {
  mode: TeamMode
  hosts: BookingHost[]
  /** The hosts the page was opened with: going back to "Just me" takes them off on the save. */
  opened: BookingHost[]
  /** The signed-in owner, never offered as their own page's host (the server refuses it too). */
  ownerId?: string
  onMode: (mode: TeamMode) => void
  onHosts: (hosts: BookingHost[]) => void
}) {
    const { t: i18nT } = useTranslation();
  
  const id = React.useId()
  const team = mode !== "solo"
  const picked: PickedPerson[] = hosts.map((h) => ({ uuid: h.user_id, name: h.name }))
  // The picker hands back everyone chosen: those already here keep their state, a new one is asked on the save.
  // Only hosts still on the page count against the cap; one who left keeps their chip.
  const pick = (people: PickedPerson[]) => {
    const chosen = people.filter((x) => x.uuid).map((x): BookingHost => hosts.find((h) => h.user_id === x.uuid) ?? { user_id: x.uuid, name: x.name, state: "invited" })
    const counted = new Set(activeHosts(chosen).slice(0, MAX_HOSTS).map((h) => h.user_id))
    onHosts(chosen.filter((h) => h.state === "left" || counted.has(h.user_id)))
  }
  const leaving = activeHosts(opened)
  return (
    <fieldset className="grid min-w-0 gap-2" data-booking-team="">
      <legend className="mb-1.5 text-ui-sm font-medium text-ink">{i18nT("hosts")}</legend>
      <SegmentedControl<TeamMode> aria-label={i18nT("whoHostsThisPage")} value={mode} onValueChange={onMode} options={TEAM_MODES} />
      <p className="text-meta text-ink-3">{TEAM_MODES.find((m) => m.value === mode)?.says}</p>
      {team ? (
        <>
          {hosts.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5" aria-label={i18nT("hosts")}>
              {hosts.map((h) => (
                <li key={h.user_id} data-host={h.name} className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm bg-raised py-0.5 pl-2.5 pr-0.5 text-ui-sm text-ink shadow-e1">
                  <span className="truncate font-medium">{h.name}</span>
                  <span className={cn("shrink-0 text-meta", STATE_TONE[h.state])}>{hostStateWord(h)}</span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="shrink-0 max-sm:size-11 pointer-coarse:size-11"
                    aria-label={i18nT("remove2", { value0: (h.name) })}
                    title={i18nT("removeHost")}
                    onClick={() => onHosts(hosts.filter((x) => x.user_id !== h.user_id))}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {activeHosts(hosts).length < MAX_HOSTS ? (
            <div className="grid gap-1.5">
              <Label htmlFor={id}>{i18nT("addAHost")}</Label>
              <PeoplePicker id={id} value={picked} onChange={pick} exclude={ownerId ? [ownerId] : undefined} showChosen={false} placeholder={i18nT("addMembersByName")} />
            </div>
          ) : (
            <p className="text-meta text-ink-3">{i18nT("aTeamPageHasUp")}{" "}{MAX_HOSTS} {i18nT("hostsBesidesYou")}</p>
          )}
          <p className="text-meta text-ink-3">{i18nT("eachHostIsAskedFirst")}</p>
        </>
      ) : leaving.length > 0 ? (
        <p className="text-meta text-ink-2">{i18nT("savingTakes")}{" "}{andList(leaving.map((h) => h.name))} {i18nT("offThisPage")}</p>
      ) : null}
    </fieldset>
  )
}
