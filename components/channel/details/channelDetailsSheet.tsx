"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { PinnedSection } from "@/components/conversation/pins/PinnedSection"
import { useMemo, useState } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useDispatch } from "react-redux"
import { useRouter } from "next/navigation"
import { SheetOverlay, SheetPortal } from "@/components/ui/sheet"
import { SearchInput } from "@/components/ui/search-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SpotSearch } from "@/components/ui/graphics/spots"
import { ListSkeleton } from "@/components/ui/ListSkeleton"
import { GuestLinkSection } from "@/components/guest/GuestLinkSection"
import { AddMemberCombobox } from "@/components/combobox/addMemberCombobox"
import ChannelAITeammates from "@/components/member/channelAITeammates"
import ChannelAIBudget from "@/components/member/channelAIBudget"
import { useChannelMembers } from "@/components/member/channelMemberContent"
import { ChannelWeeklyReportSetting } from "@/components/ai/ChannelWeeklyReportSetting"
import { BroadcastSetting } from "@/components/channel/details/broadcastSetting"
import { IdleExemptRow, isKeptActive, keptActive } from "@/components/channel/details/idleExemptRow"
import { MemberRow } from "@/components/channel/details/memberRow"
import { DetailsRow as Row, DetailsSection as Section, InlineConfirm } from "@/components/channel/details/detailsParts"
import { ChannelNameRow } from "@/components/channel/details/channelNameRow"
import { isComposingKey } from "@/lib/keys/ime"
import { useToast } from "@/hooks/use-toast"
import { ToastAction } from "@/components/ui/toast"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { restoreChannel } from "@/services/channelService"
import { useFetch, useFetchOnlyOnce } from "@/hooks/useFetch"
import { usePost } from "@/hooks/usePost"
import { useDebounce } from "@/hooks/useDebounce"
import { GetEndpointUrl, PostEndpointUrl } from "@/services/endPoints"
import { removeUserChannelName, updateUserChannelName } from "@/store/slice/userSlice"
import { useChannelNotification } from "@/hooks/useConversationNotification"
import { displayNameOf } from "@/lib/personName"
import { isZeroEpoch } from "@/lib/utils/validation/isZeroEpoch"
import { shortDate } from "@/lib/utils/date/shortDate"
import { app_channel_path } from "@/types/paths"
import { Calendar, Lock, Megaphone, X, Pencil } from "@/lib/icons"
import { useContainerCalendar } from "@/lib/calendar/useContainerCalendar"
import { ChannelTile } from "@/components/ui/graphics/ChannelTile"
import { focusDialogItself } from "@/components/ui/overlayFocus"
import type { ReturnFocus } from "@/components/ui/returnFocus"
import { NotificationType, type ChannelInfoInterfaceResp, type ChannelMemberUpdateInterface } from "@/types/channel"
import type { UserProfileInterface } from "@/types/user"

/** Its close focus (components/ui/returnFocus) comes from the eager UnifiedUIManager: this lazy chunk never imports it. */
interface ChannelDetailsSheetProps extends Partial<ReturnFocus> {
    channelId: string
    open: boolean
    onOpenChange: (open: boolean) => void
}

interface UpdateChannelPayload {
    channel_uuid: string
    channel_name: string
    channel_private: boolean
    channel_archived: boolean
    post_policy: "everyone" | "admins_only"
    channel_about?: string
}

/**
 * A channel's privacy. Making a private channel public opens its whole
 * history and files to everyone in the workspace, so only a workspace admin
 * may, after saying so in place; any of its moderators may make a public
 * channel private. A moderator who isn't a workspace admin sees a private
 * channel's privacy without a switch.
 */
