"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useEffect, useMemo, useRef, useState } from "react"
import { useSelector } from "react-redux"
import type { RootState } from "@/store/store"
import { Button } from "@/components/ui/button"
import { busyWith } from "@/lib/ui/busyWith"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils/helpers/cn"
import { Loader2, Sparkles, Undo2 } from "@/lib/icons"
import { ENDINGS, HEALTHS, type Ending, type Health, type UpdateDraft } from "@/lib/projectUpdates"
import type { UpdateInput } from "@/hooks/useProjectUpdates"
import { format } from "date-fns"
import { shortDate } from "@/lib/utils/date/dateWords"

const NO_CHANNEL = "none"
const MAX_BODY = 8000
const WEEKDAY_KEYS = ["weekdaySun", "weekdayMon", "weekdayTue", "weekdayWed", "weekdayThu", "weekdayFri", "weekdaySat"]

/** An update or check-in being edited: what it said. */
export interface Editing {
  id: string
  health: Health | Ending
  body: string
  shared_with_client?: boolean
}

/** The words that change with what the update is about. */
const COPY = {
  project: {
    stands: "Where the project stands",
    standsKey: "updateWhereProjectStands",
    drafted: (since: string | null) => (since ? `Drafted from the project's tasks since ${since}. Edit it before you post.` : "The update"),
    draftedKey: (since: string | null) => (since ? "updateDraftProjectSince" : "updateTheUpdate"),
    drafting: "Drafting from the project's tasks…",
    draftingKey: "updateDraftingProject",
    placeholder: "How is the project going? Start lines with - for a list.",
    placeholderKey: "updateProjectPlaceholder",
    stillThere: "The draft from the project's tasks is still here to edit.",
    stillThereKey: "updateDraftStillThereProject",
    edited: "The update",
    editedKey: "updateTheUpdate",
    form: "Write an update",
    formKey: "writeAnUpdate",
    editForm: "Edit the update",
    editFormKey: "updateEditTheUpdate",
    post: "Post update",
    postKey: "updatePostUpdate",
    posted: "Update posted",
    postedKey: "updateUpdatePosted",
    saved: "Update saved",
    savedKey: "updateUpdateSaved",
    told: "The project's members are told.",
    toldKey: "updateProjectMembersTold",
    readers: undefined,
    readersKey: undefined,
  },
  goal: {
    stands: "Where the goal stands",
    standsKey: "updateWhereGoalStands",
    drafted: (since: string | null) =>
      since
        ? `Drafted from what serves the goal, since the check-in on ${since}. Edit it before you post.`
        : "Drafted from what serves the goal. Edit it before you post.",
    draftedKey: (since: string | null) => (since ? "updateDraftGoalSince" : "updateDraftGoalNoSince"),
    drafting: "Drafting from its projects and sub-goals…",
    draftingKey: "updateDraftingGoal",
    placeholder: "How is the goal going? Start lines with - for a list.",
    placeholderKey: "updateGoalPlaceholder",
    stillThere: "The draft is still here to edit.",
    stillThereKey: "updateDraftStillThereGoal",
    edited: "The check-in",
    editedKey: "updateTheCheckIn",
    form: "Check in on the goal",
    formKey: "updateGoalForm",
    editForm: "Edit the check-in",
    editFormKey: "updateEditCheckIn",
    post: "Check in",
    postKey: "updateGoalPost",
    posted: "Checked in",
    postedKey: "updateGoalPosted",
    saved: "Check-in saved",
    savedKey: "updateCheckInSaved",
    told: undefined,
    toldKey: undefined,
    // A goal is the workspace's: its check-ins are read by everyone in it.
    readers: "Everyone in the workspace can read check-ins.",
    readersKey: "updateGoalReaders",
  },
} as const

type Choice = { value: Health | Ending; label: string; labelKey: string; dot: string; pill: string }

const isEnding = (h: string) => ENDINGS.some((e) => e.value === h)

/**
 * Writing an update on a project, or a check-in on a goal: where it stands,
 * and the note. A new one opens already drafted (from the project's tasks, or
 * from what serves the goal); on the AI edition the AI can add a short
 * summary on top. A project update can be shown on the client link; a goal's
 * check-in can move its number, or close it as achieved, missed or dropped.
 * Either can be posted in a channel too.
 */
/**
 * A draft with an empty line above it, where the cursor waits: typing there
 * ran into the draft's first line ("…on track.Since Wed 7 Oct: …", PTC-23).
 */
const roomAbove = (text: string) => (text ? `\n\n${text}` : "")

