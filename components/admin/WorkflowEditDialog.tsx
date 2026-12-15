"use client";
import { useTranslation } from "@/lib/utils/i18n";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KeywordsInput } from "@/components/common/keywordsInput";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useFetch } from "@/hooks/useFetch";
import { useEveryChannel } from "@/components/admin/useEveryChannel"
import { AdminGet } from "@/services/endpoints/admin";
import { useToast } from "@/hooks/use-toast";
import {
    Plus,
    Trash2,
    MessageSquare,
    ListTodo,
    Loader2,
    EyeOff,
    Shield,
    Flag,
    UserPlus,
    PhoneOff,
    MessageCircle,
    Sparkles,
    ArrowDown,
} from "@/lib/icons";
import { ProjectInfoInterface } from "@/types/project";
import { isZeroEpoch } from "@/lib/utils/validation/isZeroEpoch";
import { TaskMoveFilterFields, ANY_MOVE, type TaskMoveFilter } from "@/components/task/TaskMoveFilterFields";
import {
    Workflow,
    WorkflowAction,
    WorkflowActionType,
    WorkflowTriggerType,
    WorkflowFormValues,
    parseWorkflow,
    parseTaskStatusConfig,
    createWorkflow,
    updateWorkflow,
    draftWorkflow,
} from "@/services/workflowService";

interface Props {
    open: boolean;
    workflow: Workflow | null; // null = create
    onClose: () => void;
    onSaved: () => void;
}

const NO_CHANNEL = "__any__";
const MAX_ACTIONS = 5;

// Action palette metadata — label + icon + which triggers it's available on.
const ACTION_META: Record<
    WorkflowActionType,
    { label: string; icon: React.ComponentType<{ className?: string }>; messageOnly?: boolean }
> = {
    reply: { label: "Reply in the channel", icon: MessageSquare },
    reply_ephemeral: { label: "Send a private message", icon: EyeOff },
    create_task: { label: "Create a task", icon: ListTodo },
    warn_user: { label: "Warn the person (private)", icon: Shield, messageOnly: true },
    delete_message: { label: "Delete the message", icon: Trash2, messageOnly: true },
    flag_to_channel: { label: "Flag to a review channel", icon: Flag, messageOnly: true },
};

function emptyAction(type: WorkflowActionType): WorkflowAction {
    switch (type) {
        case "create_task":
            return { type, project_id: "", priority: "medium" };
        case "flag_to_channel":
            return { type, target_channel_id: "" };
        case "delete_message":
            return { type };
        default:
            return { type, text: "" };
    }
}

/**
 * Every trigger this build knows how to edit.
 *
 * Narrowing against this rather than a chain of ternaries matters when the
 * server learns a new trigger before the client does: the old code reopened
 * anything unfamiliar as "a message is posted" and saved it back that way,
 * silently rewriting a workflow the user never touched.
 */
const KNOWN_TRIGGERS: WorkflowTriggerType[] = ["message_posted", "user_joined_channel", "meeting_ended", "task_status_changed"];

/** A type guard, because Array.includes does not narrow and both call sites need it to. */
function isKnownTrigger(t: string): t is WorkflowTriggerType {
    return (KNOWN_TRIGGERS as string[]).includes(t);
}

/**
 * One line under the trigger picker saying what the chosen event actually hands
 * the workflow.
 *
 * Keyed by trigger rather than written inline so a new trigger cannot ship
 * without one: Record<WorkflowTriggerType, string> refuses to compile until the
 * entry exists, the same way KNOWN_TRIGGERS above refuses to forget it.
 *
 * meeting_ended earns the longest note. It fires for every call that ends,
 * recorded or not, and it carries no transcript, so someone expecting it to
 * hand them what was said should hear that before building the workflow rather
 * than after watching it post nothing useful.
 */
const TRIGGER_HELP: Record<WorkflowTriggerType, string> = {
    message_posted: "Runs when a message is posted. Add keywords below to narrow which ones.",
    user_joined_channel: "Runs once for each person who joins the channel.",
    meeting_ended:
        "Runs when a call in the channel ends, whether or not it was recorded. The workflow knows the call happened, not what was said in it.",
    task_status_changed:
        "Runs when a task moves into the status you pick, or on every move. A reply can say {by} moved {task} to {status} (from {from}) in {project}, with {link} to the task.",
};

