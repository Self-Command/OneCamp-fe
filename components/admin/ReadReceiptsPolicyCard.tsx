"use client"
import { useTranslation } from "@/lib/utils/i18n";

// The workspace's read receipts: on (each person can turn theirs off), or
// off for everyone. On by default, as in Teams and Zulip.
//
// Design v3 (admin A7): one switch row that saves on change and says "Saved"
// beside its label; a refusal puts the switch back, shakes the row and leaves
// the server's reason under the label. No toast for a routine save.
//
// Beside it, chat B28's join and leave lines in large channels (the
// workspace's chat.lines.joins_large), chat P4's link previews in messages
// (chat.link_previews) and chat B25b's custom emoji kept to admins
// (chat.custom_emoji_admins_only), each read from and saved to the admin
// policies as the docs policies are. The custom emoji themselves have one home,
// Settings › Custom emoji, where members add them and admins delete any: this
// card only links there, so the emoji card is one lazy chunk with one importer
// (Turbopack cuts a chunk per importer: a second one was a second copy, 23 KB
// gz). Admins only: the admin layout shows
// this page to admins alone, and the server's /admin routes refuse anyone
// else.
//
// The card is a lazy chunk: it takes the policies' path from
// components/admin/adminPolicies, which only the lazy admin cards import, and
// the service the app shell loads (services/workAccessService) for its types
// alone, so neither the card nor the admin page re-cuts the shared chunks
// (app/readReceiptsLazy.test).

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { SettingsCard, SettingsCardError, SettingsRowsSkeleton, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { switchOffer, useSaveStatus } from "@/components/ui/saveStatus"
import { setReadReceiptsPolicy, useWorkspaceSettings, type WorkspaceSettings } from "@/services/settingsService"
import { useFetch } from "@/hooks/useFetch"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import type { PolicyInfo } from "@/services/workAccessService"
import { ADMIN_POLICIES_KEY } from "@/components/admin/adminPolicies"
import { usePolicySwitch } from "@/components/admin/usePolicySwitch"

/** Joins and leaves as lines in public channels of more than 20 people. */
const JOIN_LINES = "chat.lines.joins_large"
/** Cards for links to other sites in messages (chat P4): on unless an admin turns them off. */
const LINK_PREVIEWS = "chat.link_previews"
/** Adding custom emoji kept to admins (chat B25b): off unless an admin turns it on. */
const CUSTOM_EMOJI_ADMINS_ONLY = "chat.custom_emoji_admins_only"

/** One admin policy's switch, in a section of its own (chat B28's join lines, chat P4's link previews). */
function PolicySwitchSection({ policy, id, title, description, label, row, what }: {
    policy: string
    id: string
    title: string
    description: string
    /** The switch's name, as a save's offer to undo names it. */
    label: string
    /** The row, written at the call site with a literal id and label, so the settings search finds it. */
    row: (sw: ReturnType<typeof usePolicySwitch>) => ReactNode
    /** The setting, as a failure or the loading row names it. */
    what: string
}) {
      const { t: i18nT } = useTranslation();
    
    const policies = useFetch<{ data: PolicyInfo[] }>(ADMIN_POLICIES_KEY, undefined, undefined, OWN_ERRORS)
    const info = policies.data?.data?.find((p) => p.key === policy)
    const sw = usePolicySwitch(policy, label, info)

    // A server that doesn't offer the policy has no switch to show.
    if (policies.data && !info) return null

    return (
        <SettingsSection id={`general-${id}`} title={title} description={description}>
            <SettingsCard>
                {policies.isError && !policies.data ? (
                    <SettingsCardError what={what} onRetry={() => void policies.mutate()} />
                ) : !info ? (
                    <div aria-label={i18nT("loading3", { value0: (what) })} className="contents">
                        <SettingsRowsSkeleton rows={1} />
                    </div>
                ) : (
                    row(sw)
                )}
            </SettingsCard>
        </SettingsSection>
    )
}

export default function ReadReceiptsPolicyCard() {
      const { t: i18nT } = useTranslation();
    
    // The workspace's settings, read once for every card that shows a part of
    // them. The switch is never drawn from a guess: a failed read used to leave
    // it at its default, on, beside a toast that soon left.
    const { settings, isLoading, isError, mutate } = useWorkspaceSettings()
    // The value being saved, shown at once; null once the server has answered.
    const [pending, setPending] = useState<boolean | null>(null)
    const { status, run } = useSaveStatus()
    const enabled = pending ?? (settings ? settings.read_receipts_enabled !== false : null)

    const toggle = async (next: boolean): Promise<boolean> => {
        setPending(next)
        const held = await run(async () => {
            const applied = await setReadReceiptsPolicy(next)
            await mutate(
                (d) => (d?.data ? { ...d, data: { ...d.data, read_receipts_enabled: applied } as WorkspaceSettings } : d),
                { revalidate: false },
            )
        }, switchOffer("Allow read receipts", next, toggle))
        // Back to what the server holds: the saved value, or the old one.
        setPending(null)
        return held
    }

    const failed = isError || (!isLoading && !settings)

    return (
        <>
            <SettingsSection
                id="general-read-receipts"
                title={i18nT("readReceipts")}
                description={i18nT("inDMsAndGroupChats")}
            >
                <SettingsCard>
                    {failed ? (
                        <SettingsCardError what="the read receipts setting" onRetry={() => void mutate()} />
                    ) : enabled === null ? (
                        <div aria-label={i18nT("loadingTheReadReceiptsSetting")} className="contents">
                            <SettingsRowsSkeleton rows={1} />
                        </div>
                    ) : (
                        <SwitchRow
                            label={i18nT("allowReadReceipts")}
                            description={i18nT("whenOffNobodySeesWho")}
                            checked={enabled}
                            disabled={status.state === "saving"}
                            status={status}
                            onChange={(v) => void toggle(v)}
                        />
                    )}
                </SettingsCard>
            </SettingsSection>
            <PolicySwitchSection
                policy={JOIN_LINES}
                id="join-lines"
                title={i18nT("joinsAndLeaves")}
                description={i18nT("whoCameAndWentAs")}
                label={i18nT("joinAndLeaveLinesIn")}
                row={(sw) => (
                    <SwitchRow
                        id="chat-join-lines"
                        label={i18nT("joinAndLeaveLinesIn")}
                        description={i18nT("publicChannelsOver20People")}
                        {...sw}
                    />
                )}
                what="the join and leave lines setting"
            />
            <PolicySwitchSection
                policy={LINK_PREVIEWS}
                id="link-previews"
                title={i18nT("linkPreviews")}
                description={i18nT("aCardUnderAMessage")}
                label={i18nT("linkPreviewsInMessages")}
                row={(sw) => (
                    <SwitchRow
                        id="chat-link-previews"
                        label={i18nT("linkPreviewsInMessages")}
                        description={i18nT("whenOffNothingIsFetched")}
                        {...sw}
                    />
                )}
                what="the link previews setting"
            />
            <PolicySwitchSection
                policy={CUSTOM_EMOJI_ADMINS_ONLY}
                id="custom-emoji"
                title={i18nT("customEmoji")}
                description={i18nT("whoAddsTheWorkspaceS")}
                label={i18nT("onlyAdminsAddCustomEmoji")}
                row={(sw) => (
                    <>
                        <SwitchRow
                            id="chat-custom-emoji-admins-only"
                            label={i18nT("onlyAdminsAddCustomEmoji")}
                            description={i18nT("whenOffAnyMemberCan")}
                            {...sw}
                        />
                        {/* The list, adding and deleting live in Settings, for every member. */}
                        <p className="set-row text-ui">
                            <Link
                                href="/app/settings/emoji"
                                className="inline-flex min-h-11 items-center rounded-sm font-medium text-brand-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring md:min-h-0"
                            >
                                {i18nT("manageCustomEmojiInSettings")}</Link>
                        </p>
                    </>
                )}
                what="the custom emoji setting"
            />
        </>
    )
}