function PrivacyRow({ name, isPrivate, workspaceAdmin, disabled, busy, onChange }: {
    name: string
    isPrivate: boolean
    workspaceAdmin: boolean
    disabled?: boolean
    busy?: boolean
    onChange: (makePrivate: boolean) => Promise<unknown> | void
}) {
      const { t: i18nT } = useTranslation();
    
    const [asking, setAsking] = useState(false)
    if (isPrivate && !workspaceAdmin) {
        return <Row icon={<Lock />} label={i18nT("privateChannel")} description={i18nT("onlyInvitedMembersCanFind")} />
    }
    if (asking) {
        const question = i18nT("makeChannelPublicQuestion", { value0: name })
        return (
            <div role="group" aria-label={question} className="space-y-2 px-3 py-3 animate-fade-in">
                <p className="text-ui font-medium text-ink">{question}</p>
                <p className="text-meta text-warning-ink">{i18nT("everyoneInTheWorkspaceWill")}</p>
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setAsking(false)} autoFocus>{i18nT("cancel")}</Button>
                    <Button variant="destructive" size="sm" busy={busy} onClick={async () => { await onChange(false); setAsking(false) }}>{i18nT("makePublic")}</Button>
                </div>
            </div>
        )
    }
    return (
        <Row icon={<Lock />} label={i18nT("privateChannel")} description={i18nT("onlyInvitedMembersCanFind2")} controlId="details-private">
            <Switch id="details-private" checked={isPrivate} disabled={disabled} onCheckedChange={(v) => (v ? onChange(true) : setAsking(true))} />
        </Row>
    )
}

const NOTIFY: { value: string; label: string; labelKey: string; description: string; descriptionKey: string }[] = [
    {
        value: NotificationType.NotificationAll,
        label: "Everything",
        labelKey: "everything",
        description: "Every new message in this channel.",
        descriptionKey: "notifyEverythingChannelDetail",
    },
    {
        value: NotificationType.NotificationMention,
        label: "Mentions and threads you're in",
        labelKey: "notificationMentionsThreads",
        description: "Only when someone needs you.",
        descriptionKey: "notifyMentionsChannelDetail",
    },
    {
        value: NotificationType.NotificationBlock,
        label: "Nothing",
        labelKey: "nothing",
        description: "Muted. It still shows unread in the sidebar.",
        descriptionKey: "notifyNothingChannelDetail",
    },
]

/**
 * A channel's details, on the right (design v3 chat, C49): one 440px sheet in
 * place of three surfaces (Edit channel, Channel members, and the phone's info
 * sheet). Sections as cards of rows: About, Members, Agents, Guests,
 * Notifications, Settings for admins, and the danger zone. Each setting saves
 * the moment it changes, so the sheet has no Save button to forget.
 */
