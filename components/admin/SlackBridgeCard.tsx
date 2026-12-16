"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * SlackBridgeCard: keep a Slack channel and a OneCamp channel in one
 * conversation.
 *
 * Teams rarely leave Slack in a day, and a switch that strands half the team
 * in the old tool does not happen at all. With a channel linked, what someone
 * writes in Slack appears in OneCamp under their name, and what someone writes
 * in OneCamp appears in Slack under theirs. Thread replies, edits and
 * deletions follow. Slack people need no OneCamp account.
 *
 * Setup is two steps because Slack requires the workspace admin to create and
 * install the app themselves: the server hands us a manifest link that opens
 * Slack's "create app" page already filled in.
 *
 * A connection card like its neighbours on the Integrations tab (design v3,
 * A18). Unlinking a channel and disconnecting (behind ⋯) both ask first:
 * each stops messages crossing over.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ErrorState } from "@/components/ui/error-state"
import { sectionActionClass } from "@/components/ui/settingsSection"
import { cn } from "@/lib/utils/helpers/cn"
import { BridgeMarks, ConnectionBanner, ConnectionNote, ConnectionSkeleton } from "@/components/admin/integrationParts"
import { ConnectionCard, RowMenu, StateWord } from "@/components/admin/connectParts"
import { Copy, ExternalLink, Link2, Loader2, Unlink } from "@/lib/icons"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { useEveryChannel } from "@/components/admin/useEveryChannel"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { saidHere } from "@/lib/http/saidHere"
import {
    connectSlackBridge,
    disconnectSlackBridge,
    getSlackBridge,
    linkableChannels,
    linkSlackChannel,
    listSlackChannels,
    slackChannelLabel,
    unlinkSlackChannel,
    type SlackBridgeLink,
    type SlackBridgeStatus,
    type SlackChannel,
} from "@/services/slackBridgeService"

/** What the bridge does, said once inside its card. */
const INTRO =
    "Keep a Slack channel and a OneCamp channel in one conversation while your team moves over. Messages, thread replies, edits and deletions go both ways, each under the name of the person who wrote it. People in Slack don't need a OneCamp account or a seat."

