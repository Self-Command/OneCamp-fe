"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { Clapperboard, MessageSquare, Star, Users, Video } from "@/lib/icons"
import { toggleUserChannelFavorite } from "@/store/slice/userSlice"
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerHeader,
    DrawerTitle,
} from "@/components/ui/drawer"
import { SheetCancel, SheetGroup } from "@/components/ui/sheet-menu"
import { useDispatch, useSelector } from "react-redux"
import type { RootState } from "@/store/store"
import { useEffect, useState } from "react"
import { usePost } from "@/hooks/usePost"
import { useChannelNotification } from "@/hooks/useConversationNotification"
import { GetEndpointUrl, PostEndpointUrl } from "@/services/endPoints"
import { ChannelInfoInterfaceResp } from "@/types/channel"
import { openChannelDetails } from "@/components/channel/details/openChannelDetails"
import { openUI } from "@/store/slice/uiSlice"
import { useFetch } from "@/hooks/useFetch"
import { app_channel_call } from "@/types/paths"
import { useRouter } from "next/navigation"
import { DrawerItem } from "@/components/drawers/drawerItem"
import { NotificationChoiceRows } from "@/components/drawers/notificationChoiceRows"
import { FeatureGate } from "@/components/common/withFeature"
import { FEATURE_CALLS } from "@/hooks/useClientConfig"
import { WorkspaceName } from "@/hooks/useWorkspaceName"

interface ChannelOptionsDrawerProps {
    drawerOpenState: boolean
    channelId: string
    setOpenState: (state: boolean) => void
}

export function ChannelOptionsDrawer({
    drawerOpenState,
    setOpenState,
    channelId,
}: ChannelOptionsDrawerProps) {
      const { t: i18nT } = useTranslation();
    
    const channelInfo = useFetch<ChannelInfoInterfaceResp>(
        `${channelId ? GetEndpointUrl.ChannelBasicInfo + "/" + channelId : ""}`,
    )

    // A tap moves to the next level, through the one write the header and
    // Details use: shown at once, the sidebar told, a refusal said and undone.
    const notification = useChannelNotification(channelId, channelInfo.data?.channel_info.notification_type, channelInfo.data?.channel_info.ch_name)
    const channelNotification = notification.level

    const dispatch = useDispatch()
    const router = useRouter()

    // Favourite, which the phone bar's star held before the bar became the
    // one conversation title (design v3 chat, C62).
    const postFav = usePost()
    const [favourite, setFavourite] = useState(false)
    useEffect(() => {
        setFavourite(!!channelInfo.data?.channel_info.ch_is_user_fav)
    }, [channelInfo.data?.channel_info.ch_is_user_fav])
    const toggleFavourite = async () => {
        const next = !favourite
        setFavourite(next)
        dispatch(toggleUserChannelFavorite({ channelUUID: channelId, isFavorite: next }))
        try {
            await postFav.makeRequest({ apiEndpoint: next ? PostEndpointUrl.AddFavChannel : PostEndpointUrl.RemoveFavChannel, appendToUrl: `/${channelId}` })
        } catch {
            setFavourite(!next)
            dispatch(toggleUserChannelFavorite({ channelUUID: channelId, isFavorite: !next }))
        }
    }

    const closeDrawer = () => setOpenState(false)
    const callActive = useSelector((state: RootState) => state.channel.channelCallStatus[channelId]?.active || false) || !!channelInfo.data?.channel_info.ch_call_active


    return (
        <Drawer detent="menu" onOpenChange={closeDrawer} open={drawerOpenState}>
            <DrawerContent>
                <DrawerHeader className="sr-only">
                    <DrawerTitle>
                        <WorkspaceName />
                    </DrawerTitle>
                    <DrawerDescription>{i18nT("channelOptions")}</DrawerDescription>
                </DrawerHeader>
                <div className="pb-2">
                    <SheetGroup label={i18nT("channel")}>

                    <DrawerItem
                        icon={Star}
                        label={favourite ? i18nT("removeFromFavourites") : i18nT("addToFavourites")}
                        onClick={toggleFavourite}
                    />

                    {/* One Details sheet (design v3 chat, C49): the channel's
                        about, members, agents, settings and leave. */}
                    <DrawerItem
                        icon={Users}
                        label={i18nT("detailsAndMembers")}
                        onClick={() => {
                            dispatch(openChannelDetails(channelId))
                            closeDrawer()
                        }}
                    />

                    <DrawerItem
                        icon={MessageSquare}
                        label={i18nT("standupsNav")}
                        onClick={() => {
                            dispatch(
                                openUI({
                                    key: "channelCheckIns",
                                    data: { channelUUID: channelId },
                                }),
                            )
                            closeDrawer()
                        }}
                    />
                    </SheetGroup>
                <NotificationChoiceRows level={channelNotification} busy={notification.busy} onChoose={notification.choose} />

                    <SheetGroup label={i18nT("calls")}>
                    {/* Calls need a LiveKit server, which the shipped stack does not include.
                        Hidden rather than shown-and-failing when the operator has not run one. */}
                    <FeatureGate feature={FEATURE_CALLS}>
                    <DrawerItem
                        icon={Video}
                        // As the desktop header says it: "Join call" offered to
                        // join a call nobody had started.
                        label={callActive ? i18nT("joinTheCallInProgress") : i18nT("startACall")}
                        onClick={() => {
                            closeDrawer()
                            router.push(app_channel_call + "/" + channelId)
                        }}
                    />
                    </FeatureGate>

                    <DrawerItem
                        icon={Clapperboard}
                        label={i18nT("callRecordings")}
                        onClick={() => {
                            closeDrawer()
                            router.push(`/app/channel/${channelId}/recording`)
                        }}
                    />
                    </SheetGroup>
                    <SheetCancel />
                </div>
            </DrawerContent>
        </Drawer>
    )
}