export default function ChannelDetailsSheet({ channelId, open, onOpenChange, ...back }: ChannelDetailsSheetProps) {
      const { t: i18nT } = useTranslation();
    
    const dispatch = useDispatch()
    const router = useRouter()
    const { toast } = useToast()
    const basic = useFetch<ChannelInfoInterfaceResp>(channelId ? `${GetEndpointUrl.ChannelBasicInfo}/${channelId}` : "")
    const { channelInfo: membersInfo, handleMakeAdmin, handleRemoveAdmin, handleAddMember, handleRemoveMember } = useChannelMembers(channelId)
    const selfProfile = useFetchOnlyOnce<UserProfileInterface>(GetEndpointUrl.SelfProfile)
    const selfId = selfProfile.data?.data?.user_uuid
    const update = usePost()
    const leave = usePost()

    const info = basic.data?.channel_info
    const isAdmin = !!membersInfo.data?.channel_info.ch_is_admin || !!info?.ch_is_admin
    const isMember = membersInfo.data?.channel_info.ch_is_member ?? info?.ch_is_member
    const members = useMemo(() => membersInfo.data?.channel_info.ch_members ?? [], [membersInfo.data])
    const creatorId = info?.ch_created_by?.user_uuid ?? membersInfo.data?.channel_info.ch_created_by?.user_uuid
    const archived = !!info?.ch_deleted_at && !isZeroEpoch(info.ch_deleted_at)
    // An archived channel comes back by its admins or a workspace admin.
    const workspaceAdmin = !!selfProfile.data?.data?.user_is_admin
    const canRestore = archived && (isAdmin || workspaceAdmin)
    const [restoring, setRestoring] = useState(false)
    const announcement = info?.ch_post_policy === "admins_only"
    const name = info?.ch_name ?? ""
    const memberTotal = members.length || info?.ch_member_count || 0
    const notificationOptions = NOTIFY.map((n) => ({
        ...n,
        shownLabel: i18nT(n.labelKey, { defaultValue: n.label }),
        shownDescription: i18nT(n.descriptionKey, { defaultValue: n.description }),
    }))

    const [query, setQuery] = useState("")
    const q = useDebounce(query, 200).toLowerCase().replace(/\s+/g, "")
    const shown = useMemo(() => (q ? members.filter((m) => displayNameOf(m).toLowerCase().replace(/\s+/g, "").includes(q)) : members), [members, q])
    // The list's count once it's there, the channel's own while it loads:
    // "Members · 0" sat over the loading rows for a second (QA F-19).
    // A read that failed with nothing held is said as failed, never as "No members yet" under "· 0".
    const membersFailed = !!membersInfo.isError && !membersInfo.data
    const memberCount = membersInfo.isLoading || membersFailed ? info?.ch_member_count : members.length
    const [adding, setAdding] = useState(false)

    const [editingTopic, setEditingTopic] = useState(false)
    const [topic, setTopic] = useState("")
    const notification = useChannelNotification(channelId, info?.notification_type, name)
    // The sheet closes as the channel's calendar opens (V-1043).
    const calendar = useContainerCalendar("channel", channelId, () => onOpenChange(false))

    // Every setting goes through the one UpdateChannel call with the rest of
    // the channel as it is, so changing one never resets another. Each says
    // what it did, or what didn't happen and why, in its own words: they all
    // said "Channel updated" or "Couldn't update channel" (QA F-35).
    const save = async (patch: Partial<UpdateChannelPayload>, words: { failed: string; done?: string }) => {
        if (!info) return
        const payload: UpdateChannelPayload = {
            channel_uuid: channelId,
            channel_name: info.ch_name,
            channel_private: info.ch_private,
            channel_archived: archived,
            post_policy: announcement ? "admins_only" : "everyone",
            ...patch,
        }
        basic.mutate({ ...basic.data!, channel_info: { ...info, ch_private: payload.channel_private, ch_post_policy: payload.post_policy, ch_about: payload.channel_about ?? info.ch_about } }, false)
        try {
            await update.makeRequest<UpdateChannelPayload>({ payload, apiEndpoint: PostEndpointUrl.UpdateChannel, showErrorToast: true, failureTitle: words.failed })
            if (words.done) toast({ title: words.done })
            if (payload.channel_archived) dispatch(removeUserChannelName({ channelUUID: channelId }))
            else dispatch(updateUserChannelName({ channelUUID: channelId, channelName: payload.channel_name, channelPrivate: payload.channel_private }))
            basic.mutate()
            return true
        } catch {
            basic.mutate()
            return false
        }
    }

    const restore = async () => {
        setRestoring(true)
        try {
            await restoreChannel(channelId)
            toast({ title: i18nT("channelIsBack", { value0: name }), description: i18nT("itsMembersCanPostIn") })
            basic.mutate()
        } catch (e) {
            toast({ title: i18nT("couldnTRestore", { value0: (name) }), description: apiErrorMessage(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
            setRestoring(false)
        }
    }

    // The editor stays open with the draft until the description is saved: a
    // refusal closed it and lost what was typed (QA F-20).
    const saveTopic = async () => {
        const next = topic.trim()
        if (next === (info?.ch_about ?? "")) return setEditingTopic(false)
        // Saved empty, the description is removed: the server takes it away
        // and the channel's history says "<name> removed the topic.".
        if (await save({ channel_about: next }, next
            ? { failed: i18nT("descriptionSaveFailed"), done: i18nT("descriptionSaved") }
            : { failed: i18nT("descriptionRemoveFailed"), done: i18nT("descriptionRemoved") })) setEditingTopic(false)
    }

    const leaveChannel = async () => {
        if (!selfId) return
        try {
            await leave.makeRequest<ChannelMemberUpdateInterface>({
                apiEndpoint: PostEndpointUrl.RemoveChannelMember,
                payload: { channel_id: channelId, user_id: selfId },
                showErrorToast: true,
                failureTitle: i18nT("couldnTLeaveChannel", { value0: name }),
            })
            dispatch(removeUserChannelName({ channelUUID: channelId }))
            onOpenChange(false)
            router.push(app_channel_path)
        } catch {
            // usePost has said why.
        }
    }

    // Archived says so in its own words, with the way back: it said "Channel
    // updated" (QA F-36).
    const archive = async () => {
        if (await save({ channel_archived: true }, { failed: i18nT("couldnTArchiveChannel", { value0: name }) })) {
            onOpenChange(false)
            router.push(app_channel_path)
            toast({
                title: i18nT("channelArchivedToast", { value0: name }),
                description: i18nT("nobodyCanPostInIt"),
                action: <ToastAction altText={i18nT("restoreChannelAlt", { value0: name })} onClick={() => void restore()}>{i18nT("restore")}</ToastAction>,
            })
        }
    }

    const createdBy = info?.ch_created_by ? displayNameOf(info.ch_created_by) : ""
    // The creator may leave, as anyone may, once someone else is an admin, so
    // the channel keeps one; the server holds to the same rule (QA F-46).
    const creatorStays = creatorId === selfId && !members.some((m) => m.user_is_admin && m.user_uuid !== selfId)

    return (
        <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
            <SheetPortal>
                <SheetOverlay />
                <DialogPrimitive.Content
                    data-channel-details=""
                    aria-describedby={undefined}
                    // The sheet itself takes focus, not its close button: a ring on
                    // × the moment it opens read as the thing to press.
                    onOpenAutoFocus={focusDialogItself}
                    {...back}
                    tabIndex={-1}
                    className="fixed inset-y-0 right-0 z-[var(--z-modal)] flex w-full flex-col bg-sheet shadow-e4 outline-none animate-panel-in sm:w-[440px]"
                >
                    <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-4">
                        <ChannelTile id={channelId} isPrivate={!!info?.ch_private} size={32} />
                        <div className="min-w-0 flex-1">
                            <DialogPrimitive.Title className="truncate text-heading text-ink">{name || i18nT("channel")}</DialogPrimitive.Title>
                            <p className="text-meta text-ink-3">
                                {i18nT(memberTotal === 1 ? "channelMemberCountOne" : "channelMemberCountMany", { value0: memberTotal })}
                                {archived ? i18nT("archived3") : ""}
                            </p>
                        </div>
                        <DialogPrimitive.Close asChild>
                            <Button variant="ghost" size="icon" aria-label={i18nT("closeDetails")}><X /></Button>
                        </DialogPrimitive.Close>
                    </header>

                    <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5">
                        {archived && (
                            <Section title={i18nT("archived2")}>
                                <Row
                                    label={i18nT("restoreChannel")}
                                    description={canRestore
                                        ? i18nT("bringsItBackWithIts")
                                        : i18nT("itsAdminsAndWorkspaceAdmins")}
                                >
                                    {canRestore && (
                                        <Button variant="secondary" size="sm" onClick={() => void restore()} busy={restoring}>
                                            {restoring ? i18nT("restoring2") : i18nT("restore")}
                                        </Button>
                                    )}
                                </Row>
                            </Section>
                        )}

                        <Section title={i18nT("about2")}>
                            <ChannelNameRow
                                name={name}
                                canRename={isAdmin && !archived}
                                onRename={async (next) =>
                                    (await save(
                                        { channel_name: next },
                                        {
                                            failed: i18nT("couldnTRenameChannel", { value0: name }),
                                            done: i18nT("channelRenamedTo", { value0: next }),
                                        },
                                    )) === true
                                }
                            />
                            {editingTopic ? (
                                <div className="space-y-2 px-3 py-3">
                                    <Label htmlFor="channel-topic" className="text-meta font-medium text-ink-2">{i18nT("description")}</Label>
                                    <Input
                                        id="channel-topic"
                                        data-escape-own=""
                                        autoFocus
                                        value={topic}
                                        maxLength={250}
                                        onChange={(e) => setTopic(e.target.value)}
                                        onKeyDown={(e) => {
                                            // An input method's Enter picks its word and its Escape drops it.
                                            if (isComposingKey(e.nativeEvent)) return
                                            if (e.key === "Enter") { e.preventDefault(); saveTopic() }
                                            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setEditingTopic(false) }
                                        }}
                                        placeholder={i18nT("whatThisChannelIsFor")}
                                    />
                                    <div className="flex justify-end gap-2">
                                        <Button variant="ghost" size="sm" onClick={() => setEditingTopic(false)}>{i18nT("cancel")}</Button>
                                        <Button size="sm" onClick={saveTopic} busy={update.isSubmitting}>
                                            {update.isSubmitting ? i18nT("saving") : i18nT("save")}
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <Row
                                    label={i18nT("description")}
                                    description={info?.ch_about || (isAdmin ? i18nT("sayWhatThisChannelIs") : i18nT("noDescriptionYet"))}
                                >
                                    {isAdmin && (
                                        <Button variant="ghost" size="icon-sm" aria-label={i18nT("editDescription")} onClick={() => { setTopic(info?.ch_about ?? ""); setEditingTopic(true) }}>
                                            <Pencil />
                                        </Button>
                                    )}
                                </Row>
                            )}
                            {/* Its own calendar (gcal-14): the tasks its messages link to, and the events made on it. */}
                            <Row icon={<Calendar />} label={i18nT("channelCalendar")} description={i18nT("theTasksItsMessagesLink")}>
                                <Button variant="ghost" size="sm" aria-label={i18nT("openChannelCalendar")} busy={calendar.busy} onClick={() => void calendar.open()}>{i18nT("open")}</Button>
                            </Row>
                            {createdBy && (
                                <Row
                                    label={i18nT("createdBy")}
                                    description={info?.ch_created_at
                                        ? i18nT("createdByOnDate", {
                                            value0: createdBy,
                                            value1: shortDate(new Date(info.ch_created_at), new Date(), i18nT),
                                        })
                                        : createdBy}
                                />
                            )}
                        </Section>

                        <PinnedSection
                            conversation={{ kind: "channel", id: channelId }}
                            onOpenMessage={(messageId) => {
                                onOpenChange(false)
                                router.push(`${app_channel_path}/${channelId}/${messageId}`)
                            }}
                        />

                        <Section
                            title={<>{i18nT("members")}{memberCount === undefined ? null : <> <span className="font-normal text-ink-3">· {memberCount}</span></>}</>}
                            action={(isAdmin || (isMember && !info?.ch_private)) && !archived ? (
                                <Button variant="secondary" size="sm" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
                                    {i18nT("addPeople")}</Button>
                            ) : undefined}
                        >
                            {adding && (
                                <div className="px-3 py-3">
                                    <AddMemberCombobox url={channelId ? `${GetEndpointUrl.UserListNotBelongToChannel}/${channelId}` : ""} onAdd={handleAddMember} portalled={false} />
                                </div>
                            )}
                            <div className="space-y-1 p-2">
                                {members.length > 6 && (
                                    <div className="px-1 pb-1">
                                        <SearchInput aria-label={i18nT("searchMembers")} placeholder={i18nT("searchMembers")} value={query} onValueChange={setQuery} />
                                    </div>
                                )}
                                {/* The failure first: SWR's own retries load again with nothing held. */}
                                {membersFailed ? (
                                    <ErrorState subject="the members" subjectKey="errorLoadTheMembers" onRetry={() => void membersInfo.mutate()} retrying={membersInfo.isLoading} compact />
                                ) : membersInfo.isLoading ? (
                                    <ListSkeleton className="px-0 py-2" />
                                ) : shown.length === 0 ? (
                                    <EmptyState illustration={<SpotSearch />} title={q ? i18nT("noOneCalled2", { value0: (query) }) : i18nT("noMembersYet")} description={q ? i18nT("tryAFirstNameOr") : undefined} className="py-8" />
                                ) : (
                                    shown.map((m) => (
                                        <MemberRow
                                            key={m.user_uuid}
                                            user={m}
                                            canManage={isAdmin}
                                            isSelf={m.user_uuid === selfId}
                                            isCreator={m.user_uuid === creatorId}
                                            onMakeAdmin={handleMakeAdmin}
                                            onRemoveAdmin={handleRemoveAdmin}
                                            onRemove={handleRemoveMember}
                                        />
                                    ))
                                )}
                            </div>
                        </Section>

                        {(isAdmin || (isMember && !info?.ch_private)) && (
                            // The workspace's agents that answer here, and the channel's
                            // AI settings: sections of their own with sentence-case
                            // titles, like the rest. Each hides itself when it has
                            // nothing (an edition without AI).
                            <>
                                <ChannelAITeammates channelId={channelId} />
                                <ChannelAIBudget channelId={channelId} />
                            </>
                        )}

                        {isAdmin && (
                            <Section title={i18nT("guests")}>
                                <div className="px-3 py-3">
                                    <GuestLinkSection resourceType="channel" resourceId={channelId} canShare embedded />
                                </div>
                            </Section>
                        )}

                        {isMember && (
                            <Section title={i18nT("notifications")}>
                                <RadioGroup value={notification.level} onValueChange={notification.choose} aria-label={i18nT("notifyMeAbout")} className="gap-0 divide-y divide-line">
                                    {notificationOptions.map((n) => (
                                        <label key={n.value} className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-hover">
                                            <RadioGroupItem value={n.value} aria-label={n.shownLabel} />
                                            <span className="min-w-0">
                                                <span className="block text-ui font-medium text-ink">{n.shownLabel}</span>
                                                <span className="block text-meta text-ink-3">{n.shownDescription}</span>
                                            </span>
                                        </label>
                                    ))}
                                </RadioGroup>
                            </Section>
                        )}

                        {(isAdmin || workspaceAdmin) && !archived && (
                            <Section title={i18nT("settings")}>
                                {isAdmin && (<>
                                <PrivacyRow
                                    name={name}
                                    isPrivate={!!info?.ch_private}
                                    workspaceAdmin={workspaceAdmin}
                                    disabled={!info}
                                    busy={update.isSubmitting}
                                    onChange={(makePrivate) => save(
                                        { channel_private: makePrivate },
                                        makePrivate
                                            ? {
                                                failed: i18nT("couldnTMakeChannelPrivate", { value0: name }),
                                                done: i18nT("channelIsPrivateNow", { value0: name }),
                                            }
                                            : {
                                                failed: i18nT("couldnTMakeChannelPublic", { value0: name }),
                                                done: i18nT("channelIsPublicNow", { value0: name }),
                                            },
                                    )}
                                />
                                <Row icon={<Megaphone />} label={i18nT("announcementChannel")} description={i18nT("onlyAdminsPostEveryoneCan")} controlId="details-announcement">
                                    <Switch
                                        id="details-announcement"
                                        checked={announcement}
                                        disabled={!info}
                                        onCheckedChange={(v) => save(
                                            { post_policy: v ? "admins_only" : "everyone" },
                                            {
                                                failed: i18nT("couldnTChangeChannelPosting", { value0: name }),
                                                done: v
                                                    ? i18nT("onlyAdminsPostInChannelNow", { value0: name })
                                                    : i18nT("everyoneCanPostInChannelAgain", { value0: name }),
                                            },
                                        )}
                                    />
                                </Row>
                                <BroadcastSetting channelId={channelId} />
                                <ChannelWeeklyReportSetting channelUUID={channelId} />
                                </>)}
                                {/* Quiet channels: a workspace admin's, whoever manages the channel. */}
                                {workspaceAdmin && info && (
                                    <IdleExemptRow
                                        channelId={channelId}
                                        name={name}
                                        exempt={isKeptActive(info)}
                                        onSaved={(exempt) => basic.mutate({ ...basic.data!, channel_info: keptActive(info, exempt) }, false)}
                                    />
                                )}
                            </Section>
                        )}

                        {isMember && (
                            <Section title={i18nT("dangerZone")} tone="danger">
                                <InlineConfirm
                                    label={i18nT("leaveChannel")}
                                    description={creatorStays ? i18nT("youMadeThisChannelMake") : undefined}
                                    disabled={creatorStays}
                                    question={i18nT("leaveChannelQuestion", { value0: name })}
                                    warning={info?.ch_private ? i18nT("privateLeaveWarning") : undefined}
                                    confirmLabel={i18nT("leave")}
                                    busy={leave.isSubmitting}
                                    onConfirm={leaveChannel}
                                />
                                {isAdmin && !archived && (
                                    <InlineConfirm
                                        label={i18nT("archiveChannel")}
                                        description={i18nT("stopsNewMessagesAndMoves")}
                                        question={i18nT("archiveChannelQuestion", { value0: name })}
                                        warning={i18nT("nobodyCanPostInIt")}
                                        confirmLabel={i18nT("archive")}
                                        busy={update.isSubmitting}
                                        onConfirm={archive}
                                    />
                                )}
                            </Section>
                        )}
                    </div>
                </DialogPrimitive.Content>
            </SheetPortal>
        </DialogPrimitive.Root>
    )
}
