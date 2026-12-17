"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A board's guests, invited by email to this board alone (claude-boards-08 + miro-33): the share
 * dialog's "Guests", under its link card. Whoever may share the board invites someone from outside
 * by address, as Can view, Can comment or Can edit (never co-owner), for 7, 14, 30 or 90 days (never
 * for good, none past the workspace's cap), with a password the email never carries. Its owner and
 * co-owners see, change and turn off every invite and read the link history; an editor who may share
 * sees and turns off the invites they made (the server answers them no other) and never asks for the
 * history. The server checks every rule and refuses in words, said here: nothing shows before it
 * answers. boardShareDialog, itself lazy, imports this statically.
 */

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useConfirm } from "@/hooks/useConfirm"
import { useFetch } from "@/hooks/useFetch"
import axiosInstance from "@/lib/axiosInstance"
import { OWN_ERRORS } from "@/lib/http/ownErrors"
import { saidHere } from "@/lib/http/saidHere"
import { ChevronDown, Loader2 } from "@/lib/icons"
import { fieldKeyDown } from "@/lib/keys/ime"
import { ACCESS_LEVEL_LABEL } from "@/lib/docAccess"
import { RULE_NO_GUEST_LINKS, labelHas } from "@/lib/labels/labelRules"
import { secretProblem } from "@/lib/publish/secret"
import { resourceGuestLinksKey, turnOffGuestLink, type GuestCapability, type ResourceGuestLink } from "@/services/guestService"
import { changeGuestLink, type GuestLinkChange } from "@/services/guestBoardLinks"
import { LinkChange, PasswordField } from "@/components/guest/boardLinkControls"
import { GhostMenu, NEVER, capLine, expiryOptions, offered, type Role } from "@/components/guest/guestLinkParts"
import { useItemLabel } from "@/components/labels/labelData"
import { LabelHeldNote } from "@/components/labels/labelHeldNote"
import { ShareHeading } from "@/components/dialog/shareParts"
import { ChangeRow, type InsightEvent } from "@/components/dialog/changeRow"

type Words = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

// This dialog's two calls alone, so here and not among the shared endpoints.
const INVITE_PATH = "/board/inviteGuest"
const HISTORY_PATH = "/board/guestLinkHistory"

/** What a guest may be given, in the dialog's words: never co-owner. */
const ROLES: Role[] = (["view", "comment", "edit"] as const).map((value) => ({ value, label: ACCESS_LEVEL_LABEL[value] }))
/** The ends an invite takes: the server refuses any other, and "never". */
const INVITE_DAYS = [7, 14, 30, 90]
const DAY = 24 * 60 * 60 * 1000

/** An invite as GET /guest/links?kind=invite answers it: a link that names its guest. */
type GuestInvite = ResourceGuestLink & { invitee_email?: string }

/** The ends an invite may take under the workspace's cap (the link card's options, cut to an invite's). Pure. */
const inviteEnds = (maxDays: number | undefined, t?: Words) =>
  expiryOptions(maxDays, t).filter((o) => o.hours !== NEVER && INVITE_DAYS.includes(o.hours / 24))

const labelOf = (c: GuestCapability, t?: Words) => {
  const key = c === "edit" ? "noticeLevelCanEdit" : c === "comment" ? "noticeLevelCanComment" : "noticeLevelCanView"
  const english = ROLES.find((r) => r.value === c)?.label ?? c
  return t ? t(key, { defaultValue: english }) : english
}
const statusOf = (e: unknown) => (e as { response?: { status?: number } })?.response?.status
/** "ends in 3 days" (a day at least while it lasts). Pure. */
const endsIn = (at: string | null, now: number, t?: Words) => {
  if (!at) return null
  const n = Math.max(1, Math.ceil((new Date(at).getTime() - now) / DAY))
  const english = `ends in ${n} ${n === 1 ? "day" : "days"}`
  return t ? t(n === 1 ? "guestInviteEndsOne" : "guestInviteEndsMany", { defaultValue: english, value0: n }) : english
}
// A 44 px box under a finger (the phone's sheet), 28 or 36 px under a pointer.
const TOUCH = "pointer-coarse:h-11"

