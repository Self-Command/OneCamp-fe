"use client"

import { useEffect } from "react"
import { toast } from "@/hooks/use-toast"
import { useStableCallback } from "@/hooks/useStableCallback"
import { useTranslation } from "@/lib/utils/i18n"

// One toast per overlay (DB-151): a repeat failure replaces it; its code coming (overlayCame) takes it down.
const said = new Map<string, { dismiss(): void }>()
export const overlayCame = (title: string) => said.get(title)?.dismiss()

/** A lazy overlay whose code couldn't come as it opened: it says so, once per draw, and closes, freeing its opener. */
export function OverlayUnavailable({ title, onClose, id }: { title: string; onClose: () => void; id?: string }) {
  const { t: i18nT } = useTranslation()
  const close = useStableCallback(onClose)
  const key = id ?? title
  useEffect(() => {
    overlayCame(key)
    said.set(key, toast({ title, description: i18nT("checkYourConnectionThenTry"), variant: "destructive" }))
    close()
  }, [key, title, i18nT, close])
  return null
}
