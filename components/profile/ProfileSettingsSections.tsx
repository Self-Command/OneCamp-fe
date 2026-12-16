"use client"
import { useTranslation } from "@/lib/utils/i18n";

// The parts of "your profile" that save the moment they change: how the app
// looks, the Google Calendar link, and the ways you sign in. One copy, used by
// the profile page and the phone's profile page.

import { useCallback, useEffect, useState } from "react"
import { useTheme } from "next-themes"
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group"
import { Button } from "@/components/ui/button"
import { Calendar, Check } from "@/lib/icons"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { GetEndpointUrl, PostEndpointUrl } from "@/services/endPoints"
import { PeoplePost } from "@/services/endpoints/people"
import { useConfirm } from "@/hooks/useConfirm"
import { useThemeConfig, VALID_COLOR_THEMES } from "@/components/activeTheme/activeTheme"
import { ChangePasswordSection } from "@/components/profile/ChangePasswordSection"
import { TwoFactorSection } from "@/components/profile/TwoFactorSection"
import { PasskeySection } from "@/components/profile/PasskeySection"
import { DEMO_ACCOUNTS_LINE, DEMO_SIGN_IN_LINE, useDemoVisitor } from "@/hooks/useDemoVisitor"
import { crossfadeGlow } from "@/components/profile/glowCrossfade"
import { SettingsCardError, SettingsList, SettingsRowsSkeleton, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { SavedTick, switchOffer, useSaveStatus } from "@/components/ui/saveStatus"
import { cn } from "@/lib/utils/helpers/cn"
import { lazyView } from "@/lib/lazy/lazyView"
import { FreeBusySection } from "@/components/calendar/freeBusySection"

// Working hours bring the zone list and the time fields: a chunk of their own,
// asked for as these sections draw.
const WorkingHours = lazyView(() => import("@/components/calendar/workingHours/workingHoursSection"))

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Device" },
] as const
const THEME_LABEL_KEYS: Record<string, string> = {
  light: "light",
  dark: "dark",
  system: "device",
}
const ACCENT_LABEL_KEYS: Record<string, string> = {
  blue: "accentBlue",
  green: "accentGreen",
  amber: "accentAmber",
  rose: "accentRose",
  violet: "accentViolet",
  teal: "accentTeal",
  orange: "accentOrange",
  slate: "accentSlate",
  zinc: "accentZinc",
  stone: "accentStone",
}

/**
 * A 160×100 miniature of the app in a mode: the frame, a sheet, two rows and a
 * primary bar. The device's own is the light one with the dark one over its
 * right half, the same drawing cut down the middle: each part split at its
 * own 50 % before, so the halves met out of line and read as a glitch.
 */
function ThemeMiniature({ mode }: { mode: "light" | "dark" | "system" }) {
  if (mode === "system") {
    return (
      <span aria-hidden="true" data-mode="system" className="you-mini-pair">
        <ThemeMiniature mode="light" />
        <span className="you-mini-half">
          <ThemeMiniature mode="dark" />
        </span>
      </span>
    )
  }
  return (
    <span aria-hidden="true" data-mode={mode} className="you-mini">
      <span className="you-mini-side" />
      <span className="you-mini-sheet">
        <span className="you-mini-line w-[70%]" />
        <span className="you-mini-line" />
        <span className="you-mini-line you-mini-primary" />
      </span>
    </span>
  )
}

/**
 * Light, dark or the device's own: three cards, each a miniature of the app in
 * that mode, the chosen one ringed in ink with an ink check. A Radix radio
 * group, so it keys as WAI-ARIA's radio group does: one Tab stop, and the arrow
 * keys move to the next theme and choose it.
 */
export function ThemePicker({ value, onChoose }: { value: string; onChoose: (v: string) => void }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={onChoose}
      orientation="horizontal"
      aria-label={i18nT("theme")}
      data-theme-picker=""
      className="you-themes"
    >
      {THEMES.map((t) => {
        const label = i18nT(THEME_LABEL_KEYS[t.value], { defaultValue: t.label })
        return (
          <RadioGroupPrimitive.Item key={t.value} value={t.value} aria-label={label} className="you-theme group/theme">
            <span className="you-theme-card">
              <ThemeMiniature mode={t.value} />
              <span aria-hidden="true" className="you-theme-check">
                <Check className="size-3" />
              </span>
            </span>
            <span className="text-xs font-medium text-muted-foreground group-data-[state=checked]/theme:text-foreground">{label}</span>
          </RadioGroupPrimitive.Item>
        )
      })}
    </RadioGroupPrimitive.Root>
  )
}

/** A readable name for an accent theme's key. */
const accentName = (key: string) => (key === "onecamp" ? "OneCamp" : key.charAt(0).toUpperCase() + key.slice(1))

/**
 * The accent: one 28px swatch per theme, each painted INSIDE its own theme
 * class with bg-brand, so it shows exactly what choosing it does. Choosing one
 * re-themes the app live, and the frame's glow crossfades to the new hue.
 */
