"use client"
import { useTranslation } from "@/lib/utils/i18n";

// ConnectorsCard — the user-facing connector directory. Each connector lets the
// workspace AI read and (with confirmation) act on the user's external account.
// We surface exactly what each connector can see/do (read vs write permissions)
// so consent is informed, and connect/disconnect is one click.
//
// The page's header (app/app/settings/connectors) names the section and says
// what connecting does; this is the list under it.
//
// Design v3 (admin §S3): each connector is a connection card, as on the
// Integrations tab: its neutral mark, its name, a dot and a word, and Connect
// (the one primary) or ⋯ with Disconnect behind a confirm. A connected card
// shows the account it reads from; a connection the provider stopped
// accepting shows a sun row with Reconnect. A provider is never a hue.

import React, { useCallback, useEffect, useState } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { DEMO_ACCOUNTS_LINE, useDemoVisitor } from "@/hooks/useDemoVisitor"
import { Calendar, Eye, Loader2, Mail, ShieldCheck, Unlink, type LucideIcon } from "@/lib/icons"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Skeleton } from "@/components/ui/skeleton"
import { SpotPlug } from "@/components/ui/graphics/spots"
import type { CampHue } from "@/lib/campHue"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { saysWriteFailure } from "@/lib/http/writeSaid"
import { listConnectors, startConnect, disconnectConnector } from "@/services/connectorService"
import type { ConnectorStatus } from "@/types/connector"
import { ConnectionCard, RowMenu, SourceMark, StateWord } from "@/components/admin/connectParts"
import { ConnectionBanner, markConnecting, useConnectMorph } from "@/components/admin/integrationParts"

/** Gmail and Google Calendar share an initial, so each has its kind's glyph. */
const GLYPHS: Record<string, LucideIcon> = { gmail: Mail, calendar: Calendar }

/** The section's hue (lib/settingsSections), for the list's empty state. */
const SECTION_HUE: CampHue = "lake"

/**
 * What the server may add to a connector's status: the account it reads from,
 * when it was connected, and whether the provider stopped accepting our
 * access. Drawn only when present; the backend doesn't send them yet.
 */
type ConnectorView = ConnectorStatus & {
    account?: string
    connected_at?: string
    failing?: boolean
}

/** "Connected 3 Oct". */
export function connectedOn(iso?: string, t?: (key: string, options?: { defaultValue?: string; value0?: string }) => string): string | null {
    if (!iso) return null
    const d = new Date(iso)
    if (Number.isNaN(d.getTime()) || d.getFullYear() < 1971) return null
    const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    return t ? t("connectedOnDate", { value0: date }) : `Connected ${date}`
}

/** The list's cards while it loads: a header row each, in a card's shape. */
function LoadingRows() {
      const { t: i18nT } = useTranslation();
    
    return (
        <div role="status" aria-label={i18nT("loadingYourConnectors")} className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} aria-hidden="true" className="cx-conn">
                    <div className="cx-conn-head">
                        <Skeleton className="ml-1 size-8 shrink-0 rounded-[9px]" />
                        <Skeleton className={i % 2 ? "h-3.5 w-24" : "h-3.5 w-32"} />
                        <Skeleton className="ml-auto h-7 w-20 shrink-0" />
                    </div>
                    <div className="cx-int-note space-y-2">
                        <Skeleton className="h-3 w-3/4" />
                    </div>
                </div>
            ))}
        </div>
    )
}

/** The account a connected card reads from: a 20px mark, the address, and when. */
function AccountChip({ c }: { c: ConnectorView }) {
    const { t: i18nT } = useTranslation()
    const when = connectedOn(c.connected_at, i18nT)
    if (!c.account && !when) return null
    return (
        <span data-account-chip="" className="cx-int-account">
            <SourceMark vendor={c.icon_key} name={c.name} glyph={GLYPHS[c.icon_key]} size={20} />
            {c.account && <span className="min-w-0 truncate font-medium text-foreground">{c.account}</span>}
            {when && <span className="shrink-0 text-muted-foreground">{when}</span>}
        </span>
    )
}

function ConnectorCard({
    c,
    busy,
    returned,
    onConnect,
    onDisconnect,
}: {
    c: ConnectorView
    busy: boolean
    returned: boolean
    onConnect: () => void
    onDisconnect: () => void
}) {
      const { t: i18nT } = useTranslation();
    
    const morph = useConnectMorph(`connector:${c.id}`, c.connected, returned)
    // Secondary: one primary per view (DESIGN_V3 §3.4), and the page lists
    // three of these (QA SH-12: three orange Connect buttons).
    const connectButton = (label = i18nT("connect")) => (
        <Button variant="secondary" size="sm" className="h-11 md:h-7" aria-label={`${label} ${c.name}`} onClick={onConnect} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {label}
        </Button>
    )
    return (
        <ConnectionCard
            level={2}
            aria-label={c.name}
            mark={<SourceMark vendor={c.icon_key} name={c.name} glyph={GLYPHS[c.icon_key]} />}
            name={c.name}
            state={
                c.connected && c.failing ? (
                    <StateWord tone="warning">{i18nT("needsAttention")}</StateWord>
                ) : (
                    <StateWord tone={morph.tone} className={morph.morphing ? "cx-int-morph" : undefined}>
                        {c.connected ? i18nT("connected") : i18nT("notConnected")}
                    </StateWord>
                )
            }
            action={
                c.connected ? (
                    <RowMenu
                        label={i18nT("actions2", { value0: (c.name) })}
                        items={[{ label: i18nT("disconnect2", { value0: (c.name) }), icon: Unlink, destructive: true, disabled: busy, onSelect: onDisconnect }]}
                    />
                ) : (
                    connectButton()
                )
            }
        >
            {c.connected && c.failing && (
                <ConnectionBanner action={connectButton(i18nT("reconnect"))}>
                    {c.name} {i18nT("stoppedAcceptingOurAccess")}</ConnectionBanner>
            )}
            <div data-connector={c.id} className="cx-int-note space-y-2">
                {c.connected && <AccountChip c={c} />}
                <p className="text-xs text-muted-foreground text-pretty">{c.description}</p>
                <ul className="space-y-0.5">
                    {c.permissions.map((p, i) => (
                        <li key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            {p.capability === "write"
                                ? <ShieldCheck className="size-3.5 shrink-0 text-warning-ink" aria-hidden="true" />
                                : <Eye className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />}
                            {p.description}
                        </li>
                    ))}
                </ul>
            </div>
        </ConnectionCard>
    )
}

