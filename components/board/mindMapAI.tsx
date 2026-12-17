"use client"

// Expand with AI on a mind map node (miro-15): the AI edition's add-on to the shared bar's More (lib/addOns/mindMap.ts).
// AI-only (lib/editionBoundary.test.ts AI_ONLY): the AI-free line leaves this file out, and its bar offers no AI.
// Who: the bar shows only to board editors; this shows where Ask AI shows, and the server answers under the same rights.
import * as React from "react"
import { useTranslation } from "@/lib/utils/i18n"
import axiosInstance from "@/lib/axiosInstance"
import { useToast } from "@/hooks/use-toast"
import { provideAddOns, type AddOnAction, type MindMapNodeOffer } from "@/lib/addOns/core"
import { aiNoResult } from "@/lib/board/boardAI"
import { showAICursor } from "@/lib/board/presenceFields"
import { Spark } from "@/components/ui/graphics/motifs"
import { saidHere } from "@/lib/http/saidHere"
import { BoardsPost } from "@/services/endpoints/boards"

const TITLE = "Expand with AI"

/** Asks once for the node's subtopics and adds the answer's ideas under it, as one change. */
function useExpandWithAI(offer: MindMapNodeOffer): AddOnAction[] {
  const { t: i18nT } = useTranslation()
  const { toast } = useToast()
  const [busy, setBusy] = React.useState(false)
  const run = async () => {
    const title = i18nT("mindMapExpandWithAI", { defaultValue: TITLE })
    if (offer.held || !offer.ready(title)) return
    setBusy(true)
    offer.working(true)
    try {
      const { node, root } = await offer.words()
      const prompt = root ? `Subtopics of "${node}" in a mind map of "${root}"` : `Subtopics of "${node}"`
      const res = await axiosInstance.post(BoardsPost.GenerateBoardDiagram, { board_uuid: offer.boardId, prompt, type: "mindmap" })
      const made = await offer.grow(res.data?.data, node)
      if (made === null) return offer.refuse(title, aiNoResult(i18nT))
      // Everyone on the board sees the AI's cursor go to the ideas it added (miro-20 4).
      showAICursor(offer.presence, made)
      toast({
        title:
          made.length === 1
            ? i18nT("mindMapAddedOneIdea")
            : i18nT("mindMapAddedManyIdeas", { value0: made.length }),
        description: i18nT("mindMapUnderNode", { value0: node }),
      })
    } catch (e) {
      offer.refuse(title, saidHere(e, aiNoResult(i18nT)))
    } finally {
      setBusy(false)
      offer.working(false)
    }
  }
  return [
    {
      key: "expand",
      label: busy
        ? i18nT("mindMapExpanding")
        : i18nT("mindMapExpandWithAI", { defaultValue: TITLE }),
      icon: Spark,
      busy,
      run: () => void run(),
    },
  ]
}

provideAddOns({ useMindMapNode: useExpandWithAI })
