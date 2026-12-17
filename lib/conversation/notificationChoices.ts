import { NotificationType } from "@/types/channel"

/**
 * What a conversation tells you about, in the words every chooser uses: the
 * header's and Details' menu (components/channel/conversationHeaderParts
 * NotificationSubmenu) and a phone's options sheet
 * (components/drawers/notificationChoiceRows). One choice, one write: no
 * chooser cycles to the next level on a tap.
 */
export const NOTIFICATION_CHOICES: { value: string; label: string; labelKey: string }[] = [
    { value: NotificationType.NotificationAll, label: "Everything", labelKey: "everything" },
    {
        value: NotificationType.NotificationMention,
        label: "Mentions and threads you're in",
        labelKey: "notificationMentionsThreads",
    },
    { value: NotificationType.NotificationBlock, label: "Nothing (muted)", labelKey: "notificationNothingMuted" },
]
