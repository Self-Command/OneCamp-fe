"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { memo } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useRouter } from "next/navigation"
import { useFetch, useFetchOnlyOnce } from "@/hooks/useFetch"
import { useBotKindMap } from "@/hooks/useBotKinds"
import { GetEndpointUrl } from "@/services/endPoints"
import { displayNameOf } from "@/lib/personName"
import { isAIBot, mayCallPeer } from "@/lib/botCopy"
import { FEATURE_CALLS, useFeature } from "@/hooks/useClientConfig"
import { updateChannelInputText } from "@/store/slice/channelSlice"
import { createOrUpdateChatBody } from "@/store/slice/chatSlice"
import { createOrUpdateGroupChatBody } from "@/store/slice/groupChatSlice"
import { openChannelDetails } from "@/components/channel/details/openChannelDetails"
import { app_chat_call } from "@/types/paths"
import { Hand, Headphones, Pencil, UserPlus } from "@/lib/icons"
import { Spark } from "@/components/ui/graphics/motifs"
import { ConversationEmpty, type EmptyFace, type StarterChip } from "@/components/message/conversationEmpty"
import type { ChannelInfoInterfaceResp } from "@/types/channel"
import type { UserProfileDataInterface, UserProfileInterface } from "@/types/user"
import type { RootState } from "@/store/store"
import { shortDate } from "@/lib/utils/date/shortDate"

const faceOf = (u: UserProfileDataInterface): EmptyFace => ({ uuid: u.user_uuid, name: displayNameOf(u), profileKey: u.user_profile_object_key, isBot: !!u.is_bot })

/** "You created this channel on 19 Sep": where a channel's history begins, when no topic says more. */
export function channelOrigin(
    by: string | undefined,
    at: string | undefined,
    isMe: boolean,
    t?: (key: string, options?: { defaultValue?: string; value0?: string; value1?: string }) => string,
): string {
    const say = (key: string, english: string, values: { value0?: string; value1?: string } = {}) =>
        typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english
    const when = at && !Number.isNaN(Date.parse(at)) ? shortDate(new Date(at), new Date(), t) : ""
    if (isMe)
        return when
            ? say("channelCreatedOn", `You created this channel on ${when}.`, { value0: when })
            : say("channelCreated", "You created this channel.")
    if (!by) return say("whatYouWriteBelowStarts", "What you write below starts the conversation.")
    return when
        ? say("channelCreatedByOn", `${by} created this channel on ${when}.`, { value0: by, value1: when })
        : say("channelCreatedBy", `${by} created this channel.`, { value0: by })
}

/**
 * An empty channel (C58): its members on the orbit, and three ways to begin.
 * As the start of a channel with messages (`start`), the same orbit and
 * title head its history, with its topic or who made it and when, and no
 * "Say hello": the conversation has begun.
 */
export const ChannelEmpty = memo(function ChannelEmpty({ channelId, start = false }: { channelId: string; start?: boolean }) {
      const { t: i18nT } = useTranslation();
    
    const dispatch = useDispatch()
    const info = useFetch<ChannelInfoInterfaceResp>(channelId ? `${GetEndpointUrl.ChannelBasicInfo}/${channelId}` : "").data?.channel_info
    const me = useFetchOnlyOnce<UserProfileInterface>(GetEndpointUrl.SelfProfile).data?.data?.user_uuid
    const sidebarName = useSelector((s: RootState) => s.users.userSidebar.userChannels?.find((c) => c.ch_uuid === channelId)?.ch_name)
    const kinds = useBotKindMap()
    const name = sidebarName || info?.ch_name || ""
    const members = info?.ch_members || []
    const people = members.filter((m) => !m.is_bot)
    const agents = members.filter((m) => m.is_bot && isAIBot(kinds?.[m.user_uuid]))
    const faces = [...people.slice(0, 4), ...agents.slice(0, 1)].map(faceOf)
    const draft = (html: string) => dispatch(updateChannelInputText({ channelId, inputTextHTML: html }))
    const hello = `<p>${i18nT("helloEveryoneMessage")}</p>`
    const chips: StarterChip[] = start ? [] : [{ label: i18nT("sayHello"), icon: <Hand />, onClick: () => draft(hello) }]
    if (info?.ch_is_admin && !info?.ch_about) chips.push({ label: i18nT("addATopic"), icon: <Pencil />, onClick: () => dispatch(openChannelDetails(channelId)) })
    if (agents[0]) {
        const a = agents[0]
        chips.push({
            label: i18nT("askWhatItCanDo", { value0: (displayNameOf(a)) }),
            icon: <Spark size={14} />,
            onClick: () => draft(`<p><span data-type="mention" data-id="${a.user_uuid}@${a.uid ?? ""}" data-label="${displayNameOf(a)}">@${displayNameOf(a)}</span> ${i18nT("agentIntroQuestion")}</p>`),
        })
    } else {
        chips.push({ label: i18nT("invitePeople"), icon: <UserPlus />, onClick: () => dispatch(openChannelDetails(channelId)) })
    }
    const createdBy = info?.ch_created_by
    const origin = channelOrigin(
        createdBy ? displayNameOf(createdBy) : undefined,
        info?.ch_created_at,
        !!me && createdBy?.user_uuid === me,
        i18nT,
    )
    return (
        <ConversationEmpty
            kind="channel"
            channelId={channelId}
            placement={start ? "start" : "fill"}
            faces={faces}
            title={name ? i18nT("thisIsTheStartOf", { value0: (name) }) : i18nT("thisIsTheStartOf2")}
            description={info?.ch_about || (start ? origin : i18nT("whatYouWriteBelowStarts"))}
            chips={chips}
        />
    )
})

