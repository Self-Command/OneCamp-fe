"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Field } from "@/components/ui/field"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { SettingsSection, sectionActionClass } from "@/components/ui/settingsSection"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { RowMenu } from "@/components/admin/connectParts"
import { RevealCard } from "@/components/admin/revealCard"
import { ScopeChecklist, tokenDates, useOneTimeSecret } from "@/components/tokens/tokenParts"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { saidHere } from "@/lib/http/saidHere"
import { cn } from "@/lib/utils/helpers/cn"
import { Key, Loader2, Plus, RefreshCw, Trash2 } from "@/lib/icons"
import { scopeLabel } from "@/services/apiTokenService"
import {
  APP_TOKEN_LIFE,
  MAX_APP_TOKENS,
  mintAppToken,
  revokeAppToken,
  rotateAppToken,
  type AppIdentity,
  type AppToken,
} from "@/components/admin/appAccess"

/** How many scope chips a token's row shows before "+n". */
const SCOPES_SHOWN = 3

/**
 * An app's tokens, in its access sheet (Admin › Apps): each acts as the app's
 * own user with some of its scopes, is shown once when made or rotated, and is
 * revoked alone. An app holds up to MAX_APP_TOKENS.
 */
export function AppTokens({ appId, identity, tokens, onChanged }: { appId: string; identity: AppIdentity; tokens: AppToken[]; onChanged: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const confirm = useConfirm()
  const [making, setMaking] = useState(false)
  const [rotated, setRotated] = useState<{ name: string; secret: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const full = tokens.length >= MAX_APP_TOKENS
  const why = !identity.enabled
    ? `Turn ${identity.name} on to make it a token.`
    : identity.scopes.length === 0
      ? "Choose what it may do first: a token carries some of its scopes."
      : full
        ? `It has ${MAX_APP_TOKENS} tokens, the most an app holds. Revoke one it no longer uses.`
        : ""

  const rotate = (t: AppToken) =>
    confirm({
      title: i18nT("rotateTheToken", { value0: (t.name) }),
      description: i18nT("itGetsANewSecret"),
      confirmText: i18nT("rotateToken"),
      onConfirm: async () => {
        setBusy(t.id)
        try {
          const secret = await rotateAppToken(appId, t.id)
          setRotated({ name: t.name, secret })
          onChanged()
        } catch (e) {
          toast({ title: i18nT("couldnTRotate", { value0: (t.name) }), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
          setBusy(null)
        }
      },
    })

  const revoke = (t: AppToken) =>
    confirm({
      title: i18nT("revokeTheToken", { value0: (t.name) }),
      description: i18nT("whateverUsesItStopsWorking2", { value0: (identity.name) }),
      confirmText: i18nT("revokeToken"),
      destructive: true,
      onConfirm: async () => {
        setBusy(t.id)
        try {
          await revokeAppToken(appId, t.id)
          toast({ title: i18nT("tokenRevoked"), tone: "success" })
          onChanged()
        } catch (e) {
          toast({ title: i18nT("couldnTRevoke", { value0: (t.name) }), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
        } finally {
          setBusy(null)
        }
      },
    })

  return (
    <SettingsSection
      level={3}
      title={i18nT("tokens")}
      description={i18nT("eachActsAsTheApp", { value0: (MAX_APP_TOKENS) })}
      action={
        <Button type="button" size="sm" variant="secondary" className={sectionActionClass} disabled={!!why} title={why || undefined} onClick={() => setMaking(true)}>
          <Plus aria-hidden="true" />
          {i18nT("newToken")}</Button>
      }
    >
      {why && (
        <p data-token-why="" className="mb-2 text-xs text-muted-foreground text-pretty">
          {why}
        </p>
      )}
      {tokens.length === 0 ? (
        <p data-tokens-empty="" className="rounded-lg bg-muted/60 px-3 py-3 text-sm text-muted-foreground text-pretty">
          {i18nT("noTokensYetMakeOne")}{" "}{identity.name} {i18nT("runsSoEachCanBe")}</p>
      ) : (
        <ul aria-label={i18nT("tokensFor", { value0: (identity.name) })} className="set-card">
          {tokens.map((t) => (
            <li key={t.id} data-app-token="" className="you-token-row">
              <span aria-hidden="true" className="you-key-tile">
                <Key className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium">{t.name}</span>
                  <code className="shrink-0 font-mono text-2xs text-ink-3" translate="no">
                    {t.token_prefix}…
                  </code>
                </div>
                <p className="you-token-dates">{tokenDates(t)}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {t.scopes.slice(0, SCOPES_SHOWN).map((s) => (
                    <span key={s} className="you-scope" title={scopeLabel(s)}>
                      {s}
                    </span>
                  ))}
                  {t.scopes.length > SCOPES_SHOWN && (
                    <span className="you-scope" title={t.scopes.slice(SCOPES_SHOWN).map(scopeLabel).join(", ")}>
                      +{t.scopes.length - SCOPES_SHOWN}
                    </span>
                  )}
                </div>
              </div>
              {busy === t.id ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-label={i18nT("working2")} />
              ) : (
                <RowMenu
                  label={i18nT("actionsFor", { value0: (t.name) })}
                  items={[
                    { label: i18nT("rotate"), icon: RefreshCw, onSelect: () => rotate(t) },
                    { label: i18nT("revoke3"), icon: Trash2, destructive: true, separated: true, onSelect: () => revoke(t) },
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {making && <AppTokenForm appId={appId} identity={identity} onCreated={onChanged} onDone={() => setMaking(false)} />}
      {rotated && <RotatedSecret name={rotated.name} secret={rotated.secret} onDone={() => setRotated(null)} />}
    </SettingsSection>
  )
}

/**
 * A new token for the app: a name, a life and some of its scopes; then the
 * token, once. A dialog on a computer and the shared sheet on a phone, its
 * actions pinned under what scrolls.
 */
function AppTokenForm({ appId, identity, onCreated, onDone }: { appId: string; identity: AppIdentity; onCreated: () => void; onDone: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const [name, setName] = useState("")
  const [life, setLife] = useState<string>("90")
  const [scopes, setScopes] = useState<Set<string>>(() => new Set(identity.scopes))
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; scopes?: string }>({})
  const [problem, setProblem] = useState("")
  const nameRef = useRef<HTMLInputElement>(null)
  const scopesRef = useRef<HTMLDivElement>(null)
  const lifeId = useId()
  const scopesId = useId()
  const formId = useId()
  const once = useOneTimeSecret("You'd have to make a new one.")
  const close = () => once.mayClose(onDone) && onDone()

  const toggle = (s: string, on: boolean) => {
    setErrors((e) => ({ ...e, scopes: undefined }))
    setScopes((prev) => {
      const next = new Set(prev)
      if (on) next.add(s)
      else next.delete(s)
      return next
    })
  }

  const create = async () => {
    const missing = { name: name.trim() ? undefined : "Give the token a name.", scopes: scopes.size ? undefined : "Choose at least one scope." }
    setErrors(missing)
    setProblem("")
    if (missing.name) return nameRef.current?.focus()
    if (missing.scopes) return scopesRef.current?.querySelector<HTMLButtonElement>("button")?.focus()
    setSaving(true)
    try {
      const made = await mintAppToken(appId, { name: name.trim(), scopes: [...scopes].sort(), expires_in_days: Number(life) })
      once.setSecret(made.plaintext)
      onCreated()
    } catch (e) {
      setProblem(i18nT("couldnTMakeTheToken", { value0: (saidHere(e, i18nT("tryAgainInAMoment"))) }))
    } finally {
      setSaving(false)
    }
  }

  if (once.secret) {
    return (
      <ResponsiveDialog title={i18nT("tokenMade")} description={i18nT("putItWhereverRuns", { value0: (identity.name) })} onClose={close} wide footer={<Button onClick={close}>{i18nT("done")}</Button>}>
        <RevealCard secret={once.secret} what="token" copied={once.copied} copyFailed={once.copyFailed} onCopy={() => void once.copySecret()} />
      </ResponsiveDialog>
    )
  }
  return (
    <ResponsiveDialog
      title={i18nT("newTokenFor", { value0: (identity.name) })}
      description={i18nT("nameItForWhereIt")}
      onClose={close}
      wide
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onDone}>
            {i18nT("cancel")}</Button>
          <Button type="submit" form={formId} busy={saving}>
            {i18nT("makeToken")}</Button>
        </>
      }
    >
        <form
          id={formId}
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <Field label={i18nT("name")} error={errors.name}>
            <Input
              ref={nameRef}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setErrors((x) => ({ ...x, name: undefined }))
              }}
              placeholder={i18nT("productionServer")}
              maxLength={120}
              autoComplete="off"
              name="app-token-name"
            />
          </Field>
          <div className="grid gap-2">
            <Label id={lifeId}>{i18nT("lasts")}</Label>
            <SegmentedControl value={life} onValueChange={setLife} aria-labelledby={lifeId} className="w-fit" options={APP_TOKEN_LIFE} />
          </div>
          <div className="grid gap-2">
            <Label id={scopesId}>{i18nT("scopes")}</Label>
            <ScopeChecklist
              available={identity.scopes}
              selected={scopes}
              onToggle={toggle}
              labelledBy={scopesId}
              describedBy={errors.scopes ? `${scopesId}-error` : undefined}
              idPrefix={`app-token-scope-${appId}`}
              groupRef={scopesRef}
            />
            <p id={`${scopesId}-error`} aria-live="polite" className={cn("text-xs font-medium text-danger-ink", !errors.scopes && "hidden")}>
              {errors.scopes}
            </p>
          </div>
          {problem && (
            <p role="alert" className="text-sm text-danger-ink text-pretty">
              {problem}
            </p>
          )}
        </form>
    </ResponsiveDialog>
  )
}

/** A rotated token's new secret, shown once. */
function RotatedSecret({ name, secret, onDone }: { name: string; secret: string; onDone: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const once = useOneTimeSecret("You'd have to rotate it again.", secret)
  const close = () => once.mayClose(onDone) && onDone()
  return (
    <ResponsiveDialog
      title={i18nT("newSecretFor", { value0: (name) })}
      description={i18nT("theOldOneStoppedWorking")}
      onClose={close}
      wide
      footer={<Button onClick={close}>{i18nT("done")}</Button>}
    >
      <RevealCard secret={secret} what="token" copied={once.copied} copyFailed={once.copyFailed} onCopy={() => void once.copySecret()} />
    </ResponsiveDialog>
  )
}