export function WorkflowEditDialog({ open, workflow, onClose, onSaved }: Props) {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast();
    const isEdit = !!workflow;
    // What stops a save, said where it is: the name under the name (with the
    // cursor there), anything about the actions in the Then section. It was a
    // "Can't save yet" toast in the corner, tied to no field.
    const [nameError, setNameError] = useState<string | null>(null);
    const [actionsError, setActionsError] = useState<string | null>(null);
    const nameRef = React.useRef<HTMLInputElement>(null);
    const actionsRef = React.useRef<HTMLDivElement>(null);

    const [name, setName] = useState("");
    const [isActive, setIsActive] = useState(true);
    const [triggerType, setTriggerType] = useState<WorkflowTriggerType>("message_posted");
    const [botName, setBotName] = useState("");
    const [channelId, setChannelId] = useState<string>(NO_CHANNEL);
    const [keywords, setKeywords] = useState<string[]>([]);
    const [matchType, setMatchType] = useState<"any" | "all">("any");
    const [actions, setActions] = useState<WorkflowAction[]>([]);
    const [saving, setSaving] = useState(false);
    // task_status_changed: which moves count.
    const [taskMove, setTaskMove] = useState<TaskMoveFilter>(ANY_MOVE);
    // How many actions the form opened with; any after them were added here.
    const [loadedActions, setLoadedActions] = useState(0);

    // Natural-language draft (create mode only).
    const [draftPrompt, setDraftPrompt] = useState("");
    const [drafting, setDrafting] = useState(false);
    const [draftNote, setDraftNote] = useState<string | null>(null);

    // Every channel, not the list's first page of 20 (useEveryChannel).
    const { channels } = useEveryChannel();

    const { data: projectData } = useFetch<{ data: ProjectInfoInterface[] }>(AdminGet.projectListByAdminUID);
    const projects: ProjectInfoInterface[] = (projectData?.data || []).filter(
        (p) => isZeroEpoch(p.project_deleted_at || ""),
    );

    const isMessageTrigger = triggerType === "message_posted";
    const isTaskTrigger = triggerType === "task_status_changed";

    // Hydrate form on open / when target workflow changes.
    useEffect(() => {
        if (!open) return;
        if (workflow) {
            const { keywords: kw, actions: acts } = parseWorkflow(workflow);
            setName(workflow.name);
            setIsActive(workflow.is_active);
            // Narrowed against the known set rather than a chain of ternaries, so a
            // trigger added on the server does not silently reopen as "a message is
            // posted" and get saved back as the wrong kind.
            setTriggerType(isKnownTrigger(workflow.trigger_type) ? workflow.trigger_type : "message_posted");
            setBotName(workflow.bot_name || "");
            setChannelId(workflow.channel_id || NO_CHANNEL);
            setKeywords(kw);
            setMatchType(workflow.match_type === "all" ? "all" : "any");
            setActions(acts.length ? acts : []);
            setLoadedActions(acts.length);
            const tc = parseTaskStatusConfig(workflow);
            setTaskMove({ projectId: tc.project_id || "", toStatus: tc.to_status || "" });
        } else {
            setName("");
            setIsActive(true);
            setTriggerType("message_posted");
            setBotName("");
            setChannelId(NO_CHANNEL);
            setKeywords([]);
            setMatchType("any");
            setActions([{ type: "reply", text: "" }]);
            setLoadedActions(1);
            setTaskMove(ANY_MOVE);
        }
        setDraftPrompt("");
        setDraftNote(null);
    }, [open, workflow]);

    // When switching to a non-message trigger, drop message-only actions +
    // keywords so the form can't hold an invalid combination.
    useEffect(() => {
        if (!isMessageTrigger) {
            setActions((prev) => prev.filter((a) => !ACTION_META[a.type].messageOnly));
            setKeywords([]);
        }
    }, [isMessageTrigger]);


    const addAction = (type: WorkflowActionType) => {
        if (actions.length >= MAX_ACTIONS) return;
        setActions((p) => [...p, emptyAction(type)]);
    };

    const updateAction = (idx: number, patch: Partial<WorkflowAction>) => {
        setActions((p) => p.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
    };

    const removeAction = (idx: number) => setActions((p) => p.filter((_, i) => i !== idx));

    // handleDraft asks the AI to scaffold the form from a plain-English prompt.
    const handleDraft = async () => {
        const p = draftPrompt.trim();
        if (!p) return;
        setDrafting(true);
        setDraftNote(null);
        try {
            const d = await draftWorkflow(p);
            const trig: WorkflowTriggerType =
                isKnownTrigger(d.trigger_type) ? d.trigger_type : "message_posted";
            const msgTrigger = trig === "message_posted";
            if (!name.trim() && d.name) setName(d.name);
            setTriggerType(trig);
            setKeywords(msgTrigger ? (d.keywords || []).filter(Boolean) : []);
            setMatchType(d.match_type === "all" ? "all" : "any");
            // A status as the draft named it; the server resolves it once a project is picked.
            if (trig === "task_status_changed") setTaskMove((m) => ({ ...m, toStatus: d.trigger_config?.to_status?.trim() || "" }));
            const acts = (d.actions || []).filter((a) => msgTrigger || !ACTION_META[a.type]?.messageOnly);
            if (acts.length) {
                setActions(acts);
                setLoadedActions(acts.length);
            }
            setDraftNote(d.notes || "Draft ready. Review the fields and pick any channels or projects before saving.");
            toast({ title: i18nT("draftReady"), description: i18nT("reviewAndAdjustBeforeSaving") });
        } catch {
            // interceptor surfaces the error
        } finally {
            setDrafting(false);
        }
    };

    // Available action types for the current trigger.
    const availableActions = (Object.keys(ACTION_META) as WorkflowActionType[]).filter(
        (t) => isMessageTrigger || !ACTION_META[t].messageOnly,
    );

    const validate = (): string | null => {
        if (!name.trim()) return "Give your workflow a name.";
        if (actions.length === 0) return "Add at least one action.";
        for (const a of actions) {
            if ((a.type === "reply" || a.type === "reply_ephemeral" || a.type === "warn_user") && !a.text?.trim())
                return "Write the message for each reply.";
            if (a.type === "create_task" && !a.project_id) return "Choose a project for each new task.";
            if (a.type === "create_task" && !isMessageTrigger && !a.task_name?.trim())
                return "Give each new task a name: this trigger has no message to name it from.";
            if (a.type === "flag_to_channel" && !a.target_channel_id)
                return "Choose the review channel for each flag.";
            if (a.type === "reply" && isTaskTrigger && channelId === NO_CHANNEL)
                return "Choose the channel the reply posts in.";
        }
        return null;
    };

    const handleSave = async () => {
        const err = validate();
        if (err) {
            if (!name.trim()) {
                setNameError(err);
                setActionsError(null);
                nameRef.current?.focus();
            } else {
                setNameError(null);
                setActionsError(err);
                actionsRef.current?.scrollIntoView({ block: "nearest" });
            }
            return;
        }
        setNameError(null);
        setActionsError(null);
        const values: WorkflowFormValues = {
            name: name.trim(),
            is_active: isActive,
            trigger_type: triggerType,
            bot_name: botName.trim(),
            channel_id: channelId === NO_CHANNEL ? "" : channelId,
            keywords: isMessageTrigger ? keywords : [],
            match_type: matchType,
            actions,
            trigger_config: isTaskTrigger
                ? {
                      project_id: taskMove.projectId || undefined,
                      to_status: taskMove.toStatus || undefined,
                  }
                : undefined,
        };
        setSaving(true);
        try {
            if (isEdit && workflow) {
                await updateWorkflow(workflow.id, values);
                toast({ title: i18nT("saved", { value0: (name.trim()) }) });
            } else {
                await createWorkflow(values);
                toast({ title: i18nT("created2", { value0: (name.trim()) }) });
            }
            onSaved();
        } catch {
            // axios interceptor surfaces the server error message
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEdit ? i18nT("editWorkflow") : i18nT("newWorkflow")}</DialogTitle>
                    <DialogDescription>
                        {i18nT("runActionsAutomaticallyWhenSomething")}</DialogDescription>
                </DialogHeader>

                <div className="space-y-5 py-2">
                    {/* AI draft (create mode only) */}
                    {!isEdit && (
                        // A note on the sunken surface (design v3: a category is
                        // never a hue). It was the AI group's tint, and before that
                        // orange, the colour of the one action a view asks for.
                        <div className="cx-wf-draft space-y-2">
                            <Label htmlFor="wf-describe" className="flex items-center gap-1.5 text-sm text-foreground">
                                <Sparkles className="h-4 w-4 text-ink-3" aria-hidden="true" /> {i18nT("describeItInPlainEnglish")}</Label>
                            <Textarea
                                id="wf-describe"
                                value={draftPrompt}
                                onChange={(e) => setDraftPrompt(e.target.value)}
                                placeholder={i18nT("whenSomeonePostsHelpIn")}
                                className="min-h-[64px] resize-none bg-background text-sm"
                                maxLength={2000}
                            />
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs text-muted-foreground">
                                    {i18nT("theAIFillsInThe")}</p>
                                <Button type="button" size="sm" variant="outline" onClick={handleDraft} disabled={drafting || !draftPrompt.trim()} className="shrink-0 gap-1.5">
                                    {drafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                    {i18nT("generate")}</Button>
                            </div>
                            {draftNote && <p className="text-xs text-muted-foreground">{draftNote}</p>}
                        </div>
                    )}

                    {/* Name */}
                    <div className="space-y-1.5">
                        <Label htmlFor="wf-name">{i18nT("name")}</Label>
                        <Input
                            ref={nameRef}
                            id="wf-name"
                            value={name}
                            aria-invalid={nameError ? true : undefined}
                            aria-describedby={nameError ? "wf-name-error" : undefined}
                            onChange={(e) => {
                                setName(e.target.value);
                                if (nameError) setNameError(null);
                            }}
                            placeholder={i18nT("supportAutoReply")}
                            maxLength={120}
                            autoComplete="off"
                        />
                        {nameError && <p id="wf-name-error" className="text-xs font-medium text-danger-ink">{nameError}</p>}
                    </div>

                    {/* Bot label */}
                    <div className="space-y-1.5">
                        <Label htmlFor="wf-bot" className="flex items-center gap-1.5">{i18nT("senderName")}{" "}<span className="text-xs font-normal text-muted-foreground">{i18nT("optional2")}</span></Label>
                        <Input
                            id="wf-bot"
                            value={botName}
                            onChange={(e) => setBotName(e.target.value)}
                            placeholder={i18nT("itsMessagesComeFromThis")}
                            maxLength={80}
                            autoComplete="off"
                        />
                    </div>

                    {/* The builder (design v3, admin A16): a When card and a
                        Then card, joined by a dashed connector with an arrow. */}
                    <div data-workflow-builder="">
                    <div data-builder-block="when" className="cx-wf-block space-y-3">
                        <h3 id="wf-when" className="text-sm font-medium">{i18nT("when")}</h3>

                        <Select value={triggerType} onValueChange={(v) => setTriggerType(v as WorkflowTriggerType)}>
                            <SelectTrigger aria-labelledby="wf-when">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="message_posted">
                                    <span className="inline-flex items-center gap-2"><MessageCircle className="h-4 w-4" /> {i18nT("aMessageIsPosted")}</span>
                                </SelectItem>
                                <SelectItem value="user_joined_channel">
                                    <span className="inline-flex items-center gap-2"><UserPlus className="h-4 w-4" /> {i18nT("someoneJoinsAChannel")}</span>
                                </SelectItem>
                                <SelectItem value="meeting_ended">
                                    <span className="inline-flex items-center gap-2"><PhoneOff className="h-4 w-4" /> {i18nT("aCallInThisChannel")}</span>
                                </SelectItem>
                                <SelectItem value="task_status_changed">
                                    <span className="inline-flex items-center gap-2"><ListTodo className="h-4 w-4" /> {i18nT("aTaskChangesStatus")}</span>
                                </SelectItem>
                            </SelectContent>
                        </Select>

                        <p className="text-xs text-muted-foreground text-pretty">{TRIGGER_HELP[triggerType]}</p>

                        {isTaskTrigger && <TaskMoveFilterFields value={taskMove} onChange={setTaskMove} projects={projects} />}

                        <div className="space-y-1.5">
                            <Label htmlFor="wf-channel" className="text-sm font-normal">
                                {isMessageTrigger ? i18nT("inChannel") : isTaskTrigger ? i18nT("replyIn") : i18nT("channel")}
                            </Label>
                            <Select value={channelId} onValueChange={setChannelId}>
                                <SelectTrigger id="wf-channel">
                                    <SelectValue placeholder={i18nT("anyChannel")} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NO_CHANNEL}>{isTaskTrigger ? i18nT("noChannel") : i18nT("anyChannel")}</SelectItem>
                                    {channels.map((c) => (
                                        <SelectItem key={c.ch_uuid} value={c.ch_uuid}>
                                            #{c.ch_name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {isMessageTrigger && (
                            <div className="space-y-1.5">
                                <Label htmlFor="wf-keyword" className="text-sm font-normal">{i18nT("containingKeywordsOptional")}</Label>
                                <KeywordsInput id="wf-keyword" value={keywords} onChange={setKeywords} />
                                {keywords.length > 1 && (
                                    <div className="flex items-center gap-2 pt-1">
                                        <Label htmlFor="wf-match" className="text-xs font-normal text-muted-foreground">{i18nT("match")}</Label>
                                        <Select value={matchType} onValueChange={(v) => setMatchType(v as "any" | "all")}>
                                            <SelectTrigger dense id="wf-match" className="h-8 w-auto gap-1">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="any">{i18nT("anyKeyword")}</SelectItem>
                                                <SelectItem value="all">{i18nT("allKeywords")}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                                {keywords.length === 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        {i18nT("withNoKeywordsItRuns")}</p>
                                )}
                            </div>
                        )}
                        {!isMessageTrigger && (
                            <p className="text-xs text-muted-foreground">
                                {i18nT("write")}{" "}<code className="rounded bg-muted px-1">{i18nT("user2")}</code> {i18nT("inAMessageToGreet")}</p>
                        )}
                    </div>

                    <div data-builder-connector="" aria-hidden="true" className="cx-wf-connector">
                        <span className="cx-wf-connector-line" />
                        <span className="cx-wf-connector-arrow">
                            <ArrowDown />
                        </span>
                    </div>

                    <div ref={actionsRef} data-builder-block="then" className="cx-wf-block space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium">{i18nT("then")}</h3>
                            <span className="text-xs text-muted-foreground">{actions.length} {i18nT("of")}{" "}{MAX_ACTIONS}</span>
                        </div>
                        {actionsError && (
                            <p role="alert" className="text-xs font-medium text-danger-ink">{actionsError}</p>
                        )}

                        {actions.map((a, idx) => {
                            const meta = ACTION_META[a.type];
                            const Icon = meta.icon;
                            return (
                                <div
                                    key={idx}
                                    data-builder-action=""
                                    // Only an action added here slides in, not the ones it opened with.
                                    data-enter={idx >= loadedActions ? "true" : undefined}
                                    className="cx-wf-action space-y-2"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                                            <Icon className="h-4 w-4 text-muted-foreground" /> {meta.label}
                                        </span>
                                        <Button aria-label={i18nT("removeAction", { value0: (meta.label.toLowerCase()), value1: (idx + 1) })} variant="ghost" size="icon" className="h-8 w-8 text-danger-ink hover:text-danger-ink" onClick={() => removeAction(idx)}>
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>

                                    {(a.type === "reply" || a.type === "reply_ephemeral" || a.type === "warn_user") && (
                                        <Input
                                            aria-label={i18nT("messageForAction", { value0: (idx + 1) })}
                                            value={a.text || ""}
                                            onChange={(e) => updateAction(idx, { text: e.target.value })}
                                            placeholder={
                                                // Examples in the app's own voice: no "Please", no
                                                // exclamation marks, and "…" like every other
                                                // placeholder here.
                                                a.type === "warn_user"
                                                    ? i18nT("keepThisChannelRespectful")
                                                    : a.type === "reply_ephemeral"
                                                        ? i18nT("onlyYouCanSeeThis")
                                                        : i18nT("thanksWeLlGetBack")
                                            }
                                            maxLength={4000}
                                        />
                                    )}

                                    {a.type === "create_task" && (
                                        <div className="space-y-2">
                                            <Select value={a.project_id || ""} onValueChange={(v) => updateAction(idx, { project_id: v })}>
                                                <SelectTrigger aria-label={i18nT("projectForAction", { value0: (idx + 1) })}>
                                                    <SelectValue placeholder={i18nT("chooseAProject")} />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {projects.map((p) => (
                                                        <SelectItem key={p.project_uuid} value={p.project_uuid}>
                                                            {p.project_name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            {projects.length === 0 && (
                                                <p className="text-xs text-warning-ink">
                                                    {i18nT("youCanOnlyCreateTasks")}</p>
                                            )}
                                            <Input
                                                aria-label={i18nT("taskNameForAction", { value0: (idx + 1) })}
                                                value={a.task_name || ""}
                                                onChange={(e) => updateAction(idx, { task_name: e.target.value })}
                                                placeholder={isMessageTrigger ? i18nT("taskNameDefaultsToThe") : i18nT("taskName")}
                                                maxLength={200}
                                            />
                                            <Select value={a.priority || "medium"} onValueChange={(v) => updateAction(idx, { priority: v as WorkflowAction["priority"] })}>
                                                <SelectTrigger aria-label={i18nT("priorityForAction", { value0: (idx + 1) })} className="h-9">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="low">{i18nT("lowPriority")}</SelectItem>
                                                    <SelectItem value="medium">{i18nT("mediumPriority")}</SelectItem>
                                                    <SelectItem value="high">{i18nT("highPriority")}</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    )}

                                    {a.type === "flag_to_channel" && (
                                        <Select value={a.target_channel_id || ""} onValueChange={(v) => updateAction(idx, { target_channel_id: v })}>
                                            <SelectTrigger aria-label={i18nT("reviewChannelForAction", { value0: (idx + 1) })}>
                                                <SelectValue placeholder={i18nT("chooseAReviewChannel")} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {channels.map((c) => (
                                                    <SelectItem key={c.ch_uuid} value={c.ch_uuid}>
                                                        #{c.ch_name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}

                                    {a.type === "delete_message" && (
                                        <p className="text-xs text-muted-foreground">
                                            {i18nT("removesTheMatchingMessageOnly")}</p>
                                    )}
                                </div>
                            );
                        })}

                        {actions.length < MAX_ACTIONS && (
                            <Select value="" onValueChange={(v) => addAction(v as WorkflowActionType)}>
                                <SelectTrigger className="h-9 text-muted-foreground">
                                    <span className="!flex items-center gap-1.5 text-sm">
                                        <Plus className="h-3.5 w-3.5 shrink-0" /> {i18nT("addAnAction")}</span>
                                </SelectTrigger>
                                <SelectContent>
                                    {availableActions.map((t) => {
                                        const m = ACTION_META[t];
                                        const Icon = m.icon;
                                        return (
                                            <SelectItem key={t} value={t}>
                                                <span className="inline-flex items-center gap-2">
                                                    <Icon className="h-4 w-4" /> {m.label}
                                                </span>
                                            </SelectItem>
                                        );
                                    })}
                                </SelectContent>
                            </Select>
                        )}
                    </div>

                    </div>

                    {/* Active toggle */}
                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label htmlFor="wf-active" className="text-sm">{i18nT("turnedOn")}</Label>
                            <p id="wf-active-help" className="text-xs text-muted-foreground">{i18nT("whileItSOffIt")}</p>
                        </div>
                        <Switch id="wf-active" aria-describedby="wf-active-help" checked={isActive} onCheckedChange={setIsActive} />
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={saving}>{i18nT("cancel")}</Button>
                    <Button onClick={handleSave} busy={saving}>
                        {isEdit ? i18nT("saveChanges") : i18nT("createWorkflow")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
