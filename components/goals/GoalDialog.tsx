"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { displayNameOf } from "@/lib/personName"
import { useMemo, useState } from "react"
import { UserComboboxItem } from "@/components/combobox/userComboboxItem"
import { GoalOwner } from "@/components/goals/GoalOwner"
import { Button } from "@/components/ui/button"
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxField, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger } from "@/components/ui/combobox"
import { ErrorState } from "@/components/ui/error-state"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useFetch, useFetchOnlyOnce } from "@/hooks/useFetch"
import { useGoal, useGoals } from "@/hooks/useGoals"
import { useProjectsOverview } from "@/hooks/useProjectsOverview"
import { X } from "@/lib/icons"
import { MEASURES, parentChoices, quarterEnd, type GoalDetail, type GoalInput, type GoalSummary, type Measure } from "@/lib/goals"
import { cn } from "@/lib/utils/helpers/cn"
import { dayDate, localDay } from "@/lib/utils/timeZone"
import { DateProperty } from "@/components/task/taskDateField"
import { GetEndpointUrl } from "@/services/endPoints"
import type { UserListInterfaceResp, UserProfileInterface } from "@/types/user"

const NO_PARENT = "none"

/** A form's number: a finite number, or undefined for empty or nonsense. */
const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? undefined : Number(s))

/**
 * Making or changing a goal: what it is, who owns it, when it's due, how its
 * progress is measured, and where it sits under another goal. A new goal can
 * start with the projects that serve it; afterwards they are added on its page.
 */
