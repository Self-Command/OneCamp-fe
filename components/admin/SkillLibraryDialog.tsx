"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { BookOpen, History, RotateCcw, Trash2, Users } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { saidHere } from "@/lib/http/saidHere"
import { shortDate, shortDateTime } from "@/lib/utils/date/shortDate"
import {
    type AgentSkill,
    type SkillRevision,
    deleteAgentSkill,
    listAgentSkillRevisions,
    listAgentSkills,
    revertAgentSkill,
    updateAgentSkill,
} from "@/services/agentService"
import { ErrorState } from "@/components/ui/error-state"
import { SkeletonRows } from "@/components/ui/skeletonRows"

/**
 * Editing the shared skill library.
 *
 * A skill is one instruction module attached to many agents, so an edit reaches
 * all of them on their next run. Until now it could be created and attached but
 * never EDITED and never REMOVED: the update and delete endpoints had no caller,
 * and neither did the history and revert built to make editing safe.
 *
 * The three things that make a shared edit safe are all on this screen, in the
 * order somebody needs them:
 *
 *   - who it affects, before the edit rather than after
 *   - why, recorded with the version
 *   - what it said before, and a way back
 */

interface Props {
    open: boolean
    onClose: () => void
    /** Called after a save or revert so the caller can refresh its own copy. */
    onChanged?: () => void
    /** The skills the agent being edited uses; with onToggle, each card has an Add switch. */
    selectedIds?: ReadonlySet<string>
    onToggle?: (id: string, on: boolean) => void
}

