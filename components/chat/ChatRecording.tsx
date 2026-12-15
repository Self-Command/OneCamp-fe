"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { usePost } from "@/hooks/usePost"
import { ChatGet, ChatPost } from "@/services/endpoints/chat"
import { ChatRecordingPost } from "@/services/endpoints/chat.recordings"
import { RecordingsView } from "@/components/recording/RecordingsView"

/** Recordings of calls in this conversation, in the one recordings UI. */
export const ChatRecording = ({ chatId }: { chatId: string }) => {
      const { t: i18nT } = useTranslation();
    
    const post = usePost()
    return (
        <RecordingsView
            listUrl={`${ChatGet.ChatRecordingList}/${chatId}`}
            call={{ kind: "dm", id: chatId }}
            subtitle={i18nT("callsRecordedInThisConversation")}
            onRestore={(egressId) => post.makeRequest({ apiEndpoint: ChatRecordingPost.RestoreChatRecording, appendToUrl: `/${egressId}`, quiet: true })}
            onDelete={(egressId) => post.makeRequest({ apiEndpoint: ChatPost.DeleteChatRecording, appendToUrl: `/${egressId}`, showToast: true }).then((answer) => { if (!answer) throw new Error("not deleted") })}
        />
    )
}