/**
 * An empty DM (C58): the other person's face, who they are, and two ways to
 * begin: a hello, and a huddle only where one can run (a call server, and a
 * person to call: the header's Huddle has the same gate). As the start of a
 * DM with messages (`start`), the face and the title only.
 */
export const DmEmpty = memo(function DmEmpty({ chatId, start = false }: { chatId: string; start?: boolean }) {
      const { t: i18nT } = useTranslation();
    
    const dispatch = useDispatch()
    const router = useRouter()
    const other = useFetchOnlyOnce<UserProfileInterface>(`${GetEndpointUrl.SelfProfile}/${chatId}`).data?.data
    const kinds = useBotKindMap()
    const calls = useFeature(FEATURE_CALLS)
    const name = other ? displayNameOf(other) : ""
    const agent = !!other?.is_bot && isAIBot(kinds?.[chatId])
    if (agent) {
        return (
            <ConversationEmpty
                kind="agent"
                placement={start ? "start" : "fill"}
                faces={other ? [faceOf(other)] : []}
                title={i18nT("actsForYouAndCan", { value0: (name) })}
                description={i18nT("askItAnythingItCan")}
            />
        )
    }
    const first = name.split(" ")[0]
    const chips: StarterChip[] = [
        {
            label: first ? i18nT("sayHelloTo", { value0: first }) : i18nT("sayHello"),
            icon: <Hand />,
            onClick: () =>
                dispatch(
                    createOrUpdateChatBody({
                        chatUUID: chatId,
                        body: `<p>${i18nT("helloMessage")}</p>`,
                    }),
                ),
        },
    ]
    if (calls && mayCallPeer(other)) chips.push({ label: i18nT("startAHuddle"), icon: <Headphones />, onClick: () => router.push(`${app_chat_call}/${chatId}`) })
    return (
        <ConversationEmpty
            kind="dm"
            placement={start ? "start" : "fill"}
            faces={other ? [faceOf(other)] : []}
            title={name ? i18nT("thisIsTheStartOf3", { value0: (name) }) : i18nT("noMessagesYet2")}
            description={i18nT("messagesYouSendHereAre")}
            chips={start ? [] : chips}
        />
    )
})

/** An empty group (C58): three of its faces and who is in it; as the start of a group with messages, without the chip. */
export const GroupEmpty = memo(function GroupEmpty({ grpId, start = false }: { grpId: string; start?: boolean }) {
      const { t: i18nT } = useTranslation();
    
    const dispatch = useDispatch()
    const info = useFetchOnlyOnce<{ data?: { dm_participants?: UserProfileDataInterface[] } }>(`${GetEndpointUrl.GetDmGroupParticipants}/${grpId}`).data?.data
    const people = info?.dm_participants || []
    const names = people.map((p) => displayNameOf(p).split(" ")[0])
    const list =
        names.length <= 1
            ? names.join("")
            : i18nT("listAnd", {
                  value0: names.slice(0, -1).join(i18nT("listSeparator")),
                  value1: names[names.length - 1],
              })
    const hello = `<p>${i18nT("helloEveryoneMessage")}</p>`
    return (
        <ConversationEmpty
            kind="group"
            placement={start ? "start" : "fill"}
            faces={people.slice(0, 3).map(faceOf)}
            title={list ? i18nT("thisIsTheStartOf4", { value0: (list) }) : i18nT("noMessagesInThisGroup")}
            description={start ? i18nT("messagesHereAreBetweenThe") : i18nT("whatYouWriteBelowStarts")}
            chips={start ? [] : [{ label: i18nT("sayHello"), icon: <Hand />, onClick: () => dispatch(createOrUpdateGroupChatBody({ grpID: grpId, body: hello })) }]}
        />
    )
})
