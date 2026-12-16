"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * AgentInventoryCard: everything that can act in this workspace without being a
 * person at a keyboard, and who answers for it.
 *
 * Two kinds of thing can act. An agent is an identity with a sponsor, a reach
 * and a brain. A credential is a key someone made for a script, an MCP client or
 * an agent. The agents list never showed credentials, and a credential bound to
 * no agent is still a way in, so both sit here with the same three questions:
 * who is behind it, what can it reach, and what did it do or get refused lately.
 *
 * Two controls, both reversible or confirmed: pausing an agent (which also stops
 * every credential bound to it) and revoking a credential.
 */

import * as React from "react"
import { SettingsSection } from "@/components/ui/settingsSection"
import { ErrorState } from "@/components/ui/error-state"
import { EmptyState } from "@/components/ui/empty-state"
import { ADMIN_GROUP_HUE } from "@/components/admin/adminHues"
import { SectionListSkeleton } from "@/components/admin/SectionListSkeleton"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { SwitchTick } from "@/components/ui/instantSwitch"
import { useSaveStatus } from "@/components/ui/saveStatus"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useToast } from "@/hooks/use-toast"
import { Bot, Key } from "@/lib/icons"
import { AgentAvatar } from "@/components/ui/graphics/PrincipalAvatar"
import { cn } from "@/lib/utils/helpers/cn"
import { relativeTime } from "@/lib/utils/relativeTime"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { saidHere } from "@/lib/http/saidHere"
import {
  getAgentInventory,
  revokeInventoryCredential,
  setAgentActive,
  type AgentInventory,
  type InventoryAgent,
  type InventoryCredential,
} from "@/services/agentService"

type Words = (key: string, options?: Record<string, string | number>) => string

/** Where an agent thinks, in words: this workspace's model, or a named remote. */
export function brainText(brain: string, t?: Words): string {
  if (!brain || brain === "workspace") return t ? t("workspaceModel") : "Workspace model"
  const i = brain.indexOf(":")
  if (i < 0) return brain
  const kind = brain.slice(0, i)
  const host = brain.slice(i + 1)
  return `${kind === "a2a" ? "A2A" : kind === "agui" ? "AG-UI" : kind} · ${host}`
}

/** What an agent can reach, in words. */
export function reachText(a: Pick<InventoryAgent, "channels" | "tools">, t?: Words): string {
  if (t) {
    const where = a.channels === 0 ? "Any" : a.channels === 1 ? "One" : "Many"
    const tools = a.tools === 1 ? "One" : "Many"
    return t(`reach${where}Channel${tools}`, { channels: a.channels, tools: a.tools })
  }
  const where = a.channels === 0 ? "any channel it is mentioned in" : a.channels === 1 ? "1 channel" : `${a.channels} channels`
  const tools = a.tools === 1 ? "1 tool" : `${a.tools} tools`
  return `${where} · ${tools}`
}


/** A count with its micro label (hub.md AI16): tabular, so the row never reflows. */
function Count({ n, label, refused }: { n: number; label: string; refused?: boolean }) {
  return (
    <span className="flex flex-col items-end leading-none">
      <span className={cn("text-ui tabular-nums", refused && n > 0 ? "font-semibold text-agent-ink" : "text-foreground")}>{n}</span>
      <span className="mt-1 text-3xs font-medium text-ink-3">{label}</span>
    </span>
  )
}

/** Active in moss, Paused in sun. */
function StatePill({ active }: { active: boolean }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <span data-agent-state={active ? "active" : "paused"} className={cn("inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-3xs font-medium", active ? "bg-camp-moss-tint text-camp-moss-ink" : "bg-camp-sun-tint text-camp-sun-ink")}>
      {active ? i18nT("activeStatus") : i18nT("paused")}
    </span>
  )
}

