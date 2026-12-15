"use client"

import { useEffect } from "react"
import useSWR from "swr"
import { loadLanguage } from "@/lib/utils/i18n/languages"
import { GetEndpointUrl } from "@/services/endPoints"
import type { UserProfileInterface } from "@/types/user"

// The shared demo account belongs to every visitor: a visitor's language stays
// with the language they choose in their own browser.
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true"

/**
 * Applies the member's saved app language from the profile cache. Mounted in
 * the existing lazy preferences chunk, so i18next stays off the first screen.
 */
export function LanguageSync() {
  const profile = useSWR<UserProfileInterface>(DEMO ? null : GetEndpointUrl.SelfProfile, null)
  const language = profile.data?.data?.user_app_lang

  useEffect(() => {
    if (!language) return
    // A locale chunk that cannot load leaves the current language in place.
    void loadLanguage(language).catch(() => {})
  }, [language])

  return null
}
