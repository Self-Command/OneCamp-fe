"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { SettingRow } from "@/components/ui/settingsSection"
import { PushTurnOn } from "@/components/notifications/PushTurnOn"
import { usePushPermission } from "@/lib/push/askPush"
import { isFirebaseConfigured } from "@/lib/push/firebaseConfig"

const IPHONE = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent)

/** Settings > Notifications' row for this device's push: Turn on, On, or how to unblock it. */
export function PushDeviceRow() {
    const { t: i18nT } = useTranslation();
  
  const permission = usePushPermission()
  // An iPhone gets push from the Home Screen, but only from a server with push set up (CR-887): no advice for one that can't come.
  if (permission === "unsupported" && (!IPHONE() || !isFirebaseConfigured)) return null
  const description =
    permission === "granted"
      ? i18nT("pushOnGrantedDescription", { defaultValue: "On. Notifications reach this device, even with OneCamp closed." })
      : permission === "denied"
        ? i18nT("allowThemForThisSite", {
            defaultValue: "Allow notifications for this site in your browser's settings, then come back.",
          })
        : permission === "default"
          ? i18nT("pushOnDefaultDescription", { defaultValue: "Get notified here, even with OneCamp closed." })
          : i18nT("pushOnIphoneDescription", {
              defaultValue: "On an iPhone, add OneCamp to your Home Screen first (Share, then Add to Home Screen), and open it from there.",
            })
  return (
    <SettingRow label={i18nT("pushOnThisDevice")} controlId="push_device" description={description}>
      {permission === "default" ? (
        <PushTurnOn id="push_device" label={i18nT("turnOnPushOnThis")} />
      ) : (
        <span id="push_device" className="text-ui-sm text-ink-3">
          {permission === "granted" ? i18nT("onEnabled") : permission === "denied" ? i18nT("pushBlocked") : i18nT("notYet")}
        </span>
      )}
    </SettingRow>
  )
}
