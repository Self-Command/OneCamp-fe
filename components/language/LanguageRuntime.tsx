"use client"

// Loads the saved interface language on first paint and keeps the Chinese UI
// phrase catalog attached to the DOM only while zh-CN is active.

import { useEffect, useRef } from "react"
import { currentLanguage, useTranslation } from "@/lib/utils/i18n"
import { loadLanguage } from "@/lib/utils/i18n/languages"
import { activateDomTranslation, type DomTranslationHandle } from "@/lib/utils/i18n/domTranslator"
import {
  CHINESE_UI_LANGUAGE,
  UI_LANGUAGE_STORAGE_KEY,
  loadUiDictionary,
  profileLanguageWasRequested,
} from "@/lib/utils/i18n/uiLanguage"

export function LanguageRuntime() {
  useTranslation()
  const language = currentLanguage()
  const handleRef = useRef<DomTranslationHandle | null>(null)

  useEffect(() => {
    let cached = ""
    try {
      cached = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY)?.trim() ?? ""
    } catch {
      cached = ""
    }
    if (cached && !profileLanguageWasRequested() && cached !== currentLanguage()) {
      void loadLanguage(cached).catch(() => {})
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== UI_LANGUAGE_STORAGE_KEY || !event.newValue) return
      const next = event.newValue.trim()
      if (next && next !== currentLanguage()) void loadLanguage(next).catch(() => {})
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  useEffect(() => {
    let cancelled = false
    handleRef.current?.deactivate()
    handleRef.current = null
    if (language !== CHINESE_UI_LANGUAGE) return
    void loadUiDictionary(language)
      .then((dictionary) => {
        if (cancelled || !dictionary || currentLanguage() !== CHINESE_UI_LANGUAGE) return
        handleRef.current?.deactivate()
        handleRef.current = activateDomTranslation(dictionary)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      handleRef.current?.deactivate()
      handleRef.current = null
    }
  }, [language])

  return null
}
