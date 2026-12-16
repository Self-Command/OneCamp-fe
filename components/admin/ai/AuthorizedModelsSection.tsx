"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * AuthorizedModelsSection — admin allowlist of models members may pick from.
 *
 * The workspace has one default chat model (set above). This section lets an
 * admin authorize ADDITIONAL models, drawn from the already-configured
 * providers, that members can then choose for their personal AI assistant.
 * Revoking a model silently reverts affected members to the workspace default.
 *
 * Self-contained: it fetches and mutates /admin/ai/authorized-models directly
 * and only needs the provider list (from the parent AIConfig) to populate the
 * "add" form.
 */

import { SettingsSection } from "@/components/ui/settingsSection"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Skeleton } from "@/components/ui/skeleton"
import { ADMIN_GROUP_HUE } from "@/components/admin/adminHues"
import React, { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { InstantSwitch } from "@/components/ui/instantSwitch"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { Plus, Trash2, SlidersHorizontal, Sparkles } from "@/lib/icons"
import {
  AIConfig,
  AuthorizedModel,
  MODEL_LIMIT_BOUNDS,
  getAuthorizedModels,
  authorizeModel,
  setAuthorizedModelEnabled,
  setAuthorizedModelLimits,
  discoverAuthorizedModelLimits,
  revokeAuthorizedModel,
} from "@/services/aiModelService"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { apiErrorMessage } from "@/lib/utils/apiError"

/** 131072 → "128k". Windows are quoted in thousands everywhere else, so showing the raw
 *  integer in a list makes rows harder to compare at a glance. */
const formatTokens = (n: number): string =>
  n >= 1000 ? `${Math.round(n / 1000).toLocaleString()}k` : String(n)

/**
 * ModelLimitsEditor — the per-model token limits on one allowlist row.
 *
 * Collapsed by default and summarised in a word, because most models will never need
 * this: 0 means inherit the workspace window and that is the right answer until an
 * operator knows otherwise. Expanded, it says plainly what 0 does, so nobody has to guess
 * whether clearing a field disables the model or restores a default.
 */
const ModelLimitsEditor: React.FC<{
  model: AuthorizedModel
  /** The workspace window a blank field inherits, shown so the consequence of leaving it
   *  blank is visible rather than something the admin has to go and look up. */
  workspaceWindow: number
  onSaved: (limits: { context_window_tokens: number; max_output_tokens: number }) => void
  onClose: () => void
}> = ({ model, workspaceWindow, onSaved, onClose }) => {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [window_, setWindow] = useState(String(model.context_window_tokens || ""))
  const [output, setOutput] = useState(String(model.max_output_tokens || ""))

  // Ask the provider and FILL THE FORM — never save. Ollama, Anthropic and most
  // OpenAI-compatible gateways publish these; OpenAI publishes neither, and says so in
  // its note rather than leaving an empty field looking like a failure.
  const detect = async () => {
    setDetecting(true)
    try {
      // Each failure below is said once, by its own toast, in the server's
      // words: the request's own toast stays quiet. Both showed, one of them
      // reading "Request failed with status code 400".
      const found = await discoverAuthorizedModelLimits(model.id, OWN_ERRORS)
      if (found.context_window_tokens > 0) setWindow(String(found.context_window_tokens))
      if (found.max_output_tokens > 0) setOutput(String(found.max_output_tokens))
      if (found.context_window_tokens > 0 || found.max_output_tokens > 0) {
        toast({
          title: i18nT("detectedFromTheProvider"),
          description: i18nT("reviewAndSave", { value0: (found.context_window_tokens > 0 ? i18nT("context", { value0: (formatTokens(found.context_window_tokens)) }) : i18nT("outputLimit")), value1: (found.source ? i18nT("from2", { value0: (found.source) }) : "") }),
        })
      } else {
        // Not an error: several providers genuinely do not publish this.
        toast({ title: i18nT("nothingToDetect"), description: found.note || i18nT("thisProviderDidNotReport") })
      }
    } catch (e) {
      toast({ title: i18nT("couldnTDetectTheLimits"), description: apiErrorMessage(e, i18nT("theProviderCouldnTBe")), variant: "destructive" })
    } finally {
      setDetecting(false)
    }
  }

  // An empty field means 0 means inherit — the same thing, so the form does not need a
  // separate "clear" action.
  const parse = (s: string) => (s.trim() === "" ? 0 : Number(s.trim()))

  const save = async () => {
    const w = parse(window_)
    const o = parse(output)
    const bad =
      !Number.isInteger(w) ||
      !Number.isInteger(o) ||
      (w !== 0 && (w < MODEL_LIMIT_BOUNDS.contextWindow.min || w > MODEL_LIMIT_BOUNDS.contextWindow.max)) ||
      (o !== 0 && (o < MODEL_LIMIT_BOUNDS.maxOutput.min || o > MODEL_LIMIT_BOUNDS.maxOutput.max))
    if (bad) {
      toast({
        title: i18nT("checkThoseNumbers"),
        description: i18nT("modelLimitsRange", {
          contextMin: MODEL_LIMIT_BOUNDS.contextWindow.min,
          contextMax: MODEL_LIMIT_BOUNDS.contextWindow.max,
          outputMin: MODEL_LIMIT_BOUNDS.maxOutput.min,
          outputMax: MODEL_LIMIT_BOUNDS.maxOutput.max,
        }),
        variant: "destructive",
      })
      return
    }
    setSaving(true)
    try {
      await setAuthorizedModelLimits(model.id, { context_window_tokens: w, max_output_tokens: o }, OWN_ERRORS)
      onSaved({ context_window_tokens: w, max_output_tokens: o })
      onClose()
      toast({
        title: i18nT("limitsSaved"),
        description:
          w === 0
            ? i18nT("modelUsesWorkspaceWindow", { model: model.label || model.model })
            : i18nT("modelUsesWindow", { model: model.label || model.model, window: formatTokens(w) }),
      })
    } catch (e) {
      toast({ title: i18nT("couldnTSaveTheLimits"), description: apiErrorMessage(e), variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">
        {i18nT("leaveBlankToInheritThe")}{formatTokens(workspaceWindow)}{i18nT("setTheseWhenThisModel")}{" "}<em>{i18nT("runVerb")}</em> {i18nT("atTheWrongSize")}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label className="text-xs" htmlFor={`win-${model.id}`}>
            {i18nT("contextWindowTokens")}</Label>
          <Input
            id={`win-${model.id}`}
            inputMode="numeric"
            value={window_}
            onChange={(e) => setWindow(e.target.value)}
            placeholder={i18nT("inherit")}
          />
        </div>
        <div className="flex-1 space-y-1">
          <Label className="text-xs" htmlFor={`out-${model.id}`}>
            {i18nT("maxOutputTokens")}</Label>
          <Input
            id={`out-${model.id}`}
            inputMode="numeric"
            value={output}
            onChange={(e) => setOutput(e.target.value)}
            placeholder={i18nT("inherit")}
          />
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={detect} disabled={saving || detecting}>
            {detecting ? i18nT("detecting") : i18nT("modelLimitsDetect")}
          </Button>
          <Button size="sm" onClick={save} disabled={detecting} busy={saving}>
            {saving ? i18nT("saving") : i18nT("save")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={saving || detecting}
            onClick={onClose}
          >
            {i18nT("cancel")}</Button>
        </div>
      </div>
    </div>
  )
}

const AuthorizedModelsSection: React.FC<{ config: AIConfig }> = ({ config }) => {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [models, setModels] = useState<AuthorizedModel[]>([])
  const [loading, setLoading] = useState(true)
  // A failed read, said in place with Try again: a toast and then "No other models yet" invited authorising them again.
  const [loadFailed, setLoadFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Which row has its limits panel open. One at a time: these are rarely edited and two
  // open forms invite saving the wrong one.
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Add form state.
  const enabledProviders = (config.providers ?? []).filter((p) => p.enabled)
  const [providerId, setProviderId] = useState<string>(enabledProviders[0]?.id ?? "")
  const [modelName, setModelName] = useState("")
  const [label, setLabel] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // Said in place below, once: the request's own toast stays quiet.
      setModels(await getAuthorizedModels(OWN_ERRORS))
      setLoadFailed(null)
    } catch (e) {
      setLoadFailed(apiErrorMessage(e, i18nT("nothingHasBeenLostThis"), i18nT))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleAdd = async () => {
    const model = modelName.trim()
    if (!providerId || !model) {
      toast({ title: i18nT("pickAProviderAndEnter"), variant: "destructive" })
      return
    }
    setBusy(true)
    try {
      await authorizeModel(providerId, model, label.trim(), OWN_ERRORS)
      setModelName("")
      setLabel("")
      await load()
      toast({ title: i18nT("modelAuthorised"), description: i18nT("isNowAvailableToMembers", { value0: (model) }) })
    } catch (e) {
      toast({ title: i18nT("couldnTAuthoriseTheModel"), description: apiErrorMessage(e), variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  // A failure says why here and rejects: the switch springs back.
  const handleToggle = async (m: AuthorizedModel, enabled: boolean) => {
    try {
      await setAuthorizedModelEnabled(m.id, enabled, OWN_ERRORS)
    } catch (e) {
      toast({ title: enabled ? i18nT("couldnTTurnTheModel") : i18nT("couldnTTurnTheModel2"), description: apiErrorMessage(e), variant: "destructive" })
      throw e
    }
    setModels((list) => list.map((x) => (x.id === m.id ? { ...x, enabled } : x)))
  }

  // Revoking moves everyone using the model to the default, so the trash asks
  // first, naming the model (UX review A20); the server still checks the admin.
  const confirm = useConfirm()
  const askRevoke = (m: AuthorizedModel) =>
    confirm({
      title: i18nT("revokeTheModel", { value0: (m.label || m.model) }),
      description: i18nT("membersCanNoLongerPick"),
      confirmText: i18nT("revokeModel"),
      destructive: true,
      onConfirm: () => handleRevoke(m),
    })

  const handleRevoke = async (m: AuthorizedModel) => {
    setBusy(true)
    try {
      await revokeAuthorizedModel(m.id, OWN_ERRORS)
      setModels((list) => list.filter((x) => x.id !== m.id))
      toast({ title: i18nT("modelRevoked"), description: i18nT("isNoLongerSelectable", { value0: (m.label || m.model) }) })
    } catch (e) {
      toast({ title: i18nT("couldnTRevokeTheModel"), description: apiErrorMessage(e), variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsSection
      level={3}
      title={i18nT("memberSelectableModels")}
      description={i18nT("memberSelectableModelsDesc", { default: config.chat_model || i18nT("notSet") })}
    >
      {/* One list: the form to add one is its first row, each model a row. */}
      <div className="divide-y divide-border rounded-lg border border-border">
      <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label className="text-xs">{i18nT("provider")}</Label>
          <Select value={providerId} onValueChange={setProviderId}>
            <SelectTrigger>
              <SelectValue placeholder={i18nT("selectAProvider")} />
            </SelectTrigger>
            <SelectContent>
              {enabledProviders.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 space-y-1">
          <Label className="text-xs">{i18nT("model")}</Label>
          <Input
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder={i18nT("eGGpt4oMini")}
          />
        </div>
        <div className="flex-1 space-y-1">
          <Label className="text-xs">{i18nT("labelOptional")}</Label>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={i18nT("friendlyName")} />
        </div>
        <Button onClick={handleAdd} disabled={!providerId} busy={busy} className="shrink-0">
          <Plus />
          {i18nT("authorise")}</Button>
      </div>

      {loading ? (
        <div role="status" aria-label={i18nT("loadingTheMemberSelectableModels")} className="px-4 py-3">
          <Skeleton className="h-3.5 w-1/3 rounded" />
        </div>
      ) : loadFailed && models.length === 0 ? (
        <ErrorState compact subject="the authorised models" subjectKey="errorLoadTheAuthorisedModels" detail={loadFailed} onRetry={() => void load()} />
      ) : models.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          hue={ADMIN_GROUP_HUE.ai}
          title={i18nT("noOtherModelsYet")}
          description={i18nT("membersUseTheWorkspaceDefault")}
          className="py-6"
        />
      ) : (
        <ul className="divide-y divide-border">
          {models.map((m) => (
            <li key={m.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">{m.label || m.model}</span>
                    <Badge variant="secondary" className="text-2xs">
                      {m.provider_label}
                    </Badge>
                    {!m.provider_enabled && (
                      <Badge variant="destructive" className="text-2xs">
                        {i18nT("providerDisabled")}</Badge>
                    )}
                  </div>
                  {m.label !== "" && <p className="truncate text-xs text-muted-foreground">{m.model}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {/* Shows the effective window at a glance, so a misconfigured model is
                      visible in the list rather than only after opening it. */}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setExpandedId(expandedId === m.id ? null : m.id)}
                    className="h-7 gap-1 px-2 text-xs text-muted-foreground"
                    aria-expanded={expandedId === m.id}
                    aria-label={i18nT("editTokenLimitsFor", { value0: (m.label || m.model) })}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {m.context_window_tokens > 0 ? i18nT("context", { value0: (formatTokens(m.context_window_tokens)) }) : i18nT("modelLimits")}
                  </Button>
                  <InstantSwitch
                    checked={m.enabled}
                    disabled={busy}
                    onSave={(v) => handleToggle(m, v)}
                    what={(v) => (v ? i18nT("modelOfferedState", { model: m.label || m.model }) : i18nT("modelNoLongerOffered", { model: m.label || m.model }))}
                    aria-label={i18nT("offer", { value0: (m.label || m.model) })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    onClick={() => askRevoke(m)}
                    aria-label={i18nT("revoke2", { value0: (m.label || m.model) })}
                  >
                    <Trash2 className="h-4 w-4 text-danger-ink" />
                  </Button>
                </div>
              </div>
              {expandedId === m.id && (
                <ModelLimitsEditor
                  model={m}
                  workspaceWindow={config.effective_context_window}
                  onSaved={(limits) =>
                    setModels((list) => list.map((x) => (x.id === m.id ? { ...x, ...limits } : x)))
                  }
                  onClose={() => setExpandedId(null)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      </div>
    </SettingsSection>
  )
}

export default AuthorizedModelsSection
