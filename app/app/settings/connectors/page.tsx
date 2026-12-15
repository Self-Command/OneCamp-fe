"use client"
import { useTranslation } from "@/lib/utils/i18n";

import dynamic from "next/dynamic"
import ConnectorsCard from "@/components/connectors/ConnectorsCard"
import { SectionHeader } from "../SectionHeader"

// Bringing your Slack DMs shows once your team has imported Slack, and loads
// on its own: the page's first load stays what it was.
const SlackDMsCard = dynamic(() => import("@/components/connectors/SlackDMsCard"), { ssr: false })

export default function ConnectorsSettingsPage() {
      const { t: i18nT } = useTranslation();
    
    return (
        <div className="space-y-10">
            <SectionHeader href="/app/settings/connectors">
                {i18nT("connectYourAccountsSoThe")}</SectionHeader>
            <ConnectorsCard />
            <SlackDMsCard />
        </div>
    )
}