interface GuestInviteProps {
  boardId: string
  canManage: boolean
}

/**
 * The share dialog's Guests, drawn on their own: their reads waiting, failing or answering what they can't
 * draw stay under this heading, and never take the dialog's people, roles or link with them.
 */
export function BoardGuestInvite(props: GuestInviteProps) {
    const { t: i18nT } = useTranslation();
  
  return (
    <section aria-label={i18nT("guests")} data-guest-invites="" className="flex min-w-0 flex-col gap-2">
      <ShareHeading>{i18nT("guests")}</ShareHeading>
      <GuestsBoundary>
        <GuestInvites {...props} />
      </GuestsBoundary>
    </section>
  )
}

/** What the guests can't draw, said in their own line with Try again, as a failed read is. */
// Local: the shared LocalizedErrorBoundary regrouped the guests chunk (+21,575 B gz of lazy script on 70 routes).
function GuestsFailed({ onRetry }: { onRetry: () => void }) {
  const { t: i18nT } = useTranslation()
  return (
    <p role="alert" className="text-meta text-ink-3" data-guest-invites-broken="">
      {i18nT("guestsShowFailed")}{" "}
      <button type="button" className="extend-touch-target font-medium text-ink-2 underline" onClick={onRetry}>
        {i18nT("tryAgain")}
      </button>
    </p>
  )
}

class GuestsBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error("[guests] couldn't draw:", error)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return <GuestsFailed onRetry={() => this.setState({ failed: false })} />
  }
}

