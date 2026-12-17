import {UserProfileDataInterface} from "@/types/user";
import {ChatInfo} from "@/types/chat";
import {PostsRes} from "@/types/post";
import {CommentInfoInterface} from "@/types/comment";

type ReactionCategoryType =
    | 'frequent'
    | 'custom'
    | 'people'
    | 'nature'
    | 'foods'
    | 'activity'
    | 'places'
    | 'objects'
    | 'symbols'
    | 'flags'

interface StandardReactionSkin {
    unified: string
    native: string
}

interface CustomReactionSkin {
    file_url: string
    created_at: string
}

interface ReactionsCategory {
    id: ReactionCategoryType
    reactionIds: string[]
}

export type SyncCustomReaction = {
    id: string
    name: string
    file_url: string
    created_at: string
    native?: string
}

export type GroupedReaction = {
    uid: string
    reaction_emoji_id: string
    emoji?: string | null
    tooltip? : string
    reactions_count?: number
    reaction_added_at: string
    reaction_added_by: UserProfileDataInterface
    reaction_on_content_added_by: UserProfileDataInterface
    custom_content?: SyncCustomReaction | null
    added_locally?: boolean
}

export interface ReactionActivity extends GroupedReaction {
    chat: ChatInfo;
    post: PostsRes;
    comment: CommentInfoInterface;         // optional property
}

export interface CreateOrUpdatePostReaction {
    reaction_emoji_id?: string
    post_id?: string
    reaction_dgraph_id?: string
}

export interface CreateOrUpdateChatReaction {
    reaction_emoji_id?: string
    chat_id?: string
    reaction_dgraph_id?: string
}

export interface CreateOrUpdateCommentReaction {
    reaction_emoji_id?: string
    comment_id?: string
    reaction_dgraph_id?: string
}

export interface SyncCustomReactionResp {
    data: SyncCustomReaction[]
}

interface ReactionDataInterface {
    id: string
    name: string
    keywords: string[]
    emoticons: string[]
    skins: (StandardReactionSkin | CustomReactionSkin)[]
}

interface ReactionsData {
    aliases: { [key: string]: string }
    emoticons: { [key: string]: string }
    categories: ReactionsCategory[]
    reactions: { [key: string]: ReactionDataInterface }
}

// The workspace's own emoji (chat B25b) come first after the frequent ones,
// when a picker read them (hooks/reactions/useReactionsData useCustomReactions).
const ALL_REACTION_CATEGORIES: Readonly<ReactionCategoryType[]> = [
    'frequent',
    'custom',
    'people',
    'nature',
    'foods',
    'activity',
    'places',
    'objects',
    'symbols',
    'flags'
]

type ReactionCategoryWord = (key: string, options?: { defaultValue?: string }) => string

const REACTION_CATEGORY_LABELS: Record<string, [string, string]> = {
    search: ['reactionCatSearch', 'Search results'],
    frequent: ['reactionCatFrequent', 'Frequently used'],
    custom: ['reactionCatCustom', 'Custom'],
    people: ['reactionCatPeople', 'Smileys and people'],
    nature: ['reactionCatNature', 'Animals and nature'],
    foods: ['reactionCatFoods', 'Food and drink'],
    activity: ['reactionCatActivity', 'Activity'],
    places: ['reactionCatPlaces', 'Travel and places'],
    objects: ['reactionCatObjects', 'Objects'],
    symbols: ['reactionCatSymbols', 'Symbols'],
    flags: ['reactionCatFlags', 'Flags'],
}

function getReactionCategoryLabel(id: string, t?: ReactionCategoryWord) {
    const known = REACTION_CATEGORY_LABELS[id]
    if (!known) return id
    return t ? t(known[0], { defaultValue: known[1] }) : known[1]
}

export interface StandardReaction {
    id: string
    name: string
    native: string
}

function isStandardReactionSkin(skin: StandardReactionSkin | CustomReactionSkin): skin is StandardReactionSkin {
    return (skin as StandardReactionSkin).unified !== undefined
}

export { ALL_REACTION_CATEGORIES, getReactionCategoryLabel, isStandardReactionSkin }
export type { ReactionCategoryType, ReactionDataInterface, ReactionsCategory, ReactionsData }


export const MAX_FREQUENT_RESULTS = 27
export const DEFAULT_FREQUENT_REACTIONS = ['+1', 'smile', 'slightly_frowning_face', 'rocket', '-1', 'heart', 'eyes']
