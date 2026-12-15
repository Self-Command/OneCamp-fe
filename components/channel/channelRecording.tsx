"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useFetch } from "@/hooks/useFetch"
import { usePost } from "@/hooks/usePost"
import { useWorkspaceAdmin } from "@/hooks/useMyId"
import { GetEndpointUrl } from "@/services/endPoints"
import { ChatGet, ChatPost } from "@/services/endpoints/chat"
import { ChatRecordingPost } from "@/services/endpoints/chat.recordings"
import type { ChannelInfoInterfaceResp } from "@/types/channel"
import type { RecordingPaginationResRaw } from "@/types/recording"
import { RecordingsView } from "@/components/recording/RecordingsView"

const fromChannel = (res: RecordingPaginationResRaw) => res.channel_info

/**
 * A channel's recordings, in the one recordings UI. Its moderators or a
 * workspace admin may delete one (and correct any transcript line), as the
 * server's inChannel() allows.
 */
export const ChannelRecording = ({ channelId }: { channelId: string }) => {
      const { t: i18nT } = useTranslation();
    
    const post = usePost()
    const { data: info } = useFetch<ChannelInfoInterfaceResp>(`${GetEndpointUrl.ChannelBasicInfo}/${channelId}`)
    // ch_is_admin is the channel's moderator count; a workspace admin may too.
    const workspaceAdmin = useWorkspaceAdmin()
    const isAdmin = !!info?.channel_info?.ch_is_admin || workspaceAdmin
    const name = info?.channel_info?.ch_name

    return (
        <RecordingsView
            listUrl={`${ChatGet.ChannelRecordingList}/${channelId}`}
            pick={fromChannel}
            call={{ kind: "channel", id: channelId }}
            subtitle={name ? i18nT("callsRecordedIn", { value0: (name) }) : i18nT("callsRecordedInThisChannel")}
            onRestore={(egressId) => post.makeRequest({ apiEndpoint: ChatRecordingPost.RestoreChannelRecording, appendToUrl: `/${egressId}`, quiet: true })}
            onDelete={
                isAdmin
                    ? (egressId) => post.makeRequest({ apiEndpoint: ChatPost.DeleteChannelRecording, appendToUrl: `/${egressId}`, showToast: true }).then((answer) => { if (!answer) throw new Error("not deleted") })
                    : undefined
            }
        />
    )
}
