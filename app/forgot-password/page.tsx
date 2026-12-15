"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Forgot password (design v3, admin.md F6): the centred shell with the soft
// canvas glow. The sent state shows the envelope, the address masked, and
// "Send again" after a 30 second countdown, so a second email is one press
// away without inviting a flood of them. A server that can't send email
// offers nothing that would send nothing (SHELL-26), and nor does the public
// demo, which mails nothing whatever its server says (V-1261).

import { ArrowLeft } from "@/lib/icons";
import { Button } from "@/components/ui/button"
import { useEffect, useState } from "react"
import authService from "@/services/auth/AuthService"
import Link from "next/link"
import { AuthField, AuthHeading, AuthShell, authControl, authLink } from "@/components/auth/AuthShell"
import { SpotInbox, SpotPlug } from "@/components/ui/graphics/spots"
import { cn } from "@/lib/utils/helpers/cn"
import { useEmailConfigured, useHosting } from "@/lib/auth/useSignInFacts"
import { RESET_EMAIL_DEMO, RESET_EMAIL_OFF } from "@/lib/invite/inviteCopy"

/** Seconds before the link can be sent again. */
const RESEND_AFTER_S = 30

/** "priya@kestrel.studio" as "p•••@kestrel.studio": enough to recognise, not to read off a shoulder. */
function maskEmail(email: string): string {
  const [name, domain] = email.split("@")
  if (!domain) return email
  return `${name.slice(0, 1)}•••@${domain}`
}

export default function ForgotPasswordPage() {
    const { t: i18nT } = useTranslation();
  
  const [email, setEmail] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isSent, setIsSent] = useState(false)
  const [error, setError] = useState("")
  const [wait, setWait] = useState(0)
  const demo = useHosting() === "demo"
  const emailConfigured = useEmailConfigured()
  const emailOff = demo || emailConfigured === false

  useEffect(() => {
    if (wait <= 0) return
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(t)
  }, [wait])

  const send = async () => {
    setError("")
    setIsLoading(true)
    try {
      const result = await authService.forgotPassword(email)
      if (result.ok) {
        setIsSent(true)
        setWait(RESEND_AFTER_S)
      } else {
        setError(result.msg)
      }
    } catch {
      setError(i18nT("theLinkWasnTSent"))
    } finally {
      setIsLoading(false)
    }
  }

  const back = (
    <Link href="/" className={cn(authLink, "rounded-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline")}>
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {i18nT("backToSignIn")}</Link>
  )

  return (
    <AuthShell>
      {emailOff ? (
        <>
          <AuthHeading title={i18nT("resetYourPassword")} art={<SpotPlug size={96} />}>
            <p role="note">{demo ? RESET_EMAIL_DEMO : RESET_EMAIL_OFF}</p>
          </AuthHeading>
          <p className="text-sm">{back}</p>
        </>
      ) : isSent ? (
        <div role="status">
          <AuthHeading title={i18nT("checkYourEmail")} art={<SpotInbox size={96} />}>
            {i18nT("if")}{" "}<span className="font-medium text-foreground" translate="no">{maskEmail(email)}</span> {i18nT("hasAnAccountHereA")}</AuthHeading>
          <div className="space-y-2">
            <Button variant="ghost" size="lg" className={authControl} disabled={wait > 0} busy={isLoading} onClick={() => void send()}>
              {wait > 0 ? (
                <>
                  {i18nT("sendAgainIn")}{" "}<span className="auth-countdown">0:{String(wait).padStart(2, "0")}</span>
                </>
              ) : (
                i18nT("sendAgain")
              )}
            </Button>
            {error && <p role="alert" className="auth-field-error">{error}</p>}
            <p className="text-sm">{back}</p>
          </div>
        </div>
      ) : (
        <>
          <AuthHeading title={i18nT("resetYourPassword")}>
            {i18nT("enterTheEmailYouSign")}</AuthHeading>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
            className="space-y-4"
          >
            <AuthField
              id="email"
              name="email"
              label={i18nT("emailAddress")}
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              readOnly={isLoading}
              error={error || undefined}
            />

            <Button type="submit" size="lg" className={authControl} busy={isLoading}>
              {isLoading ? i18nT("sending") : i18nT("sendResetLink")}
            </Button>
          </form>

          <p className="mt-6 text-sm">{back}</p>
        </>
      )}
    </AuthShell>
  )
}
