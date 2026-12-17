import { displayNameOf } from "@/lib/personName"
import { useMemo } from "react";
import { ConversationMessages } from "@/components/conversation/ConversationMessages";
import { groupList } from "@/components/conversation/GroupRows";
import { Composer } from "@/components/conversation/Composer";
import { groupComposerPlaceholder } from "@/lib/utils/composerPlaceholders";
import CatchMeUpBanner from "@/components/ai/CatchMeUpBanner";
import { useFetchOnlyOnce } from "@/hooks/useFetch";
import { RawUserDMInterface } from "@/types/user";
import { GetEndpointUrl } from "@/services/endPoints";
import { ChatSkeleton } from "@/components/ui/AppSkeleton";
import { TabbedBody } from "@/components/conversation/tabs/TabbedBody";
import { useTranslation } from "@/lib/utils/i18n";

export const GrpChatIdMobile = ({grpId, handleSend}: {grpId: string, handleSend: (latestContent?: string) => boolean | void }) => {
    const { t: i18nT } = useTranslation();
    const list = useMemo(() => groupList(grpId), [grpId])
    const dmParticipantsInfo  = useFetchOnlyOnce<RawUserDMInterface>(`${GetEndpointUrl.GetDmGroupParticipants}/${grpId}`)
    const participants = dmParticipantsInfo.data?.data?.dm_participants || []

    if (dmParticipantsInfo.isLoading) return <ChatSkeleton />

    return (
        <div className='flex flex-col h-full'>
            {/* Its tabs (chat B16), sideways under the header; an open tab takes the messages' place. */}
            <TabbedBody phone />
            <CatchMeUpBanner
                channelUUID={grpId}
                channelName={participants.slice(0, 3).map(u => displayNameOf(u)).join(', ') + (participants.length > 3 ? '...' : '')}
                isChannel={false}
                type="group"
            />
            <div className="flex-1 min-h-0">
                <ConversationMessages list={list} />
            </div>
            <div>
                <Composer phone handleSend={handleSend} placeholder={groupComposerPlaceholder(i18nT)} />
            </div>

        </div>
    )
}