/**
 * One agent (hub.md AI16): its square, its name with the Agent tag, who
 * answers for it, where it thinks and what it reaches; then what it was asked,
 * did and was refused in the window, the refusals in the agent's ink to match
 * the record (a refusal is the permission system working: never the accent,
 * never the error colour), its state and the pause switch. Pausing asks first
 * and names the credentials that stop with it. An agent with no sponsor gets
 * a sun band saying so.
 */
function InventoryAgentRow({
  agent: a,
  busy,
  onToggle,
}: {
  agent: InventoryAgent
  busy: boolean
  onToggle: (a: InventoryAgent, next: boolean) => Promise<unknown>
}) {
    const { t: i18nT } = useTranslation();
  
  const [confirming, setConfirming] = React.useState(false)
  // Saved with the row's tick and offered back on the toast. Undo goes
  // straight back: a pause the admin just confirmed needs no second ask.
  const { status, run } = useSaveStatus()
  const change = (next: boolean): Promise<boolean> =>
    run(() => onToggle(a, next), {
      what: next ? i18nT("agentResumed", { name: a.name }) : i18nT("agentPaused", { name: a.name }),
      description: next
        ? undefined
        : a.credentials > 0
          ? i18nT("agentPausedWithCredentials")
          : i18nT("agentPausedNothingUndone"),
      undo: () => change(!next),
    })
  return (
    <li data-inventory-agent="" className="set-row">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="block size-8 shrink-0">
          <AgentAvatar />
        </span>
        {/* The words keep 14rem before the counts give way: on a phone the
            counts and the switch wrap under them, rather than squeezing them
            into a column a word wide. */}
        <div data-inventory-words="" className="min-w-0 flex-1 basis-56">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui">
            <span className="font-medium text-foreground">{a.name}</span>
            <span className="inline-flex h-[18px] items-center rounded-[5px] bg-agent-muted px-1.5 text-3xs font-medium text-agent-ink">{i18nT("agent2")}</span>
          </p>
          <p className="mt-0.5 text-meta text-ink-3">
            {a.sponsor ? <>{i18nT("sponsor")}{" "}{a.sponsor}</> : <span className="italic">{i18nT("sponsorNotFound")}</span>} {i18nT("thinksWith")}{" "}{brainText(a.brain, i18nT)} {i18nT("reaches")}{" "}{reachText(a, i18nT)}
            {a.credentials > 0 && <> · {i18nT("credentialCount", { count: a.credentials })}</>}
            {a.last_refusal_at && a.refusals_7d > 0 && <> {i18nT("lastRefused")}{" "}{relativeTime(a.last_refusal_at)}</>}
          </p>
        </div>
        <div data-inventory-counts="" className="flex shrink-0 items-center gap-4 max-sm:ml-12">
          <Count n={a.runs_7d} label={i18nT("asked2")} />
          <Count n={a.actions_7d} label={i18nT("did")} />
          <Count n={a.refusals_7d} label={a.refusals_7d === 1 ? i18nT("refusal") : i18nT("refusals")} refused />
          <StatePill active={a.is_active} />
          <SwitchTick status={status}>
            <Switch
              checked={a.is_active}
              disabled={busy || confirming}
              onCheckedChange={(next) => (next ? void change(true) : setConfirming(true))}
              aria-busy={status.state === "saving" || undefined}
              aria-label={a.is_active ? i18nT("pauseAgentAria", { name: a.name }) : i18nT("resumeAgentAria", { name: a.name })}
            />
          </SwitchTick>
        </div>
      </div>
      {confirming ? (
        <div role="alertdialog" aria-label={i18nT("pause", { value0: (a.name) })} className="hub-pop-down mt-2 flex flex-wrap items-center gap-2 rounded-[10px] bg-sunken px-3 py-2 ring-1 ring-inset ring-line">
          <p className="min-w-0 flex-1 text-xs text-foreground">
            {i18nT("pause2")}{" "}{a.name}?{" "}
            {a.credentials > 0
              ? i18nT("itsToo", { count: a.credentials })
              : i18nT("nothingItStartedIsUndone")}
          </p>
          <Button
            size="xs"
            variant="destructive"
            onClick={() => {
              setConfirming(false)
              void change(false)
            }}
          >
            {i18nT("pause2")}</Button>
          <Button size="xs" variant="ghost" onClick={() => setConfirming(false)}>
            {i18nT("cancel")}</Button>
        </div>
      ) : null}
      {!a.sponsor ? (
        <p data-no-sponsor="" className="mt-2 rounded-md bg-camp-sun-tint px-3 py-1.5 text-meta text-camp-sun-ink">
          {i18nT("noSponsorAssignOneSo")}</p>
      ) : null}
    </li>
  )
}

