"use client"

import { useDispatch } from "react-redux"
import type * as Chunk from "@/components/conversation/markUnread"
import { useThreadFollow } from "@/components/conversation/useThreadFollow"
import type { ToastAction } from "@/components/ui/toast"
import { toast, type Toast } from "@/hooks/use-toast"
import * as threadFollow from "@/lib/conversation/threadFollow"
import { cachedData } from "@/lib/swrMutate"
import { apiErrorMessage as said, apiErrorStatus as status } from "@/lib/utils/apiError"
import { useTranslation } from "@/lib/utils/i18n"

// Mark unread's shared part: the phone's sheets (sheetUnread) and a computer's (desktopUnread). It carries no menu, no composer
// and no toast of its own: the toast is the app's (hooks/use-toast), and Try again's button (ui/toast, with its icons) is asked
// of the shell's Toaster, which already holds it, when a toast needs it; so no page's first load reaches ui/toast from here.
const tryAgain = () => import("@/components/ui/toast").then((m) => (again: () => void) => retryWith(m.ToastAction, again))
function RetryAction({ Action, again }: { Action: typeof ToastAction; again: () => void }) {
  const { t: i18nT } = useTranslation()
  return <Action altText={i18nT("tryAgain")} onClick={again}>{i18nT("tryAgain")}</Action>
}
const retryWith = (Action: typeof ToastAction, again: () => void) => <RetryAction Action={Action} again={again} />

/** Does `work` in the chunk, loaded on use and handed what it needs; a chunk that can't load says so, with Try again. */
export function unreadWork(
  dispatch: Chunk.UnreadKit["dispatch"],
  work: (chunk: typeof Chunk, kit: Chunk.UnreadKit) => unknown,
  i18nT?: (key: string, options?: { defaultValue?: string }) => string,
) {
  const failed: Toast = {
    title: i18nT ? i18nT("couldnTMarkItUnread") : "Couldn't mark it unread",
    description: i18nT ? i18nT("checkYourConnectionAndTry") : "Check your connection and try again.",
    variant: "destructive",
  }
  const run = () => void Promise.all([import("@/components/conversation/markUnread"), tryAgain()]).then(
    ([m, retry]) => work(m, { dispatch, toast, t: i18nT, threadFollow, cachedData, failed, said, status, retry }),
    () => void tryAgain().then((retry) => toast({ ...failed, action: retry(run) }), () => toast(failed)),
  )
  run()
}

export function useMarkUnread(scope: Chunk.UnreadScope | null, messageId?: string) {
  const { t: i18nT } = useTranslation()
  const dispatch = useDispatch()
  const root = scope && "thread" in scope ? scope.thread : undefined
  const { following, loading } = useThreadFollow(root)
  if (!scope || !messageId) return null
  // A reply's row waits, busy, while the thread's standing loads, as Follow thread does.
  if (root && loading) return { label: i18nT("markThreadUnread"), busy: true, run: () => {} }
  if (root && following !== true) return null
  return { label: root ? i18nT("markThreadUnread") : i18nT("markUnread"), busy: false, run: () => unreadWork(dispatch, (m, kit) => m.markUnreadIn(kit, scope, messageId), i18nT) }
}
