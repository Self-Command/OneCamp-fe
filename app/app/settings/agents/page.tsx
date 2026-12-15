"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { sectionActionClass } from "@/components/ui/settingsSection"
import { Plus } from "@/lib/icons"
import MyAIActivityCard from "@/components/ai/MyAIActivityCard"
import AgentsCard from "@/components/admin/AgentsCard"
import McpServersCard from "@/components/admin/McpServersCard"
import DataSourcesCard from "@/components/admin/DataSourcesCard"
import { useCapabilities } from "@/hooks/useCapabilities"
import { CAP_AGENT_MANAGE } from "@/services/capabilityService"
import { FEATURE_AI, useFeatureState } from "@/hooks/useClientConfig"
import { SectionHeader } from "../SectionHeader"
import { SectionLoading } from "../SectionLoading"

const HREF = "/app/settings/agents"

export default function AgentsSettingsPage() {
    const { t: i18nT } = useTranslation();
  
  const { can, isLoading } = useCapabilities()
  // Three answers, not two: "not yet known" is not "no AI here". Read as a
  // yes or no, the page said "This server runs without AI" on servers that
  // have it, until their config arrived.
  const ai = useFeatureState(FEATURE_AI)
  // New agent is the page's one primary action, so it sits in the page's
  // header beside the h1 (as New token does on API tokens), and the Agents
  // section below opens its dialog when it is pressed.
  const [creating, setCreating] = useState(false)

  if (ai === "unknown" || (ai === "available" && isLoading)) {
    return (
      <div className="space-y-10">
        <SectionHeader href={HREF} />
        <SectionLoading label={i18nT("loadingAgentsAndSkills")} />
      </div>
    )
  }

  if (ai === "unavailable") {
    return (
      <div className="space-y-10">
        <SectionHeader href={HREF}>
          {i18nT("thisServerRunsWithoutAI")}</SectionHeader>
      </div>
    )
  }

  // NOT A DEAD END ANY MORE. Managing agents is a privilege; seeing the decisions
  // taken in your name is not. This branch used to say "agents aren't available
  // for you" and stop, which told a member that the governance they are subject
  // to is none of their business.
  if (!can(CAP_AGENT_MANAGE)) {
    return (
      <div className="space-y-10">
        <SectionHeader href={HREF}>
          {i18nT("buildingAgentsIsTurnedOff")}</SectionHeader>
        <MyAIActivityCard />
      </div>
    )
  }

  return (
    // The agents first: the page is named for them. The record of what was
    // done in your name follows the things that do it.
    <div className="space-y-10">
      <SectionHeader
        href={HREF}
        actions={
          <Button size="sm" className={sectionActionClass} onClick={() => setCreating(true)}>
            <Plus />
            {i18nT("newAgent")}</Button>
        }
      />
      <AgentsCard creating={creating} onCreatingChange={setCreating} />
      <McpServersCard />
      <DataSourcesCard />
      <MyAIActivityCard />
    </div>
  )
}