/** One live credential: bound to an agent, or said plainly that it is not. */
function InventoryCredentialRow({
  credential: c,
  busy,
  onRevoke,
}: {
  credential: InventoryCredential
  busy: boolean
  onRevoke: (c: InventoryCredential) => void
}) {
    const { t: i18nT } = useTranslation();
  
  return (
    <li className="set-row flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-hover text-ink-2 [&_svg]:size-4">
        <Key aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui">
          <span className="font-medium text-foreground">{c.name}</span>
          <code className="rounded-xs bg-hover px-1 text-3xs text-ink-3">{c.token_prefix}…</code>
          {c.agent_id ? (
            <span className="text-meta text-ink-3">{i18nT("boundTo")}{" "}{c.agent_name || i18nT("anAgent2")}</span>
          ) : (
            <span data-unbound="" className="inline-flex h-[18px] items-center rounded-[5px] bg-camp-sun-tint px-1.5 text-3xs font-medium text-camp-sun-ink">
              {i18nT("notBoundToAnAgent")}</span>
          )}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-meta tabular-nums text-ink-3">
          <span>{c.sponsor ? <>{i18nT("sponsor")}{" "}{c.sponsor}</> : <span className="italic">{i18nT("sponsorNotFound")}</span>}</span>
          <span>{c.agent_id ? i18nT("actsAsItsAgent") : i18nT("actsAsItsMaker")}</span>
          <span>{c.scopes.length === 0 ? i18nT("noScopes") : c.scopes.join(", ")}</span>
          <span>{c.last_used_at ? i18nT("used", { value0: (relativeTime(c.last_used_at)) }) : i18nT("neverUsed")}</span>
          {c.refusals_7d > 0 && <span className="font-semibold text-agent-ink">{i18nT("refusalCount", { count: c.refusals_7d })}</span>}
          {c.expires_at && <span>{i18nT("expiresOn", { date: new Date(c.expires_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) })}</span>}
        </p>
      </div>
      <Button size="xs" variant="ghost" className="text-danger-ink hover:text-danger-ink" disabled={busy} onClick={() => onRevoke(c)}>
        {i18nT("revoke")}</Button>
    </li>
  )
}

