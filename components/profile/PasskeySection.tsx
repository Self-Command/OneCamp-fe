"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Passkeys, in profile settings beside the password and two-step cards: add
// one on this device, see where you have them, rename or remove them. A
// passkey signs you in with your fingerprint, face or device PIN.

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Fingerprint, Laptop, LoaderCircle, Pencil, Smartphone } from "@/lib/icons"
import { useConfirm } from "@/hooks/useConfirm"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { passkeyErrorMessage, passkeysSupported } from "@/lib/auth/webauthn"
import { addPasskey, listPasskeys, removePasskey, renamePasskey, type Passkey } from "@/services/passkeyService"
import { shortDate } from "@/lib/utils/date/shortDate"
import { SettingsCardError } from "@/components/ui/settingsSection"

const when = (iso: string) => shortDate(new Date(iso))

/** A name for a passkey made here, from what the browser says it runs on. */
function deviceName(t: (key: string, options?: { defaultValue?: string; value0?: string | number }) => string) {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent
  const os = /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : t("thisDevice")
  return t("passkeyOnDevice", { value0: os })
}

/** The glyph for where a passkey lives, read from its name. */
function deviceGlyph(name: string) {
  if (/iphone|ipad|android|phone/i.test(name)) return Smartphone
  if (/mac|windows|linux|laptop|pc/i.test(name)) return Laptop
  return Fingerprint
}

export function PasskeySection() {
    const { t: i18nT } = useTranslation();
  
  const [keys, setKeys] = useState<Passkey[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  // The list couldn't be read: the server's reason ("" for none), said by the
  // row itself (SettingsCardError, which keeps the request's toast quiet),
  // apart from a failed action's message.
  const [loadProblem, setLoadProblem] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const supported = passkeysSupported()
  const confirm = useConfirm()

  const refresh = useCallback(async () => {
    try {
      setKeys(await listPasskeys())
      setLoadProblem(null)
    } catch (e) {
      setLoadProblem(apiErrorMessage(e))
    }
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError("")
    try {
      await fn()
      await refresh()
    } catch (e) {
      // The server's refusals come with a response; the browser's don't.
      const msg = (e as { response?: unknown })?.response
        ? apiErrorMessage(e)
        : passkeyErrorMessage(e, {
            alreadyAdded: i18nT("passkeyAlreadyAdded"),
            unsupportedAddress: i18nT("passkeyUnsupportedAddress"),
            browserFailed: i18nT("passkeyBrowserFailed"),
          })
      if (msg) setError(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {loadProblem !== null ? (
        <SettingsCardError title={i18nT("couldnTLoadYourPasskeys")} reason={loadProblem || undefined} onRetry={() => void refresh()} />
      ) : (
        <div data-setting-row="" className="set-row space-y-2">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <h3 className="text-sm font-medium leading-5">{i18nT("passkeys")}</h3>
              <p className="text-xs text-muted-foreground text-pretty">
                {supported ? i18nT("signInWithYourFingerprint") : i18nT("thisBrowserCanTUse")}
              </p>
            </div>
            {supported && (
              <Button size="sm" variant="secondary" className="shrink-0" disabled={busy} onClick={() => run(() => addPasskey(deviceName(i18nT)))}>
                {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {i18nT("addAPasskey")}</Button>
            )}
          </div>
          {error && <p role="alert" className="text-xs text-danger-ink">{error}</p>}
        </div>
      )}

      {keys && keys.length > 0 && (
        <ul aria-label={i18nT("yourPasskeys")} className="you-passkeys contents">
          {keys.map((k) => {
            const Glyph = deviceGlyph(k.name)
            return (
              <li key={k.id} data-passkey-row="" className="set-row flex items-center gap-3">
                <span aria-hidden="true" className="you-key-tile">
                  <Glyph className="size-3.5" />
                </span>
                {renaming?.id === k.id ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void run(async () => {
                        await renamePasskey(k.id, renaming.name)
                        setRenaming(null)
                      })
                    }}
                  >
                    <Input value={renaming.name} onChange={(e) => setRenaming({ id: k.id, name: e.target.value })} maxLength={60} aria-label={i18nT("passkeyName")} className="h-8" autoFocus />
                    <Button type="submit" size="sm" variant="secondary" disabled={busy}>{i18nT("save")}</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(null)}>{i18nT("cancel")}</Button>
                  </form>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{k.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {i18nT("added2")}{" "}{when(k.created_at)}
                        {k.last_used_at ? i18nT("lastUsed3", { value0: (when(k.last_used_at)) }) : i18nT("notUsedYet2")}
                      </p>
                    </div>
                    <Button size="icon" variant="ghost" className="size-8 shrink-0" aria-label={i18nT("rename4", { value0: (k.name) })} onClick={() => setRenaming({ id: k.id, name: k.name })}>
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="shrink-0 text-danger-ink hover:text-danger-ink"
                      aria-label={i18nT("remove2", { value0: (k.name) })}
                      disabled={busy}
                      onClick={() =>
                        confirm({
                          title: i18nT("removeThisPasskey"),
                          description: i18nT("willStopSigningYouIn", { value0: (k.name) }),
                          confirmText: i18nT("removePasskey"),
                          destructive: true,
                          onConfirm: () => run(() => removePasskey(k.id)),
                        })
                      }
                    >
                      {i18nT("remove")}</Button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
