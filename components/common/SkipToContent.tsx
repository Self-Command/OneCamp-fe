"use client"

import { useTranslation } from "@/lib/utils/i18n"

export function SkipToContent() {
  const { t: i18nT } = useTranslation()
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[9999] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground focus:text-sm"
    >
      {i18nT("skipToContent")}
    </a>
  )
}
