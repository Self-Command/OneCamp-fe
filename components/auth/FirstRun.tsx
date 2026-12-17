"use client"
import { useTranslation } from "@/lib/utils/i18n";

// The first run's steps 2 and 3 (design v3, admin.md E2 and E3), after the
// first admin's account (step 1, app/admin-setup). Step 2 picks the camp's
// colour through the existing theme provider (per person, in this browser: no
// API); step 3 invites the team with the invitation endpoint the admin's
// invite dialog uses, and its rows (components/invite/inviteRound).

import * as React from "react"
import { useState } from "react"
import { useTheme } from "next-themes"
import { Check, X } from "@/lib/icons"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { useThemeConfig } from "@/components/activeTheme/activeTheme"
import { AuthAvatar, AuthHeading, StepPill, authControlXl } from "@/components/auth/AuthShell"
import { addChips, type InviteChip } from "@/lib/auth/inviteChips"
import { useEmailConfigured } from "@/lib/auth/useSignInFacts"
import { invitePromise, unsentLine } from "@/lib/invite/inviteCopy"
import { InviteResults, resultSummary, useInviteRound } from "@/components/invite/inviteRound"
import { cn } from "@/lib/utils/helpers/cn"

/** The nine colours offered first, by the theme provider's names. */
export const FIRST_RUN_THEMES = [
  { value: "onecamp", name: "Camp", nameKey: "themeCamp" },
  { value: "blue", name: "Blue", nameKey: "accentBlue" },
  { value: "green", name: "Green", nameKey: "accentGreen" },
  { value: "violet", name: "Violet", nameKey: "accentViolet" },
  { value: "rose", name: "Rose", nameKey: "accentRose" },
  { value: "amber", name: "Amber", nameKey: "accentAmber" },
  { value: "teal", name: "Teal", nameKey: "accentTeal" },
  { value: "orange", name: "Orange", nameKey: "accentOrange" },
  { value: "slate", name: "Slate", nameKey: "accentSlate" },
] as const

/** The theme provider when the page has one; a page rendered alone (a test, a preview) falls back to storage. */
function useThemeChoice(): { activeTheme: string; setActiveTheme: (t: string) => void } {
  let config: ReturnType<typeof useThemeConfig> | null = null
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- always called, in the same order
    config = useThemeConfig()
  } catch {
    config = null
  }
  if (config) return config
  return {
    activeTheme: "onecamp",
    setActiveTheme: (t: string) => {
      try {
        localStorage.setItem("onecamp-theme-color", t)
      } catch {
        /* nowhere to keep it */
      }
    },
  }
}


/**
 * Step 2, "Make it yours": a 3×3 grid of 72px mini camps (each with its
 * theme's glow, the ring and a primary bar in its accent). Hovering one
 * previews it on the whole page (`onPreview`); choosing one keeps it.
 * Light, Dark or Device above. Skip leaves the default as it was.
 */
export function ThemeStep({ onPreview, onDone }: { onPreview: (theme: string | null) => void; onDone: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const { activeTheme, setActiveTheme } = useThemeChoice()
  const { theme, setTheme } = useTheme()
  const [picked, setPicked] = useState<string | null>(null)
  const mode = theme === "light" || theme === "dark" ? theme : "system"
  return (
    <div className="auth-fade-in">
      <AuthHeading display kicker={<StepPill step={2} label={i18nT("makeItYours")} />} title={i18nT("pickYourCampSColour")}>
        {i18nT("itColoursYourButtonsYour")}</AuthHeading>
      <div className="mb-6 flex justify-center">
        <SegmentedControl
          aria-label={i18nT("lightOrDark")}
          value={mode}
          onValueChange={(v) => setTheme(v)}
          options={[
            { value: "light", label: i18nT("light") },
            { value: "dark", label: i18nT("dark") },
            { value: "system", label: i18nT("device") },
          ]}
        />
      </div>
      <div role="radiogroup" aria-label={i18nT("colour")} className="auth-swatches" onMouseLeave={() => onPreview(null)}>
        {FIRST_RUN_THEMES.map((t) => {
          const selected = (picked ?? activeTheme) === t.value
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={selected}
              className="auth-swatch"
              data-swatch={t.value}
              onMouseEnter={() => onPreview(t.value)}
              onFocus={() => onPreview(t.value)}
              onClick={() => {
                setPicked(t.value)
                setActiveTheme(t.value)
              }}
            >
              <span className={cn("auth-swatch-face", `theme-${t.value}`)} aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" className="relative -mt-3">
                  <circle cx="12" cy="12" r="8" fill="none" strokeWidth="4" stroke="url(#swatch-ring)" />
                </svg>
                <span className="auth-swatch-bar" />
                {selected && (
                  <span className="auth-swatch-check">
                    <Check aria-hidden="true" />
                  </span>
                )}
              </span>
              {i18nT(t.nameKey, { defaultValue: t.name })}
            </button>
          )
        })}
      </div>
      {/* One gradient for every swatch's ring: the logo's own. */}
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <defs>
          <linearGradient id="swatch-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FF8A00" />
            <stop offset="1" stopColor="#FF3D00" />
          </linearGradient>
        </defs>
      </svg>
      <div className="mt-8 space-y-2">
        <Button size="lg" className={authControlXl} onClick={onDone}>
          {i18nT("continue")}</Button>
        <Button variant="ghost" size="lg" className="h-11 w-full md:h-10" onClick={onDone}>
          {i18nT("skip")}</Button>
      </div>
    </div>
  )
}