export function GoalDialog({
  goals,
  editing,
  parentId,
  onClose,
  onSaved,
}: {
  /** Every goal, for choosing a parent. */
  goals: GoalSummary[]
  editing?: GoalDetail
  /** A new sub-goal's parent. */
  parentId?: string
  onClose: () => void
  onSaved: (goal: GoalSummary) => void
}) {
    const { t: i18nT } = useTranslation();
  
  const { create } = useGoals()
  const { edit } = useGoal(editing?.id)
  const self = useFetchOnlyOnce<UserProfileInterface>(GetEndpointUrl.SelfProfile)
  const me = self.data?.data
  const users = useFetch<UserListInterfaceResp>(GetEndpointUrl.GetAllUser)
  const { projects, isError: projectsError, mutate: readProjects } = useProjectsOverview()

  const [title, setTitle] = useState(editing?.title ?? "")
  const [description, setDescription] = useState(editing?.description ?? "")
  const [owner, setOwner] = useState(editing?.owner.user_uuid ?? "")
  const [due, setDue] = useState(editing?.due_date ?? quarterEnd())
  const [start, setStart] = useState(editing?.start_date ?? "")
  const [measure, setMeasure] = useState<Measure>(editing?.measure ?? "projects")
  const [startValue, setStartValue] = useState(editing?.start_value?.toString() ?? "")
  const [target, setTarget] = useState(editing?.target_value?.toString() ?? "")
  const [initialCurrent] = useState(editing?.current_value?.toString() ?? "")
  const [current, setCurrent] = useState(initialCurrent)
  const [unit, setUnit] = useState(editing?.unit ?? "")
  const [parent, setParent] = useState(editing?.parent_id ?? parentId ?? NO_PARENT)
  const [linked, setLinked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  const people = useMemo(() => (users.data?.users ?? []).filter((u) => !u.is_bot && u.user_uuid), [users.data])
  const ownerId = owner || me?.user_uuid || ""
  const ownerUser = people.find((u) => u.user_uuid === ownerId) ?? (me && me.user_uuid === ownerId ? me : undefined)
  const parents = useMemo(() => parentChoices(goals, editing?.id, editing?.parent_id), [goals, editing?.id, editing?.parent_id])
  const projectName = (id: string) => projects?.find((p) => p.project_uuid === id)?.project_name ?? i18nT("goalProjectFallback")

  const check = (): string => {
    if (!title.trim()) return i18nT("goalTitleRequired")
    if (!due) return i18nT("goalDueRequired")
    if (start && start > due) return i18nT("goalStartAfterDue")
    if (measure === "number") {
      const s = num(startValue)
      const t = num(target)
      if (s === undefined || t === undefined) return i18nT("goalNumberRequired")
      if (s === t) return i18nT("goalTargetDifferent")
    }
    return ""
  }

  const save = async () => {
    const why = check()
    setProblem(why)
    if (why || busy) return
    const input: GoalInput = {
      title,
      description,
      owner_uuid: ownerId,
      parent_id: parent === NO_PARENT ? "" : parent,
      start_date: start,
      due_date: due,
      measure,
      unit: measure === "number" ? unit : "",
      ...(measure === "number"
        ? {
            start_value: num(startValue),
            target_value: num(target),
            // Check-ins move the number. An edit sends it only when changed here, so
            // it never puts back what it was when this dialog opened.
            ...(editing?.measure === "number" && current === initialCurrent ? {} : { current_value: num(current) ?? num(startValue) }),
          }
        : {}),
      ...(editing ? {} : { project_uuids: linked }),
    }
    setBusy(true)
    try {
      onSaved(editing ? await edit(input) : await create(input))
    } catch {
      // The server's message is shown already.
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? i18nT("editTheGoal") : parentId ? i18nT("newSubGoal") : i18nT("newGoal")}</DialogTitle>
          <DialogDescription>{i18nT("anOutcomeYouReAfter")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="goal-title">{i18nT("goal")}</Label>
            <Input id="goal-title" value={title} maxLength={200} autoFocus placeholder={i18nT("reach500PayingTeams")} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label>{i18nT("owner")}</Label>
              <Combobox>
                {/* As tall as Due and Under beside it. */}
                <ComboboxField aria-label={i18nT("owner")} placeholder={i18nT("choose")} className="h-9">
                  {ownerUser ? <GoalOwner owner={ownerUser} /> : undefined}
                </ComboboxField>
                <ComboboxContent label={i18nT("owner")} portalled={false} selected={ownerId || undefined}>
                  <ComboboxInput placeholder={i18nT("findSomeone")} />
                  <ComboboxList>
                    <ComboboxEmpty>{i18nT("nobodyByThatName")}</ComboboxEmpty>
                    {people.map((u) => (
                      <UserComboboxItem
                        key={u.user_uuid}
                        userUuid={u.user_uuid}
                        userName={displayNameOf(u)}
                        userFullName={u.user_full_name}
                        userHandle={u.user_handle}
                        userEmail={u.user_email_id}
                        userProfileObjectKey={u.user_profile_object_key}
                        isSelected={ownerId === u.user_uuid}
                        onSelect={setOwner}
                      />
                    ))}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </div>
            {/* The app's own date picker, as on a task (PTC-37): a browser date
                input wrote mm/dd/yyyy in a US browser, unlike every other date. */}
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">{i18nT("due")}</span>
              <DateProperty compact isAdmin label={i18nT("due")} value={dayDate(due)} onSelect={(d) => d && setDue(localDay(d))} className="h-9 w-full justify-between" />
            </div>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">
                {i18nT("starts")}{" "}<span className="font-normal text-muted-foreground">{i18nT("optional2")}</span>
              </span>
              <DateProperty compact isAdmin label={i18nT("starts")} value={dayDate(start)} onSelect={(d) => setStart(d ? localDay(d) : "")} onClear={() => setStart("")} className="h-9 w-full justify-between" />
            </div>
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">{i18nT("progressComesFrom")}</legend>
            <div role="radiogroup" aria-label={i18nT("progressComesFrom")} className="grid gap-2 sm:grid-cols-3">
              {MEASURES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={measure === m.value}
                  onClick={() => setMeasure(m.value)}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70",
                    measure === m.value ? "border-primary bg-primary/5" : "border-border/70 hover:bg-accent",
                  )}
                >
                  <span className="text-sm font-medium">{i18nT(m.labelKey, { defaultValue: m.label })}</span>
                  <span className="text-xs text-muted-foreground">{i18nT(m.hintKey, { defaultValue: m.hint })}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {measure === "number" && (
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="grid gap-1.5">
                <Label htmlFor="goal-from">{i18nT("startsAt")}</Label>
                <Input
                  id="goal-from"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={startValue}
                  placeholder="320"
                  onChange={(e) => setStartValue(e.target.value)}
                  className="h-9"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="goal-target">{i18nT("target")}</Label>
                <Input
                  id="goal-target"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={target}
                  placeholder="500"
                  onChange={(e) => setTarget(e.target.value)}
                  className="h-9"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="goal-now">{i18nT("now3")}</Label>
                <Input
                  id="goal-now"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={current}
                  placeholder={startValue || "320"}
                  onChange={(e) => setCurrent(e.target.value)}
                  className="h-9"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="goal-unit">{i18nT("unit")}</Label>
                <Input id="goal-unit" value={unit} maxLength={24} placeholder={i18nT("teamsHours")} onChange={(e) => setUnit(e.target.value)} className="h-9" />
              </div>
            </div>
          )}

          {!editing && (
            <div className="grid gap-1.5">
              <Label>{i18nT("projectsServingIt")}{measure !== "projects" && <span className="font-normal text-muted-foreground"> {i18nT("optional2")}</span>}</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {linked.map((id) => (
                  <span key={id} className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pl-2.5 pr-1 text-xs">
                    {projectName(id)}
                    <button
                      type="button"
                      aria-label={i18nT("remove2", { value0: (projectName(id)) })}
                      onClick={() => setLinked(linked.filter((p) => p !== id))}
                      className="rounded-full p-0.5 hover:bg-background"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <Combobox multiple>
                  <ComboboxTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                      {i18nT("addAProject")}</Button>
                  </ComboboxTrigger>
                  <ComboboxContent label={i18nT("projects")} portalled={false}>
                    <ComboboxInput placeholder={i18nT("findOneOfYourProjects")} />
                    <ComboboxList>
                      <ComboboxEmpty>
                        {/* Unread and failed, said with Try again: "No project by that name." said there were none (UX review A27). */}
                        {projects === undefined && projectsError ? (
                          <ErrorState compact subject="your projects" subjectKey="errorLoadYourProjects" onRetry={() => void readProjects()} className="px-2" />
                        ) : projects ? (
                          i18nT("noProjectByThatName")
                        ) : (
                          i18nT("loading")
                        )}
                      </ComboboxEmpty>
                      {(projects ?? []).map((p) => (
                        <ComboboxItem
                          key={p.project_uuid}
                          value={p.project_uuid}
                          keywords={[p.project_name]}
                          checked={linked.includes(p.project_uuid)}
                          onSelect={(id) => setLinked(linked.includes(id) ? linked.filter((x) => x !== id) : [...linked, id])}
                        >
                          <span className="truncate">{p.project_name}</span>
                        </ComboboxItem>
                      ))}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </div>
              {measure === "projects" && linked.length === 0 && (
                <p className="text-xs text-muted-foreground">{i18nT("addThemNowOrFrom")}</p>
              )}
            </div>
          )}

          <div className="grid gap-1.5">
            <Label>{i18nT("under2")}</Label>
            <Select value={parent} onValueChange={setParent}>
              <SelectTrigger className="h-9" aria-label={i18nT("under2")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PARENT}>{i18nT("noOtherGoalATop")}</SelectItem>
                {parents.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="goal-description">
              {i18nT("whyItMatters")}{" "}<span className="font-normal text-muted-foreground">{i18nT("optional2")}</span>
            </Label>
            <Textarea
              id="goal-description"
              value={description}
              maxLength={4000}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={i18nT("whatItChangesForThe")}
            />
          </div>

          {problem && (
            <p role="alert" className="text-sm text-danger-ink">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              {i18nT("cancel")}</Button>
            <Button type="submit" busy={busy}>
              {editing ? i18nT("save") : i18nT("createGoal")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