function GuestInvites({ boardId, canManage }: GuestInviteProps) {
    const { t: i18nT } = useTranslation();
  
  // The card's own key with kind=invite: a second read, its invites alone (the card's plain list is links).
  const invites = useFetch<{ data?: GuestInvite[]; max_days?: number }>(`${resourceGuestLinksKey("board", boardId)}&kind=invite`, undefined, undefined, OWN_ERRORS)
  // A label that holds guest links back holds invites too (miro-44 L): said before anyone tries, as the card says it.
  const label = useItemLabel("board", boardId)
  const held = labelHas(label, RULE_NO_GUEST_LINKS) ? label : null
  const confirm = useConfirm()

  const [email, setEmail] = React.useState("")
  const [role, setRole] = React.useState<GuestCapability>("comment")
  const [hours, setHours] = React.useState(14 * 24)
  const [password, setPassword] = React.useState<string | null>(null)
  const [problem, setProblem] = React.useState("")
  const [said, setSaid] = React.useState("")
  const [done, setDone] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const [changing, setChanging] = React.useState<string | null>(null)
  const [turningOff, setTurningOff] = React.useState<string | null>(null)
  const [rowSaid, setRowSaid] = React.useState("")

  const maxDays = invites.data?.max_days
  const ends = inviteEnds(maxDays, i18nT)
  const roleOptions = ROLES.map((r) => ({ ...r, label: labelOf(r.value, i18nT) }))
  const end = ends.length ? ends.find((o) => o.hours === offered(hours, ends)) : undefined
  // A server that ignores kind answers links: only a row with its guest's address is an invite. An
  // answer that isn't a list has none.
  const listed = invites.data?.data
  const rows = (Array.isArray(listed) ? listed : []).filter((r) => !!r?.invitee_email)
  const reread = () => void invites.mutate()

  // A refusal's words stand until the inviter types again.
  const typeEmail = (v: string) => {
    setEmail(v)
    setSaid("")
    setDone("")
  }
  const typePassword = (v: string | null) => {
    setPassword(v)
    setProblem("")
  }

  const invite = async () => {
    const to = email.trim()
    const wrong = password ? secretProblem("password", password) : ""
    setProblem(wrong)
    setSaid("")
    setDone("")
    if (wrong || !to || !end || sending) return
    setSending(true)
    try {
      const res = await axiosInstance.post(INVITE_PATH, { board_uuid: boardId, email: to, role, days: end.hours / 24, ...(password ? { password } : {}) })
      setDone((res?.data as { msg?: string } | undefined)?.msg || i18nT("guestInviteSent", { value0: to }))
      setEmail("")
      setPassword(null)
      reread()
    } catch (e: unknown) {
      // Nothing was shown before the answer, so nothing comes back off; the form keeps what was typed.
      setSaid(saidHere(e, i18nT("guestInviteFailed")))
      const s = statusOf(e)
      if (s === 409 || s === 503) reread()
    } finally {
      setSending(false)
    }
  }

  const turnOff = async (id: string) => {
    setTurningOff(id)
    setRowSaid("")
    try {
      await turnOffGuestLink(id)
    } catch (e: unknown) {
      setRowSaid(saidHere(e, i18nT("guestInviteTurnOffFailed")))
    } finally {
      setTurningOff(null)
    }
    reread()
  }

  // Changed in place by an owner or co-owner, as a link is: an invite that changed, went or isn't
  // theirs (409, 404, 403) closes and is read again; a 503 is read again and stays open to retry.
  const saveChange = async (id: string, change: GuestLinkChange) => {
    setRowSaid("")
    let close = true
    try {
      await changeGuestLink(id, change)
    } catch (e: unknown) {
      setRowSaid(saidHere(e, i18nT("guestInviteChangeFailed")))
      const s = statusOf(e)
      close = s === 409 || s === 404 || s === 403
      if (!close && s !== 503) return
    }
    if (close) setChanging(null)
    reread()
  }

  const askTurnOff = (r: GuestInvite) =>
    confirm({
      title: i18nT("turnOffSInvite", { value0: (r.invitee_email) }),
      description: i18nT("theyLoseThisBoardAt"),
      confirmText: i18nT("turnOffInvite"),
      destructive: true,
      onConfirm: () => void turnOff(r.id),
    })

  const now = Date.now()
  return (
    <>
      {held ? (
        <LabelHeldNote label={held} rule={RULE_NO_GUEST_LINKS} />
      ) : (
        <div className="grid min-w-0 gap-2" data-guest-invite-form="">
          <Input
            type="email"
            aria-label={i18nT("guestSEmail")}
            placeholder="name@company.com"
            value={email}
            onChange={(e) => typeEmail(e.target.value)}
            onKeyDown={fieldKeyDown((e) => {
              if (e.key === "Enter") void invite()
            })}
            autoComplete="off"
            className={`h-9 w-full ${TOUCH}`}
          />
          <div className="flex flex-wrap items-center gap-1">
            <GhostMenu name={i18nT("guestPermission")} label={labelOf(role, i18nT)} options={roleOptions} onSelect={(v) => setRole(v as GuestCapability)} className={TOUCH} />
            {end ? (
              <GhostMenu name={i18nT("ends")} label={end.label} options={ends.map((o) => ({ value: String(o.hours), label: o.label }))} onSelect={(v) => setHours(Number(v))} className={TOUCH} />
            ) : null}
          </div>
          <PasswordField value={password} onChange={typePassword} problem={problem} />
          {password !== null ? <p className="text-meta text-ink-3">{i18nT("thePasswordIsnTIn")}</p> : null}
          {capLine(maxDays, i18nT) ? (
            <p className="text-meta text-ink-3" data-link-cap="">
              {capLine(maxDays, i18nT)}
            </p>
          ) : null}
          <Button variant="secondary" size="sm" className={`h-8 w-full gap-1.5 sm:w-auto sm:justify-self-end ${TOUCH}`} onClick={() => void invite()} disabled={sending || !email.trim() || !end}>
            {sending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
            {i18nT("inviteGuest")}</Button>
          {said ? (
            <p role="alert" className="text-meta text-danger-ink">
              {said}
            </p>
          ) : null}
          {done ? (
            <p role="status" className="text-meta text-ink-2">
              {done}
            </p>
          ) : null}
        </div>
      )}

      {!invites.data && invites.isError ? (
        <p className="text-meta text-ink-3" data-guest-invites-failed="">
          {i18nT("couldnTLoadTheGuests")}{" "}
          <button type="button" className="extend-touch-target font-medium text-ink-2 underline" onClick={reread}>
            {i18nT("tryAgain")}</button>
        </p>
      ) : !invites.data ? (
        <Loader2 className="ml-2 size-3.5 animate-spin text-ink-3" aria-label={i18nT("loadingTheGuests")} />
      ) : rows.length === 0 ? (
        <p className="text-meta text-ink-3">{i18nT("noGuestsYetAGuest")}</p>
      ) : (
        <ul className="grid min-w-0">
          {rows.map((r) => (
            <li key={r.id} className="grid min-w-0">
              {/* Two lines, none cut short at any width: the address and what may be done, then what it gives. */}
              <div data-guest-invite-row="" className="grid min-w-0 py-1 text-ui-sm text-ink">
                <div className="flex min-h-7 min-w-0 items-center gap-2" data-touch-group="">
                  <span className="min-w-0 flex-1 break-words">{r.invitee_email}</span>
                  {canManage || r.mine ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`h-7 shrink-0 px-2 text-danger-ink hover:text-danger-ink ${TOUCH}`}
                      aria-label={i18nT("turnOffSInvite2", { value0: (r.invitee_email) })}
                      disabled={turningOff === r.id}
                      onClick={() => askTurnOff(r)}
                    >
                      {turningOff === r.id ? i18nT("turningOff") : i18nT("turnOff2")}
                    </Button>
                  ) : null}
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`h-7 shrink-0 px-2 ${TOUCH}`}
                      aria-expanded={changing === r.id}
                      aria-label={i18nT("changeSInvite", { value0: (r.invitee_email) })}
                      onClick={() => setChanging(changing === r.id ? null : r.id)}
                    >
                      {i18nT("change2")}</Button>
                  ) : null}
                </div>
                <p className="text-meta text-ink-3" data-link-facts="">
                  {[
                    labelOf(r.capability, i18nT),
                    endsIn(r.expires_at, now, i18nT),
                    r.has_password ? i18nT("passwordSet") : i18nT("noPassword"),
                    r.mine ? i18nT("yoursLower") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {changing === r.id ? <LinkChange link={r} roles={roleOptions} options={ends} onSave={(c) => saveChange(r.id, c)} onCancel={() => setChanging(null)} /> : null}
            </li>
          ))}
        </ul>
      )}
      {rowSaid ? (
        <p role="alert" className="text-meta text-danger-ink">
          {rowSaid}
        </p>
      ) : null}

      {canManage ? <LinkHistory boardId={boardId} /> : null}
    </>
  )
}

