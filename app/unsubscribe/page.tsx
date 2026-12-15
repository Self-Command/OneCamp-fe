"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * Public unsubscribe / resubscribe confirmation page.
 *
 * Flow shapes this page handles:
 *
 *   1. Email's unsubscribe link → BE /public/notifications/unsubscribe →
 *      flips email_enabled=false → redirects here with
 *      `?status=unsubscribed&token=<token>`. Token is forwarded so the user
 *      can immediately reverse the action with one click — recovers from
 *      a misclick without needing a fresh email.
 *
 *   2. The resubscribe button on this page → BE
 *      /public/notifications/resubscribe (POST) → flips email_enabled=true →
 *      redirects here with `?status=resubscribed`. No token forwarded; the
 *      user is back to default and can manage further changes from settings.
 *
 *   3. Direct visit / missing token → friendly empty state with a link to
 *      the in-app settings page.
 *
 * Design choices:
 *
 *   - Resubscribe is a POST-only endpoint and we submit a real <form> to
 *     it. That keeps link previewers (Slack/iMessage/AV scanners) from
 *     accidentally re-opting-in a user from a leaked URL: those tools issue
 *     GETs and don't follow forms.
 *   - The token arrives in the URL but we move it into React state on
 *     mount and clear it from the address bar so the user can't share
 *     the URL accidentally and history doesn't preserve the credential.
 *   - useSearchParams is wrapped in a Suspense boundary to satisfy the
 *     Next.js app-router build-time contract (mirrors /reset-password).
 */

import { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { AuthHeading, AuthNotice, AuthShell, authControl, authLink } from "@/components/auth/AuthShell"
import { cn } from "@/lib/utils/helpers/cn"
import { apiUrl } from "@/lib/utils/apiUrl"
import { SpotEnvelopeBadge } from "@/components/auth/authSpots"

type Status = "unsubscribed" | "resubscribed" | "missing" | "unknown"

function readStatus(params: URLSearchParams): Status {
  if (params.get("missing") === "1") return "missing"
  const s = params.get("status")
  if (s === "unsubscribed" || s === "resubscribed") return s
  return "unknown"
}

function UnsubscribeContent() {
    const { t: i18nT } = useTranslation();
  
  const params = useSearchParams()
  const router = useRouter()
  const status = readStatus(params)
  const [token, setToken] = useState<string>("")
  const isSuppressed = params.get("warn") === "suppressed"

  // Capture the token into local state on mount and strip it from the URL.
  // The token is a permanent per-user credential; not leaving it in the
  // address bar / browser history limits the blast radius of accidental
  // sharing. Replace (not push) keeps Back from restoring the URL with
  // the token visible.
  useEffect(() => {
    const t = params.get("token")
    if (t) {
      setToken(t)
      const stripped = new URLSearchParams(params.toString())
      stripped.delete("token")
      const next = "/unsubscribe" + (stripped.toString() ? `?${stripped.toString()}` : "")
      router.replace(next)
    }
  }, [params, router])

  // apiUrl joins with exactly one slash: the configured address ends in one,
  // and `${base}/public/...` posted to //public/..., which the API has no
  // route for.
  const resubscribe = token ? apiUrl(`public/notifications/resubscribe?token=${encodeURIComponent(token)}`) : ""

  if (status === "missing") {
    return (
      <>
        <AuthHeading title={i18nT("thisLinkIsIncomplete")} art={<SpotEnvelopeBadge />}>
          {i18nT("openTheUnsubscribeLinkFrom")}</AuthHeading>
        <SettingsButton />
      </>
    )
  }

  if (status === "unsubscribed") {
    return (
      <>
        {/* The envelope with a moss check: done, and nothing more to do. */}
        <AuthHeading title={i18nT("youWonTGetThese")} art={<SpotEnvelopeBadge badge="check" />}>
          {i18nT("notificationEmailsFromOneCampAre")}</AuthHeading>
        <div className="space-y-4">
          {resubscribe && (
            // A real form posting to the API: a link previewer's GET can't
            // turn emails back on from a leaked address.
            <form action={resubscribe} method="post">
              <Button type="submit" variant="secondary" size="lg" className={authControl}>
                {i18nT("undoKeepSendingThem")}</Button>
            </form>
          )}
          <SettingsLink label={i18nT("chooseWhichEmailsYouGet")} />
        </div>
      </>
    )
  }

  if (status === "resubscribed") {
    return (
      <>
        {/* The badge swaps to a sun spark with a spring: back on the list. */}
        <AuthHeading title={i18nT("youReBackOnThe")} art={<SpotEnvelopeBadge badge="spark" />}>
          {i18nT("oneCampWillEmailYouNotifications")}</AuthHeading>
        {isSuppressed && (
          <div className="mb-6">
            <AuthNotice tone="warning" title={i18nT("theyMayNotArriveYet")} role="note">
              {i18nT("anEarlierEmailToYour")}</AuthNotice>
          </div>
        )}
        <SettingsButton />
      </>
    )
  }

  return (
    <>
      <AuthHeading title={i18nT("chooseWhichEmailsYouGet")} art={<SpotEnvelopeBadge />}>
        {i18nT("useTheUnsubscribeLinkIn")}</AuthHeading>
      <SettingsButton />
    </>
  )
}

const SETTINGS = "/app/settings/notifications"

/** The page's one way on, where there is nothing else to do. */
function SettingsButton() {
    const { t: i18nT } = useTranslation();
  
  return (
    <Button size="lg" className={authControl} asChild>
      <Link href={SETTINGS}>{i18nT("openNotificationSettings")}</Link>
    </Button>
  )
}

/** The same place as a quiet link, under the page's own action. */
function SettingsLink({ label }: { label: string }) {
  return (
    <p className="text-sm">
      <Link href={SETTINGS} className={cn(authLink, "font-medium text-foreground underline-offset-4 hover:underline")}>
        {label}
      </Link>
    </p>
  )
}

export default function UnsubscribePage() {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <UnsubscribeContent />
      </Suspense>
    </AuthShell>
  )
}
