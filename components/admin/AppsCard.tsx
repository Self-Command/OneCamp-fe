"use client"
import { useTranslation } from "@/lib/utils/i18n";

// AppsCard — the admin app directory. Install/configure third-party apps that
// provide slash commands (Giphy, Zoom, Jira, custom bots, …). Secrets are
// write-only: the API never returns them, the UI only shows "configured"
// state, matching the AI-provider and webhook security model.

import React, { useCallback, useEffect, useId, useRef, useState } from "react"
import useSWR from "swr"
import { appMutate as globalMutate } from "@/lib/swrMutate"
import { Button } from "@/components/ui/button"
import { InstantSwitch } from "@/components/ui/instantSwitch"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Field } from "@/components/ui/field"
import { ErrorState } from "@/components/ui/error-state"
import {
    Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/components/ui/sheet"
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { useSecretReentry } from "@/hooks/useSecretReentry"
import { useConfirm } from "@/hooks/useConfirm"
import { Plus, Trash2, Check, X, Upload, Loader2, ImageIcon, Pencil, Key } from "@/lib/icons"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { SettingsSection, sectionActionClass } from "@/components/ui/settingsSection"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { StatusWord } from "@/components/ui/statusWord"
import {
    listApps, createApp, updateApp, deleteApp, setAppEnabled, disconnectApp, startOAuthInstall, getApp, testApp,
} from "@/services/appService"
import { useUploadFile } from "@/hooks/useUploadFile"
import MarketplaceCard from "@/components/admin/MarketplaceCard"
import AppIcon from "@/components/admin/AppIcon"
import AppAccessSheet from "@/components/admin/AppAccessSheet"
import { CommandChip } from "@/components/admin/appParts"
import type { AppView, AppCommandInput, CreateAppRequest } from "@/types/app"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { saidHere } from "@/lib/http/saidHere"
import { cn } from "@/lib/utils/helpers/cn"
import { ADMIN_GROUP_HUE } from "@/components/admin/adminHues"
import { SpotPlug } from "@/components/ui/graphics"

const KIND_LABEL_KEYS: Record<string, string> = {
    builtin: "appKindBuiltIn",
    external: "external",
    oauth: "appKindOAuth",
}

const KIND_OPTIONS = [
    { value: "external", labelKey: "external" },
    { value: "oauth", labelKey: "appKindOAuth" },
] as const

/**
 * One installed app's row while the list loads, in a loaded row's shape: the
 * icon, the name and its line, the switch and two buttons. A block of generic
 * 40px lines used to stand in for it.
 */
function AppRowSkeleton() {
    return (
        <div data-app-skeleton-row="" aria-hidden="true" className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-9 shrink-0 rounded-[10px]" />
            <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-56 max-w-full" />
            </div>
            <div className="hidden shrink-0 items-center gap-1 sm:flex">
                <Skeleton className="mr-1 h-5 w-9 rounded-full" />
                <Skeleton className="size-8 rounded-md" />
                <Skeleton className="size-8 rounded-md" />
            </div>
        </div>
    )
}

export default function AppsCard() {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const confirm = useConfirm()
    const { data: apps, isLoading, error, mutate } = useSWR("admin-apps", listApps, { revalidateOnFocus: false })

    const [createOpen, setCreateOpen] = useState(false)
    const [editApp, setEditApp] = useState<AppView | null>(null)
    // The app whose access (its user, scopes, places and tokens) is open.
    const [accessApp, setAccessApp] = useState<AppView | null>(null)
    const [confirmDelete, setConfirmDelete] = useState<AppView | null>(null)
    const [busy, setBusy] = useState(false)

    // Surface OAuth callback result (?oauth=success|error) as a toast.
    useEffect(() => {
        if (typeof window === "undefined") return
        const params = new URLSearchParams(window.location.search)
        const oauth = params.get("oauth")
        if (oauth === "success") {
            toast({ title: i18nT("appConnected"), description: i18nT("appConnectedDesc") })
            mutate()
        } else if (oauth === "error") {
            toast({ title: i18nT("appConnectFailed"), description: i18nT("appConnectFailedDesc"), variant: "destructive" })
        }
        if (oauth) {
            const clean = window.location.pathname + "?tab=apps"
            window.history.replaceState({}, document.title, clean)
        }
    }, [toast, mutate, i18nT])

    // A failure rejects, so the switch springs back and its row says why, once
    // ("Not saved. <why>": InstantSwitch). It also raised a toast of its own
    // here, beside the shared one (V-397).
    const handleToggle = useCallback(async (app: AppView, enabled: boolean) => {
        await setAppEnabled(app.id, enabled)
        void mutate()
    }, [mutate])

    const handleDelete = useCallback(async () => {
        if (!confirmDelete) return
        setBusy(true)
        try {
            await deleteApp(confirmDelete.id)
            toast({ title: i18nT("appRemoved") })
            setConfirmDelete(null)
            mutate()
            globalMutate("admin-marketplace")
        } catch (e) {
            toast({ title: i18nT("appRemoveFailed", { name: confirmDelete.name }), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
            setBusy(false)
        }
    }, [confirmDelete, mutate, toast])

    // Disconnecting ends the app's access to its provider account, so it asks
    // first and says what stops. It used to happen on one click.
    const handleDisconnect = (app: AppView) =>
        confirm({
            title: i18nT("disconnectTheApp", { value0: (app.name) }),
            description: i18nT("itsCommandsStopWorkingUntil", { value0: (app.name) }),
            confirmText: i18nT("disconnectApp"),
            destructive: true,
            onConfirm: async () => {
                try {
                    await disconnectApp(app.id)
                    mutate()
                } catch (e) {
                    toast({ title: i18nT("couldnTDisconnect", { value0: (app.name) }), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
                }
            },
        })

    const installedApps = apps ?? []

    return (
        // One section like every other admin tab: an h2 and its action on the
        // title's row. Installed apps first, the shorter list and the one an
        // admin comes back to manage; it used to sit under the whole
        // directory, a long scroll down. The directory follows, to add more.
        <SettingsSection
            title={i18nT("apps")}
            description={i18nT("appsAddSlashCommandsLike")}
            action={
                // Outline: the directory is the main way in, one click per app;
                // this is for an app of your own.
                <Button onClick={() => setCreateOpen(true)} size="sm" variant="outline" className={cn(sectionActionClass, "gap-1.5")}>
                    <Plus className="h-4 w-4" /> {i18nT("addYourOwnApp")}</Button>
            }
        >
            <div className="space-y-8">
                <SettingsSection level={3} title={i18nT("installedApps")}>
                    {isLoading ? (
                        <div role="status" aria-label={i18nT("loadingTheInstalledApps")} className="set-card cx-app-list">
                            {[0, 1, 2].map((i) => <AppRowSkeleton key={i} />)}
                        </div>
                    ) : error ? (
                        // Before the empty case: a failed read said "No apps installed yet".
                        <ErrorState compact subject="the installed apps" subjectKey="errorLoadTheInstalledApps" detail={apiErrorMessage(error) || undefined} onRetry={() => void mutate()} />
                    ) : installedApps.length === 0 ? (
                        <EmptyState
                            illustration={<SpotPlug hue={ADMIN_GROUP_HUE.connections} />}
                            title={i18nT("noAppsInstalledYet")}
                            description={i18nT("installOneFromTheDirectory")}
                        />
                    ) : (
                        <div className="set-card cx-app-list">
                            {installedApps.map((app) => (
                                <AppRow
                                    key={app.id}
                                    app={app}
                                    onToggle={handleToggle}
                                    onEdit={() => setEditApp(app)}
                                    onAccess={() => setAccessApp(app)}
                                    onDelete={() => setConfirmDelete(app)}
                                    onConnect={() => startOAuthInstall(app.id)}
                                    onDisconnect={() => handleDisconnect(app)}
                                />
                            ))}
                        </div>
                    )}
                </SettingsSection>

                {/* The curated one-click directory: the primary way to add apps.
                    "Add your own app" covers custom ones. */}
                <MarketplaceCard
                    onConfigure={async (appId) => {
                        const app = await getApp(appId)
                        if (app) setEditApp(app)
                    }}
                    onChanged={() => mutate()}
                />
            </div>

            {createOpen && (
                <AppEditor
                    onClose={() => setCreateOpen(false)}
                    onSaved={() => { setCreateOpen(false); mutate(); globalMutate("admin-marketplace") }}
                />
            )}
            {accessApp && (
                <AppAccessSheet appId={accessApp.id} appName={accessApp.name} onClose={() => setAccessApp(null)} />
            )}
            {editApp && (
                <AppEditor
                    app={editApp}
                    onClose={() => setEditApp(null)}
                    onSaved={() => { setEditApp(null); mutate(); globalMutate("admin-marketplace") }}
                />
            )}

            <Dialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{i18nT("remove")}{" "}{confirmDelete?.name}?</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">
                        {i18nT("thisRemovesTheAppIts")}</p>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setConfirmDelete(null)}>{i18nT("cancel")}</Button>
                        <Button variant="destructive" onClick={handleDelete} disabled={busy}>
                            {busy ? i18nT("removing") : i18nT("removeApp")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </SettingsSection>
    )
}

function AppRow({
    app, onToggle, onEdit, onAccess, onDelete, onConnect, onDisconnect,
}: {
    app: AppView
    onToggle: (app: AppView, enabled: boolean) => Promise<unknown>
    onEdit: () => void
    onAccess: () => void
    onDelete: () => void
    onConnect: () => void
    onDisconnect: () => void
}) {
      const { t: i18nT } = useTranslation();
    
    return (
        // Below sm the controls fold under the words, so four controls never
        // squeeze the name and its line into a hundred pixels at 390.
        <div data-app-row="" className="flex items-start gap-3 px-4 py-3 sm:items-center">
            <AppIcon src={app.icon_url} alt={app.name} size="sm" />
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="truncate text-sm font-medium">{app.name}</span>
                    <span className="text-xs text-muted-foreground">{KIND_LABEL_KEYS[app.kind] ? i18nT(KIND_LABEL_KEYS[app.kind]) : app.kind}</span>
                    {app.kind === "oauth" && (
                        <StatusWord tone={app.is_connected ? "success" : "neutral"} className="text-xs">{app.is_connected ? i18nT("connected") : i18nT("notConnected")}</StatusWord>
                    )}
                    {app.has_api_key && <StatusWord tone="success" className="text-xs">{i18nT("keySet2")}</StatusWord>}
                </div>
                {app.description && <p className="text-xs text-muted-foreground truncate mt-0.5">{app.description}</p>}
                {(app.commands?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                        {(app.commands || []).slice(0, 6).map((c) => (
                            <CommandChip key={c.id} command={c.command} />
                        ))}
                    </div>
                )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
                {app.kind === "oauth" && (
                    app.is_connected
                        ? <Button size="sm" variant="ghost" className="mr-1 h-8" onClick={onDisconnect}>{i18nT("disconnect")}</Button>
                        : <Button size="sm" variant="outline" className="mr-1 h-8" onClick={onConnect}>{i18nT("connect")}</Button>
                )}
                <InstantSwitch
                    checked={app.is_enabled}
                    onSave={(v) => onToggle(app, v)}
                    what={(v) => (v ? i18nT("appNameIsOn", { name: app.name }) : i18nT("appNameIsOff", { name: app.name }))}
                    aria-label={i18nT("use2", { value0: (app.name) })}
                    className="mr-1"
                />
                {/* A built-in app is OneCamp's own: it has no tokens of its own to give. */}
                {app.kind !== "builtin" && (
                    <Button size="icon" variant="ghost" className="size-11 md:size-8" onClick={onAccess} aria-label={i18nT("accessAndTokensFor", { value0: (app.name) })} title={i18nT("accessAndTokens")}>
                        <Key className="h-4 w-4" />
                    </Button>
                )}
                <Button size="icon" variant="ghost" className="size-11 md:size-8" onClick={onEdit} aria-label={i18nT("edit2", { value0: (app.name) })}>
                    <Pencil className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" className="size-11 text-danger-ink hover:text-danger-ink md:size-8" onClick={onDelete} aria-label={i18nT("remove2", { value0: (app.name) })}>
                    <Trash2 className="h-4 w-4" />
                </Button>
            </div>
            </div>
        </div>
    )
}

// AppEditor — create or edit an app, including commands and secrets.
function AppEditor({ app, onClose, onSaved }: { app?: AppView; onClose: () => void; onSaved: () => void }) {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const isEdit = !!app
    const [busy, setBusy] = useState(false)
    const [testing, setTesting] = useState(false)
    const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
    const [errors, setErrors] = useState<{ name?: string; slug?: string }>({})
    const nameRef = useRef<HTMLInputElement>(null)
    const slugRef = useRef<HTMLInputElement>(null)
    const kindLabelId = useId()

    const [name, setName] = useState(app?.name ?? "")
    const [slug, setSlug] = useState(app?.slug ?? "")
    const [description, setDescription] = useState(app?.description ?? "")
    const [iconUrl, setIconUrl] = useState(app?.icon_url ?? "")
    const [kind, setKind] = useState<"external" | "oauth">((app?.kind as "external" | "oauth") ?? "external")
    const isBuiltin = app?.kind === "builtin"
    const [handlerUrl, setHandlerUrl] = useState(app?.handler_url ?? "")
    const [apiKey, setApiKey] = useState("")
    const [signingSecret, setSigningSecret] = useState("")

    // OAuth fields: the saved settings, so a save sends them back unchanged
    // rather than the empty fields that used to replace them.
    const [clientId, setClientId] = useState(app?.oauth?.client_id ?? "")
    const [clientSecret, setClientSecret] = useState("")
    const [authUrl, setAuthUrl] = useState(app?.oauth?.auth_url ?? "")
    const [tokenUrl, setTokenUrl] = useState(app?.oauth?.token_url ?? "")
    const [scopes, setScopes] = useState((app?.oauth?.scopes ?? []).join(", "))
    // The saved client secret stays with the token address it was given for,
    // as the server holds it: a new address needs it entered again.
    const secretReentry = useSecretReentry({
        stored: kind === "oauth" && !!app?.has_client_secret,
        entered: clientSecret,
        from: { url: app?.oauth?.token_url ?? "" },
        to: { url: tokenUrl },
        noun: "client secret",
    })

    const [commands, setCommands] = useState<AppCommandInput[]>(
        (app?.commands || []).map((c) => ({
            command: c.command, description: c.description, usage_hint: c.usage_hint,
            exec_mode: c.exec_mode, response_type: c.response_type,
        })) ?? [],
    )

    const addCommand = () => setCommands((cs) => [...cs, { command: "", description: "", exec_mode: "external", response_type: "ephemeral" }])
    const updateCommand = (i: number, patch: Partial<AppCommandInput>) =>
        setCommands((cs) => cs.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))
    const removeCommand = (i: number) => setCommands((cs) => cs.filter((_, idx) => idx !== i))

    const handleSave = async () => {
        // Said under each field, with the cursor on the first: a toast
        // reading "Name and slug are required" was tied to neither.
        const next: typeof errors = {}
        if (!name.trim()) next.name = i18nT("appNameRequired")
        if (!isEdit && !slug.trim()) next.slug = i18nT("appSlugRequired")
        setErrors(next)
        if (next.name) {
            nameRef.current?.focus()
            return
        }
        if (next.slug) {
            slugRef.current?.focus()
            return
        }
        if (!secretReentry.check()) return
        setBusy(true)
        try {
            const oauthConfig = kind === "oauth" ? {
                client_id: clientId,
                client_secret: clientSecret || undefined,
                auth_url: authUrl,
                token_url: tokenUrl,
                scopes: scopes ? scopes.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
            } : undefined

            const secrets: Record<string, string> = {}
            if (apiKey) secrets.api_key = apiKey

            if (isEdit && app) {
                await updateApp(app.id, {
                    name, description, icon_url: iconUrl, handler_url: handlerUrl || undefined,
                    signing_secret: signingSecret || undefined,
                    oauth_config: oauthConfig,
                    secrets: Object.keys(secrets).length ? secrets : undefined,
                    commands,
                })
                toast({ title: i18nT("appUpdated") })
            } else {
                const req: CreateAppRequest = {
                    slug, name, description, icon_url: iconUrl, kind,
                    handler_url: handlerUrl || undefined,
                    signing_secret: signingSecret || undefined,
                    oauth_config: oauthConfig,
                    secrets: Object.keys(secrets).length ? secrets : undefined,
                    commands,
                }
                await createApp(req)
                toast({ title: i18nT("appInstalled") })
            }
            onSaved()
        } catch (e) {
            toast({ title: i18nT("couldnTSaveTheApp"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
            setBusy(false)
        }
    }

    return (
        <Sheet open onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>{isEdit ? i18nT("edit2", { value0: (app?.name) }) : i18nT("addApp")}</SheetTitle>
                    <SheetDescription>
                        {i18nT("configureAnIntegrationAndThe")}</SheetDescription>
                </SheetHeader>

                <div className="space-y-4 py-4">
                    <Field label={i18nT("name")} required error={errors.name}>
                        <Input
                            ref={nameRef}
                            value={name}
                            onChange={(e) => {
                                setName(e.target.value)
                                if (errors.name) setErrors((er) => ({ ...er, name: undefined }))
                            }}
                            placeholder={i18nT("giphy")}
                            autoComplete="off"
                        />
                    </Field>
                    {!isEdit && (
                        <Field label={i18nT("shortName")} required error={errors.slug} help={i18nT("appSlugHelp")}>
                            <Input
                                ref={slugRef}
                                value={slug}
                                onChange={(e) => {
                                    setSlug(e.target.value)
                                    if (errors.slug) setErrors((er) => ({ ...er, slug: undefined }))
                                }}
                                placeholder={i18nT("giphy2")}
                                spellCheck={false}
                                autoComplete="off"
                            />
                        </Field>
                    )}
                    <Field label={i18nT("whatItDoes")}>
                        <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={i18nT("searchAndSendGIFs")} autoComplete="off" />
                    </Field>
                    <IconField value={iconUrl} onChange={setIconUrl} />

                    {!isEdit && (
                        // A choice of one: the app's segmented control. It was a
                        // hand-made pair that marked the choice with the page
                        // colour alone, 1.03:1 against its well.
                        <div className="grid gap-2">
                            <p id={kindLabelId} className="text-sm font-medium">{i18nT("kind")}</p>
                            <SegmentedControl
                                aria-labelledby={kindLabelId}
                                value={kind}
                                onValueChange={setKind}
                                options={KIND_OPTIONS.map((option) => ({ value: option.value, label: i18nT(option.labelKey) }))}
                                className="w-fit"
                            />
                            <p className="text-xs text-muted-foreground">
                                {kind === "oauth"
                                    ? i18nT("eachPersonConnectsTheirOwn")
                                    : i18nT("commandsAreSentToAn")}
                            </p>
                        </div>
                    )}

                    {isBuiltin && (
                        <div className="cx-app-panel p-3 text-xs text-muted-foreground">
                            {i18nT("thisAppIsBuiltInto")}</div>
                    )}

                    {!isBuiltin && (
                        <Field label={i18nT("commandAddress")} help={i18nT("appHandlerHelp")}>
                            <Input value={handlerUrl} onChange={(e) => setHandlerUrl(e.target.value)} placeholder="https://your-app.example.com/commands…" type="url" inputMode="url" spellCheck={false} autoComplete="off" />
                        </Field>
                    )}

                    {/* new-password: a browser must not fill the admin's own
                        saved password into a key field and save it as the app's. */}
                    <Field label={i18nT("aPIKey")} help={app?.has_api_key ? i18nT("appApiKeySavedHelp") : i18nT("appApiKeyStoredEncrypted")}>
                        <Input type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={app?.has_api_key ? i18nT("saved2") : ""} />
                    </Field>

                    {!isBuiltin && (
                        <Field label={i18nT("signingSecret")} help={i18nT("appSigningSecretHelp")}>
                            <Input type="password" autoComplete="new-password" value={signingSecret} onChange={(e) => setSigningSecret(e.target.value)} />
                        </Field>
                    )}

                    {kind === "oauth" && (
                        <section className="cx-app-panel space-y-3 p-3" aria-labelledby={`${kindLabelId}-oauth`}>
                            <h3 id={`${kindLabelId}-oauth`} className="text-sm font-medium">{i18nT("oAuthSettings")}</h3>
                            <Field label={i18nT("clientID")}><Input value={clientId} onChange={(e) => setClientId(e.target.value)} spellCheck={false} autoComplete="off" /></Field>
                            <div className="grid gap-2">
                                <Field label={i18nT("clientSecret")} help={app?.has_client_secret ? i18nT("appClientSecretSavedHelp") : i18nT("appStoredEncrypted")}>
                                    <Input
                                        {...secretReentry.inputProps}
                                        type="password"
                                        autoComplete="new-password"
                                        value={clientSecret}
                                        onChange={(e) => setClientSecret(e.target.value)}
                                        placeholder={secretReentry.placeholder ?? (app?.has_client_secret ? i18nT("saved2") : "")}
                                    />
                                </Field>
                                {secretReentry.note}
                            </div>
                            <Field label={i18nT("signInAddress")}><Input value={authUrl} onChange={(e) => setAuthUrl(e.target.value)} placeholder="https://provider.com/oauth/authorize…" type="url" spellCheck={false} autoComplete="off" /></Field>
                            <Field label={i18nT("tokenAddress")}><Input value={tokenUrl} onChange={(e) => setTokenUrl(e.target.value)} placeholder="https://provider.com/oauth/token…" type="url" spellCheck={false} autoComplete="off" /></Field>
                            <Field label={i18nT("scopes")} help={i18nT("separatedByCommas")}><Input value={scopes} onChange={(e) => setScopes(e.target.value)} placeholder={i18nT("readWrite")} spellCheck={false} autoComplete="off" /></Field>
                        </section>
                    )}

                    <section className="cx-app-panel space-y-3 p-3" aria-labelledby={`${kindLabelId}-commands`}>
                        <div className="flex items-center justify-between">
                            <h3 id={`${kindLabelId}-commands`} className="text-sm font-medium">{i18nT("commands")}</h3>
                            {!isBuiltin && (
                                <Button type="button" size="sm" variant="outline" className="h-8 gap-1" onClick={addCommand}>
                                    <Plus className="h-3 w-3" /> {i18nT("addACommand")}</Button>
                            )}
                        </div>
                        {isBuiltin ? (
                            <div className="flex flex-wrap gap-1.5">
                                {commands.length === 0 && <p className="text-xs text-muted-foreground">{i18nT("noCommands")}</p>}
                                {commands.map((c, i) => (
                                    <CommandChip key={i} command={c.command} hint={c.usage_hint || undefined} />
                                ))}
                                <p className="w-full text-2xs text-muted-foreground/80 mt-1">
                                    {i18nT("builtInCommandsAreProvided")}</p>
                            </div>
                        ) : (
                            <>
                                {commands.length === 0 && <p className="text-xs text-muted-foreground">{i18nT("noCommandsYet")}</p>}
                                {commands.map((c, i) => (
                                    <div key={i} className="flex items-start gap-2">
                                        <div className="flex-1 space-y-1.5">
                                            <div className="flex items-center gap-1">
                                                <span className="text-sm text-muted-foreground">/</span>
                                                <Input aria-label={i18nT("command", { value0: (i + 1) })} value={c.command} onChange={(e) => updateCommand(i, { command: e.target.value })} placeholder={i18nT("giphy2")} className="h-8" spellCheck={false} autoComplete="off" />
                                            </div>
                                            <Input aria-label={i18nT("whatCommandDoes", { value0: (i + 1) })} value={c.description} onChange={(e) => updateCommand(i, { description: e.target.value })} placeholder={i18nT("whatItDoes2")} className="h-8" autoComplete="off" />
                                            <Input aria-label={i18nT("howToUseCommand", { value0: (i + 1) })} value={c.usage_hint ?? ""} onChange={(e) => updateCommand(i, { usage_hint: e.target.value })} placeholder={i18nT("howToUseItOptional")} className="h-8" autoComplete="off" />
                                        </div>
                                        <Button aria-label={i18nT("removeCommand", { value0: (i + 1) })} type="button" size="icon" variant="ghost" className="h-8 w-8 text-danger-ink" onClick={() => removeCommand(i)}>
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                ))}
                            </>
                        )}
                    </section>
                </div>

                {testResult && (
                    <div
                        role="status"
                        className={cn(
                            "mb-2 flex items-start gap-1.5 rounded-lg border p-2.5 text-xs",
                            testResult.success
                                ? "border-success/50 bg-success/10 text-success-ink"
                                : "border-destructive/50 bg-destructive/10 text-danger-ink",
                        )}
                    >
                        {testResult.success ? <Check className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <X className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        {testResult.message}
                    </div>
                )}

                <SheetFooter>
                    <Button variant="ghost" onClick={onClose}>{i18nT("cancel")}</Button>
                    {isEdit && app && (
                        <Button
                            type="button"
                            variant="outline"
                            disabled={testing || busy}
                            onClick={async () => {
                                setTesting(true)
                                setTestResult(null)
                                try {
                                    const r = await testApp(app.id)
                                    setTestResult(r)
                                } catch (e) {
                                    setTestResult({ success: false, message: i18nT("appTestUnreachable", { reason: saidHere(e, i18nT("appTestCheckAddress")) }) })
                                } finally {
                                    setTesting(false)
                                }
                            }}
                        >
                            {testing ? i18nT("testing") : i18nT("test")}
                        </Button>
                    )}
                    <Button onClick={handleSave} busy={busy}>{busy ? i18nT("saving") : isEdit ? i18nT("saveChanges") : i18nT("installApp")}</Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    )
}

// IconField lets an admin upload an image OR paste a URL for the app icon.
// Uploads go through the existing AV-scanned public upload pipeline; the stored
// value is a stable backend serve URL (/public/app-icon/{uuid}) that resolves
// to a freshly presigned MinIO URL on each request, so it never expires.
function IconField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const { makeRequestToUploadToPublic, validateFiles, uploadLimitMB } = useUploadFile()
    const [uploading, setUploading] = useState(false)
    const inputRef = React.useRef<HTMLInputElement>(null)
    const urlId = useId()

    const backendBase = (process.env.NEXT_PUBLIC_BACKEND_URL || "").replace(/\/+$/, "")

    const handlePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files
        if (!files || files.length === 0) return
        // Defence-in-depth: enforce the workspace upload limit before sending.
        const ok = validateFiles(files)
        if (ok.length === 0) {
            if (inputRef.current) inputRef.current.value = ""
            return
        }
        const file = ok[0]
        if (!file.type.startsWith("image/")) {
            toast({ title: i18nT("thatFileIsnTAn"), description: i18nT("chooseAPNGJPGGIF"), variant: "destructive" })
            if (inputRef.current) inputRef.current.value = ""
            return
        }
        setUploading(true)
        try {
            const dt = new DataTransfer()
            dt.items.add(file)
            const res = await makeRequestToUploadToPublic(dt.files)
            const objUuid = res?.[0]?.object_uuid
            if (!objUuid) throw new Error("no object id")
            onChange(`${backendBase}/public/app-icon/${objUuid}`)
            toast({ title: i18nT("iconUploaded") })
        } catch (e) {
            toast({ title: i18nT("couldnTUploadTheIcon"), description: apiErrorMessage(e, i18nT("tryAgainOrPasteThe")), variant: "destructive" })
        } finally {
            setUploading(false)
            if (inputRef.current) inputRef.current.value = ""
        }
    }

    return (
        <div className="space-y-1.5">
            <Label htmlFor={urlId}>{i18nT("icon")}</Label>
            <div className="flex items-center gap-3">
                <div className="cx-app-icon cx-app-icon-lg">
                    {value ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={value} alt="" width={48} height={48} className="h-full w-full object-cover" />
                    ) : (
                        <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    )}
                </div>
                <div className="flex-1 space-y-1.5">
                    <Input
                        id={urlId}
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        placeholder={i18nT("pasteAnImageAddressOr")}
                        className="h-8"
                        type="url"
                        spellCheck={false}
                        autoComplete="off"
                    />
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5"
                            disabled={uploading}
                            onClick={() => inputRef.current?.click()}
                        >
                            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                            {uploading ? i18nT("uploading") : i18nT("uploadImage")}
                        </Button>
                        {value && (
                            <Button type="button" size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => onChange("")}>
                                {i18nT("remove")}</Button>
                        )}
                        <span className="text-2xs text-muted-foreground">{i18nT("pNGJPGGIFWebPMax")}{" "}{uploadLimitMB} MB</span>
                    </div>
                </div>
                <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp,image/x-icon" className="hidden" onChange={handlePick} />
            </div>
        </div>
    )
}