const SlackBridgeCard: React.FC = () => {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const confirm = useConfirm()
    const [status, setStatus] = useState<SlackBridgeStatus | null>(null)
    const [loadFailed, setLoadFailed] = useState(false)
    const [loadError, setLoadError] = useState("")
    const [retrying, setRetrying] = useState(false)
    const [token, setToken] = useState("")
    const [secret, setSecret] = useState("")
    const [busy, setBusy] = useState("") // "connect", "disconnect", "link", or the id of a link being removed
    const [formError, setFormError] = useState("")
    const [slackChannels, setSlackChannels] = useState<SlackChannel[] | null>(null)
    const [slackChannelsError, setSlackChannelsError] = useState("")
    const [pickSlack, setPickSlack] = useState("")
    const [pickOneCamp, setPickOneCamp] = useState("")

    // Every channel, not the list's first page of 20 (useEveryChannel).
    const { channels } = useEveryChannel(!!status?.connected)

    const load = useCallback(async () => {
        try {
            setStatus(await getSlackBridge())
            setLoadFailed(false)
        } catch (e) {
            setLoadError(apiErrorMessage(e))
            setLoadFailed(true)
        }
    }, [])

    const loadSlackChannels = useCallback(async () => {
        setSlackChannelsError("")
        try {
            setSlackChannels(await listSlackChannels())
        } catch (e) {
            setSlackChannels([])
            setSlackChannelsError(apiErrorMessage(e, "Couldn't list your Slack channels."))
        }
    }, [])

    useEffect(() => {
        void load()
    }, [load])

    useEffect(() => {
        if (status?.connected) void loadSlackChannels()
    }, [status?.connected, loadSlackChannels])

    const oneCampChoices = useMemo(
        () => linkableChannels(channels, status?.links ?? []),
        [channels, status?.links],
    )

    const copy = useCallback(
        async (text: string, what: string) => {
            try {
                await navigator.clipboard.writeText(text)
                toast({ title: i18nT("copied"), description: what })
            } catch {
                toast({ title: i18nT("couldnTCopy"), description: i18nT("selectTheTextAndCopy"), variant: "destructive" })
            }
        },
        [toast],
    )

    const connect = async () => {
        setBusy("connect")
        setFormError("")
        try {
            setStatus(await connectSlackBridge(token, secret))
            setToken("")
            setSecret("")
            toast({ title: i18nT("slackConnected"), description: i18nT("nowLinkASlackChannel") })
        } catch (e) {
            setFormError(saidHere(e, "Couldn't connect Slack."))
        } finally {
            setBusy("")
        }
    }

    const disconnect = async () => {
        setBusy("disconnect")
        try {
            await disconnectSlackBridge()
            setSlackChannels(null)
            await load()
            toast({ title: i18nT("slackDisconnected"), description: i18nT("messagesAlreadyBridgedStayIn") })
        } catch (e) {
            toast({
                title: i18nT("couldnTDisconnectSlack"),
                description: saidHere(e, i18nT("tryAgainInAMoment")),
                variant: "destructive",
            })
        } finally {
            setBusy("")
        }
    }

    const askDisconnect = () =>
        confirm({
            title: i18nT("disconnectSlack"),
            description:
                i18nT("everyLinkedChannelStopsBridging"),
            confirmText: i18nT("disconnectSlack2"),
            destructive: true,
            onConfirm: () => void disconnect(),
        })

    const link = async () => {
        setBusy("link")
        setFormError("")
        try {
            const created = await linkSlackChannel(pickSlack, pickOneCamp)
            setPickSlack("")
            setPickOneCamp("")
            await Promise.all([load(), loadSlackChannels()])
            toast({
                title: i18nT("channelsLinked"),
                description: `#${created.slack_channel_name} in Slack and #${created.channel_name} here now share one conversation.`,
            })
        } catch (e) {
            setFormError(saidHere(e, "Couldn't link those channels."))
        } finally {
            setBusy("")
        }
    }

    const unlink = async (id: string) => {
        setBusy(id)
        try {
            await unlinkSlackChannel(id)
            await Promise.all([load(), loadSlackChannels()])
            toast({ title: i18nT("channelsUnlinked"), description: i18nT("pastMessagesStayWhereThey") })
        } catch (e) {
            toast({
                title: i18nT("couldnTUnlinkTheChannels"),
                description: saidHere(e, i18nT("tryAgainInAMoment")),
                variant: "destructive",
            })
        } finally {
            setBusy("")
        }
    }

    const askUnlink = (l: SlackBridgeLink) =>
        confirm({
            title: i18nT("unlinkTheChannel", { value0: (l.slack_channel_name) }),
            description: i18nT("messagesStopGoingBetweenIn", { value0: (l.slack_channel_name), value1: ((l.channel_name ? `#${l.channel_name}` : i18nT("messagesStopGoingBetweenInTheDeletedChannel"))) }),
            confirmText: i18nT("unlinkChannel"),
            destructive: true,
            onConfirm: () => void unlink(l.id),
        })

    let body: React.ReactNode
    if (!status && loadFailed) {
        body = (
            <div className="cx-int-note">
                <ErrorState
                    compact
                    subject="the Slack bridge"
                    subjectKey="errorLoadTheSlackBridge"
                    detail={loadError || undefined}
                    retrying={retrying}
                    onRetry={() => {
                        setRetrying(true)
                        void load().finally(() => setRetrying(false))
                    }}
                />
            </div>
        )
    } else if (!status) {
        body = <ConnectionSkeleton label={i18nT("loadingTheSlackBridge")} />
    } else if (!status.connected) {
        // Two steps as two rows of the card: Slack needs its workspace admin
        // to create and install the app before there is anything to paste.
        body = (
            <>
                <ConnectionNote>{INTRO} {i18nT("twoStepsCreateTheApp")}</ConnectionNote>
                <ol>
                    <li className="cx-int-step space-y-2">
                        <h3 className="text-sm font-medium">{i18nT("t1CreateTheAppIn")}</h3>
                        <p className="text-xs text-muted-foreground text-pretty">
                            {i18nT("slackOpensWithEverythingFilled")}{" "}
                            <span className="font-medium text-foreground">{i18nT("installToWorkspace")}</span>.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button asChild variant="secondary" size="sm" className={sectionActionClass}>
                                <a href={status.manifest_url} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink aria-hidden="true" /> {i18nT("createTheAppInSlack")}</a>
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                className={sectionActionClass}
                                onClick={() => void copy(status.manifest, "Paste it under “From a manifest” in Slack.")}
                            >
                                <Copy aria-hidden="true" /> {i18nT("copyTheManifest")}</Button>
                        </div>
                    </li>
                    <li className="cx-int-step space-y-3">
                        <h3 className="text-sm font-medium">{i18nT("t2PasteTheAppS")}</h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="slack-bot-token" className="text-xs text-muted-foreground">
                                    {i18nT("botToken")}</Label>
                                {/* new-password: a browser never fills the admin's own
                                    saved password into a key field. */}
                                <Input
                                    id="slack-bot-token"
                                    type="password"
                                    autoComplete="new-password"
                                    spellCheck={false}
                                    placeholder="xoxb-…"
                                    value={token}
                                    onChange={(e) => setToken(e.target.value)}
                                    aria-describedby="slack-bot-token-help"
                                    className="h-8"
                                />
                                <p id="slack-bot-token-help" className="text-xs text-muted-foreground">
                                    {i18nT("inSlackUnderOAuthPermissions")}</p>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="slack-signing-secret" className="text-xs text-muted-foreground">
                                    {i18nT("signingSecret")}</Label>
                                <Input
                                    id="slack-signing-secret"
                                    type="password"
                                    autoComplete="new-password"
                                    spellCheck={false}
                                    value={secret}
                                    onChange={(e) => setSecret(e.target.value)}
                                    aria-describedby="slack-signing-secret-help"
                                    className="h-8"
                                />
                                <p id="slack-signing-secret-help" className="text-xs text-muted-foreground">
                                    {i18nT("inSlackUnderBasicInformation")}</p>
                            </div>
                        </div>
                        {formError && (
                            <p role="alert" className="text-sm text-danger-ink">
                                {formError}
                            </p>
                        )}
                        {/* The one filled button here: the step that connects. */}
                        <Button
                            size="sm"
                            className={cn(sectionActionClass, "w-fit")}
                            onClick={() => void connect()}
                            disabled={!token.trim() || !secret.trim()} busy={busy === "connect"}
                        >
                            {i18nT("connectSlack")}</Button>
                        <p className="text-xs text-muted-foreground">
                            {i18nT("slackDeliversMessagesTo")}{" "}
                            <code className="break-all rounded-sm bg-sunken px-1 py-0.5 font-mono">{status.events_url}</code>{i18nT("theManifestSetsThisFor")}</p>
                    </li>
                </ol>
            </>
        )
    } else {
        body = (
            <>
                {status.last_error && <ConnectionBanner tone="danger">{status.last_error}</ConnectionBanner>}

                <div>
                    <h3 id="slack-linked-channels" className="cx-int-subhead">{i18nT("linkedChannels")}</h3>
                    {status.links.length === 0 ? (
                        <ConnectionNote className="pt-0">{i18nT("noneYetLinkYourFirst")}</ConnectionNote>
                    ) : (
                        <ul aria-labelledby="slack-linked-channels">
                            {status.links.map((l) => (
                                <li key={l.id} data-linked-row="" className="cx-linked">
                                    <Link2 aria-hidden="true" className="cx-linked-glyph" />
                                    <p className="min-w-0 flex-1 truncate text-sm">
                                        <span className="text-muted-foreground">Slack</span>{" "}
                                        <span className="font-medium">#{l.slack_channel_name}</span>
                                        <span className="mx-2 text-ink-3" aria-hidden="true">⇄</span>
                                        <span className="sr-only"> {i18nT("linkedWith")}{" "}</span>
                                        <span className="text-muted-foreground">OneCamp</span>{" "}
                                        {l.channel_name ? (
                                            <span className="font-medium">#{l.channel_name}</span>
                                        ) : (
                                            <span className="text-muted-foreground">{i18nT("aDeletedChannel")}</span>
                                        )}
                                    </p>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-11 shrink-0 md:size-8"
                                        onClick={() => askUnlink(l)}
                                        disabled={busy === l.id}
                                        aria-label={i18nT("unlink2", { value0: (l.slack_channel_name) })}
                                    >
                                        {busy === l.id ? (
                                            <Loader2 className="animate-spin" aria-hidden="true" />
                                        ) : (
                                            <Unlink aria-hidden="true" />
                                        )}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="cx-int-step space-y-2">
                    <h3 className="text-sm font-medium">{i18nT("linkAChannel")}</h3>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <div className="space-y-1.5">
                            <Label htmlFor="slack-link-slack" className="text-xs text-muted-foreground">
                                {i18nT("slackChannel")}</Label>
                            <Select value={pickSlack} onValueChange={setPickSlack}>
                                <SelectTrigger id="slack-link-slack" className="h-11 md:h-8">
                                    <SelectValue placeholder={slackChannels === null ? i18nT("loadingSlackChannels") : i18nT("chooseAChannel")} />
                                </SelectTrigger>
                                <SelectContent>
                                    {slackChannels?.length === 0 && (
                                        <div className="px-2 py-3 text-center text-sm text-muted-foreground">{i18nT("noChannelsLeftToLink")}</div>
                                    )}
                                    {slackChannels?.map((c) => (
                                        <SelectItem key={c.id} value={c.id} disabled={c.is_private && !c.is_member}>
                                            {slackChannelLabel(c)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="slack-link-onecamp" className="text-xs text-muted-foreground">
                                {i18nT("oneCampChannel")}</Label>
                            <Select value={pickOneCamp} onValueChange={setPickOneCamp}>
                                <SelectTrigger id="slack-link-onecamp" className="h-11 md:h-8">
                                    <SelectValue placeholder={i18nT("chooseAChannel")} />
                                </SelectTrigger>
                                <SelectContent>
                                    {oneCampChoices.length === 0 && (
                                        <div className="px-2 py-3 text-center text-sm text-muted-foreground">{i18nT("noChannelsLeftToLink")}</div>
                                    )}
                                    {oneCampChoices.map((c) => (
                                        <SelectItem key={c.ch_uuid} value={c.ch_uuid}>
                                            #{c.ch_name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <Button
                            size="sm"
                            className={sectionActionClass}
                            onClick={() => void link()}
                            disabled={!pickSlack || !pickOneCamp} busy={busy === "link"}
                        >
                            {i18nT("link2")}</Button>
                    </div>
                    {slackChannelsError && <p className="text-sm text-danger-ink">{slackChannelsError}</p>}
                    {formError && (
                        <p role="alert" className="text-sm text-danger-ink">
                            {formError}
                        </p>
                    )}
                    <p className="text-xs text-muted-foreground text-pretty">
                        {i18nT("everyoneInTheSlackChannel")}</p>
                </div>
            </>
        )
    }

    const connected = !!status?.connected
    return (
        // A connection card (design v3, A18) with the bridge's two marks: the
        // dot between them travels while a channel is linked.
        <ConnectionCard
            id="integrations-slack"
            level={2}
            mark={<BridgeMarks syncing={connected && (status?.links.length ?? 0) > 0} />}
            name="Slack bridge"
            state={
                status ? (
                    <StateWord tone={connected ? "success" : "neutral"}>
                        {connected ? i18nT("connectedTo2", { value0: (status.team_name || i18nT("connectedTo2Slack")) }) : i18nT("notConnected")}
                    </StateWord>
                ) : null
            }
            action={
                connected ? (
                    <RowMenu
                        label={i18nT("slackBridgeActions")}
                        items={[{ label: i18nT("disconnectSlack2"), icon: Unlink, destructive: true, disabled: busy === "disconnect", onSelect: askDisconnect }]}
                    />
                ) : null
            }
        >
            {connected && <ConnectionNote>{INTRO}</ConnectionNote>}
            {body}
        </ConnectionCard>
    )
}

export default SlackBridgeCard
