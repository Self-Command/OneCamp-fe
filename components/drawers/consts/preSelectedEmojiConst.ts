interface preSelectedEmojiInterface {
    emojiId: string
    emojiString: string
    /**
     * What the reaction is called, for the button that applies it.
     *
     * A screen reader given only the character announces whatever its emoji
     * table says, which for "+1" is not "thumbs up" and for several of these is
     * nothing at all. The id is a slug ("confetti_ball", "+1") and reads as one.
     * Naming them here means the ten places that render this row do not each
     * invent a name, or skip it.
     */
    emojiName: string
    /** The official i18n key for `emojiName`. */
    emojiNameKey: string
}

export const preSelectedEmojis: preSelectedEmojiInterface[] = [
    {
        emojiId: 'confetti_ball',
        emojiString: '🎊',
        emojiName: 'celebrate',
        emojiNameKey: 'celebrate'
    },
    {
        emojiId: '+1',
        emojiString: '👍',
        emojiName: 'thumbs up',
        emojiNameKey: 'reactionThumbsUp'
    },
    {
        emojiId: 'clap',
        emojiString: '👏',
        emojiName: 'clap',
        emojiNameKey: 'reactionClap'
    },
    {
        emojiId: 'smile',
        emojiString: '😄',
        emojiName: 'smile',
        emojiNameKey: 'reactionSmile'
    },
    {
        emojiId: 'joy',
        emojiString: '😂',
        emojiName: 'laugh',
        emojiNameKey: 'reactionLaugh'
    }
]