export function AccentSwatches({ value, onChoose }: { value: string; onChoose: (v: string) => void }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <div role="radiogroup" aria-label={i18nT("accentColour")} data-accent-swatches="" className="you-swatches">
      {VALID_COLOR_THEMES.map((color) => {
        const on = value === color
        const key = ACCENT_LABEL_KEYS[color]
        const label = key ? i18nT(key, { defaultValue: accentName(color) }) : accentName(color)
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            data-accent={color}
            onClick={() => {
              if (!on) onChoose(color)
            }}
            className={cn("you-swatch", `theme-${color} bg-brand`)}
          />
        )
      })}
    </div>
  )
}

const themeName = (v: string) => THEMES.find((t) => t.value === v)?.label ?? v

/**
 * How the app looks, on this device: the theme cards, then the accent. Each
 * changes the moment it is picked, ticks beside its name, and is offered back
 * on the toast (design-14: every change saved with a tick and undo).
 */
export function AppearanceSection() {
    const { t: i18nT } = useTranslation();
  
  const { theme, setTheme } = useTheme()
  const { activeTheme, setActiveTheme } = useThemeConfig()
  const themeSave = useSaveStatus()
  const accentSave = useSaveStatus()
  const mode = theme === "dark" || theme === "light" ? theme : "system"
  const chooseTheme = (to: string, from = mode): Promise<boolean> => {
    setTheme(to)
    const key = THEME_LABEL_KEYS[to]
    const label = key ? i18nT(key, { defaultValue: themeName(to) }) : themeName(to)
    return themeSave.run(async () => {}, { what: i18nT("themeToast", { value0: label }), undo: () => chooseTheme(from) })
  }
  const chooseAccent = (to: string, from = activeTheme): Promise<boolean> => {
    crossfadeGlow(() => setActiveTheme(to))
    const key = ACCENT_LABEL_KEYS[to]
    const label = key ? i18nT(key, { defaultValue: accentName(to) }) : accentName(to)
    return accentSave.run(async () => {}, { what: i18nT("accentToast", { value0: label }), undo: () => chooseAccent(from) })
  }
  return (
    <SettingsSection title={i18nT("appearance")} description={i18nT("changesAsYouPickOn")}>
      <SettingsList>
        <div className="set-row space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            {i18nT("theme")}<SavedTick status={themeSave.status} />
          </p>
          <ThemePicker value={mode} onChoose={(v) => void chooseTheme(v)} />
        </div>
        <div className="set-row space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            {i18nT("accentColour")}<SavedTick status={accentSave.status} />
          </p>
          <AccentSwatches value={activeTheme} onChoose={(v) => void chooseAccent(v)} />
        </div>
      </SettingsList>
    </SettingsSection>
  )
}

type CalendarStatus = { isConnected: boolean; taskSyncEnabled: boolean }

/**
 * Google Calendar as a connection card: its glyph, whether it is connected,
 * Connect or Disconnect (asked first), and, once connected, whether task due
 * dates go onto the calendar, saved the moment it is switched.
 *
 * A status that couldn't be read is said as such, never as "Not connected"
 * with a Connect button, which started a second Google sign-in for a calendar
 * that was already linked.
 */
export function CalendarSection() {
    const { t: i18nT } = useTranslation();
  
  // The demo connects nobody's own calendar (NoPersonalAccountsInDemo).
  const demoVisitor = useDemoVisitor()
  if (demoVisitor) {
    return (
      <SettingsSection title={i18nT("calendar")} description={i18nT("yourOneCampTasksOnYour")}>
        <p data-demo-keeps="accounts" className="text-ui-sm text-ink-2 text-pretty">
          {i18nT("profileDemoAccountsLine", { defaultValue: DEMO_ACCOUNTS_LINE })}
        </p>
      </SettingsSection>
    )
  }
  return <ConnectedCalendarSection />
}