/**
 * Step 3, "Who's coming?": addresses as chips (a pasted list splits into
 * one per address), each valid one joining the camp on the right as a
 * gradient avatar (`onPeople`). Invites each through the admin's invitation
 * endpoint, a row each, and opens OneCamp once every email went. A fresh
 * install can't send email until a key is added, so without it the step
 * promises links, not emails, and stays with each person's link (SHELL-02).
 */
export function TeamStep({ onPeople, onFinish }: { onPeople: (emails: string[]) => void; onFinish: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const [chips, setChips] = useState<InviteChip[]>([])
  const [draft, setDraft] = useState("")
  const [armed, setArmed] = useState(false)
  const round = useInviteRound(true)
  const { results, sending } = round
  // Until the server says, as the app assumes (hooks/useClientConfig): each row says what really happened.
  const emailOn = useEmailConfigured() !== false
  const inputRef = React.useRef<HTMLInputElement>(null)
  const valid = chips.filter((c) => c.valid)

  const update = (next: InviteChip[]) => {
    setChips(next)
    onPeople(next.filter((c) => c.valid).map((c) => c.email))
  }
  const commit = (text: string) => {
    if (!text.trim()) return
    update(addChips(chips, text))
    setDraft("")
  }

  const send = async () => {
    const pending = draft.trim() ? addChips(chips, draft) : chips
    if (pending !== chips) update(pending)
    setDraft("")
    const toSend = pending.filter((c) => c.valid)
    if (toSend.length === 0) {
      onFinish()
      return
    }
    const rows = await round.run(toSend.map((c) => c.email))
    if (rows.every((r) => r.state === "sent")) onFinish()
  }

  const count = emailOn
    ? valid.length === 1
      ? i18nT("sendInviteOne")
      : i18nT("sendInvitesMany", { value0: valid.length })
    : valid.length === 1
      ? i18nT("createInviteOne")
      : i18nT("createInvitesMany", { value0: valid.length })
  // Without email it stays with the links, so it doesn't say it opens OneCamp.
  const label =
    valid.length === 0
      ? i18nT("openOneCamp")
      : emailOn
        ? valid.length === 1
          ? i18nT("sendInviteOneOpen")
          : i18nT("sendInvitesManyOpen", { value0: valid.length })
        : valid.length === 1
          ? i18nT("createInviteOneOpen")
          : i18nT("createInvitesManyOpen", { value0: valid.length })
  const unsent = results?.some((r) => r.state === "created")

  if (results) {
    return (
      <div className="auth-fade-in">
        <AuthHeading display kicker={<StepPill step={3} label={i18nT("yourTeam")} />} title={i18nT("whoSComing")}>
          <span data-first-run-lead="">
            {sending ? invitePromise(emailOn, i18nT) : unsent ? unsentLine(emailOn, {}, i18nT) : resultSummary(results, i18nT)}
          </span>
        </AuthHeading>
        <InviteResults results={results} emailOn={emailOn} />
        <div className="mt-8">
          {/* The form, and the button pressed, are gone: the cursor goes on here, not to the page. */}
          <Button size="lg" className={authControlXl} onClick={onFinish} busy={sending} autoFocus>
            {i18nT("openOneCamp")}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-fade-in">
      <AuthHeading display kicker={<StepPill step={3} label={i18nT("yourTeam")} />} title={i18nT("whoSComing")}>
        <span data-first-run-lead="">{i18nT("addThePeopleYouWork")}{" "}{invitePromise(emailOn, i18nT)}</span>
      </AuthHeading>
      <label htmlFor="first-run-emails" className="auth-label mb-2 block">
        {i18nT("emailAddresses")}</label>
      <div className="auth-chipfield" onClick={() => inputRef.current?.focus()} data-chip-field="">
        {chips.map((c, i) => (
          <span
            key={c.email}
            className="auth-emailchip"
            data-invalid={c.valid ? undefined : ""}
            data-selected={armed && i === chips.length - 1 ? "" : undefined}
            title={c.valid ? undefined : i18nT("thisIsnTAnEmail")}
          >
            {c.valid ? <AuthAvatar seed={c.email} size={18} /> : <span aria-hidden="true">!</span>}
            <span translate="no">{c.email}</span>
            <button type="button" aria-label={i18nT("remove2", { value0: (c.email) })} onClick={() => update(chips.filter((x) => x.email !== c.email))}>
              <X aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id="first-run-emails"
          type="text"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={chips.length ? "" : "name@company.com, another@company.com"}
          value={draft}
          onChange={(e) => {
            setArmed(false)
            const v = e.target.value
            if (/[\s,;]$/.test(v)) commit(v)
            else setDraft(v)
          }}
          onPaste={(e) => {
            e.preventDefault()
            commit(draft + " " + e.clipboardData.getData("text"))
          }}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              commit(draft)
            } else if (e.key === "Backspace" && draft === "" && chips.length) {
              // First Backspace selects the last chip, a second removes it.
              if (armed) {
                update(chips.slice(0, -1))
                setArmed(false)
              } else setArmed(true)
            }
          }}
        />
      </div>
      <p className="auth-hint mt-2">{i18nT("pasteAWholeListCommas")}</p>
      <div className="mt-8 space-y-2">
        <Button size="lg" className={authControlXl} onClick={() => void send()}>
          {label}
        </Button>
        <Button variant="ghost" size="lg" className="h-11 w-full md:h-10" onClick={onFinish}>
          {i18nT("iLlDoThisLater")}</Button>
      </div>
    </div>
  )
}
