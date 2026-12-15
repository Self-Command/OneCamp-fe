"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useFetch } from "@/hooks/useFetch"
import { GetEndpointUrl } from "@/services/endPoints"
import { CallsGet } from "@/services/endpoints/calls"
import type { UserProfileInterface } from "@/types/user"
import { RecordingsView } from "@/components/recording/RecordingsView"

/**
 * Every call recorded where you were, in a date range: the one recordings UI
 * (RecordingsView), over the workspace's list.
 */
export default function RecordingsPage() {
      const { t: i18nT } = useTranslation();
    
    const { data: selfProfile } = useFetch<UserProfileInterface>(GetEndpointUrl.SelfProfile)
    const self = selfProfile?.data.user_uuid

    return (
        <RecordingsView
            listUrl={CallsGet.UserRecordingList}
            subtitle={i18nT("callsRecordedInYourChannels")}
            currentUserId={self}
        />
    )
}
