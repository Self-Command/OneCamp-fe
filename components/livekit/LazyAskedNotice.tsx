"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { Button } from "@/components/ui/button"
import { lazyPart } from "@/lib/lazy/lazyPart"
import type { AskedNoticeProps } from "./AskedNotice"
import { callNoticeCard } from "./callNoticeCard"

/** Its code couldn't come: the guest is still held, so it says so, with Try again and Leave call. */
function Unavailable({ mark, title, data, onLeave, retry }: AskedNoticeProps & { retry: () => void }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <div role="alert" data-part-failed="" {...data} className={callNoticeCard}>
      <p className="flex items-center gap-2 font-medium">
        {mark}
        {title}
      </p>
      <p className="mt-1 text-[#A8ABB1]">{i18nT("thisNoticeDidnTLoad")}</p>
      <div className="mt-2.5 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onLeave} className="text-danger-ink hover:text-danger-ink">
          {i18nT("leaveCall")}</Button>
        <Button size="sm" variant="secondary" onClick={retry}>
          {i18nT("tryAgain")}</Button>
      </div>
    </div>
  )
}

/**
 * The notice that asks first (zoom-09): a guest's alone, so its one import()
 * is here, imported by the guest's call page alone (GuestMeeting) and handed
 * to the call as asked. An import() inside the call built a copy of it, and of
 * the dialog it draws with, for every kind of page that holds a call, though
 * no member ever opens it (callBuildsOnceGuard). Its code comes the first time
 * a notice asks (lazyPart, already on the page for the call itself).
 */
export const LazyAskedNotice = lazyPart<AskedNoticeProps>(() => import("./AskedNotice").then((m) => m.default), { failed: Unavailable }).Part
