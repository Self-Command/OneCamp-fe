"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * /connect/authorize: where a person approves an outside agent (Claude, Cowork,
 * ChatGPT, Grok Bot, Cursor) signing in to this workspace.
 *
 * The agent's client sends the browser here through the backend's
 * /oauth/authorize, with a request id. The person chooses the agent identity
 * it acts as (a new one named after the client, or one they already sponsor)
 * and what it may do, then goes back to the client, which receives a
 * credential bound to that agent. Everything after that is the governance the
 * workspace already has: the inventory lists it, the agent's switch stops it,
 * the audit log names it.
 *
 * Public path (see lib/axiosInstance), so a signed-out visitor is shown a
 * sign-in button here instead of being logged out and bounced. The request id
 * is remembered for this tab and resumed after whichever login they use.
 */

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Check, Plus, ShieldCheck } from "@/lib/icons"
import { AuthNotice, authControl } from "@/components/auth/AuthShell"
import { GradientRing, useHost } from "@/components/auth/CampArt"
import { SpotError } from "@/components/ui/graphics/spots"
import { AgentAvatar } from "@/components/ui/graphics"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { changesThings, scopeWords } from "@/lib/auth/consentScopes"
import {
  approveConsent,
  denyConsent,
  getConsent,
  type ConsentView,
} from "@/services/connectService"
import { isConnectRequestId } from "@/lib/afterSignInWaits"
import { useNamedWorkspace } from "@/hooks/useWorkspaceName"
import { apiErrorMessage, apiErrorStatus } from "@/lib/utils/apiError"

/** Errors the backend sends here instead of to an unverified client address. */
const ERRORS: Record<string, string> = {
  invalid_client: "This app is not registered with this workspace. Remove the connector in your agent and add it again.",
  invalid_redirect_uri:
    "This sign-in asked to return to an address the app never registered, so it was stopped. Remove the connector in your agent and add it again.",
  server_error: "The workspace could not start this sign-in. Try again from your agent.",
}

const NEW_AGENT = ""
const inlineLink = "font-medium text-foreground underline underline-offset-2"

/** How long "Connected" shows, dots turned moss, before the client takes over. */
export const CONNECTED_PAUSE_MS = 900

type Phase =
  | { kind: "loading" }
  | { kind: "signin" }
  | { kind: "error"; message: string }
  | { kind: "ready"; view: ConsentView }
  | { kind: "leaving"; to: string; host: string; connected: boolean; client: string }

/** The destination's host, for "Returning you to …". */
function hostOf(url: string): string {
  try {
    return new URL(url).host || url
  } catch {
    return url
  }
}

/**
 * The two-mark handshake (F9): the client's mark (its initial on the sunken
 * surface), a three-dot connector and the workspace's ring. The dots shimmer
 * while the page waits on the server and turn moss in sequence on consent,
 * when the client's mark takes a moss check.
 */
function Handshake({ client, state }: { client: string; state: "wait" | "idle" | "done" }) {
  return (
    <div className="auth-hand" aria-hidden="true" data-handshake={state}>
      <span className="auth-hand-mark">
        {(client.trim()[0] ?? "?").toUpperCase()}
        {state === "done" && (
          <span className="auth-badge text-white" style={{ background: "var(--camp-moss)" }}>
            <Check />
          </span>
        )}
      </span>
      <span className="auth-dots" data-wait={state === "wait" ? "" : undefined} data-done={state === "done" ? "" : undefined}>
        <i />
        <i />
        <i />
      </span>
      <span className="auth-hand-mark">
        <GradientRing size={24} />
      </span>
    </div>
  )
}

/** The consent card: 440px, r16, e3, the handshake on top and `foot` on the sunken strip. */
function ConsentCard({ client, state, children, foot }: { client: string; state: "wait" | "idle" | "done"; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="auth-consent" data-consent-card="">
      <Handshake client={client} state={state} />
      <div className="px-6 pb-5 pt-4">{children}</div>
      {foot && <div className="auth-consent-foot">{foot}</div>}
    </div>
  )
}

/** The card's centred title (20/27, 590) and its line. */
function ConsentTitle({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="text-center">
      <h1 className="text-title-2 text-balance">{title}</h1>
      {children && <p className="mt-1.5 text-sm text-muted-foreground text-pretty">{children}</p>}
    </div>
  )
}

/**
 * The page's place while the sign-in loads: the card with its handshake
 * shimmering, the title, two options and the button in outline. Exported for
 * the page's Suspense fallback, so the two waits look the same.
 */
export function ConnectAuthorizeLoading() {
    const { t: i18nT } = useTranslation();
  
  return (
    <div role="status" aria-label={i18nT("loadingTheSignIn")} aria-busy="true">
      <ConsentCard client="" state="wait">
        <div aria-hidden="true" className="space-y-3">
          <div className="auth-skel mx-auto h-6 w-64" />
          <div className="auth-skel mx-auto h-4 w-72" />
          <div className="auth-skel mt-5 h-14 rounded-xl" />
          <div className="auth-skel h-14 rounded-xl" />
          <div className="auth-skel mt-4 h-10" />
        </div>
      </ConsentCard>
    </div>
  )
}

