"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Following a row (gsheets-collab-02): the record's bell. Following is hearing
// of every change to the row and every comment on it, in the inbox; pressed
// again it forgets the choice, so the row's default (an @mention, and threads
// you take part in) applies again. Anyone who may open the row may follow it;
// the server decides who hears what at each change, so someone who loses the
// row hears nothing more. Nothing to press until the state has loaded, or when
// it couldn't be read. Loaded off the table's first load (RecordPanel).

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Bell } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"
import { useFollowChoice } from "@/components/docEditor/follow/useFollowChoice"

const KIND = "table_row"

export default function RowFollow({ rowId, className }: { rowId: string; className?: string }) {
    const { t: i18nT } = useTranslation();
  
  const { state, saving, choose } = useFollowChoice(rowId, KIND)
  if (!state) return null
  const following = state.mode === "all"
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-pressed={following}
      aria-label={following ? i18nT("followingThisRowYouHear") : i18nT("followThisRow")}
      title={following ? i18nT("followingEveryChangeAndComment") : i18nT("followHearOfEveryChange")}
      disabled={saving}
      data-row-follow={following ? "on" : "off"}
      className={cn(following && "text-brand-text hover:text-brand-text", className)}
      onClick={() => void choose(following ? "none" : "all")}
    >
      <Bell className={cn("size-4", following && "fill-current")} aria-hidden="true" />
    </Button>
  )
}
