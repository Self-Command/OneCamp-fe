"use client"
import { useTranslation } from "@/lib/utils/i18n";
import type * as React from "react"
import { tryAgain } from "@/components/ui/error-state"
import { SpotError } from "@/components/ui/graphics/spots"
import { cn } from "@/lib/utils/helpers/cn"
import { useSaysLoadFailure } from "@/lib/http/loadFailure"

/**
 * ErrorState in one row, for a held slot with room for a line (Who knows on
 * the search page): ErrorState's compact form stood taller than a 208px slot,
 * and its Try again fell below the fold (DESIGN-BUILD-16, 25 Oct). The words
 * wrap; Try again keeps the row's end at any width. A file of its own, so the
 * routes that draw ErrorState don't carry it.
 */
export function ErrorRow({
  subject,
  subjectKey,
  onRetry,
  retrying,
  className,
  detail,
  detailKey,
}: {
  subject: string
  subjectKey?: string
  onRetry?: () => void
  retrying?: boolean
  className?: string
  detail?: React.ReactNode
  detailKey?: string
}) {
    const { t: i18nT } = useTranslation();
  
  // Said here, so the request's toast stays quiet (lib/http/loadFailure).
  useSaysLoadFailure()
  return (
    <div className={cn("flex min-w-0 items-center gap-3 [&>button]:shrink-0", className)}>
      <SpotError size={32} className="shrink-0" />
      <p className="min-w-0 flex-1 text-pretty text-meta font-medium text-ink-2">
        {i18nT("couldnTLoad2", { value0: subjectKey ? i18nT(subjectKey, { defaultValue: subject }) : subject })}
        {detail ? (
          <span className="block font-normal text-ink-3">
            {detailKey && typeof detail === "string" ? i18nT(detailKey, { defaultValue: detail }) : detail}
          </span>
        ) : null}
      </p>
      {tryAgain(onRetry, retrying, i18nT("tryAgain"), i18nT("retrying"))}
    </div>
  )
}