export function ConnectAuthorize() {
    const { t: i18nT } = useTranslation();
  
  const params = useSearchParams()
  const requestId = params.get("request")
  const error = params.get("error")
  const host = useHost()
  const workspace = useNamedWorkspace() || host || "this workspace"
  const [phase, setPhase] = React.useState<Phase>({ kind: "loading" })
  const [agentId, setAgentId] = React.useState(NEW_AGENT)
  const [scopes, setScopes] = React.useState<string[]>([])
  const [busy, setBusy] = React.useState(false)
  const [actionError, setActionError] = React.useState("")

  const load = React.useCallback(async () => {
    if (error) {
      setPhase({ kind: "error", message: ERRORS[error] || ERRORS.server_error })
      return
    }
    if (!isConnectRequestId(requestId)) {
      setPhase({ kind: "error", message: "This page is opened by your agent when it signs in. Start from the agent." })
      return
    }
    try {
      const view = await getConsent(requestId)
      setAgentId(view.suggested_agent_id || NEW_AGENT)
      setScopes(view.scopes)
      setPhase({ kind: "ready", view })
    } catch (e) {
      if (apiErrorStatus(e) === 401) setPhase({ kind: "signin" })
      else setPhase({ kind: "error", message: apiErrorMessage(e, "This sign-in couldn't be loaded. Start again from your agent.") })
    }
  }, [error, requestId])

  React.useEffect(() => {
    void load()
  }, [load])

  // Connected: the dots go moss and the check springs, then the client takes
  // over. Declined: straight back.
  React.useEffect(() => {
    if (phase.kind !== "leaving") return
    if (!phase.connected) {
      window.location.assign(phase.to)
      return
    }
    const t = window.setTimeout(() => window.location.assign(phase.to), CONNECTED_PAUSE_MS)
    return () => window.clearTimeout(t)
  }, [phase])

  const approve = async () => {
    if (!requestId || phase.kind !== "ready") return
    setBusy(true)
    setActionError("")
    try {
      const res = await approveConsent(requestId, { agent_id: agentId, scopes })
      setPhase({ kind: "leaving", to: res.redirect, host: hostOf(res.redirect), connected: true, client: phase.view.client_name })
    } catch (e) {
      if (apiErrorStatus(e) === 410) setPhase({ kind: "error", message: apiErrorMessage(e, "This sign-in has expired.") })
      else setActionError(apiErrorMessage(e, "It couldn't be connected. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const deny = async () => {
    if (!requestId || phase.kind !== "ready") return
    setBusy(true)
    try {
      const to = await denyConsent(requestId)
      setPhase({ kind: "leaving", to, host: hostOf(to), connected: false, client: phase.view.client_name })
    } catch (e) {
      setPhase({ kind: "error", message: apiErrorMessage(e, "This sign-in has expired.") })
    } finally {
      setBusy(false)
    }
  }

  if (phase.kind === "loading") {
    return <ConnectAuthorizeLoading />
  }

  if (phase.kind === "leaving") {
    return (
      <div role="status">
        <ConsentCard client={phase.client} state={phase.connected ? "done" : "idle"}>
          <ConsentTitle title={phase.connected ? i18nT("connectedReturningTo", { value0: (phase.host) }) : i18nT("returningYouTo", { value0: (phase.host) })} />
        </ConsentCard>
      </div>
    )
  }

  // The message says what to do in the agent; the link is the way on from here.
  if (phase.kind === "error") {
    return (
      <ConsentCard client="?" state="idle">
        <div data-auth-art="" aria-hidden="true" className="mb-4 flex justify-center">
          <SpotError size={64} />
        </div>
        <ConsentTitle title={i18nT("thisSignInCanT")}>{phase.message}</ConsentTitle>
        <Button size="lg" className={`${authControl} mt-6`} asChild>
          <Link href="/app/home">{i18nT("goToYourWorkspace")}</Link>
        </Button>
      </ConsentCard>
    )
  }

  if (phase.kind === "signin") {
    return (
      <ConsentCard client="?" state="idle">
        <ConsentTitle title={i18nT("signInToContinue")}>
          {i18nT("anAgentIsAskingTo")}{" "}{workspace}{i18nT("signInAndYouLl")}</ConsentTitle>
        <Button
          size="lg"
          className={`${authControl} mt-6`}
          onClick={async () => {
            // Kept for after sign-in (lib/afterSignIn, loaded only now).
            try {
              if (requestId) (await import("@/lib/afterSignIn")).rememberAfterSignIn({ kind: "connect", id: requestId })
            } finally {
              window.location.assign("/")
            }
          }}
        >
          {i18nT("signIn")}</Button>
      </ConsentCard>
    )
  }

  const { view } = phase
  const closed = !view.surface_enabled
  // Where this person can take it back: Admin is an admin's alone (ADMIN-13).
  const [takeBack, place, placeHref] = view.is_admin
    ? ["Pause or revoke", "Admin › Agent inventory", "/app/admin?tab=ai-models#ai-models-inventory"] as const
    : ["Disconnect", "Settings › Your AI assistants", "/app/settings/assistants"] as const
  const toggle = (scope: string, on: boolean) =>
    setScopes((cur) => (on ? [...cur, scope] : cur.filter((s) => s !== scope)))
  const options = [
    ...(!view.suggested_agent_id
      ? [{ id: NEW_AGENT, name: <>{i18nT("aNewAgentNamed")}{" "}{view.client_name}</>, line: "With exactly the tools you allow below", fresh: true }]
      : []),
    ...view.agents.map((a) => ({
      id: a.id,
      name: <>{a.name}</>,
      line: `${a.id === view.suggested_agent_id ? "Connected before. " : ""}${a.tools === 0 ? "No tools enabled yet" : `${a.tools} tools enabled`}`,
      fresh: false,
    })),
  ]

  return (
    <ConsentCard
      client={view.client_name}
      state={busy ? "wait" : "idle"}
      foot={
        <div className="space-y-2">
          {actionError && (
            <p role="alert" className="auth-field-error pb-1">
              {actionError}
            </p>
          )}
          <Button size="lg" className={authControl} onClick={approve} disabled={closed || scopes.length === 0} busy={busy}>
            {busy ? i18nT("connecting") : i18nT("connect2", { value0: (view.client_name) })}
          </Button>
          <Button className={authControl} variant="ghost" size="lg" onClick={deny} disabled={busy}>
            {i18nT("donTConnect")}</Button>
          <p className="flex items-start gap-2 pt-2 auth-hint">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {i18nT("youLlReturnTo")}{" "}<span className="font-medium text-foreground">{view.redirect_host}</span>. {takeBack} {i18nT("itAnyTimeIn")}{" "}
              <Link className={inlineLink} href={placeHref}>
                {place}
              </Link>
              .
            </span>
          </p>
        </div>
      }
    >
      <ConsentTitle title={i18nT("wantsToWorkIn", { value0: (view.client_name), value1: (workspace) })}>
        {i18nT("itActsAsAnAgent")}</ConsentTitle>

      {closed && (
        <div className="mt-5">
          <AuthNotice tone="warning" title={i18nT("outsideAgentsAreOff")} role="status">
            {view.is_admin ? (
              <>
                {i18nT("outsideAgentsAreTurnedOff")}{" "}
                <Link className={inlineLink} href="/app/admin?tab=ai-models#ai-models-mcp">
                  {i18nT("adminAIAgents")}</Link>
                {i18nT("thenComeBackToThis")}</>
            ) : (
              i18nT("anAdminHasNotAllowed")
            )}
          </AuthNotice>
        </div>
      )}

      <fieldset className="mt-5 space-y-2" disabled={closed || busy}>
        <legend className="mb-2 text-2xs font-medium text-faint-foreground">{i18nT("itActsAs")}</legend>
        {options.map((o) => {
          const selected = agentId === o.id
          return (
            <label key={o.id || "new"} className="auth-option" data-selected={selected ? "" : undefined}>
              <input
                type="radio"
                name="connect-agent"
                className="sr-only"
                value={o.id}
                checked={selected}
                onChange={() => setAgentId(o.id)}
              />
              {o.fresh ? (
                <span className="auth-agent-new" aria-hidden="true">
                  <Plus />
                </span>
              ) : (
                <span className="size-8 flex-none" aria-hidden="true">
                  <AgentAvatar />
                </span>
              )}
              <span className="min-w-0">
                <span className="block text-sm font-medium">{o.name}</span>
                <span className="auth-hint block">{o.line}</span>
              </span>
              <span className="auth-radio" aria-hidden="true" />
            </label>
          )
        })}
      </fieldset>

      <fieldset className="mt-5" disabled={closed || busy}>
        <legend className="mb-1 text-2xs font-medium text-faint-foreground">{i18nT("itMay")}</legend>
        {view.scopes.map((s) => (
          <label key={s} className="auth-scope" data-scope={s}>
            <Checkbox checked={scopes.includes(s)} onCheckedChange={(v) => toggle(s, v === true)} />
            <span>{scopeWords(s)}</span>
            {changesThings(s) && <span className="auth-tag-sun">{i18nT("changesThings")}</span>}
            <span className="auth-scope-raw font-mono" translate="no">
              {s}
            </span>
          </label>
        ))}
      </fieldset>
    </ConsentCard>
  )
}
