"use client"

import { CheckCircle } from "@/lib/icons"
import { useTranslation } from "@/lib/utils/i18n"

/** One line under a team's name field: the rule it breaks, or what the check found. */
export function TeamNameStatus({ id, error, checking, available, taken }: { id: string; error?: string; checking: boolean; available: boolean; taken: boolean }) {
  const { t: i18nT } = useTranslation()
  return (
    <p id={id} aria-live="polite" className="min-h-5 text-xs">
      {error ? (
        <span className="text-danger-ink">{error}</span>
      ) : taken ? (
        <span className="text-danger-ink">{i18nT("teamNameTaken")}</span>
      ) : available ? (
        <span className="inline-flex items-center gap-1 text-success-ink">
          <CheckCircle className="size-3.5" aria-hidden="true" />
          {i18nT("teamNameAvailable")}
        </span>
      ) : checking ? (
        <span className="text-muted-foreground">{i18nT("teamNameChecking")}</span>
      ) : null}
    </p>
  )
}