export function AgentInventoryCard() {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [inv, setInv] = React.useState<AgentInventory | null>(null)
  const [failed, setFailed] = React.useState(false)
  const [failure, setFailure] = React.useState("")
  const [busy, setBusy] = React.useState<string | null>(null)
  const [revoking, setRevoking] = React.useState<InventoryCredential | null>(null)

  const load = React.useCallback(async () => {
    try {
      setInv(await getAgentInventory())
      setFailed(false)
    } catch (e) {
      setFailure(apiErrorMessage(e, i18nT("tryAgainInAMoment"), i18nT))
      setFailed(true)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const toggle = React.useCallback(
    async (a: InventoryAgent, next: boolean) => {
      setBusy(a.id)
      // Shown at once; the server's answer is the truth and a reload follows.
      setInv((cur) =>
        cur ? { ...cur, agents: cur.agents.map((x) => (x.id === a.id ? { ...x, is_active: next } : x)) } : cur,
      )
      // The row says it is saved and offers it back; a failure says why here
      // and rejects, and the reload below puts the switch back.
      try {
        await setAgentActive(a.id, next)
      } catch (e) {
        toast({
          title: next ? i18nT("agentResumeFailed", { name: a.name }) : i18nT("agentPauseFailed", { name: a.name }),
          description: saidHere(e, i18nT("tryAgainInAMoment")),
          variant: "destructive",
        })
        throw e
      } finally {
        setBusy(null)
        void load()
      }
    },
    [load, toast, i18nT],
  )

  const revoke = React.useCallback(async () => {
    const c = revoking
    if (!c) return
    setRevoking(null)
    setBusy(c.id)
    try {
      await revokeInventoryCredential(c.id)
      toast({ title: i18nT("credentialRevoked", { name: c.name }), description: i18nT("credentialRevokedDesc") })
    } catch (e) {
      toast({ title: i18nT("credentialRevokeFailed", { name: c.name }), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
    } finally {
      setBusy(null)
      void load()
    }
  }, [revoking, load, toast, i18nT])

  const days = inv?.window_days ?? 7

  // A section of the AI tab like the others, a heading, one line and hairline
  // lists, where it was a bordered card of its own.
  return (
    <SettingsSection
      title={i18nT("agentInventory")}
      description={i18nT("everyAgentAndCredentialThat", { value0: (days) })}
    >
      {failed && !inv ? (
        <ErrorState compact subject="the agent inventory" subjectKey="errorLoadTheAgentInventory" detail={failure} onRetry={() => void load()} />
      ) : (
        // The two lists' headings are there from the start, and each list
        // loads in its own shape, so nothing moves when the answer lands.
        <div className="grid gap-6">
          <SettingsSection
            level={3}
            title={
              <>
                {i18nT("agents")}{" "}{inv && <span className="font-normal text-muted-foreground">{inv.agents.length}</span>}
              </>
            }
          >
            {!inv ? (
              <SectionListSkeleton label={i18nT("loadingTheAgents")} rows={2} lines={3} trailing="switch" />
            ) : inv.agents.length === 0 ? (
              <div className="set-card">
                <EmptyState
                  icon={Bot}
                  hue={ADMIN_GROUP_HUE.ai}
                  title={i18nT("noAgentsYet")}
                  description={i18nT("anAgentAMemberBuilds")}
                  headingLevel={4}
                  className="py-6"
                />
              </div>
            ) : (
              <ul className="set-card">
                {inv.agents.map((a) => (
                  <InventoryAgentRow key={a.id} agent={a} busy={busy === a.id} onToggle={toggle} />
                ))}
              </ul>
            )}
          </SettingsSection>
          <SettingsSection
            level={3}
            title={
              <>
                {i18nT("credentials")}{" "}{inv && <span className="font-normal text-muted-foreground">{inv.credentials.length}</span>}
              </>
            }
          >
            {!inv ? (
              <SectionListSkeleton label={i18nT("loadingTheCredentials")} rows={1} lines={3} trailing="button" />
            ) : inv.credentials.length === 0 ? (
              <div className="set-card">
                <EmptyState
                  icon={Key}
                  hue={ADMIN_GROUP_HUE.ai}
                  title={i18nT("noLiveCredentials")}
                  description={i18nT("nothingOutsideCanActHere")}
                  headingLevel={4}
                  className="py-6"
                />
              </div>
            ) : (
              <ul className="set-card">
                {inv.credentials.map((c) => (
                  <InventoryCredentialRow key={c.id} credential={c} busy={busy === c.id} onRevoke={setRevoking} />
                ))}
              </ul>
            )}
          </SettingsSection>
        </div>
      )}

      <AlertDialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{i18nT("revoke")}{" "}{revoking?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {i18nT("whateverUsesItStopsWorking")}{revoking?.sponsor ? i18nT("andWillNeedToMake", { value0: (revoking.sponsor) }) : ""}{i18nT("thisCannotBeUndone")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{i18nT("keepIt")}</AlertDialogCancel>
            {/* It can't be undone: the confirm's danger-solid (it was the
                orange primary, the colour of "go ahead"). */}
            <AlertDialogAction variant="dangerSolid" onClick={() => void revoke()}>
              {i18nT("revoke")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  )
}

export default AgentInventoryCard
