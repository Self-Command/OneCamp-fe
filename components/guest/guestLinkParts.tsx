"use client"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ChevronDown } from "@/lib/icons"
import type { GuestCapability } from "@/services/guestService"

type Words = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

// The share card's small parts (components/guest/GuestLinkSection), which a
// board link's own controls (components/guest/boardLinkControls, which the
// card imports) and a board's guest invites (components/dialog/boardGuestInvite)
// use too: one copy of each, in the card's code.

// The expiry options' "Does not expire": a UI-only sentinel. It never travels
// as a ttl, because 0 already means "use the server default" on the wire, and a
// link that never expires is sent as its own flag rather than as an unusual
// duration.
export const NEVER = -1

const EXPIRY_OPTIONS = [
  { label: "7 days", hours: 24 * 7 },
  { label: "14 days", hours: 24 * 14 },
  { label: "30 days", hours: 24 * 30 },
  { label: "90 days", hours: 24 * 90 },
  { label: "Does not expire", hours: NEVER },
]

const expiryLabel = (hours: number, english: string, t?: Words) => {
  if (typeof t !== "function") return english
  if (hours === NEVER) return t("doesNotExpire", { defaultValue: english })
  if (hours === 24) return t("guestExpiry1Day", { defaultValue: english })
  if (hours === 365 * 24) return t("guestExpiry1Year", { defaultValue: english })
  const days = hours / 24
  if ([7, 14, 30, 90].includes(days)) return t(`guestExpiry${days}Days`, { defaultValue: english })
  return t("guestExpiryDays", { defaultValue: english, value0: days })
}

/** The lifetimes allowed under guest.link.max_days (0: no limit). Pure. */
export function expiryOptions(maxDays: number | undefined, t?: Words): { label: string; hours: number }[] {
  if (!maxDays || maxDays <= 0) return EXPIRY_OPTIONS.map((o) => ({ ...o, label: expiryLabel(o.hours, o.label, t) }))
  const most = maxDays * 24
  const within = EXPIRY_OPTIONS.filter((o) => o.hours !== NEVER && o.hours <= most).map((o) => ({ ...o, label: expiryLabel(o.hours, o.label, t) }))
  if (!within.some((o) => o.hours === most)) {
    const english = maxDays === 1 ? "1 day" : maxDays === 365 ? "1 year" : `${maxDays} days`
    within.push({ label: expiryLabel(most, english, t), hours: most })
  }
  return within
}

/** The limit in words, or "". Pure. */
export function capLine(maxDays: number | undefined, t?: Words): string {
  if (!maxDays || maxDays <= 0) return ""
  const english = maxDays === 1 ? "1 day" : maxDays === 365 ? "1 year" : `${maxDays} days`
  const period = typeof t === "function" ? expiryLabel(maxDays * 24, english, t) : english
  const full = `Links in this workspace last at most ${english}.`
  return typeof t === "function" ? t("guestCapLine", { defaultValue: full, value0: period }) : full
}

/** The chosen lifetime if offered, else the longest. Pure. */
export function offered(hours: number, options: { hours: number }[]): number {
  return options.some((o) => o.hours === hours) ? hours : options[options.length - 1].hours
}

/** A role a link may give, in the words its menu says. */
export type Role = { value: GuestCapability; label: string }

/** A 28 px ghost menu: "Can view ▾"; className adds to its box (a form's 44 px under a finger). */
export function GhostMenu({ label, name, options, onSelect, className = "" }: { label: string; name: string; options: { value: string; label: string }[]; onSelect: (v: string) => void; className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={`h-7 gap-1 px-2 text-ui-sm font-medium text-ink-2 ${className}`.trimEnd()} aria-label={`${name}: ${label}`}>
          {label}
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => onSelect(o.value)}>
            {o.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
