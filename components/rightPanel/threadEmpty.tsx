"use client"

import { EmptyState } from "@/components/ui/empty-state"
import { SpotWelcome } from "@/components/ui/graphics/spots"
import { useTranslation } from "@/lib/utils/i18n"

/**
 * A thread nobody has replied to yet: the small welcome spot and one line
 * pointing at the composer. Under the message it showed nothing at all.
 */
export function ThreadEmpty() {
    const { t: i18nT } = useTranslation()
    return (
        <EmptyState
            illustration={<SpotWelcome />}
            title={i18nT("noRepliesYet")}
            description={i18nT("replyToStartThread")}
            className="py-6"
            headingLevel={4}
        />
    )
}
