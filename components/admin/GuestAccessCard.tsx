"use client"
import { useTranslation } from "@/lib/utils/i18n";

// GuestAccessCard — admin governance for scoped guest access.
//
// Guest access is OFF by default. While off, no guest link can be created or
// used; the links already made are kept, listed here, and work again when it
// is turned back on, so turning it on says how many first. Admins can see and
// revoke links either way. Guests are never members and never appear in
// rosters, search, or memory.
//
// Design v3 (admin A8): one card. The switch row saves on change with the
// saved tick; the links are rows under it in the same card, and turning
// guest access on reveals them (fade and y −4, 30ms apart, no height
// animation). A link's type is a neutral 32px glyph tile on sunken, never a
// hue: a category is not identity (§1.5).
//
// The spec's sub-rows for a default guest expiry and "Guests can post" have
// no setting on the server: whoever shares a link chooses both per link.

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { SettingsCard, SettingsCardError, SettingsRowsSkeleton, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { switchOffer, useSaveStatus } from "@/components/ui/saveStatus"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { Clock, FileText, Table as TableIcon, Video, Kanban, ExternalLink, Hash, FolderKanban, Link2 } from "@/lib/icons"
import { useWorkspaceSettings, type WorkspaceSettings } from "@/services/settingsService"
import { setGuestOption, listGuestGrants, revokeGuestGrant, type GuestGrant } from "@/services/guestService"
import { saidHere } from "@/lib/http/saidHere"
import { formatDistanceToNow } from "date-fns"
import { NEUTRAL_TILE } from "@/components/admin/neutralTile"
import { tablePath } from "@/lib/tables/route"
import { MiddleName } from "@/components/ui/middleName"

// Per-resource-type display: a friendly label, an icon, and (for resources that
// have an in-app page) a link an admin can open to see what was shared.
const RESOURCE_META: Record<
    string,
    { label: string; Icon: typeof FileText; href?: (id: string) => string }
> = {
    doc: { label: "Document", Icon: FileText, href: (id) => `/app/doc/${id}` },
    board: { label: "Board", Icon: Kanban, href: (id) => `/app/board/${id}` },
    table: { label: "Table", Icon: TableIcon, href: (id) => tablePath(id) },
    meeting: { label: "Meeting", Icon: Video },
    channel: { label: "Channel", Icon: Hash, href: (id) => `/app/channel/${id}` },
    project: { label: "Project", Icon: FolderKanban, href: (id) => `/app/project/${id}` },
}

/** A meeting's link with an address is a member's personal room (calls CALLS-2). */
const isRoom = (g: GuestGrant) => g.resource_type === "meeting" && !!g.slug

function RoomAddress({ address }: { address: string }) {
    return (
        <span data-room-address="" className="flex min-w-0">
            <MiddleName name={address} />
        </span>
    )
}

function resourceMeta(g: GuestGrant): (typeof RESOURCE_META)[string] {
    // Named for its owner, in the words its guests see; "Personal room" when
    // the owner has gone.
    if (isRoom(g)) return { label: g.created_by_name ? `${g.created_by_name}'s room` : "Personal room", Icon: Video }
    // A call's invite (HU13): one call, while it lasts.
    if (g.resource_type === "call") return { label: g.created_by_name ? `${g.created_by_name}'s call invite` : "Call invite", Icon: Video }
    return RESOURCE_META[g.resource_type] || { label: g.resource_type, Icon: FileText }
}

/** What a link lets its holder do, from their side: "Can comment", not "comment". */
const CAPABILITY: Record<string, string> = {
    view: "Can read",
    read: "Can read",
    comment: "Can comment",
    post: "Can post",
    approve: "Can approve",
}
const capabilityLabel = (c: string) => CAPABILITY[c] ?? `Can ${c}`


export default function GuestAccessCard() {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const confirm = useConfirm()

    // The workspace's settings, read once for every card that shows a part of
    // them. The switch is never drawn from a guess: a failed read used to leave
    // it at off, its default, beside a toast that soon left, and an admin would
    // "turn on" something already on.
    const { settings, isLoading, isError, mutate } = useWorkspaceSettings()
    // The value being saved, shown at once; null once the server has answered.
    const [pending, setPending] = useState<boolean | null>(null)
    const { status, run } = useSaveStatus()
    // Its one sub-option: published pages (docs C6). Under the switch, never
    // beside it: turning guest links off stops published pages too.
    const [publishPending, setPublishPending] = useState<boolean | null>(null)
    const publishSave = useSaveStatus()
    const publishOn = publishPending ?? (settings ? settings.guest_publish_enabled !== false : true)
    // And personal meeting rooms (calls CALLS-2), beside it under the switch.
    const [roomsPending, setRoomsPending] = useState<boolean | null>(null)
    const roomsSave = useSaveStatus()
    const roomsOn = roomsPending ?? (settings ? settings.guest_rooms_enabled !== false : true)
    const enabled = pending ?? (settings ? !!settings.guest_access_enabled : null)
    const failed = isError || (!isLoading && !settings)
    const [grants, setGrants] = useState<GuestGrant[]>([])
    const [grantsLoading, setGrantsLoading] = useState(false)
    const [grantsFailed, setGrantsFailed] = useState(false)
    const [revoking, setRevoking] = useState<string | null>(null)
    // Set when the person turns it on here, so the rows step in; a page that
    // opens with it on shows them still.
    const [revealed, setRevealed] = useState(false)

    const loadGrants = () => {
        setGrantsLoading(true)
        listGuestGrants()
            .then((list) => {
                setGrants(list)
                setGrantsFailed(false)
            })
            .catch(() => setGrantsFailed(true))
            .finally(() => setGrantsLoading(false))
    }

    useEffect(() => {
        loadGrants()
    }, [])

    const apply = async (next: boolean): Promise<boolean> => {
        setPending(next)
        const ok = await run(async () => {
            const applied = await setGuestOption("enabled", next)
            await mutate(
                (d) => (d?.data ? { ...d, data: { ...d.data, guest_access_enabled: applied } as WorkspaceSettings } : d),
                { revalidate: false },
            )
            if (applied) {
                setRevealed(true)
                loadGrants()
            }
        }, switchOffer("Allow guest links", next, apply))
        if (!ok) setRevealed(false)
        // Back to what the server holds: the saved value, or the old one.
        setPending(null)
        return ok
    }

    const applyPublish = async (next: boolean): Promise<boolean> => {
        setPublishPending(next)
        const held = await publishSave.run(async () => {
            const applied = await setGuestOption("publish", next)
            await mutate(
                (d) => (d?.data ? { ...d, data: { ...d.data, guest_publish_enabled: applied } as WorkspaceSettings } : d),
                { revalidate: false },
            )
        }, switchOffer("Pages can be published to the web", next, applyPublish))
        setPublishPending(null)
        return held
    }

    const applyRooms = async (next: boolean): Promise<boolean> => {
        setRoomsPending(next)
        const held = await roomsSave.run(async () => {
            const applied = await setGuestOption("rooms", next)
            await mutate(
                (d) => (d?.data ? { ...d, data: { ...d.data, guest_rooms_enabled: applied } as WorkspaceSettings } : d),
                { revalidate: false },
            )
        }, switchOffer("Personal meeting rooms", next, applyRooms))
        setRoomsPending(null)
        return held
    }

    // Turning it back on wakes every link made before, so it says how many.
    const toggle = (next: boolean) => {
        const waking = grants.length
        if (!next || (waking === 0 && !grantsFailed)) {
            void apply(next)
            return
        }
        confirm({
            title: i18nT("turnGuestAccessBackOn"),
            description: grantsFailed
                ? "Any guest links made before will work again."
                : `${waking} guest ${waking === 1 ? "link" : "links"} made before will work again. Revoke any you no longer want first.`,
            confirmText: i18nT("turnOn"),
            onConfirm: () => void apply(true),
        })
    }

    const revoke = (id: string) => {
        confirm({
            title: i18nT("revokeThisGuestLink"),
            description: i18nT("anyoneHoldingItLosesAccess"),
            confirmText: i18nT("revokeLink"),
            destructive: true,
            onConfirm: async () => {
                setRevoking(id)
                try {
                    await revokeGuestGrant(id)
                    setGrants((prev) => prev.filter((g) => g.id !== id))
                    toast({ title: i18nT("guestLinkRevoked") })
                } catch (e) {
                    toast({ title: i18nT("couldnTRevokeTheLink"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
                } finally {
                    setRevoking(null)
                }
            },
        })
    }

    const reveal = (i: number) =>
        revealed && enabled ? { className: "cfg-reveal", style: { "--i": i } as React.CSSProperties } : { className: "", style: undefined }

    let links: React.ReactNode
    if (grantsLoading && grants.length === 0) {
        links = (
            <div aria-busy="true" aria-label={i18nT("loadingTheGuestLinks")} className="contents">
                {[0, 1].map((i) => (
                    <div key={i} aria-hidden="true" className="set-row flex items-center gap-3">
                        <Skeleton className="size-8 shrink-0 rounded-md" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-3.5 w-36" />
                            <Skeleton className="h-3 w-28" />
                        </div>
                    </div>
                ))}
            </div>
        )
    } else if (grantsFailed) {
        links = <SettingsCardError what="the guest links" onRetry={loadGrants} />
    } else if (grants.length === 0) {
        links = (
            <div {...reveal(1)} data-guest-empty="" >
                <div className="set-row flex items-center gap-3">
                    <span aria-hidden="true" className={NEUTRAL_TILE}>
                        <Link2 className="size-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{enabled ? i18nT("noActiveGuestLinks") : i18nT("noGuestLinks")}</p>
                        <p className="text-xs text-muted-foreground text-pretty">{i18nT("aLinkAMemberShares")}</p>
                    </div>
                </div>
            </div>
        )
    } else {
        links = (
            <ul aria-label={i18nT("guestLinks")} className="set-rows">
                {grants.map((g, i) => {
                    const meta = resourceMeta(g)
                    const Icon = meta.Icon
                    const href = meta.href?.(g.resource_id)
                    const r = reveal(i + 1)
                    return (
                        <li key={g.id} data-guest-link="" className={`set-row flex items-center justify-between gap-3 ${r.className}`} style={r.style}>
                            <div className="flex min-w-0 items-center gap-3">
                                <span aria-hidden="true" className={NEUTRAL_TILE}>
                                    <Icon className="size-4" />
                                </span>
                                <div className="min-w-0 space-y-0.5">
                                    {/* Short of room, the chip goes under the name, and a name
                                        too long for the row wraps to two lines before it's cut. */}
                                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                                        <span className="min-w-0 break-words font-medium text-foreground line-clamp-2">{meta.label}</span>
                                        <span className="chip shrink-0">{capabilityLabel(g.capability)}</span>
                                    </div>
                                    <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                                        {isRoom(g) ? (
                                            // A room never expires: its line is its address, cut in
                                            // its middle so its start and its end both show.
                                            <>
                                                <Link2 className="size-3 shrink-0 text-ink-3" aria-hidden="true" />
                                                <RoomAddress address={`/r/${g.slug}`} />
                                            </>
                                        ) : (
                                            <>
                                                <Clock className="size-3 shrink-0 text-ink-3" aria-hidden="true" />
                                                <span className="truncate">
                                                    {g.expires_at
                                                        ? i18nT("expires", { value0: (formatDistanceToNow(new Date(g.expires_at), { addSuffix: true })) })
                                                        : i18nT("doesnTExpire")}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                                {href && (
                                    <Button asChild variant="ghost" size="sm">
                                        <a href={href} target="_blank" rel="noopener noreferrer" title={i18nT("openThis", { value0: (meta.label.toLowerCase()) })}>
                                            {/* The glyph alone on a phone, so the row's words keep their room. */}
                                            <ExternalLink aria-hidden="true" /> <span className="max-sm:sr-only">{i18nT("open")}</span>
                                        </a>
                                    </Button>
                                )}
                                <Button size="sm" variant="secondary" disabled={revoking === g.id} onClick={() => revoke(g.id)}>
                                    {revoking === g.id ? i18nT("revoking") : i18nT("revoke")}
                                </Button>
                            </div>
                        </li>
                    )
                })}
            </ul>
        )
    }

    return (
        <SettingsSection
            id="security-guests"
            title={i18nT("guestAccess")}
            description={i18nT("membersCanShareOneDoc")}
        >
            <SettingsCard>
                {failed ? (
                    <SettingsCardError what="the guest access setting" onRetry={() => void mutate()} />
                ) : enabled === null ? (
                    <div aria-label={i18nT("loadingTheGuestAccessSetting")} className="contents">
                        <SettingsRowsSkeleton rows={1} />
                    </div>
                ) : (
                    <>
                        <SwitchRow
                            label={i18nT("allowGuestLinks")}
                            description={i18nT("whenOffNoGuestLink")}
                            checked={enabled}
                            disabled={status.state === "saving"}
                            status={status}
                            onChange={toggle}
                        />
                        <SwitchRow
                            className="pl-6"
                            label={i18nT("pagesCanBePublishedTo")}
                            description={i18nT("aViewOnlyDocCan")}
                            checked={enabled && publishOn}
                            disabled={!enabled || publishSave.status.state === "saving"}
                            status={publishSave.status}
                            onChange={(next) => void applyPublish(next)}
                        />
                        <SwitchRow
                            className="pl-6"
                            label={i18nT("personalMeetingRooms")}
                            description={i18nT("oneRoomPerMemberAt")}
                            checked={enabled && roomsOn}
                            disabled={!enabled || roomsSave.status.state === "saving"}
                            status={roomsSave.status}
                            onChange={(next) => void applyRooms(next)}
                        />
                        <div {...reveal(0)} className={`set-row flex min-h-0 items-center py-2.5 ${reveal(0).className}`}>
                            <h3 className="text-xs font-medium text-muted-foreground">
                                {enabled ? i18nT("activeGuestLinks") : i18nT("guestLinksPausedWhileGuest")}
                            </h3>
                        </div>
                        {links}
                    </>
                )}
            </SettingsCard>
        </SettingsSection>
    )
}