export function SkillLibraryDialog({ open, onClose, onChanged, selectedIds, onToggle }: Props) {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const [skills, setSkills] = React.useState<AgentSkill[]>([])
    const [selected, setSelected] = React.useState<AgentSkill | null>(null)
    const [name, setName] = React.useState("")
    const [instructions, setInstructions] = React.useState("")
    const [note, setNote] = React.useState("")
    const [revisions, setRevisions] = React.useState<SkillRevision[]>([])
    const [showHistory, setShowHistory] = React.useState(false)
    const [saving, setSaving] = React.useState(false)
    // Deleting a shared skill reaches every agent using it, so the button asks
    // once and says the number out loud before it does anything.
    const [confirmDelete, setConfirmDelete] = React.useState(false)
    // Failed reads, said as such: each used to leave its list empty, which said
    // "No skills yet." or "No history yet." about things that exist.
    const [loadFailed, setLoadFailed] = React.useState(false)
    const [historyFailed, setHistoryFailed] = React.useState(false)
    // Until the first answer the list is unread, drawn as rows loading: it said "No skills yet." on every open.
    const [read, setRead] = React.useState(false)

    const load = React.useCallback(() => {
        void listAgentSkills()
            .then((next) => {
                setSkills(next)
                setRead(true)
                setLoadFailed(false)
            })
            .catch(() => setLoadFailed(true))
    }, [])

    React.useEffect(() => {
        if (open) load()
    }, [open, load])

    const select = (s: AgentSkill) => {
        setSelected(s)
        setName(s.name)
        setInstructions(s.instructions)
        // The reason belongs to one edit, so it never carries over to the next.
        setNote("")
        setShowHistory(false)
        setRevisions([])
        setConfirmDelete(false)
    }

    const dirty = !!selected && (name.trim() !== selected.name || instructions.trim() !== selected.instructions)

    const save = async () => {
        if (!selected || !dirty) return
        setSaving(true)
        try {
            await updateAgentSkill(selected.id, {
                name: name.trim(),
                instructions: instructions.trim(),
                note: note.trim(),
            })
            toast({
                title: i18nT("skillSaved"),
                description: i18nT("itFromTheirNextRun", { value0: (selected.agent_count), value1: (selected.agent_count === 1 ? i18nT("agentUses") : i18nT("agentsUse")) }),
            })
            setNote("")
            load()
            onChanged?.()
        } catch (e) {
            toast({ title: i18nT("couldnTSaveTheSkill"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    const remove = async () => {
        if (!selected) return
        setSaving(true)
        try {
            await deleteAgentSkill(selected.id)
            toast({
                title: i18nT("skillDeleted"),
                description: selected.agent_count > 0
                    ? i18nT("usingItFromTheirNext", { value0: (selected.agent_count), value1: ((selected.agent_count === 1 ? i18nT("usingItFromTheirNextAgentStops") : i18nT("usingItFromTheirNextAgentsStop"))) })
                    : i18nT("noAgentWasUsingIt"),
            })
            setSelected(null)
            setConfirmDelete(false)
            load()
            onChanged?.()
        } catch (e) {
            toast({ title: i18nT("couldnTDeleteTheSkill"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    const openHistory = async () => {
        if (!selected) return
        setShowHistory(true)
        try {
            setRevisions(await listAgentSkillRevisions(selected.id))
            setHistoryFailed(false)
        } catch {
            setHistoryFailed(true)
        }
    }

    const revert = async (rev: SkillRevision) => {
        if (!selected) return
        setSaving(true)
        try {
            const updated = await revertAgentSkill(selected.id, rev.id)
            setName(updated.name)
            setInstructions(updated.instructions)
            toast({ title: i18nT("earlierVersionRestored"), description: i18nT("itIsLiveNowAnd") })
            void openHistory()
            load()
            onChanged?.()
        } catch (e) {
            toast({ title: i18nT("couldnTRestoreThatVersion"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{i18nT("skillLibrary")}</DialogTitle>
                    <DialogDescription>
                        {i18nT("instructionsSharedAcrossAgentsEditing")}</DialogDescription>
                </DialogHeader>

                {/* The library as cards, like apps (design v3, admin §S5): each
                    skill's name, what it says, who shared it and how many agents
                    use it, an Add switch when an agent is being edited, and Edit.
                    It was a 200px list beside an empty editor. */}
                {!selected ? (
                    <ul data-skill-grid="" className="grid max-h-[460px] gap-3 overflow-y-auto p-0.5 sm:grid-cols-2">
                        {skills.map((s) => {
                            const added = selectedIds?.has(s.id) ?? false
                            return (
                                <li key={s.id} data-skill-card="" className="skill-card">
                                    <span aria-hidden="true" className="ai-sunken-note grid size-8 shrink-0 place-items-center rounded-[9px] text-ink-3">
                                        <BookOpen className="h-4 w-4" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-foreground">{s.name}</p>
                                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{s.instructions}</p>
                                        <p className="mt-1.5 text-2xs tabular-nums text-ink-3">
                                            {s.created_by_name ? i18nT("sharedBy", { value0: (s.created_by_name) }) : ""}
                                            {s.agent_count} agent{s.agent_count === 1 ? "" : "s"}
                                        </p>
                                        <div className="mt-2 flex items-center gap-2">
                                            {onToggle ? (
                                                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                                                    <Switch checked={added} onCheckedChange={(v) => onToggle(s.id, v)} aria-label={i18nT("add2", { value0: (s.name) })} />
                                                    <span aria-hidden="true">{added ? i18nT("added2") : i18nT("add")}</span>
                                                </label>
                                            ) : null}
                                            <Button size="sm" variant="ghost" className="ml-auto h-8" onClick={() => select(s)} aria-label={i18nT("edit2", { value0: (s.name) })}>
                                                {i18nT("edit")}</Button>
                                        </div>
                                    </div>
                                </li>
                            )
                        })}
                        {loadFailed && skills.length === 0 ? (
                            <li>
                                <ErrorState compact subject="the skills" onRetry={load} />
                            </li>
                        ) : !read ? (
                            <li role="status" aria-label={i18nT("loadingTheSkills")}>
                                <SkeletonRows rows={2} />
                            </li>
                        ) : skills.length === 0 ? (
                            <li className="px-2 py-1.5 text-xs text-muted-foreground">{i18nT("noSkillsYet")}</li>
                        ) : null}
                    </ul>
                ) : (
                        <div className="space-y-3">
                            <Button size="sm" variant="ghost" className="-ml-2 h-8" onClick={() => setSelected(null)}>
                                {i18nT("allSkills")}</Button>
                            {/* The blast radius, stated before the fields rather than after them. */}
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                                {i18nT("usedBy")}{" "}{selected.agent_count} agent{selected.agent_count === 1 ? "" : "s"}{i18nT("savingChanges")}{selected.agent_count === 1 ? " it" : i18nT("allOfThem")} {i18nT("onTheNextRun")}</p>

                            <div className="space-y-1.5">
                                <Label htmlFor="skill-name" className="text-xs">{i18nT("name")}</Label>
                                <Input id="skill-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="skill-instructions" className="text-xs">{i18nT("instructions")}</Label>
                                <Textarea
                                    id="skill-instructions"
                                    value={instructions}
                                    onChange={(e) => setInstructions(e.target.value)}
                                    rows={7}
                                    className="text-xs"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="skill-note" className="text-xs">{i18nT("whyOptional")}</Label>
                                <Input
                                    id="skill-note"
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    maxLength={500}
                                    autoComplete="off"
                                    placeholder={i18nT("keptWithThisVersionStopped")}
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <Button size="sm" onClick={save} disabled={!dirty} busy={saving}>
                                    {i18nT("save")}</Button>
                                <Button size="sm" variant="ghost" onClick={openHistory} disabled={saving}>
                                    <History className="mr-1.5 h-3.5 w-3.5" />
                                    {i18nT("history")}</Button>
                                {/* Asks once, and the question carries the count rather than the
                                    generic "are you sure" that teaches people to click through. */}
                                {confirmDelete ? (
                                    <div className="ml-auto flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground">
                                            {selected.agent_count > 0
                                                ? i18nT("removeItFromAgent", { value0: (selected.agent_count), value1: ((selected.agent_count === 1 ? "" : i18nT("removeItFromAgentS"))) })
                                                : i18nT("deleteThisSkill")}
                                        </span>
                                        <Button size="sm" variant="destructive" onClick={remove} disabled={saving}>
                                            {i18nT("delete")}</Button>
                                        <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={saving}>
                                            {i18nT("cancel")}</Button>
                                    </div>
                                ) : (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="ml-auto text-danger-ink hover:text-danger-ink"
                                        onClick={() => setConfirmDelete(true)}
                                        disabled={saving}
                                    >
                                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                        {i18nT("delete")}</Button>
                                )}
                            </div>

                            {showHistory && (
                                <ul className="max-h-52 space-y-2 overflow-y-auto border-t border-border/50 pt-2">
                                    {historyFailed && revisions.length === 0 && (
                                        <li>
                                            <ErrorState compact subject="the history" onRetry={() => void openHistory()} />
                                        </li>
                                    )}
                                    {revisions.map((r, i) => (
                                        <li key={r.id} className="flex items-start gap-2">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs text-muted-foreground">
                                                    {shortDateTime(new Date(r.created_at))}
                                                    {r.edited_by_name ? ` · ${r.edited_by_name}` : ""}
                                                    {r.note ? ` · ${r.note}` : ""}
                                                </p>
                                                <p className="truncate text-2xs text-foreground/80">{r.instructions}</p>
                                            </div>
                                            {/* The newest revision IS the current text, so there is nothing to
                                                go back to. Offering it would be a button that does nothing. */}
                                            {i > 0 && (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => revert(r)}
                                                    disabled={saving}
                                                    title={i18nT("restoreThisVersion")}
                                                    aria-label={i18nT("restoreTheVersionFrom", { value0: (shortDate(new Date(r.created_at))) })}
                                                >
                                                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                    {!historyFailed && revisions.length === 0 && (
                                        <li className="text-xs text-muted-foreground">{i18nT("noHistoryYet")}</li>
                                    )}
                                </ul>
                            )}
                        </div>
                    )}
            </DialogContent>
        </Dialog>
    )
}
