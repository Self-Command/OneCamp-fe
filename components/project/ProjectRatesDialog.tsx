"use client"
import { useTranslation } from "@/lib/utils/i18n";

// What a project's time is billed at: one currency, an hourly rate for
// everyone, and a rate of their own for anyone who differs. Its admins set it;
// the time report and invoices then say what the billable time comes to.

import { displayNameOf } from "@/lib/personName"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import axiosInstance from "@/lib/axiosInstance"
import { Button } from "@/components/ui/button"
import { ErrorState } from "@/components/ui/error-state"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { IdentityMark } from "@/components/ui/graphics/IdentityMark"
import { avatarSeed } from "@/lib/utils/getAvatarColor"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useFetch } from "@/hooks/useFetch"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { Loader2 } from "@/lib/icons"
import { CURRENCIES, centsOf, fromCents, type ProjectRates } from "@/lib/rates"
import { apiErrorStatus } from "@/lib/utils/apiError"
import { GetEndpointUrl } from "@/services/endPoints"
import { ProjectsGet } from "@/services/endpoints/projects"
import type { ProjectInfoRawInterface } from "@/types/project"

export function ProjectRatesDialog({
  projectId,
  open,
  onOpenChange,
  onSaved,
}: {
  projectId: string
  open: boolean
  onOpenChange: (o: boolean) => void
  onSaved: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const confirm = useConfirm()
  const url = `${ProjectsGet.ProjectRates}/${projectId}/rates`
  const rates = useFetch<{ data: ProjectRates }>(open ? url : "")
  const members = useFetch<ProjectInfoRawInterface>(open ? `${GetEndpointUrl.GetProjectMembers}/${projectId}` : "")
  const [currency, setCurrency] = useState("USD")
  const [everyone, setEveryone] = useState("")
  const [own, setOwn] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const [retrying, setRetrying] = useState(false)

  // The form starts from what's saved, once per opening: a read again in the
  // background (back to the tab) must not wipe what someone is typing. So a
  // save sends the version the form was filled from, not a later read's:
  // rates someone changed meanwhile are refused (409), never saved over.
  const saved = rates.data?.data
  const filled = useRef(false)
  const version = useRef("")
  const fill = useCallback((s: ProjectRates) => {
    filled.current = true
    version.current = s.updated_at ?? ""
    if (s.set) setCurrency(s.currency ?? "USD")
    setEveryone(s.set ? fromCents(s.default_rate_cents) : "")
    setOwn(Object.fromEntries(s.people.map((p) => [p.user_uuid, fromCents(p.rate_cents)])))
  }, [])
  useEffect(() => {
    if (!open) filled.current = false
  }, [open])
  useEffect(() => {
    if (saved && !filled.current) fill(saved)
  }, [saved, fill])

  // Everyone on the project, by name, and anyone with a rate who has since
  // left: their rate still prices the time they logged, so it stays.
  const people = useMemo(() => {
    const seen = new Set<string>()
    const now = (members.data?.data?.project_members ?? [])
      .filter((u) => u.user_uuid && !u.is_bot && !seen.has(u.user_uuid) && seen.add(u.user_uuid))
      .map((u) => ({ id: u.user_uuid, name: displayNameOf(u) || "A member", left: false }))
    const gone = (saved?.people ?? [])
      .filter((p) => !seen.has(p.user_uuid))
      .map((p) => ({ id: p.user_uuid, name: "Someone no longer on the project", left: true }))
    return [...now, ...gone]
  }, [members.data, saved])

  const save = async () => {
    if (everyone.trim() === "") return setProblem(i18nT("giveTheRateForEveryone"))
    const base = centsOf(everyone)
    if (base === null) return setProblem(i18nT("theRateForEveryoneIsn", { value0: (fromCents(8550)) }))
    const list: { user_uuid: string; rate_cents: number }[] = []
    for (const p of people) {
      const v = (own[p.id] ?? "").trim()
      if (v === "") continue
      const cents = centsOf(v)
      if (cents === null) return setProblem(i18nT("sRateIsnTAn", { value0: (p.left ? i18nT("aFormerMember") : p.name), value1: (fromCents(8550)) }))
      list.push({ user_uuid: p.id, rate_cents: cents })
    }
    setProblem("")
    setBusy(true)
    try {
      await axiosInstance.post(url, { currency, default_rate_cents: base, people: list, updated_at: version.current })
      await rates.mutate()
      toast({ title: i18nT("ratesSaved"), description: i18nT("theTimeReportAndInvoices") })
      onSaved()
      onOpenChange(false)
    } catch (err) {
      // The server's message is shown already. Rates changed since the form
      // was filled are read again and shown, so the next save is made on them.
      if (apiErrorStatus(err) === 409) {
        const latest = await rates.mutate()
        if (latest) fill(latest.data)
      }
    } finally {
      setBusy(false)
    }
  }

  // Stopping deletes every rate at once (the currency, the default and each
  // person's), with no way back, so it asks first (UX review A20).
  const askStop = () =>
    confirm({
      title: i18nT("stopBillingThisProject"),
      description: i18nT("itsRatesAreDeletedThe"),
      confirmText: i18nT("stopBilling"),
      cancelText: i18nT("keepBilling"),
      destructive: true,
      onConfirm: () => stop(),
    })

  const stop = async () => {
    setBusy(true)
    try {
      await axiosInstance.post(`${url}/delete`, {})
      await rates.mutate()
      toast({ title: i18nT("billingStopped"), description: i18nT("theTimeReportShowsHours") })
      onSaved()
      onOpenChange(false)
    } catch {
      // The server's message is shown already.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{i18nT("rates")}</DialogTitle>
          <DialogDescription>
            {i18nT("whatThisProjectSBillable")}</DialogDescription>
        </DialogHeader>
        {/* A form drawn without both reads would save over the rates it never
            showed: a failed rates read looked like a project with none, in
            USD. It says the read failed, with Try again, and has no Save. */}
        {(rates.isError || members.isError) && !(saved && members.data) ? (
          <ErrorState
            compact
            subject="these rates"
            subjectKey="errorLoadTheseRates"
            retrying={retrying}
            onRetry={() => {
              setRetrying(true)
              void Promise.all([rates.isError && rates.mutate(), members.isError && members.mutate()]).finally(() => setRetrying(false))
            }}
          />
        ) : rates.isLoading || members.isLoading || !saved ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <div className="grid grid-cols-[1fr_8rem] gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="rate-everyone">{i18nT("everyonePerHour")}</Label>
                <Input id="rate-everyone" inputMode="decimal" value={everyone} placeholder="e.g. 85" required onChange={(e) => setEveryone(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label>{i18nT("currency")}</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger className="h-9" aria-label={i18nT("currency")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {people.length > 0 && (
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-ui-sm font-medium text-foreground">{i18nT("peopleWithARateOf")}</legend>
                <p className="text-xs text-ink-3">{i18nT("leaveARateEmptyAnd")}</p>
                <ul className="grid gap-1 rounded-lg bg-sunken p-2">
                  {people.map((p) => (
                    <li key={p.id} className="grid grid-cols-[1fr_10rem] items-center gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        {!p.left && <IdentityMark variant="avatar" id={avatarSeed(p.name)} label={p.name} size={22} />}
                        <Label htmlFor={`rate-${p.id}`} className={p.left ? "truncate font-normal italic text-ink-3" : "truncate font-normal"}>
                          {p.name}
                        </Label>
                      </span>
                      <Input
                        id={`rate-${p.id}`}
                        inputMode="decimal"
                        value={own[p.id] ?? ""}
                        placeholder={everyone.trim() ? i18nT("asEveryone", { value0: (everyone.trim()) }) : i18nT("asEveryone2")}
                        onChange={(e) => setOwn({ ...own, [p.id]: e.target.value })}
                      />
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
            {problem && (
              <p role="alert" className="text-sm text-danger-ink">
                {problem}
              </p>
            )}
            <DialogFooter className="gap-2 sm:justify-between">
              {saved?.set ? (
                <Button type="button" variant="ghost" className="text-danger-ink" onClick={askStop} disabled={busy}>
                  {i18nT("stopBillingThisProject2")}</Button>
              ) : (
                <span />
              )}
              <Button type="submit" busy={busy}>
                {i18nT("saveRates")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