export function UpdateComposer({
  editing,
  hasAI,
  draft,
  aiDraft,
  post,
  edit,
  onDone,
  subject = "project",
  endings = false,
  clientShare = subject === "project",
  number,
  initialHealth,
}: {
  /** The health picked on the prompt card that opened it: it wins over the draft's suggestion. */
  initialHealth?: Health
  editing?: Editing
  hasAI: boolean
  draft: () => Promise<UpdateDraft>
  aiDraft: () => Promise<UpdateDraft>
  post: (input: UpdateInput) => Promise<{ channel?: string; channel_error?: string }>
  edit: (id: string, input: UpdateInput) => Promise<unknown>
  onDone: () => void
  subject?: keyof typeof COPY
  /** Offer closing a goal: achieved, missed, dropped. */
  endings?: boolean
  /** Offer "Show on the project's client link". */
  clientShare?: boolean
  /** A number goal: where the number is now, and its unit. */
  number?: { current: number; unit: string }
}) {
    const { t: i18nT } = useTranslation();
  
  const copy = COPY[subject]
  const copyText = (key: string | undefined, fallback: string | undefined, values: { value0?: string | number } = {}) =>
    key && fallback !== undefined ? i18nT(key, { defaultValue: fallback, ...values }) : fallback
  const { toast } = useToast()
  const [health, setHealth] = useState<Health | Ending>(editing?.health ?? initialHealth ?? "on_track")
  const [suggested, setSuggested] = useState<Health | null>(null)
  const [body, setBody] = useState(editing?.body ?? "")
  const [since, setSince] = useState<string | null>(null)
  const [shared, setShared] = useState(editing?.shared_with_client ?? false)
  const [channel, setChannel] = useState(NO_CHANNEL)
  // Where the number stood when the composer opened: a goal read again meanwhile
  // (someone else moved it) mustn't make an untouched field look like a change.
  const [startValue] = useState(number?.current)
  const [value, setValue] = useState(number ? String(number.current) : "")
  const [busy, setBusy] = useState<"draft" | "ai" | "post" | null>(editing ? null : "draft")
  const [undo, setUndo] = useState<string | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const channels = useSelector((s: RootState) => s.users.userSidebar.userChannels)
  const myChannels = useMemo(() => channels.filter((c) => c.ch_uuid && c.ch_is_member !== false).sort((a, b) => a.ch_name.localeCompare(b.ch_name)), [channels])

  // A project may be done; a goal is closed instead. An edited ending stays
  // that ending, and an open check-in stays open.
  const healths: Choice[] =
    editing && isEnding(editing.health) ? ENDINGS.filter((e) => e.value === editing.health) : HEALTHS.filter((h) => h.value !== "done" || subject === "project")
  const offerEndings = endings && !editing
  const closing = isEnding(health)
  const moved = number && !editing && value.trim() !== "" ? Number(value) : undefined
  // Closing keeps where the goal ended: a value typed before choosing an ending isn't sent.
  const valueChanged = !closing && moved !== undefined && Number.isFinite(moved) && moved !== startValue
  const canPost = !!body.trim() || closing || valueChanged
  const { busy: posting, disabled: waiting } = busyWith(busy, "post")

  // A new update starts from the draft; the person edits from there.
  useEffect(() => {
    if (editing) return
    let live = true
    draft()
      .then((d) => {
        if (!live) return
        setBody(roomAbove(d.text))
        if (!initialHealth) setHealth(d.health)
        setSuggested(d.health)
        setSince(d.since ?? null)
      })
      .catch(() => {})
      .finally(() => live && setBusy(null))
    return () => {
      live = false
    }
  }, [draft, editing, initialHealth])

  // Once drafted, the cursor waits at the top, on a line of its own above the
  // draft, where the summary goes.
  useEffect(() => {
    const el = area.current
    if (busy !== null || !el) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(0, 0)
    el.scrollTop = 0
  }, [busy])

  const withAI = async () => {
    setBusy("ai")
    try {
      const d = await aiDraft()
      if (d.ai) {
        setUndo(body)
        setBody(d.text)
      } else {
        toast({ title: i18nT("theAIIsnTAvailable"), description: copyText(copy.stillThereKey, copy.stillThere) })
      }
    } catch {
      /* the server's message is shown already */
    } finally {
      setBusy(null)
    }
  }

  const submit = async () => {
    if (!canPost || busy) return
    setBusy("post")
    const text = body.trim()
    const input: UpdateInput = clientShare ? { health, body: text, shared_with_client: shared } : { health, body: text }
    try {
      if (editing) {
        await edit(editing.id, input)
        toast({ title: copyText(copy.savedKey, copy.saved) })
      } else {
        const res = await post({ ...input, ...(valueChanged ? { value: moved } : {}), channel_uuid: channel === NO_CHANNEL ? undefined : channel })
        const title = closing ? i18nT("goalClosedToast") : copyText(copy.postedKey, copy.posted)
        if (res.channel_error) toast({ title, description: res.channel_error })
        else toast({ title, description: res.channel ? i18nT("alsoIn", { value0: (res.channel) }) : copyText(copy.toldKey, copy.told) })
      }
      onDone()
    } catch {
      setBusy(null)
    }
  }

  // "Wed 30 Sep": day before month, as everywhere.
  const sinceDate = since ? new Date(since) : null
  const sinceLabel = sinceDate
    ? i18nT("updateSinceDate", {
        defaultValue: format(sinceDate, "EEE d MMM"),
        value0: i18nT(WEEKDAY_KEYS[sinceDate.getDay()], { defaultValue: format(sinceDate, "EEE") }),
        value1: shortDate(sinceDate, new Date(), i18nT),
      })
    : null
  const pill = (h: Choice) => {
    const on = health === h.value
    return (
      <button
        key={h.value}
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => setHealth(h.value)}
        className={cn(
          // A 28 px health chip (work.md W27): the chosen one takes its hue's
          // tint and an ink ring, and its dot springs.
          "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70",
          on ? cn("ring-1 ring-inset ring-foreground", h.pill) : "bg-hover text-ink-2 ring-1 ring-inset ring-line hover:bg-press hover:text-foreground",
        )}
      >
        <span aria-hidden className={cn("size-2 rounded-full", h.dot, on && "[animation:work-glyph-in_220ms_var(--ease-spring)_both]")} />
        {i18nT(h.labelKey, { defaultValue: h.label })}
        {suggested === h.value && <span className="text-2xs font-normal opacity-70">{i18nT("suggestedLower")}</span>}
      </button>
    )
  }

  return (
    <form
      className="flex flex-col gap-4 rounded-xl bg-raised p-4 shadow-e2 [animation:work-rise-in_180ms_var(--ease-out)_both]"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      data-escape-own={!busy ? "" : undefined}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          void submit()
        } else if (e.key === "Escape" && !busy) {
          // Handled here: a panel open beside the project stays open.
          e.preventDefault()
          onDone()
        }
      }}
      aria-label={copyText(editing ? copy.editFormKey : copy.formKey, editing ? copy.editForm : copy.form)}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-medium text-muted-foreground">{copyText(copy.standsKey, copy.stands)}</legend>
        <div role="radiogroup" aria-label={copyText(copy.standsKey, copy.stands)} className="flex flex-wrap items-center gap-1.5">
          {healths.map(pill)}
          {offerEndings && (
            <>
              <span className="mx-1 text-xs text-muted-foreground">{i18nT("orCloseIt")}</span>
              {ENDINGS.map(pill)}
            </>
          )}
        </div>
      </fieldset>

      {number && !editing && !closing && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="update-value" className="text-xs font-medium text-muted-foreground">
            {i18nT("whereTheNumberIsNow")}</label>
          <div className="flex items-center gap-2">
            <Input
              id="update-value"
              type="number"
              step="any"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="h-9 w-40 tabular-nums"
            />
            {number.unit && <span className="text-sm text-muted-foreground">{number.unit}</span>}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="update-body" className="text-xs font-medium text-muted-foreground">
            {editing
              ? copyText(copy.editedKey, copy.edited)
              : copyText(copy.draftedKey(sinceLabel), copy.drafted(sinceLabel), sinceLabel ? { value0: sinceLabel } : {})}
          </label>
          {undo !== null && (
            <button
              type="button"
              onClick={() => {
                setBody(undo)
                setUndo(null)
              }}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Undo2 className="h-3 w-3" /> {i18nT("undoTheAISummary")}</button>
          )}
        </div>
        <div className="relative">
          <Textarea
            id="update-body"
            ref={area}
            value={body}
            maxLength={MAX_BODY}
            onChange={(e) => setBody(e.target.value)}
            disabled={busy === "draft" || busy === "ai"}
            rows={8}
            placeholder={copyText(copy.placeholderKey, copy.placeholder)}
            className="max-h-[60dvh] min-h-40 font-sans text-sm leading-relaxed"
          />
          {(busy === "draft" || busy === "ai") && (
            <div className="absolute inset-0 flex items-center justify-center rounded-md bg-background/60 text-sm text-muted-foreground backdrop-blur-[1px]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {busy === "ai" ? i18nT("writingASummary") : copyText(copy.draftingKey, copy.drafting)}
            </div>
          )}
        </div>
        {copy.readersKey && <p className="text-2xs text-muted-foreground">{copyText(copy.readersKey, copy.readers)}</p>}
      </div>

      {(clientShare || (!editing && myChannels.length > 0)) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {clientShare && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={shared} onCheckedChange={(v) => setShared(v === true)} />
              {i18nT("showOnTheProjectS")}</label>
          )}
          {!editing && myChannels.length > 0 && (
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger className="h-8 w-full text-xs sm:w-52" aria-label={i18nT("alsoPostInAChannel")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CHANNEL}>{i18nT("donTPostInA")}</SelectItem>
                {myChannels.map((c) => (
                  <SelectItem key={c.ch_uuid} value={c.ch_uuid}>
                    {i18nT("alsoPostIn")}{c.ch_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {hasAI && !editing && (
          <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={withAI} disabled={busy !== null}>
            <Sparkles className="h-3.5 w-3.5 text-agent-ink" />
            {i18nT("addAnAISummary")}</Button>
        )}
        <span className="ml-auto hidden text-2xs text-muted-foreground sm:inline">{i18nT("ctrlEnterToPost")}</span>
        <Button type="button" variant="ghost" size="sm" onClick={onDone} disabled={busy === "post"}>
          {i18nT("cancel")}</Button>
        <Button type="submit" size="sm" variant={closing ? "secondary" : "default"} disabled={!canPost || waiting} busy={posting}>
          {editing ? i18nT("save") : closing ? i18nT("closeTheGoal") : copyText(copy.postKey, copy.post)}
        </Button>
      </div>
    </form>
  )
}
