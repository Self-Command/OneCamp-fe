"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useState } from "react"
import ApiTokensCard from "@/components/admin/ApiTokensCard"
import { Button } from "@/components/ui/button"
import { SETTINGS_STACK, sectionActionClass } from "@/components/ui/settingsSection"
import { Plus } from "@/lib/icons"
import { SectionHeader } from "../SectionHeader"

export default function ApiTokensSettingsPage() {
    const { t: i18nT } = useTranslation();
  
  // The page's one primary action sits in its header and opens the card's dialog.
  const [creating, setCreating] = useState(false)
  return (
    <div className={SETTINGS_STACK}>
      <SectionHeader
        href="/app/settings/api-tokens"
        actions={
          <Button size="sm" onClick={() => setCreating(true)} className={sectionActionClass}>
            <Plus aria-hidden="true" />
            {i18nT("newToken")}</Button>
        }
      >
        {i18nT("aTokenActsAsYou")}{" "}
        {/* nowrap: a phone broke the header in two at the space. */}
        <code className="whitespace-nowrap rounded-sm bg-sunken px-1 font-mono text-xs" translate="no">Authorization: Bearer …</code>.
      </SectionHeader>
      <ApiTokensCard creating={creating} onCreatingChange={setCreating} />
    </div>
  )
}