/** The board's link history (its owner's and co-owners'): read only once opened, and never for anyone else. */
function LinkHistory({ boardId }: { boardId: string }) {
    const { t: i18nT } = useTranslation();
  
  const [open, setOpen] = React.useState(false)
  const history = useFetch<{ data?: InsightEvent[] }>(open ? `${HISTORY_PATH}?board_uuid=${encodeURIComponent(boardId)}` : "", undefined, undefined, OWN_ERRORS)
  // Once answered, an answer that isn't a list (null, say) has no changes.
  const listed = history.data?.data
  const events = history.data === undefined ? undefined : Array.isArray(listed) ? listed : []
  return (
    <div className="grid min-w-0 gap-1" data-guest-link-history="">
      <Button
        variant="ghost"
        size="sm"
        className={`h-7 gap-1 justify-self-start px-2 text-ui-sm font-medium text-ink-2 ${TOUCH}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {i18nT("linkHistory")}<ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </Button>
      {!open ? null : events ? (
        events.length ? (
          // Each row wraps: a long address breaks rather than widening the sheet.
          <ul className="flex min-w-0 flex-col break-words">
            {events.map((e, n) => (
              <ChangeRow key={`${e.at}-${n}`} event={e} />
            ))}
          </ul>
        ) : (
          <p className="px-2 text-meta text-ink-3">{i18nT("noChangesToItsLinks")}</p>
        )
      ) : history.isError ? (
        <p className="px-2 text-meta text-ink-3">
          {i18nT("couldnTLoadTheHistory")}{" "}
          <button type="button" className="extend-touch-target font-medium text-ink-2 underline" onClick={() => void history.mutate()}>
            {i18nT("tryAgain")}</button>
        </p>
      ) : (
        <Loader2 className="ml-2 size-3.5 animate-spin text-ink-3" aria-label={i18nT("loadingTheHistory")} />
      )}
    </div>
  )
}
