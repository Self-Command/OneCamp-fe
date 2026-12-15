"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { KeyRound, Lock } from "@/lib/icons"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { useRelativeTime } from "@/hooks/useRelativeTime"
import { displayNameOf } from "@/lib/personName"
import { appMutate, patchCached } from "@/lib/swrMutate"
import { docInfoKey } from "@/lib/docCache"
import { cn } from "@/lib/utils/helpers/cn"
import { lockDoc } from "@/services/docAccessService"
import { useDocBus } from "@/components/docEditor/registry/commandBus"
import type { SlotProps } from "@/components/docEditor/registry/types"
import type { DocInfoResponse } from "@/types/doc"
import type { DocLock } from "@/types/docAccess"
import { ChromeSheet } from "./chrome/Sheet"
import { ChoiceCards, InlineError } from "./chrome/parts"
import { setFacts, usePageFacts } from "./chrome/pageFacts"
import { saidHere } from "@/lib/http/saidHere"
import { useDoc } from "./chrome/useDoc"



/** Sets or lifts the lock, and tells every view of the doc at once. */
async function changeLock(docId: string, lock: DocLock) {
  const res = await lockDoc(docId, lock)
  const level = res?.lock ?? lock
  setFacts(docId, { lock: level, unlockedForMe: false })
  patchCached<DocInfoResponse>(docInfoKey(docId), (a) => (a?.data && a.data.doc_lock_level !== level ? { ...a, data: { ...a.data, doc_lock_level: level } } : a))
  // A hard lock moves who may edit: the doc's answer says so again.
  void appMutate(docInfoKey(docId))
}

/**
 * Locking a page (D-12, P1-D). A soft lock is a guard against accidental
 * edits that anyone who can edit lifts, for themselves ("Unlock for me", this
 * tab, until they leave the page) or for everyone; a hard lock, for the owner
 * and full access, holds everyone else at comment, on the server, until
 * someone with full access lifts it.
 */
export default function LockDialog({ docId, onClose }: { docId: string; onClose(): void }) {
    const { t: i18nT } = useTranslation();
  
  const doc = useDoc(docId)
  const facts = usePageFacts(docId)
  const lock = (doc?.doc_lock_level || facts.lock || "") as DocLock
  const full = doc?.doc_full_access === 1 || !!facts.full
  const canEdit = (doc?.doc_edit_access ?? 0) > 0
  const by = doc?.doc_locked_by ? displayNameOf(doc.doc_locked_by) : ""
  const when = useRelativeTime(doc?.doc_locked_at || null)
  const [choice, setChoice] = React.useState<"soft" | "hard">("soft")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")

  const go = async (next: DocLock, said: string) => {
    setBusy(true)
    setError("")
    try {
      await changeLock(docId, next)
      toast({ title: said })
      onClose()
    } catch (e) {
      setError(saidHere(e, i18nT("theLockDidnTChange")))
    } finally {
      setBusy(false)
    }
  }
  const unlockForMe = () => {
    setFacts(docId, { unlockedForMe: true })
    toast({ title: i18nT("unlockedForYou"), description: i18nT("untilYouLeaveThisPage") })
    onClose()
  }
  const lockAgainForMe = () => {
    setFacts(docId, { unlockedForMe: false })
    onClose()
  }
  const who = by ? `${by} locked it${when ? ` · ${when}` : ""}.` : undefined

  if (!lock)
    return (
      <ChromeSheet
        onClose={onClose}
        title={i18nT("lockThisPage")}
        data-doc-lock-dialog=""
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {i18nT("cancel")}</Button>
            <Button size="sm" disabled={choice === "hard" && !full} busy={busy} onClick={() => void go(choice, "Page locked")}>
              {i18nT("lockPage")}</Button>
          </>
        }
      >
        <ChoiceCards
          label={i18nT("howToLockIt")}
          value={choice}
          onChange={setChoice}
          choices={[
            { value: "soft", label: i18nT("lockEdits"), description: i18nT("aGuardAgainstAccidentalChanges") },
            {
              value: "hard",
              label: i18nT("lockForEveryone"),
              description: i18nT("onlyPeopleWithFullAccess3"),
              disabled: !full,
              note: full ? undefined : "Needs full access.",
            },
          ]}
        />
        <InlineError>{error}</InlineError>
      </ChromeSheet>
    )

  if (lock === "soft")
    return (
      <ChromeSheet
        onClose={onClose}
        title={i18nT("thisPageIsLocked")}
        description={who}
        data-doc-lock-dialog="soft"
        footer={
          canEdit ? (
            <>
              {facts.unlockedForMe ? (
                <Button variant="ghost" size="sm" onClick={lockAgainForMe}>
                  {i18nT("lockItAgainForMe")}</Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={unlockForMe}>
                  {i18nT("unlockForMe")}</Button>
              )}
              <Button size="sm" busy={busy} onClick={() => void go("", "Page unlocked")}>
                {i18nT("unlockForEveryone")}</Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" onClick={onClose}>
              {i18nT("closeAction")}</Button>
          )
        }
      >
        <p className="text-ui-sm text-ink-2">
          {facts.unlockedForMe
            ? i18nT("itSUnlockedForYou")
            : i18nT("itSLockedAgainstAccidental")}
        </p>
        {full ? (
          <p className="text-ui-sm text-ink-3">
            {i18nT("needItHeldForEveryone")}{" "}
            <Button variant="link" size="sm" className="h-auto p-0 align-baseline" disabled={busy} onClick={() => void go("hard", "Locked for everyone")}>
              {i18nT("lockItForEveryone")}</Button>
          </p>
        ) : null}
        <InlineError>{error}</InlineError>
      </ChromeSheet>
    )

  return (
    <ChromeSheet
      onClose={onClose}
      title={i18nT("lockedForEveryone")}
      description={who}
      data-doc-lock-dialog="hard"
      footer={
        full ? (
          <>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void go("soft", "It's an edit lock now")}>
              {i18nT("makeItAnEditLock")}</Button>
            <Button size="sm" busy={busy} onClick={() => void go("", "Page unlocked")}>
              {i18nT("unlockForEveryone")}</Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={onClose}>
            {i18nT("closeAction")}</Button>
        )
      }
    >
      <p className="text-ui-sm text-ink-2">
        {full
          ? i18nT("onlyPeopleWithFullAccess")
          : i18nT("onlyPeopleWithFullAccess2")}
      </p>
      <InlineError>{error}</InlineError>
    </ChromeSheet>
  )
}

/**
 * The lock beside the title in the header (titleChips): "Locked", or
 * "Unlocked for you". It opens the lock dialog.
 */
export function LockChip({ docId }: SlotProps) {
    const { t: i18nT } = useTranslation();
  
  const doc = useDoc(docId)
  const facts = usePageFacts(docId)
  const bus = useDocBus()
  const lock = doc?.doc_lock_level || facts.lock || ""
  if (!lock) return null
  const mine = lock === "soft" && !!facts.unlockedForMe
  const Icon = mine ? KeyRound : Lock
  return (
    <button
      type="button"
      data-doc-lock-chip={mine ? "unlocked-for-me" : lock}
      onClick={() => bus.emit("openDialog", { id: "doc.lock" })}
      className={cn(
        "tag ml-1 inline-flex items-center gap-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand",
        lock === "hard" ? "bg-[var(--camp-sun-tint)] text-[var(--camp-sun-ink)]" : "bg-hover text-ink-2 hover:bg-press",
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {mine ? i18nT("unlockedForYou") : i18nT("locked")}
    </button>
  )
}