/** Google Calendar's card, for anyone the server lets connect one. */
function ConnectedCalendarSection() {
    const { t: i18nT } = useTranslation();
  
  const confirm = useConfirm()
  // null while it loads, "failed" when it couldn't be read.
  const [status, setStatus] = useState<CalendarStatus | null | "failed">(null)
  const [problem, setProblem] = useState("")
  const sync = useSaveStatus()

  const load = useCallback(() => {
    setStatus(null)
    axiosInstance
      .get(GetEndpointUrl.GoogleCalendarStatus, OWN_ERRORS)
      .then((response) => setStatus(response.data?.data ?? { isConnected: false, taskSyncEnabled: false }))
      .catch(() => setStatus("failed"))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const say = (key: "calendarStartConnectFailed" | "calendarDisconnectFailed", e: unknown) =>
    setProblem(i18nT(key, { value0: apiErrorMessage(e, i18nT("tryAgainInAMoment")) }))

  const connect = async () => {
    setProblem("")
    try {
      const response = await axiosInstance.get(GetEndpointUrl.GoogleCalendarAuthUrl, OWN_ERRORS)
      if (response.data?.data) window.location.href = response.data.data
    } catch (e) {
      say("calendarStartConnectFailed", e)
    }
  }

  const disconnect = () =>
    confirm({
      title: i18nT("disconnectGoogleCalendar"),
      description: i18nT("oneCampStopsPuttingYourTask"),
      confirmText: i18nT("disconnectCalendar"),
      destructive: true,
      onConfirm: async () => {
        setProblem("")
        try {
          await axiosInstance.post(PostEndpointUrl.GoogleCalendarUnlink, undefined, OWN_ERRORS)
          setStatus({ isConnected: false, taskSyncEnabled: false })
        } catch (e) {
          say("calendarDisconnectFailed", e)
        }
      },
    })

  const toggleSync = async (enabled: boolean): Promise<boolean> => {
    setProblem("")
    setStatus((prev) => (prev && prev !== "failed" ? { ...prev, taskSyncEnabled: enabled } : prev))
    const switchWords = { on: i18nT("uiOn"), off: i18nT("uiOff") }
    const held = await sync.run(
      () => axiosInstance.post(PeoplePost.UpdateGoogleCalendarSyncTask, { enabled }, OWN_ERRORS),
      switchOffer(i18nT("putTaskDueDatesOn"), enabled, toggleSync, switchWords),
    )
    if (!held) setStatus((prev) => (prev && prev !== "failed" ? { ...prev, taskSyncEnabled: !enabled } : prev))
    return held
  }

  const loaded = status !== null && status !== "failed" ? status : null
  const connected = !!loaded?.isConnected
  return (
    <SettingsSection title={i18nT("calendar")} description={i18nT("yourOneCampTasksOnYour")}>
      <SettingsList>
        {status === null ? (
          <div role="status" aria-label={i18nT("checkingYourGoogleCalendarConnection")} className="contents">
            <SettingsRowsSkeleton rows={1} control="button" />
          </div>
        ) : status === "failed" ? (
          <SettingsCardError
            title={i18nT("calendarLoadFailed")}
            reason={i18nT("calendarLoadFailedReason")}
            onRetry={load}
          />
        ) : (
          <div data-connection-card="" className="set-row flex items-center gap-3">
            <span aria-hidden="true" className="you-conn-tile">
              <Calendar className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{i18nT("googleCalendar")}</p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden="true" className={cn("size-1.5 rounded-full", connected ? "bg-success" : "bg-ink-3")} />
                {connected ? i18nT("connected") : i18nT("notConnected")}
              </p>
            </div>
            {/* Named for what it does, which the row's label is not. */}
            <Button
              variant="secondary"
              size="sm"
              type="button"
              aria-label={connected ? i18nT("disconnectGoogleCalendar2") : i18nT("connectGoogleCalendar")}
              onClick={connected ? disconnect : () => void connect()}
            >
              {connected ? i18nT("disconnect") : i18nT("connect")}
            </Button>
          </div>
        )}
        {connected && (
          <SwitchRow
            label={i18nT("putTaskDueDatesOn")}
            checked={!!loaded?.taskSyncEnabled}
            status={sync.status}
            onChange={(v) => void toggleSync(v)}
          />
        )}
      </SettingsList>
      {problem && (
        <p role="alert" className="text-xs text-danger-ink text-pretty">
          {problem}
        </p>
      )}
    </SettingsSection>
  )
}

/**
 * Password, two-step verification and passkeys: each saves when its own step
 * is finished. The demo's shared visitor, refused all three, is told why
 * instead (useDemoVisitor).
 */
export function SigningInSection() {
    const { t: i18nT } = useTranslation();
  
  const demoVisitor = useDemoVisitor()
  if (demoVisitor) {
    return (
      <SettingsSection title={i18nT("signInAndSecurity")}>
        <p data-demo-keeps="sign-in" className="text-ui-sm text-ink-2 text-pretty">
          {i18nT("profileDemoSignInLine", { defaultValue: DEMO_SIGN_IN_LINE })}
        </p>
      </SettingsSection>
    )
  }
  return (
    <SettingsSection title={i18nT("signInAndSecurity")} description={i18nT("eachOfTheseSavesAs")}>
      <SettingsList>
        <ChangePasswordSection />
        <TwoFactorSection />
        <PasskeySection />
      </SettingsList>
    </SettingsSection>
  )
}

/**
 * Your profile's parts that save as they change, below its details, each where
 * a jump lands (lib/adminSections): a chunk of their own (profileSections),
 * so opening Settings fetches the details alone.
 */
export function ProfileSections() {
  return (
    <>
      <div id="profile-appearance" className="scroll-mt-5">
        <AppearanceSection />
      </div>
      <div id="profile-calendar" className="scroll-mt-5">
        <CalendarSection />
      </div>
      <div className="min-h-[7.5rem] scroll-mt-5">
        <WorkingHours.View render={(m) => <m.WorkingHoursSection />} fallback={null} />
      </div>
      <div className="scroll-mt-5">
        <FreeBusySection />
      </div>
      <div id="profile-security" className="scroll-mt-5">
        <SigningInSection />
      </div>
    </>
  )
}
