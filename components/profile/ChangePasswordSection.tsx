"use client"
import { useTranslation } from "@/lib/utils/i18n";

// The password row of Sign-in and security (design v3, admin D1): what you
// have, and "Change…", which opens a dialog with the three fields and a
// strength meter (four segments, danger to sun to moss, and a word).

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SettingsCardError, SettingsRowsSkeleton } from "@/components/ui/settingsSection"
import { Check } from "@/lib/icons"
import { AuthField, PasswordField } from "@/components/auth/AuthShell"
import AuthService from "@/services/auth/AuthService"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { passwordStrength } from "@/components/profile/passwordStrength"
import { cn } from "@/lib/utils/helpers/cn"

/**
 * Whether this account has a password. Throws when the server couldn't be
 * asked, which is not the same answer as "no": the sign-in service's own
 * check returns false for both, and this row then told someone with a
 * password "No password yet" and offered to set one.
 */
async function checkHasPassword(): Promise<boolean> {
  const res = await axiosInstance.get("/auth/has-password", OWN_ERRORS)
  return res.data?.has_password === true
}

const SEGMENT = ["", "bg-destructive", "bg-warning", "bg-success", "bg-success"] as const
const STRENGTH_KEYS = [
  "passwordStrengthTooShort",
  "passwordStrengthWeak",
  "passwordStrengthFair",
  "passwordStrengthGood",
  "passwordStrengthStrong",
] as const

/** The 4-segment meter and its word, under the new password. */
export function StrengthMeter({ password }: { password: string }) {
    const { t: i18nT } = useTranslation();
  
  const { score, word } = passwordStrength(password)
  if (!password) return null
  return (
    <div data-strength={score} className="flex items-center gap-3" aria-live="polite">
      <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn("h-1 rounded-sm", i <= score ? SEGMENT[score] : "bg-press")} />
        ))}
      </div>
      <span className="w-16 text-right text-2xs font-medium text-muted-foreground">
        <span className="sr-only">{i18nT("passwordStrength")}{" "}</span>
        {i18nT(STRENGTH_KEYS[score], { defaultValue: word })}
      </span>
    </div>
  )
}

function PasswordDialog({
  open,
  onOpenChange,
  hasPassword,
  onChanged,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  hasPassword: boolean
  onChanged: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (open) return
    setCurrentPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setError("")
    setShowCurrent(false)
    setShowNew(false)
  }, [open])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (hasPassword && !currentPassword) return setError(i18nT("enterYourCurrentPasswordFirst"))
    if (newPassword.length < 8) return setError(i18nT("useAtLeast8Characters2"))
    if (newPassword.length > 72) return setError(i18nT("use72CharactersOrFewer2"))
    if (newPassword !== confirmPassword) return setError(i18nT("theTwoNewPasswordsAre"))
    setSubmitting(true)
    try {
      const result = await AuthService.changePassword(currentPassword, newPassword)
      if (result.ok) {
        onChanged()
        onOpenChange(false)
      } else {
        setError(result.msg || i18nT("couldnTChangeYourPassword"))
      }
    } catch {
      setError(i18nT("couldnTChangeYourPassword2"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{hasPassword ? i18nT("changeYourPassword") : i18nT("setAPassword")}</DialogTitle>
          <DialogDescription>
            {hasPassword ? i18nT("yourCurrentPasswordStopsWorking") : i18nT("thenYouCanSignIn")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {hasPassword && (
            <PasswordField
              id="current-password"
              name="current-password"
              label={i18nT("currentPassword")}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              visible={showCurrent}
              onVisibleChange={setShowCurrent}
            />
          )}
          <div className="space-y-2">
            <PasswordField
              id="new-password"
              name="new-password"
              label={i18nT("newPassword")}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              hint={i18nT("atLeast8Characters")}
              required
              minLength={8}
              visible={showNew}
              onVisibleChange={setShowNew}
            />
            <StrengthMeter password={newPassword} />
          </div>
          <AuthField
            id="confirm-new-password"
            name="confirm-new-password"
            label={i18nT("typeTheNewOneAgain")}
            type={showNew ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
            minLength={8}
          />
          {error && (
            <p role="alert" className="text-xs text-danger-ink text-pretty">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {i18nT("cancel")}</Button>
            <Button type="submit" busy={submitting}>
              {submitting ? i18nT("saving") : hasPassword ? i18nT("changePassword") : i18nT("setPassword")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ChangePasswordSection() {
    const { t: i18nT } = useTranslation();
  
  // null while it is checked, "failed" when it couldn't be.
  const [hasPassword, setHasPassword] = useState<boolean | null | "failed">(null)
  const [open, setOpen] = useState(false)
  const [changed, setChanged] = useState(false)

  const load = useCallback(() => {
    setHasPassword(null)
    checkHasPassword()
      .then(setHasPassword)
      .catch(() => setHasPassword("failed"))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // The row keeps its place while it is checked, so the rows under it do
  // not jump when the answer comes.
  if (hasPassword === null) {
    return (
      <div role="status" aria-label={i18nT("checkingYourPassword")} className="contents">
        <SettingsRowsSkeleton rows={1} control="button" />
      </div>
    )
  }

  if (hasPassword === "failed") return <SettingsCardError title={i18nT("couldnTCheckYourPassword")} onRetry={load} />

  return (
    <div data-setting-row="" className="set-row flex items-center justify-between gap-6">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-medium leading-5">
          {hasPassword ? i18nT("password") : i18nT("noPasswordYet")}
          {changed && (
            <span data-saved-tick="" className="saved-tick inline-flex items-center gap-1 text-2xs font-medium">
              <Check className="size-3.5" aria-hidden="true" />
              {i18nT("changed")}</span>
          )}
        </h3>
        <p className="text-xs text-muted-foreground text-pretty">
          {hasPassword ? i18nT("thePasswordYouSignIn") : i18nT("youSignInAnotherWay")}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0"
        aria-label={hasPassword ? i18nT("changePassword") : i18nT("setAPassword")}
        onClick={() => setOpen(true)}
      >
        {hasPassword ? i18nT("change3") : i18nT("setAPassword2")}
      </Button>
      <span className="sr-only" role="status" aria-live="polite">
        {changed ? i18nT("passwordChanged") : ""}
      </span>
      <PasswordDialog
        open={open}
        onOpenChange={setOpen}
        hasPassword={hasPassword}
        onChanged={() => {
          setHasPassword(true)
          setChanged(true)
          window.setTimeout(() => setChanged(false), 2400)
        }}
      />
    </div>
  )
}
