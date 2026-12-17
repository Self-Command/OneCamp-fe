"use client"

import { useCallback } from "react"
import { useFetch } from "@/hooks/useFetch"
import { useToast } from "@/hooks/use-toast"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { useTranslation } from "@/lib/utils/i18n"
import { tabsKey, type ConversationTabs, type TabbedRef } from "@/lib/conversation/tabs"

/**
 * A conversation's tabs (lib/conversation/tabs) as the strip, the open tab and
 * the picker read and change them: one read per conversation however many ask
 * (SWR shares the key), and each change answers the tabs as they are now,
 * which replace what was shown. A refusal is said in a toast, in the server's
 * words, and the tabs are read again. A line about a tab, arriving in the
 * conversation, reads them again too (lib/conversation/liveSystemLine,
 * followSystemLine).
 */
export function useTabs(ref: TabbedRef) {
  const { t: i18nT } = useTranslation()
  const key = tabsKey(ref)
  const { data, isError, mutate } = useFetch<{ data: ConversationTabs }>(key, undefined, undefined, OWN_ERRORS)
  const { toast } = useToast()

  const run = useCallback(
    async (titleKey: string, call: () => Promise<ConversationTabs>): Promise<ConversationTabs | null> => {
      try {
        const next = await call()
        void mutate({ data: next }, { revalidate: false })
        return next
      } catch (error) {
        void mutate()
        toast({
          title: i18nT(titleKey),
          description: apiErrorMessage(error, i18nT("tryAgainInAMoment")),
          variant: "destructive",
        })
        return null
      }
    },
    [mutate, toast, i18nT],
  )

  return { tabs: data?.data, failed: !!isError && !data, run, reload: mutate }
}
