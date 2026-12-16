"use client"
import { useTranslation } from "@/lib/utils/i18n";

// TranscriptionSettingsCard — admin UI for call-transcription configuration
// that previously required editing env files + redeploying: the transcription
// mode (browser vs. server-side vs. off) and a model-agnostic STT config
// (provider + model + optional endpoint/language + encrypted key). DB-first
// with env fallback; secrets are write-only (only has_* + source shown).
// Changes apply at runtime — new calls pick them up immediately, and the
// browser path switches without a frontend rebuild.
//
// STT is plug-and-play: the "OpenAI-compatible" provider + a Base URL lets an
// admin point at OpenAI Whisper, Groq, or a self-hosted Whisper endpoint
// without any code change.
//
// Two ways of saving, each said out loud. The mode saves the moment it is
// picked, with the saved tick, and Off asks first, because it ends captions
// and transcripts for every call. The speech-to-text block is several fields
// that only make sense together, so it is a batched card whose footer holds
// Save and the connection test. Until the stored settings are read there is
// no form: a failed read used to show "Browser" as the mode.
//
// Design v3 (admin A17): where the model runs is a segmented choice, "On this
// server · Provider"; on this server, a hint row says the memory it needs and
// gives the command that starts it as a code row.

import { useSecretReentry } from "@/hooks/useSecretReentry"
import React, { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { SettingRow, SettingsCard, SettingsCardError, SettingsCardFooter, SettingsRowsSkeleton, SettingsSection } from "@/components/ui/settingsSection"
import { useSaveStatus } from "@/components/ui/saveStatus"
import { CodeRow } from "@/components/ui/settingsControls"
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { CheckCircle2, HardDrive, Loader2, Send, XCircle } from "@/lib/icons"
import { apiErrorCode, apiErrorMessage, apiErrorStatus } from "@/lib/utils/apiError"
import { saysWriteFailure } from "@/lib/http/writeSaid";
import { saidHere } from "@/lib/http/saidHere";
import {
    getTranscriptionConfig,
    updateTranscriptionConfig,
    testTranscriptionConfig,
    type TranscriptionConfig,
    type TranscriptionMode,
    type STTProvider,
    type TranscriptionTestResult,
} from "@/services/settingsService"
import { appMutate as globalMutate } from "@/lib/swrMutate";
import { SPEECH_SERVICE_NAME } from "@/lib/calls/speechServices"

type Words = (key: string, options?: Record<string, string | number>) => string

// Where a value comes from when it isn't saved here: the stored setting wins,
// then the server's environment, then the built-in default.
const SOURCE_NOTE: Partial<Record<string, string>> = {
    env: "From the server's environment until you change it here.",
    default: "The default until you change it here.",
}
const SOURCE_NOTE_KEYS: Partial<Record<string, string>> = {
    env: "sttSourceEnv",
    default: "sttSourceDefault",
}

const MODE_LABEL: Record<TranscriptionMode, string> = {
    frontend: "Browser",
    backend: "Server",
    off: "Off",
}
const MODE_LABEL_KEYS: Record<TranscriptionMode, string> = {
    frontend: "browser",
    backend: "transcriptionModeServer",
    off: "uiOff",
}

const MODE_OPTIONS = (Object.keys(MODE_LABEL) as TranscriptionMode[]).map((value) => ({ value, label: MODE_LABEL[value] }))

/**
 * The speech-to-text controls' one width (and the inputs' and select's one
 * height, the default 36px), so their left edges line up down the list: they
 * were 320, 256 and 160px wide at two heights. Under its words when the row is
 * narrow, the control takes the row's width.
 */
const CONTROL = "w-full @xl:w-72"

/**
 * What each mode does, and where the audio goes (CALL-BUG-2). Browser mode
 * was "Free and needs no key", silent about the audio, while the Google Cloud
 * provider below said plainly that it sends audio to Google. Browser mode
 * sends it to Google or Microsoft too, from each person's browser. Nothing
 * runs in any mode until someone in the call turns captions on, and the call
 * tells everyone when they do.
 */
export const MODE_DESCRIPTION: Record<TranscriptionMode, string> = {
    frontend: "Each person's browser turns their own speech into text while captions are on in a call. Chrome sends the audio to Google, and Edge to Microsoft. It works in Chrome and Edge only: someone on Firefox or Safari is missing from the transcript. Free and needs no key. Everyone in the call is told before anything is sent.",
    backend: "An agent on the server transcribes every speaker with the speech-to-text model below while captions are on in a call. Better quality, and nobody is left out. The bundled server keeps the audio on this machine; a cloud provider bills per minute.",
    off: "No live captions, and no transcript is kept for any call.",
}
const MODE_DESCRIPTION_KEYS: Record<TranscriptionMode, string> = {
    frontend: "transcriptionModeBrowserDesc",
    backend: "transcriptionModeServerDesc",
    off: "transcriptionModeOffDesc",
}

const PROVIDER_LABEL: Record<STTProvider, string> = {
    local: "Self-hosted (runs on this server)",
    deepgram: "Deepgram",
    google: "Google Cloud Speech-to-Text",
    openai: "OpenAI-compatible (Whisper, Groq or your own)",
}
const STT_PROVIDER_LABEL_KEYS: Record<STTProvider, string> = {
    local: "sttProviderLocal",
    deepgram: "sttProviderDeepgram",
    google: "sttProviderGoogle",
    openai: "sttProviderOpenAI",
}

// Shown under the picker. Only the bundled option keeps the audio on the
// machine, and that is the difference an admin is actually choosing between,
// so it is stated rather than left to be inferred from the provider's name.
const PROVIDER_NOTE: Record<STTProvider, React.ReactNode> = {
    // The command that starts it is a code row in the hint row below.
    local: "Meeting audio never leaves this server, and there is nothing to pay per minute. The first call after a restart is slower while the model loads.",
    deepgram: "Meeting audio is sent to Deepgram and billed per minute.",
    google: "Meeting audio is sent to Google Cloud and billed per minute.",
    openai: "Meeting audio is sent to the endpoint you enter below. Billing depends on who runs it.",
}
const STT_PROVIDER_NOTE_KEYS: Record<STTProvider, string> = {
    local: "sttProviderLocalNote",
    deepgram: "sttProviderDeepgramNote",
    google: "sttProviderGoogleNote",
    openai: "sttProviderOpenAINote",
}

/** Where the model runs: the bundled server, or a provider elsewhere. */
type Where = "server" | "provider"
const WHERE_OPTIONS = [
    { value: "server", label: "On this server" },
    { value: "provider", label: "Provider" },
] as const
const WHERE_OPTION_KEYS = {
    server: "sttWhereServer",
    provider: "provider",
} as const
/** The providers somewhere else, for the picker: every one but the bundled server. */
const CLOUD_PROVIDERS = (Object.keys(PROVIDER_LABEL) as STTProvider[]).filter((p) => p !== "local")

/**
 * The bundled server's default model (WHISPER_MODEL=base in final-compose.yml)
 * and the memory it holds while loaded.
 */
const LOCAL_RAM_HINT = "The bundled base model needs about 1 GB of free memory. A larger WHISPER_MODEL needs more."

const MODEL_PLACEHOLDER: Record<STTProvider, string> = {
    local: "whisper-1",
    deepgram: "nova-2",
    google: "The provider's default",
    openai: "whisper-1",
}

/** Where a value comes from when that isn't here, after a help line drawn on its own. */
const sourceNote = (source: string | undefined, t?: Words) => {
    const note = source ? (t && SOURCE_NOTE_KEYS[source] ? t(SOURCE_NOTE_KEYS[source]) : SOURCE_NOTE[source]) : undefined
    return note ? ` ${note}` : null
}

/** A help line, with where the value comes from when that isn't here. */
const withSource = (help: string, source: string | undefined, t?: Words) =>
    [help, source ? (t && SOURCE_NOTE_KEYS[source] ? t(SOURCE_NOTE_KEYS[source]) : SOURCE_NOTE[source]) : undefined].filter(Boolean).join(" ")

/**
 * Where call audio goes, by the server's word for it (zoom-09 C2), as the
 * card says it today and as the acknowledgement's button names it. The
 * services' names are the call's own (lib/calls/speechServices).
 */
const WHERE_TODAY: Record<string, string> = {
    server: "Call audio stays on this server.",
    browser: "Call audio leaves this server: each person's browser sends their speech to Google (Chrome) or Microsoft (Edge) while captions are on.",
    ...Object.fromEntries(
        Object.entries(SPEECH_SERVICE_NAME).map(([where, name]) => [where, `Call audio leaves this server and goes to ${name} while captions are on.`]),
    ),
    custom: "Call audio leaves this server and goes to the endpoint set below while captions are on.",
    "": "Transcription is off, so call audio isn't sent anywhere.",
}
const WHERE_NAME: Record<string, string> = { browser: "Google or Microsoft", ...SPEECH_SERVICE_NAME, custom: "your endpoint" }
const NOT_SAVED = "Your choice wasn't saved. Try again in a moment."

function modeDescription(mode: TranscriptionMode, t?: Words): string {
    return t ? t(MODE_DESCRIPTION_KEYS[mode]) : MODE_DESCRIPTION[mode]
}

function providerNote(provider: STTProvider, t?: Words): React.ReactNode {
    return t ? t(STT_PROVIDER_NOTE_KEYS[provider]) : PROVIDER_NOTE[provider]
}

function whereToday(where: string, t?: Words): string {
    if (!t) return WHERE_TODAY[where] ?? WHERE_TODAY[""]
    switch (where) {
        case "server":
            return t("sttAudioStaysHere")
        case "browser":
            return t("sttAudioLeavesBrowser")
        case "custom":
            return t("sttAudioLeavesCustom")
        case "":
            return t("sttAudioOff")
        default:
            return t("sttAudioLeavesTo", { name: SPEECH_SERVICE_NAME[where] ?? where })
    }
}

function whereName(where: string, t?: Words): string {
    if (!t) return WHERE_NAME[where] ?? where
    if (where === "browser") return t("sttGoogleOrMicrosoft")
    if (where === "custom") return t("sttYourEndpoint")
    return SPEECH_SERVICE_NAME[where] ?? where
}

/**
 * Where call audio would go with these settings, by the server's own rule
 * (business/Transcription/where.go), so the confirm can name it before the
 * save. The server has the last word: a 409 names where it really goes. Pure.
 */
function audioWhere(mode: TranscriptionMode, provider: STTProvider, baseUrl: string): string {
    if (mode === "frontend") return "browser"
    if (mode !== "backend") return ""
    if (provider === "local") return "server"
    if (provider !== "openai") return provider
    let host = ""
    try {
        host = baseUrl.trim() ? new URL(baseUrl.trim()).hostname : ""
    } catch {
        return "custom"
    }
    return !host || host === "api.openai.com" ? "openai" : "custom"
}

/** Where a 409 acknowledgement_required says call audio would go, or "". Pure. */
const acknowledgementAsked = (e: unknown): string =>
    apiErrorCode(e) === "acknowledgement_required" ? String((e as { response?: { data?: { where?: unknown } } }).response?.data?.where ?? "") : ""

/** The settings, with the agent's heartbeat (CALL-BUG-4): whether a server transcriber is connected. */
type ConfigWithAgent = TranscriptionConfig & { where?: string; agent?: { running: boolean; seen_at?: number } }

/**
 * The transcriber's state in words: "Running" or "Not running", never a colour
 * alone. When the card already says captions are off because it isn't running
 * (`saidAbove`), with the command, this keeps the state and points up. Pure.
 */
export function agentStatus(agent: ConfigWithAgent["agent"], saidAbove = false, t?: Words): { running: boolean; label: string; detail: string } | null {
    if (!agent) return null
    if (agent.running) {
        return {
            running: true,
            label: t ? t("running2") : "Running",
            detail: t ? t("sttTranscriberRunningDetail") : "The transcriber is connected and joins calls when captions are turned on.",
        }
    }
    return {
        running: false,
        label: t ? t("notRunning") : "Not running",
        detail: saidAbove
            ? t
                ? t("sttTranscriberDownAbove")
                : "Captions are off until it starts; the command is above."
            : t
              ? t("sttTranscriberDownDetail")
              : "No transcriber is connected, so calls get no captions and no transcript in this mode. Start it on the server.",
    }
}

export default function TranscriptionSettingsCard() {
      const { t: i18nT } = useTranslation();
    
    const { toast } = useToast()
    const confirm = useConfirm()
    const [config, setConfig] = useState<ConfigWithAgent | null>(null)
    const [failed, setFailed] = useState(false)
    const [retrying, setRetrying] = useState(false)

    // Local editable state.
    const [mode, setMode] = useState<TranscriptionMode>("frontend")
    const [sttProvider, setSttProvider] = useState<STTProvider>("deepgram")
    const [model, setModel] = useState("")
    const [baseUrl, setBaseUrl] = useState("")
    const [language, setLanguage] = useState("")
    const [apiKey, setApiKey] = useState("")
    const [googleCreds, setGoogleCreds] = useState("")

    const { status: modeStatus, run: runMode, clear: clearMode } = useSaveStatus()
    const savingMode = modeStatus.state === "saving"
    const [savingBackend, setSavingBackend] = useState(false)
    const [testing, setTesting] = useState(false)
    const [testResult, setTestResult] = useState<TranscriptionTestResult | null>(null)
    // An install whose env already sends audio away is asked once per visit.
    const askedOnLoad = useRef(false)

    // The speech-to-text fields, back to what is stored. Secret inputs always
    // reset to blank (write-only).
    const resetBackend = useCallback((c: TranscriptionConfig | null) => {
        if (c) {
            setSttProvider(c.stt_provider)
            setModel(c.stt_model ?? "")
            setBaseUrl(c.stt_base_url ?? "")
            setLanguage(c.stt_language ?? "")
        }
        setApiKey("")
        setGoogleCreds("")
    }, [])

    const applyConfig = useCallback((c: TranscriptionConfig | null) => {
        setConfig(c)
        if (c) setMode(c.mode)
        resetBackend(c)
    }, [resetBackend])

    // ASKS BEFORE CALL AUDIO LEAVES THIS SERVER (zoom-09 C2), naming where, and
    // saves `req` with the acknowledgement. The shared confirm keeps its spinner
    // while the save runs and says a refusal itself: a 409 for somewhere else
    // asks again for there, anything else (503: the acknowledgement couldn't
    // be recorded) saved nothing.
    // Stable (confirm is), so the read below asks with it.
    const acknowledge = useCallback(function ask(where: string, req: Parameters<typeof updateTranscriptionConfig>[0], saved: (c: TranscriptionConfig) => void) {
        confirm({
            title: i18nT("sttSendAudioOffTitle"),
            description: i18nT("sttSendAudioOffDesc", { where: whereToday(where, i18nT) }),
            confirmText: i18nT("sttSendAudioConfirm", { where: whereName(where, i18nT) }),
            onConfirm: async () => {
                try {
                    const c = await updateTranscriptionConfig({ ...req, acknowledge_where: where })
                    if (c) saved(c)
                    globalMutate("client-config")
                } catch (e) {
                    const there = acknowledgementAsked(e)
                    if (there && there !== where) {
                        // After this confirm has closed, so the next one isn't closed with it.
                        window.setTimeout(() => ask(there, req, saved), 0)
                        return
                    }
                    saysWriteFailure(e)
                    const notSaved = i18nT("sttChoiceNotSaved", { defaultValue: NOT_SAVED })
                    throw new Error(apiErrorStatus(e) === 503 ? notSaved : saidHere(e, notSaved))
                }
            },
        })
    }, [confirm, i18nT])

    const load = useCallback(async () => {
        let c: Awaited<ReturnType<typeof getTranscriptionConfig>> | undefined
        try {
            c = await getTranscriptionConfig()
            if (!c) throw new Error("no transcription settings in the reply")
            applyConfig(c)
            setFailed(false)
        } catch {
            setFailed(true)
            return
        }
        // Outside the read's try: its catch says the read failed, and the
        // acknowledgement's save says its own failure in the confirm.
        if (c?.needs_acknowledgement && c.where && !askedOnLoad.current) {
            askedOnLoad.current = true
            acknowledge(c.where, {}, setConfig)
        }
    }, [applyConfig, acknowledge])

    useEffect(() => {
        void load()
    }, [load])

    const askedFor = (where: string) => where !== "" && where !== "server" && config?.acknowledged_where !== where

    // Saving the mode also busts the client-config SWR cache so open call UIs
    // pick up the new mode on their next read. Only the mode is taken from the
    // reply: speech-to-text edits still waiting in the save bar stay.
    const saveMode = async (next: TranscriptionMode): Promise<boolean> => {
        const before = mode
        setMode(next)
        const ok = await runMode(async () => {
            try {
                const c = await updateTranscriptionConfig({ mode: next })
                if (c) {
                    setConfig(c)
                    setMode(c.mode)
                }
                globalMutate("client-config")
            } catch (e) {
                // The server says it leaves after all: ask, naming where.
                const there = acknowledgementAsked(e)
                if (there) acknowledge(there, { mode: next }, modeAcknowledged)
                throw e
            }
        }, { what: i18nT("transcriptionChangeWhat", { mode: i18nT(MODE_LABEL_KEYS[next]) }), undo: () => saveMode(before) })
        // A refusal slides the choice back; its reason is under the label.
        if (!ok) setMode(before)
        return ok
    }

    const modeAcknowledged = (c: TranscriptionConfig) => {
        clearMode()
        setConfig(c)
        setMode(c.mode)
    }

    const pickMode = (next: TranscriptionMode) => {
        if (next === mode || savingMode || !config) return
        if (next !== "off") {
            const where = audioWhere(next, config.stt_provider, config.stt_base_url ?? "")
            if (askedFor(where)) acknowledge(where, { mode: next }, modeAcknowledged)
            else void saveMode(next)
            return
        }
        confirm({
            title: i18nT("turnOffTranscription"),
            description:
                i18nT("newCallsGetNoLive"),
            confirmText: i18nT("turnOff2"),
            destructive: true,
            onConfirm: () => void saveMode("off"),
        })
    }

    const showBackendConfig = mode === "backend"
    // The bundled server sits on the stack network with no credential of its
    // own, so asking for a key would be a question with no right answer.
    const usesApiKey = sttProvider === "deepgram" || sttProvider === "openai"
    // The stored key stays with the provider and address it was given for, as
    // the server holds it (checkSTTKeyStays): only for the providers whose key
    // this form manages.
    const keyReentry = useSecretReentry({
        stored: !!config?.has_stt_api_key && usesApiKey,
        entered: apiKey,
        from: { url: config?.stt_base_url ?? "", how: [config?.stt_provider ?? ""] },
        to: { url: sttProvider === "openai" ? baseUrl.trim() : "", how: [sttProvider] },
        noun: "API key",
    })

    const backendDirty =
        !!config &&
        (sttProvider !== config.stt_provider ||
            model.trim() !== (config.stt_model ?? "") ||
            language.trim() !== (config.stt_language ?? "") ||
            (sttProvider === "openai" && baseUrl.trim() !== (config.stt_base_url ?? "")) ||
            (usesApiKey && apiKey.trim() !== "") ||
            (sttProvider === "google" && googleCreds.trim() !== ""))

    // Backend block: provider + model + optional endpoint/language + the
    // relevant secret. Secrets are sent only when non-blank ("keep existing").
    // Returns true on success so callers (Save and test) can chain safely.
    const lastBackendReq = useRef<Parameters<typeof updateTranscriptionConfig>[0] | null>(null)
    const backendSaved = (c: TranscriptionConfig) => {
        setConfig(c)
        resetBackend(c)
        setTestResult(null) // config changed — any prior test result is stale
        toast({ title: i18nT("speechToTextSettingsSaved") })
    }
    const saveBackend = async (): Promise<boolean> => {
        if (!keyReentry.check()) return false
        setSavingBackend(true)
        try {
            const req: Parameters<typeof updateTranscriptionConfig>[0] = {
                stt_provider: sttProvider,
                stt_model: model.trim(),
                stt_language: language.trim(),
                // base_url only applies to the openai-compatible kind; clear it
                // otherwise so a stale endpoint can't leak across providers.
                stt_base_url: sttProvider === "openai" ? baseUrl.trim() : "",
            }
            if (sttProvider === "google") {
                if (googleCreds.trim()) req.google_credentials = googleCreds.trim()
            } else if (apiKey.trim()) {
                req.stt_api_key = apiKey.trim()
            }
            lastBackendReq.current = req
            const where = audioWhere("backend", sttProvider, baseUrl)
            if (askedFor(where)) {
                acknowledge(where, req, backendSaved)
                return false
            }
            const c = await updateTranscriptionConfig(req)
            if (c) backendSaved(c)
            return true
        } catch (e) {
            const there = acknowledgementAsked(e)
            if (there) {
                acknowledge(there, lastBackendReq.current ?? {}, backendSaved)
                return false
            }
            toast({
                title: i18nT("couldnTSaveTheSpeech"),
                description: saidHere(e, i18nT("tryAgainInAMoment")),
                variant: "destructive",
            })
            return false
        } finally {
            setSavingBackend(false)
        }
    }

    // Test probes the SAVED config server-side, so unsaved edits are saved
    // first and the admin tests exactly what's on screen. If that save fails
    // (e.g. invalid endpoint URL → 400), there is nothing to test.
    const runTest = async () => {
        setTesting(true)
        setTestResult(null)
        try {
            if (backendDirty && !(await saveBackend())) return
            const res = await testTranscriptionConfig()
            setTestResult(res)
            if (res?.ok) {
                toast({ title: i18nT("theTestPassed"), description: res.message })
            } else {
                toast({ title: i18nT("theTestFailed"), description: res?.message, variant: "destructive" })
            }
        } catch (e) {
            const msg = apiErrorMessage(e, i18nT("tryAgainInAMoment"), i18nT)
            setTestResult({ ok: false, provider: sttProvider, message: msg })
            saysWriteFailure(e)
            toast({ title: i18nT("couldnTRunTheTest"), description: msg, variant: "destructive" })
        } finally {
            setTesting(false)
        }
    }

    const busy = savingBackend || testing
    const where: Where = sttProvider === "local" ? "server" : "provider"
    // The cause and its command are said once, where the card says captions are off.
    const transcriberDown = config?.captions_off_reason === "transcriber_not_running"
    const agent = agentStatus(config?.agent, transcriberDown, i18nT)
    const pickWhere = (next: Where) => {
        if (next === where) return
        setSttProvider(next === "server" ? "local" : config && config.stt_provider !== "local" ? config.stt_provider : CLOUD_PROVIDERS[0])
    }

    return (
        <SettingsSection
            title={i18nT("callTranscription")}
            description={
                <>
                    {i18nT("liveCaptionsDuringCallsAnd")}{" "}
                    <span>{i18nT("theModeSavesAsSoon")}</span>
                </>
            }
        >
            {!config && failed ? (
                <SettingsCard>
                    <SettingsCardError
                        what="the transcription settings"
                        retrying={retrying}
                        onRetry={() => {
                            setRetrying(true)
                            void load().finally(() => setRetrying(false))
                        }}
                    />
                </SettingsCard>
            ) : !config ? (
                // The mode's own row stands in, so nothing moves when it arrives.
                <SettingsCard>
                    <div role="status" aria-label={i18nT("loadingTheTranscriptionSettings")} className="contents">
                        <SettingsRowsSkeleton rows={1} control="field" />
                    </div>
                </SettingsCard>
            ) : (
                <>
                    <SettingsCard>
                        {/* One of three: the app's segmented control, so every
                            choice is in view and Off can ask first. */}
                        <SettingRow
                            label={i18nT("mode")}
                            controlId="transcription-mode"
                            description={withSource(modeDescription(mode, i18nT), config.mode_source, i18nT)}
                            status={modeStatus}
                        >
                            <SegmentedControl
                                id="transcription-mode"
                                aria-label={i18nT("mode")}
                                aria-describedby="transcription-mode-desc"
                                value={mode}
                                onValueChange={pickMode}
                                options={MODE_OPTIONS.map((option) => ({ value: option.value, label: i18nT(MODE_LABEL_KEYS[option.value]) }))}
                                disabled={savingMode}
                            />
                        </SettingRow>
                        {/* Where call audio goes today, in words (zoom-09 C2); with the
                            transcriber down, why captions are off and the one command. */}
                        {config.where !== undefined ? (
                            <div role="status" data-audio-where={config.where} className="set-row flex items-start gap-3">
                                <span aria-hidden="true" className="mt-0.5 inline-grid size-7 shrink-0 place-items-center rounded-md bg-sunken text-ink-3 ring-1 ring-inset ring-line">
                                    {config.audio_leaves_server ? <Send className="size-4" /> : <HardDrive className="size-4" />}
                                </span>
                                <div className="min-w-0 flex-1 space-y-2">
                                    <p className="text-xs text-foreground text-pretty">{whereToday(config.where, i18nT)}</p>
                                    {transcriberDown ? (
                                        <>
                                            <p className="text-xs text-danger-ink text-pretty">{i18nT("captionsAreOffTheTranscriber")}</p>
                                            <CodeRow value="make stt_up" label={i18nT("startCommand")} className="max-w-xs" />
                                        </>
                                    ) : null}
                                    {config.needs_acknowledgement && config.where ? (
                                        <Button size="sm" variant="secondary" onClick={() => acknowledge(config.where ?? "", {}, setConfig)}>
                                            {i18nT("reviewWhereCallAudioGoes")}</Button>
                                    ) : null}
                                </div>
                            </div>
                        ) : null}
                    </SettingsCard>

                    {/* Backend STT model config (only relevant in backend mode) */}
                    {showBackendConfig && (
                        <SettingsSection
                            level={3}
                            title={i18nT("speechToText")}
                            description={i18nT("whatTheServerSAgent")}
                            className="pt-3"
                        >
                            <SettingsCard
                                dirty={backendDirty}
                                footer={
                                    <SettingsCardFooter
                                        hint={i18nT("keysAreEncryptedWhenSaved")}
                                        dirty={backendDirty}
                                        saving={savingBackend && !testing}
                                        onSave={() => void saveBackend()}
                                        onReset={() => resetBackend(config)}
                                    >
                                        <Button size="sm" variant="secondary" onClick={() => void runTest()} disabled={busy}>
                                            {testing && <Loader2 className="animate-spin" aria-hidden="true" />}
                                            {testing ? i18nT("testing") : backendDirty ? i18nT("saveAndTest") : i18nT("testTheConnection")}
                                        </Button>
                                    </SettingsCardFooter>
                                }
                            >
                                <SettingRow
                                    label={i18nT("whereItRuns")}
                                    controlId="stt-where"
                                    description={
                                        <>
                                            {providerNote(sttProvider, i18nT)}
                                            {sourceNote(config.stt_provider_source, i18nT)}
                                        </>
                                    }
                                >
                                    <SegmentedControl
                                        id="stt-where"
                                        aria-label={i18nT("whereItRuns")}
                                        aria-describedby="stt-where-desc"
                                        value={where}
                                        onValueChange={(v) => pickWhere(v as Where)}
                                        options={WHERE_OPTIONS.map((option) => ({ value: option.value, label: i18nT(WHERE_OPTION_KEYS[option.value]) }))}
                                        disabled={busy}
                                    />
                                </SettingRow>

                                {agent ? (
                                    <div role="status" data-agent-status={agent.running ? "running" : "not-running"} className="set-row flex items-start gap-2">
                                        {agent.running ? (
                                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-ink" aria-hidden="true" />
                                        ) : (
                                            <XCircle className="mt-0.5 size-4 shrink-0 text-danger-ink" aria-hidden="true" />
                                        )}
                                        <div className="min-w-0 flex-1 space-y-2">
                                            <p className="text-xs">
                                                <span className={agent.running ? "font-medium text-foreground" : "font-medium text-danger-ink"}>{i18nT("transcriber")}{" "}{agent.label}.</span>{" "}
                                                <span className="text-muted-foreground text-pretty">{agent.detail}</span>
                                            </p>
                                            {!agent.running && !transcriberDown ? <CodeRow value="make stt_up" label={i18nT("startCommand")} className="max-w-xs" /> : null}
                                        </div>
                                    </div>
                                ) : null}

                                {where === "server" ? (
                                    <div data-ram-hint="" className="set-row flex items-start gap-3">
                                        <span aria-hidden="true" className="mt-0.5 inline-grid size-7 shrink-0 place-items-center rounded-md bg-sunken text-ink-3 ring-1 ring-inset ring-line">
                                            <HardDrive className="size-4" />
                                        </span>
                                        <div className="min-w-0 flex-1 space-y-2">
                                            <p className="text-xs text-muted-foreground text-pretty">{i18nT("sttLocalRamHint", { defaultValue: LOCAL_RAM_HINT })}{transcriberDown ? null : i18nT("startItOnTheServer")}</p>
                                            {transcriberDown ? null : <CodeRow value="make stt_up" label={i18nT("startCommand")} className="max-w-xs" />}
                                        </div>
                                    </div>
                                ) : (
                                    <SettingRow label={i18nT("provider")} controlId="stt-provider">
                                        <Select
                                            value={sttProvider}
                                            onValueChange={(v) => setSttProvider(v as STTProvider)}
                                            disabled={busy}
                                        >
                                            <SelectTrigger id="stt-provider" className={CONTROL}>
                                                <SelectValue placeholder={i18nT("chooseAProvider")} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {CLOUD_PROVIDERS.map((p) => (
                                                    <SelectItem key={p} value={p}>
                                                        {i18nT(STT_PROVIDER_LABEL_KEYS[p])}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </SettingRow>
                                )}

                                <SettingRow
                                    label={i18nT("model")}
                                    controlId="stt-model"
                                    description={i18nT("blankUsesTheProviderS")}
                                >
                                    <Input
                                        id="stt-model"
                                        aria-describedby="stt-model-desc"
                                        value={model}
                                        onChange={(e) => setModel(e.target.value)}
                                        placeholder={sttProvider === "google" ? i18nT("sttProviderDefaultModel") : MODEL_PLACEHOLDER[sttProvider]}
                                        disabled={busy}
                                        className={CONTROL}
                                        spellCheck={false}
                                        autoComplete="off"
                                    />
                                </SettingRow>

                                {/* Base URL: the openai-compatible provider only. The bundled
                                    server's endpoint is a server-side constant, which is what
                                    lets the backend probe it without the SSRF guard. */}
                                {sttProvider === "openai" && (
                                    <SettingRow
                                        label={i18nT("endpointBaseURL")}
                                        controlId="stt-base-url"
                                        description={i18nT("openAIGroqOrYourOwn")}
                                    >
                                        <Input
                                            id="stt-base-url"
                                            aria-describedby="stt-base-url-desc"
                                            type="url"
                                            inputMode="url"
                                            value={baseUrl}
                                            onChange={(e) => setBaseUrl(e.target.value)}
                                            placeholder="https://api.openai.com/v1"
                                            disabled={busy}
                                            className={CONTROL}
                                            spellCheck={false}
                                            autoComplete="off"
                                        />
                                    </SettingRow>
                                )}

                                <SettingRow
                                    label={i18nT("language")}
                                    controlId="stt-language"
                                    description={i18nT("blankDetectsItOrEnter")}
                                >
                                    <Input
                                        id="stt-language"
                                        aria-describedby="stt-language-desc"
                                        value={language}
                                        onChange={(e) => setLanguage(e.target.value)}
                                        placeholder={i18nT("detectIt")}
                                        disabled={busy}
                                        className={CONTROL}
                                        spellCheck={false}
                                        autoComplete="off"
                                    />
                                </SettingRow>

                                {/* Secret: API key for deepgram/openai, JSON for google */}
                                {usesApiKey ? (
                                    <SettingRow
                                        label={i18nT("aPIKey")}
                                        controlId="stt-api-key"
                                        description={withSource(
                                            config.has_stt_api_key ? i18nT("savedLeaveItBlankTo") : i18nT("notSetYet"),
                                            config.stt_api_key_source,
                                            i18nT,
                                        )}
                                    >
                                        <div className="grid gap-1">
                                            <Input
                                                ref={keyReentry.inputProps.ref}
                                                required={keyReentry.required}
                                                aria-invalid={keyReentry.inputProps["aria-invalid"]}
                                                id="stt-api-key"
                                                aria-describedby={["stt-api-key-desc", keyReentry.inputProps["aria-describedby"]].filter(Boolean).join(" ")}
                                                type="password"
                                                value={apiKey}
                                                onChange={(e) => setApiKey(e.target.value)}
                                                placeholder={keyReentry.placeholder ?? (config.has_stt_api_key ? "••••••••" : i18nT("yourProviderSAPIKey"))}
                                                disabled={busy}
                                                className={CONTROL}
                                                autoComplete="new-password"
                                            />
                                            {keyReentry.note}
                                        </div>
                                    </SettingRow>
                                ) : sttProvider === "google" ? (
                                    <SettingRow
                                        layout="stacked"
                                        label={i18nT("serviceAccountJSON2")}
                                        controlId="stt-google-json"
                                        description={withSource(
                                            config.has_google_credentials
                                                ? i18nT("sttGoogleCredsSavedHelp")
                                                : i18nT("sttGoogleCredsNotSetHelp"),
                                            config.google_source,
                                            i18nT,
                                        )}
                                    >
                                        <Textarea
                                            id="stt-google-json"
                                            aria-describedby="stt-google-json-desc"
                                            value={googleCreds}
                                            onChange={(e) => setGoogleCreds(e.target.value)}
                                            placeholder={config.has_google_credentials ? "••••••••" : '{ "type": "service_account", … }'}
                                            rows={4}
                                            disabled={busy}
                                            spellCheck={false}
                                            className="font-mono text-xs md:text-xs"
                                        />
                                    </SettingRow>
                                ) : null}

                                {/* The test's answer, in the card: a moss check or the danger reason. */}
                                {testResult && (
                                    <div role="status" data-test-result={testResult.ok ? "ok" : "failed"} className="set-row flex items-start gap-2">
                                        {testResult.ok ? (
                                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-ink" aria-hidden="true" />
                                        ) : (
                                            <XCircle className="mt-0.5 size-4 shrink-0 text-danger-ink" aria-hidden="true" />
                                        )}
                                        <span className={testResult.ok ? "text-xs text-foreground" : "text-xs text-danger-ink"}>{testResult.message}</span>
                                    </div>
                                )}
                            </SettingsCard>
                        </SettingsSection>
                    )}
                </>
            )}
        </SettingsSection>
    )
}