/**
 * The member's connectors. The demo's shared visitor is told why there are
 * none to connect instead: the demo connects nobody's own accounts, and
 * refused every Connect (QA SH-07, NoPersonalAccountsInDemo).
 */
export default function ConnectorsCard() {
    const demoVisitor = useDemoVisitor()
    if (demoVisitor) {
        return (
            <p data-demo-keeps="accounts" className="text-ui-sm text-ink-2 text-pretty">
                {DEMO_ACCOUNTS_LINE}
            </p>
        )
    }
    return <ConnectorList />
}

function ConnectorList() {
      const { t: i18nT } = useTranslation();
    
    const { data: connectors, error, isLoading, mutate } = useSWR("user-connectors", listConnectors, {
        revalidateOnFocus: false,
    })
    const isError = !!error
    const confirm = useConfirm()
    const [busyId, setBusyId] = useState<string | null>(null)
    // Back from a provider's sign-in: the connected card's dot morphs once.
    const [returned, setReturned] = useState(false)

    // Surface the OAuth callback result (?connector=success|error) as a toast.
    useEffect(() => {
        if (typeof window === "undefined") return
        const params = new URLSearchParams(window.location.search)
        const status = params.get("connector")
        if (status === "success") {
            toast({ title: i18nT("connected"), description: i18nT("yourAccountIsNowConnected"), tone: "success" })
            setReturned(true)
            mutate()
        } else if (status === "error") {
            toast({
                title: i18nT("couldnTConnectYourAccount"),
                description: i18nT("signInDidnTFinish"),
                variant: "destructive",
            })
        }
        if (status) {
            window.history.replaceState({}, document.title, window.location.pathname)
        }
    }, [mutate, i18nT])

    const handleConnect = useCallback(async (c: ConnectorStatus) => {
        setBusyId(c.id)
        try {
            markConnecting(`connector:${c.id}`)
            await startConnect(c.id) // redirects away on success
        } catch (e) {
            setBusyId(null)
            toast({
                title: i18nT("couldnTConnectName", { value0: c.name }),
                description: apiErrorMessage(e, i18nT("connectorMayNotBeSetUp", { value0: c.name })),
                variant: "destructive",
            })
        }
    }, [i18nT])

    const disconnect = useCallback(
        async (c: ConnectorStatus) => {
            setBusyId(c.id)
            try {
                await disconnectConnector(c.id)
                toast({ title: i18nT("disconnected", { value0: (c.name) }) })
                mutate()
            } catch (e) {
                saysWriteFailure(e)
                toast({
                    title: i18nT("couldnTDisconnect", { value0: (c.name) }),
                    description: apiErrorMessage(e, i18nT("tryAgainInAMoment")),
                    variant: "destructive",
                })
            } finally {
                setBusyId(null)
            }
        },
        [mutate, i18nT],
    )

    const askDisconnect = (c: ConnectorStatus) =>
        confirm({
            title: i18nT("disconnectYourAccount", { value0: (c.name) }),
            description: i18nT("theAIWillNoLonger", { value0: (c.name) }),
            confirmText: i18nT("disconnectAccount"),
            destructive: true,
            onConfirm: () => void disconnect(c),
        })

    return (
        <div className="flex flex-col">
            {isLoading ? (
                <LoadingRows />
            ) : isError ? (
                // Before the empty case: a failed request is not a server with
                // nothing to connect, which is what it used to say.
                <ErrorState subject="your connectors" subjectKey="errorLoadYourConnectors" onRetry={() => void mutate()} />
            ) : !connectors || connectors.length === 0 ? (
                <EmptyState
                    tone="accent"
                    illustration={<SpotPlug hue={SECTION_HUE} />}
                    title={i18nT("noConnectorsAreSetUp")}
                    description={i18nT("theyAppearHereOnceAn")}
                />
            ) : (
                <div className="space-y-3">
                    {(connectors as ConnectorView[]).map((c) => (
                        <ConnectorCard
                            key={c.id}
                            c={c}
                            busy={busyId === c.id}
                            returned={returned}
                            onConnect={() => void handleConnect(c)}
                            onDisconnect={() => askDisconnect(c)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}
