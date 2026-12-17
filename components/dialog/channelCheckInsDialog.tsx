"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ChannelCheckIns } from "@/components/checkins/ChannelCheckIns"

/** A channel's check-ins, from its ⋯ menu: what it asks, when, and (for its admins) the controls. */
export default function ChannelCheckInsDialog({
  dialogOpenState,
  setOpenState,
  channelId,
}: {
  dialogOpenState: boolean
  setOpenState: (state: boolean) => void
  channelId: string
}) {
    const { t: i18nT } = useTranslation();
  
  return (
    <Dialog onOpenChange={() => setOpenState(false)} open={dialogOpenState}>
      <DialogContent className="max-h-[85dvh] max-w-[95vw] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{i18nT("checkInsTitle")}</DialogTitle>
          <DialogDescription>{i18nT("aQuestionTheChannelIs")}</DialogDescription>
        </DialogHeader>
        <ChannelCheckIns channelId={channelId} />
      </DialogContent>
    </Dialog>
  )
}
