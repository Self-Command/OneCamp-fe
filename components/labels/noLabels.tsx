"use client"
import { useTranslation } from "@/lib/utils/i18n";

// The label picker's empty state (miro-44 L), passed in by the page with the
// EmptyState it already loads: the lazy picker brings none of its own.

import { EmptyState } from "@/components/ui/empty-state"
import { ShieldCheck } from "@/lib/icons"

export function NoLabelsYet() {
    const { t: i18nT } = useTranslation();
  
  return <EmptyState icon={ShieldCheck} headingLevel={3} title={i18nT("noLabelsYet")} description={i18nT("aWorkspaceAdminAddsLabels")} />
}
