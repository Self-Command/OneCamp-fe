"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { usePost } from "@/hooks/usePost"
import { ChatGet, ChatPost } from "@/services/endpoints/chat"
import { ChatRecordingPost } from "@/services/endpoints/chat.recordings"
import { RecordingsView } from "@/components/recording/RecordingsView"

/** Recordings of calls in this group, in the one recordings UI. */
export const GroupChatRecording = ({ grpId }: { grpId: string }) => {
      const { t: i18nT } = useTranslation();
    
    const post = usePost()
    return (
        <RecordingsView
            listUrl={`${ChatGet.GroupChatRecordingList}/${grpId}`}
            call={{ kind: "group", id: grpId }}
            subtitle={i18nT("callsRecordedInThisGroup")}
            onRestore={(egressId) => post.makeRequest({ apiEndpoint: ChatRecordingPost.RestoreGroupChatRecording, appendToUrl: `/${egressId}`, quiet: true })}
            onDelete={(egressId) => post.makeRequest({ apiEndpoint: ChatPost.DeleteGroupChatRecording, appendToUrl: `/${egressId}`, showToast: true }).then((answer) => { if (!answer) throw new Error("not deleted") })}
        />
    )
}
