"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { askPush } from "@/lib/push/askPush"

type Words = (key: string, options?: { defaultValue?: string }) => string

const said = (answer: string, t?: Words) => {
  const say = (key: string, english: string) => (t ? t(key, { defaultValue: english }) : english)
  if (answer === "denied")
    toast({
      title: say("notificationsAreBlockedHere", "Notifications are blocked here"),
      description: say("allowThemForThisSite", "Allow them for this site in your browser's settings, then come back."),
      variant: "destructive",
    })
  else if (answer === "granted") toast({ title: say("pushIsOnForThis", "Push is on for this device") })
}

/**
 * The press that asks for push: askPush runs in the press itself, as Safari and
 * Firefox ask. Shared by the Inbox's card (PushCard, loaded lazily) and Settings'
 * row (PushOnThisDevice), so neither file is loaded both ways (lib/lazy/lazyStaticGuard).
 */
export function PushTurnOn({ id, label }: { id?: string; label: string }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <Button id={id} type="button" size="sm" aria-label={label} onClick={() => void askPush().then((answer) => said(answer, i18nT))}>
      {i18nT("turnOn")}</Button>
  )
}
