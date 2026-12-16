"use client"

import React, { useState } from "react"
import { useToast } from "@/hooks/use-toast"
import axiosInstance from "@/lib/axiosInstance"
import { PostEndpointUrl } from "@/services/endPoints"
import type { GenericResponse } from "@/types/genericRes"

import type { AxiosError } from "axios"
import { errorToastCopyKeys, isDemoRefusal } from "@/lib/utils/errorToast"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { useTranslation } from "@/lib/utils/i18n"

interface UsePostOptions<T> {
    apiEndpoint: string
    payload?: T
    appendToUrl?: string
    url?: string // Full URL override (takes precedence over apiEndpoint + appendToUrl)
    onSuccess?: () => void
    showToast?: boolean
    showErrorToast?: boolean // Specific control for error toasts
    /**
     * No toast at all, neither this hook's nor the global error toast: for a
     * request whose outcome the screen says itself, or nobody needs (signing
     * out, which leaves for the sign-in page at once).
     */
    quiet?: boolean
    /**
     * What didn't happen, for this call: "Couldn't deactivate Priya Raman"
     * where the endpoint's own words can only say "Couldn't deactivate user".
     * The server's reason still goes under it.
     */
    failureTitle?: string
    method?: HttpMethod
}


interface ErrorResponse {
    msg?: string
    message?: string
    code?: string
}

/**
 * The words a toast leads with, from this file's messages: what didn't
 * happen ("Couldn't create team"), or what did ("Team created"). The messages
 * were written as sentences for a toast titled "Error" or "Success", which
 * said nothing the colour hadn't; now they are the title, and the server's
 * reason is the line under it. Pure.
 */
export function failureTitle(message: string): string {
    return message.replace(/^Failed to /, "Couldn't ").replace(/\.$/, "")
}

export function successTitle(message: string): string {
    return message.replace(/ successfully\.?$/, "").replace(/\.$/, "")
}

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH"


const endpointMessages: Partial<Record<string, { success: string; error: string }>> = {
    [PostEndpointUrl.NotifyAnyway]: { success: "Notified.", error: "Couldn't notify them" },
    [PostEndpointUrl.PauseNotifications]: { success: "Notifications updated.", error: "Couldn't change your notifications" },
    [PostEndpointUrl.DisconnectMyAssistant]: { success: "Disconnected. It can no longer act in OneCamp.", error: "Could not disconnect; try again." },
    // Teams
    [PostEndpointUrl.CreateTeam]: {
        success: "Team created successfully.",
        error: "Failed to create team.",
    },
    [PostEndpointUrl.UpdateTeamName]: {
        success: "Team name updated successfully.",
        error: "Failed to update team name.",
    },
    [PostEndpointUrl.AddTeamMember]: {
        success: "Member added to team successfully.",
        error: "Failed to add member to team.",
    },
    [PostEndpointUrl.RemoveTeamMember]: {
        success: "Member removed from team successfully.",
        error: "Failed to remove member from team.",
    },
    [PostEndpointUrl.AddTeamAdminRole]: {
        success: "Admin role assigned successfully.",
        error: "Failed to assign admin role.",
    },
    [PostEndpointUrl.RemoveTeamModerator]: {
        success: "Admin role removed successfully.",
        error: "Failed to remove admin role.",
    },
    [PostEndpointUrl.UnDeletedTeam]: {
        success: "Team restored successfully.",
        error: "Failed to restore team.",
    },
    [PostEndpointUrl.RemoveTeam]: {
        success: "Team deleted successfully.",
        error: "Failed to delete team.",
    },

    // Projects
    [PostEndpointUrl.CreateProject]: {
        success: "Project created successfully.",
        error: "Failed to create project.",
    },
    [PostEndpointUrl.UpdateProjectName]: {
        success: "Project name updated successfully.",
        error: "Failed to update project name.",
    },
    // The server archives a project; nothing in it is deleted.
    [PostEndpointUrl.DeleteProject]: {
        success: "Project archived successfully.",
        error: "Failed to archive project.",
    },
    [PostEndpointUrl.UndeleteProject]: {
        success: "Project restored successfully.",
        error: "Failed to restore project.",
    },
    [PostEndpointUrl.AddProjectMember]: {
        success: "Member added to project successfully.",
        error: "Failed to add member to project.",
    },
    [PostEndpointUrl.RemoveProjectMember]: {
        success: "Member removed from project successfully.",
        error: "Failed to remove member from project.",
    },
    [PostEndpointUrl.AddProjectModerator]: {
        success: "Project admin role assigned.",
        error: "Failed to assign project admin role.",
    },
    [PostEndpointUrl.RemoveProjectModerator]: {
        success: "Project admin role removed.",
        error: "Failed to remove project admin role.",
    },
    [PostEndpointUrl.UpdateProjectNotification]: {
        success: "Project notification settings updated.",
        error: "Failed to update project notification settings.",
    },
    [PostEndpointUrl.AddAttachmentToProject]: {
        success: "Attachment added to project.",
        error: "Failed to add attachment to project.",
    },
    [PostEndpointUrl.RemoveAttachmentToProject]: {
        success: "Attachment removed from project.",
        error: "Failed to remove attachment from project.",
    },

    // Channels
    [PostEndpointUrl.CreateChannel]: {
        success: "Channel created successfully.",
        error: "Failed to create channel.",
    },
    [PostEndpointUrl.UpdateChannel]: {
        success: "Channel updated successfully.",
        error: "Failed to update channel.",
    },
    [PostEndpointUrl.JoinChannel]: {
        success: "Joined channel successfully.",
        error: "Failed to join channel.",
    },
    [PostEndpointUrl.AddFavChannel]: {
        success: "Added to favourites.",
        error: "Failed to add to favourites.",
    },
    [PostEndpointUrl.RemoveFavChannel]: {
        success: "Removed from favourites.",
        error: "Failed to remove from favourites.",
    },
    [PostEndpointUrl.UpdateChannelNotification]: {
        success: "Channel notifications updated.",
        error: "Failed to update channel notifications.",
    },
    [PostEndpointUrl.AddChannelMember]: {
        success: "Member added to channel.",
        error: "Failed to add member to channel.",
    },
    [PostEndpointUrl.RemoveChannelMember]: {
        success: "Member removed from channel.",
        error: "Failed to remove member from channel.",
    },
    [PostEndpointUrl.AddChannelModerator]: {
        success: "Moderator added successfully.",
        error: "Failed to add moderator.",
    },
    [PostEndpointUrl.RemoveChannelModerator]: {
        success: "Moderator removed successfully.",
        error: "Failed to remove moderator.",
    },
    // A channel's posts are messages to the people reading them (QA F-34).
    [PostEndpointUrl.CreateChannelPost]: {
        success: "Message sent.",
        error: "Failed to send message.",
    },
    [PostEndpointUrl.UpdateChannelPost]: {
        success: "Message updated.",
        error: "Failed to update message.",
    },
    [PostEndpointUrl.DeleteChannelPost]: {
        success: "Message deleted.",
        error: "Failed to delete message.",
    },

    // Chat / Messages
    [PostEndpointUrl.CreateChatMessage]: {
        success: "Message sent.",
        error: "Failed to send message.",
    },
    [PostEndpointUrl.UpdateChatMessage]: {
        success: "Message updated.",
        error: "Failed to update message.",
    },
    [PostEndpointUrl.DeleteChatMessage]: {
        success: "Message deleted.",
        error: "Failed to delete message.",
    },
    [PostEndpointUrl.CreateGroupChatMessage]: {
        success: "Message sent.",
        error: "Failed to send message.",
    },
    [PostEndpointUrl.UpdateGroupChatMessage]: {
        success: "Message updated.",
        error: "Failed to update message.",
    },
    [PostEndpointUrl.UpdateChatNotification]: {
        success: "Notification settings updated.",
        error: "Failed to update notification settings.",
    },
    [PostEndpointUrl.UpdateGroupChatNotification]: {
        success: "Notification settings updated.",
        error: "Failed to update notification settings.",
    },
    [PostEndpointUrl.FwdMsgToChatOrChannel]: {
        success: "Message forwarded.",
        error: "Failed to forward message.",
    },

    // Tasks
    [PostEndpointUrl.CreateTask]: {
        success: "Task created successfully.",
        error: "Failed to create task.",
    },
    [PostEndpointUrl.UpdateTaskName]: {
        success: "Task name updated.",
        error: "Failed to update task name.",
    },
    [PostEndpointUrl.MoveTask]: {
        success: "Task moved.",
        error: "Could not move the task",
    },
    [PostEndpointUrl.UpdateTaskStatus]: {
        success: "Task status updated.",
        error: "Failed to update task status.",
    },
    [PostEndpointUrl.UpdateTaskPriority]: {
        success: "Task priority updated.",
        error: "Failed to update task priority.",
    },
    [PostEndpointUrl.UpdateTaskLabel]: {
        success: "Task label updated.",
        error: "Failed to update task label.",
    },
    [PostEndpointUrl.UpdateTaskDesc]: {
        success: "Task description updated.",
        error: "Failed to update task description.",
    },
    [PostEndpointUrl.UpdateTaskStartDate]: {
        success: "Start date updated.",
        error: "Failed to update start date.",
    },
    [PostEndpointUrl.UpdateTaskDueDate]: {
        success: "Due date updated.",
        error: "Failed to update due date.",
    },
    [PostEndpointUrl.UpdateTaskAssignee]: {
        success: "Assignee updated.",
        error: "Failed to update assignee.",
    },
    [PostEndpointUrl.ArchiveTask]: {
        success: "Task archived.",
        error: "Failed to archive task.",
    },
    [PostEndpointUrl.UnArchiveTask]: {
        success: "Task restored.",
        error: "Failed to restore task.",
    },
    [PostEndpointUrl.CreateSubTask]: {
        success: "Subtask added.",
        error: "Couldn't add the subtask.",
    },
    [PostEndpointUrl.AddAttachmentToTask]: {
        success: "Attachment added.",
        error: "Failed to add attachment.",
    },
    [PostEndpointUrl.RemoveTaskAttachment]: {
        success: "Attachment removed.",
        error: "Failed to remove attachment.",
    },

    // Comments. A channel's or a DM's are the replies in a thread.
    [PostEndpointUrl.CreatePostComment]: {
        success: "Reply sent.",
        error: "Failed to send reply.",
    },
    [PostEndpointUrl.UpdatePostComment]: {
        success: "Reply updated.",
        error: "Failed to update reply.",
    },
    [PostEndpointUrl.RemovePostComment]: {
        success: "Reply deleted.",
        error: "Failed to delete reply.",
    },
    [PostEndpointUrl.CreateChatComment]: {
        success: "Reply sent.",
        error: "Failed to send reply.",
    },
    [PostEndpointUrl.UpdateChatComment]: {
        success: "Reply updated.",
        error: "Failed to update reply.",
    },
    [PostEndpointUrl.RemoveChatComment]: {
        success: "Reply deleted.",
        error: "Failed to delete reply.",
    },
    [PostEndpointUrl.CreateTaskComment]: {
        success: "Comment added.",
        error: "Failed to add comment.",
    },
    [PostEndpointUrl.UpdateTaskComment]: {
        success: "Comment updated.",
        error: "Failed to update comment.",
    },
    [PostEndpointUrl.RemoveTaskComment]: {
        success: "Comment removed.",
        error: "Failed to remove comment.",
    },
    [PostEndpointUrl.CreateDocComment]: {
        success: "Comment added.",
        error: "Failed to add comment.",
    },
    [PostEndpointUrl.UpdateDocComment]: {
        success: "Comment updated.",
        error: "Failed to update comment.",
    },
    [PostEndpointUrl.RemoveDocComment]: {
        success: "Comment removed.",
        error: "Failed to remove comment.",
    },

    // Reactions
    [PostEndpointUrl.CreateOrUpdatePostReaction]: {
        success: "Reaction updated.",
        error: "Failed to update reaction.",
    },
    [PostEndpointUrl.RemovePostReaction]: {
        success: "Reaction removed.",
        error: "Failed to remove reaction.",
    },
    [PostEndpointUrl.CreateOrUpdateChatReaction]: {
        success: "Reaction updated.",
        error: "Failed to update reaction.",
    },
    [PostEndpointUrl.RemoveChatReaction]: {
        success: "Reaction removed.",
        error: "Failed to remove reaction.",
    },
    [PostEndpointUrl.CreateOrUpdatePostCommentReaction]: {
        success: "Reaction updated.",
        error: "Failed to update reaction.",
    },
    [PostEndpointUrl.RemovePostCommentReaction]: {
        success: "Reaction removed.",
        error: "Failed to remove reaction.",
    },
    [PostEndpointUrl.CreateOrUpdateChatCommentReaction]: {
        success: "Reaction updated.",
        error: "Failed to update reaction.",
    },
    [PostEndpointUrl.RemoveChatCommentReaction]: {
        success: "Reaction removed.",
        error: "Failed to remove reaction.",
    },
    [PostEndpointUrl.CreateOrUpdateTaskCommentReaction]: {
        success: "Reaction updated.",
        error: "Failed to update reaction.",
    },
    [PostEndpointUrl.RemoveTaskCommentReaction]: {
        success: "Reaction removed.",
        error: "Failed to remove reaction.",
    },
    [PostEndpointUrl.CreateOrUpdateDocCommentReaction]: {
        success: "Reaction updated.",
        error: "Failed to update reaction.",
    },
    [PostEndpointUrl.RemoveDocCommentReaction]: {
        success: "Reaction removed.",
        error: "Failed to remove reaction.",
    },

    // Documents
    [PostEndpointUrl.CreateDoc]: {
        success: "Document created successfully.",
        error: "Failed to create document.",
    },
    [PostEndpointUrl.UpdateDoc]: {
        success: "Document updated successfully.",
        error: "Failed to update document.",
    },
    [PostEndpointUrl.DeleteDoc]: {
        success: "Document deleted.",
        error: "Failed to delete document.",
    },
    [PostEndpointUrl.DeleteBoard]: {
        success: "Board deleted.",
        error: "Failed to delete board.",
    },
    [PostEndpointUrl.UpdateDocPermissions]: {
        success: "Permissions updated.",
        error: "Failed to update permissions.",
    },
    [PostEndpointUrl.UpdateBoardPermissions]: {
        success: "Board sharing updated.",
        error: "Failed to update board sharing.",
    },
    [PostEndpointUrl.SearchUserForDoc]: {
        success: "Search completed.",
        error: "Failed to search users.",
    },
    [PostEndpointUrl.SearchPrivateDocList]: {
        success: "Search completed.",
        error: "Failed to search private documents.",
    },
    [PostEndpointUrl.SearchPublicDocList]: {
        success: "Search completed.",
        error: "Failed to search public documents.",
    },

    // User Profile / Status
    [PostEndpointUrl.UpdateUserEmojiStatus]: {
        success: "Status updated.",
        error: "Failed to update status.",
    },
    [PostEndpointUrl.ClearEmojiStatus]: {
        success: "Status cleared.",
        error: "Failed to clear status.",
    },
    [PostEndpointUrl.UpdateUserProfile]: {
        success: "Profile updated successfully.",
        error: "Failed to update profile.",
    },
    [PostEndpointUrl.UpdateFCMToken]: {
        success: "Notifications registered.",
        error: "Failed to register notifications.",
    },

    // Search
    [PostEndpointUrl.SearchUserAndChannel]: {
        success: "Search completed.",
        error: "Search failed.",
    },
    [PostEndpointUrl.GlobalSearch]: {
        success: "Global search completed.",
        error: "Global search failed.",
    },
    [PostEndpointUrl.SearchChatWithUser]: {
        success: "Search completed.",
        error: "Search failed.",
    },
    [PostEndpointUrl.SearchActiveUserChannelList]: {
        success: "Search completed.",
        error: "Search failed.",
    },
    [PostEndpointUrl.SearchArchiveUserChannelList]: {
        success: "Search completed.",
        error: "Search failed.",
    },

    // Video / Calls & Recording
    [PostEndpointUrl.CreateChannelVideoCallToken]: {
        success: "Call joined.",
        error: "Failed to join call.",
    },
    [PostEndpointUrl.CreateChatVideoCallToken]: {
        success: "Call joined.",
        error: "Failed to join call.",
    },
    [PostEndpointUrl.CreateGroupChatVideoCallToken]: {
        success: "Call joined.",
        error: "Failed to join call.",
    },
    [PostEndpointUrl.StartChannelCallRecording]: {
        success: "Recording started.",
        error: "Failed to start recording.",
    },
    [PostEndpointUrl.StopChannelCallRecording]: {
        success: "Recording stopped.",
        error: "Failed to stop recording.",
    },
    [PostEndpointUrl.StartDmCallRecording]: {
        success: "Recording started.",
        error: "Failed to start recording.",
    },
    [PostEndpointUrl.StopDmCallRecording]: {
        success: "Recording stopped.",
        error: "Failed to stop recording.",
    },
    [PostEndpointUrl.StartGrpCallRecording]: {
        success: "Recording started.",
        error: "Failed to start recording.",
    },
    [PostEndpointUrl.StopGrpCallRecording]: {
        success: "Recording stopped.",
        error: "Failed to stop recording.",
    },

    // Admin
    [PostEndpointUrl.CreateAdmin]: {
        success: "Admin added successfully.",
        error: "Failed to add admin.",
    },
    [PostEndpointUrl.RemoveAdmin]: {
        success: "Admin role removed.",
        error: "Failed to remove admin role.",
    },
    [PostEndpointUrl.DeactivateUser]: {
        success: "User deactivated.",
        error: "Failed to deactivate user.",
    },
    [PostEndpointUrl.ActivateUser]: {
        success: "User activated.",
        error: "Failed to activate user.",
    },

    // Auth
    [PostEndpointUrl.Logout]: {
        success: "Logged out successfully.",
        error: "Logout failed.",
    },
    [PostEndpointUrl.AddInvitation]: {
        success: "Invitation sent successfully.",
        error: "Failed to send invitation.",
    },
    [PostEndpointUrl.DeleteInvitation as any]: {
        success: "Invitation removed successfully.",
        error: "Failed to remove invitation.",
    },
    [PostEndpointUrl.UpdateEmailConfig]: {
        success: "Email configuration saved successfully.",
        error: "Failed to save email configuration.",
    },
    [PostEndpointUrl.UploadEmailLogo]: {
        success: "Email logo operation completed successfully.",
        error: "Failed to perform email logo operation.",
    },

    // Webhooks
    [PostEndpointUrl.CreateWebhook]: {
        success: "Webhook created successfully.",
        error: "Failed to create webhook.",
    },

    // GitHub
    [PostEndpointUrl.GitHubCallback]: {
        success: "GitHub connected successfully.",
        error: "Failed to connect GitHub.",
    },
    [PostEndpointUrl.GitHubDisconnect]: {
        success: "GitHub disconnected. All links and metadata cleared.",
        error: "Failed to disconnect GitHub.",
    },
    [PostEndpointUrl.GitHubLinkRepo]: {
        success: "Repository linked successfully.",
        error: "Failed to link repository.",
    },
    [PostEndpointUrl.GitHubUpdateAutomationRules]: {
        success: "Automation rules updated.",
        error: "Failed to update automation rules.",
    },
    [PostEndpointUrl.GitHubUpdateBranchFormat]: {
        success: "Branch format updated.",
        error: "Failed to update branch format.",
    },
    [PostEndpointUrl.GitHubLinkTask]: {
        success: "Task linked to GitHub successfully.",
        error: "Failed to link task to GitHub.",
    },
    [PostEndpointUrl.GitHubUnlinkTask]: {
        success: "Task unlinked from GitHub.",
        error: "Failed to unlink task from GitHub.",
    },
    [PostEndpointUrl.GitHubCreateBranch]: {
        success: "Branch created on GitHub.",
        error: "Failed to create branch.",
    },
    [PostEndpointUrl.GitHubRetrySync]: {
        success: "Sync re-queued.",
        error: "Failed to retry sync.",
    },
    [PostEndpointUrl.GitHubRefresh]: {
        success: "Refresh started.",
        error: "Failed to start refresh.",
    },
    [PostEndpointUrl.GitHubCreatePR]: {
        success: "Pull request created.",
        error: "Failed to create pull request.",
    },
    [PostEndpointUrl.GitHubBulkLink]: {
        success: "Tasks linked to GitHub successfully.",
        error: "Failed to link tasks.",
    },
    [PostEndpointUrl.GitHubBulkUnlink]: {
        success: "Tasks unlinked from GitHub.",
        error: "Failed to unlink tasks.",
    },
    [PostEndpointUrl.GitHubImportIssues]: {
        success: "Issues imported successfully.",
        error: "Failed to import issues.",
    },
    [PostEndpointUrl.GitHubImportPRs]: {
        success: "PRs imported successfully.",
        error: "Failed to import PRs.",
    },

    // Archive
    [PostEndpointUrl.RestoreArchiveItems]: {
        success: "Items restored successfully.",
        error: "Failed to restore items.",
    },
    [PostEndpointUrl.RunArchiveJob]: {
        success: "Archive job started.",
        error: "Failed to start archive job.",
    },
    [PostEndpointUrl.UpdateArchivePolicy]: {
        success: "Policy updated successfully.",
        error: "Failed to update policy.",
    },
    [PostEndpointUrl.UndoArchiveJob]: {
        success: "Archive job undone successfully.",
        error: "Failed to undo archive job.",
    },
}

const postToastKeys: Record<string, string> = {
    "Notified": "toastNotified",
    "Notifications updated": "toastNotificationsUpdated",
    "Disconnected. It can no longer act in OneCamp": "toastDisconnectedItCanNoLongerActInOneCamp",
    "Team created": "toastTeamCreated",
    "Team name updated": "toastTeamNameUpdated",
    "Member added to team": "toastMemberAddedToTeam",
    "Member removed from team": "toastMemberRemovedFromTeam",
    "Admin role assigned": "toastAdminRoleAssigned",
    "Admin role removed": "toastAdminRoleRemoved",
    "Team restored": "toastTeamRestored",
    "Team deleted": "toastTeamDeleted",
    "Project created": "toastProjectCreated",
    "Project name updated": "toastProjectNameUpdated",
    "Project archived": "toastProjectArchived",
    "Project restored": "toastProjectRestored",
    "Member added to project": "toastMemberAddedToProject",
    "Member removed from project": "toastMemberRemovedFromProject",
    "Project admin role assigned": "toastProjectAdminRoleAssigned",
    "Project admin role removed": "toastProjectAdminRoleRemoved",
    "Project notification settings updated": "toastProjectNotificationSettingsUpdated",
    "Attachment added to project": "toastAttachmentAddedToProject",
    "Attachment removed from project": "toastAttachmentRemovedFromProject",
    "Channel created": "toastChannelCreated",
    "Channel updated": "toastChannelUpdated",
    "Joined channel": "toastJoinedChannel",
    "Added to favourites": "toastAddedToFavourites",
    "Removed from favourites": "toastRemovedFromFavourites",
    "Channel notifications updated": "toastChannelNotificationsUpdated",
    "Member added to channel": "toastMemberAddedToChannel",
    "Member removed from channel": "toastMemberRemovedFromChannel",
    "Moderator added": "toastModeratorAdded",
    "Moderator removed": "toastModeratorRemoved",
    "Message sent": "toastMessageSent",
    "Message updated": "toastMessageUpdated",
    "Message deleted": "toastMessageDeleted",
    "Notification settings updated": "toastNotificationSettingsUpdated",
    "Message forwarded": "toastMessageForwarded",
    "Task created": "taskCreated",
    "Task name updated": "toastTaskNameUpdated",
    "Task moved": "taskMoved",
    "Task status updated": "toastTaskStatusUpdated",
    "Task priority updated": "toastTaskPriorityUpdated",
    "Task label updated": "toastTaskLabelUpdated",
    "Task description updated": "toastTaskDescriptionUpdated",
    "Start date updated": "toastStartDateUpdated",
    "Due date updated": "toastDueDateUpdated",
    "Assignee updated": "toastAssigneeUpdated",
    "Task archived": "toastTaskArchived",
    "Task restored": "toastTaskRestored",
    "Subtask added": "toastSubtaskAdded",
    "Attachment added": "toastAttachmentAdded",
    "Attachment removed": "toastAttachmentRemoved",
    "Reply sent": "toastReplySent",
    "Reply updated": "toastReplyUpdated",
    "Reply deleted": "toastReplyDeleted",
    "Comment added": "toastCommentAdded",
    "Comment updated": "toastCommentUpdated",
    "Comment removed": "toastCommentRemoved",
    "Reaction updated": "toastReactionUpdated",
    "Reaction removed": "toastReactionRemoved",
    "Document created": "toastDocumentCreated",
    "Document updated": "toastDocumentUpdated",
    "Document deleted": "toastDocumentDeleted",
    "Board deleted": "toastBoardDeleted",
    "Permissions updated": "toastPermissionsUpdated",
    "Board sharing updated": "toastBoardSharingUpdated",
    "Search completed": "toastSearchCompleted",
    "Status updated": "toastStatusUpdated",
    "Status cleared": "toastStatusCleared",
    "Profile updated": "toastProfileUpdated",
    "Notifications registered": "toastNotificationsRegistered",
    "Global search completed": "toastGlobalSearchCompleted",
    "Call joined": "toastCallJoined",
    "Recording started": "toastRecordingStarted",
    "Recording stopped": "toastRecordingStopped",
    "Admin added": "toastAdminAdded",
    "User deactivated": "toastUserDeactivated",
    "User activated": "toastUserActivated",
    "Logged out": "toastLoggedOut",
    "Invitation sent": "toastInvitationSent",
    "Invitation removed": "toastInvitationRemoved",
    "Email configuration saved": "toastEmailConfigurationSaved",
    "Email logo operation completed": "toastEmailLogoOperationCompleted",
    "Webhook created": "toastWebhookCreated",
    "GitHub connected": "toastGitHubConnected",
    "GitHub disconnected. All links and metadata cleared": "toastGitHubDisconnectedAllLinksAndMetadataCleared",
    "Repository linked": "repositoryLinked",
    "Automation rules updated": "toastAutomationRulesUpdated",
    "Branch format updated": "toastBranchFormatUpdated",
    "Task linked to GitHub": "toastTaskLinkedToGitHub",
    "Task unlinked from GitHub": "toastTaskUnlinkedFromGitHub",
    "Branch created on GitHub": "toastBranchCreatedOnGitHub",
    "Sync re-queued": "toastSyncReQueued",
    "Refresh started": "toastRefreshStarted",
    "Pull request created": "toastPullRequestCreated",
    "Tasks linked to GitHub": "toastTasksLinkedToGitHub",
    "Tasks unlinked from GitHub": "toastTasksUnlinkedFromGitHub",
    "Issues imported": "toastIssuesImported",
    "PRs imported": "toastPRsImported",
    "Items restored": "toastItemsRestored",
    "Archive job started": "toastArchiveJobStarted",
    "Policy updated": "toastPolicyUpdated",
    "Archive job undone": "toastArchiveJobUndone",
    "Couldn't notify them": "toastCouldnTNotifyThem",
    "Couldn't change your notifications": "toastCouldnTChangeYourNotifications",
    "Could not disconnect; try again": "toastCouldNotDisconnectTryAgain",
    "Couldn't create team": "toastCouldnTCreateTeam",
    "Couldn't update team name": "toastCouldnTUpdateTeamName",
    "Couldn't add member to team": "toastCouldnTAddMemberToTeam",
    "Couldn't remove member from team": "toastCouldnTRemoveMemberFromTeam",
    "Couldn't assign admin role": "toastCouldnTAssignAdminRole",
    "Couldn't remove admin role": "toastCouldnTRemoveAdminRole",
    "Couldn't restore team": "toastCouldnTRestoreTeam",
    "Couldn't delete team": "toastCouldnTDeleteTeam",
    "Couldn't create project": "toastCouldnTCreateProject",
    "Couldn't update project name": "toastCouldnTUpdateProjectName",
    "Couldn't archive project": "toastCouldnTArchiveProject",
    "Couldn't restore project": "toastCouldnTRestoreProject",
    "Couldn't add member to project": "toastCouldnTAddMemberToProject",
    "Couldn't remove member from project": "toastCouldnTRemoveMemberFromProject",
    "Couldn't assign project admin role": "toastCouldnTAssignProjectAdminRole",
    "Couldn't remove project admin role": "toastCouldnTRemoveProjectAdminRole",
    "Couldn't update project notification settings": "toastCouldnTUpdateProjectNotificationSettings",
    "Couldn't add attachment to project": "toastCouldnTAddAttachmentToProject",
    "Couldn't remove attachment from project": "toastCouldnTRemoveAttachmentFromProject",
    "Couldn't create channel": "toastCouldnTCreateChannel",
    "Couldn't update channel": "toastCouldnTUpdateChannel",
    "Couldn't join channel": "toastCouldnTJoinChannel",
    "Couldn't add to favourites": "toastCouldnTAddToFavourites",
    "Couldn't remove from favourites": "toastCouldnTRemoveFromFavourites",
    "Couldn't update channel notifications": "toastCouldnTUpdateChannelNotifications",
    "Couldn't add member to channel": "toastCouldnTAddMemberToChannel",
    "Couldn't remove member from channel": "toastCouldnTRemoveMemberFromChannel",
    "Couldn't add moderator": "toastCouldnTAddModerator",
    "Couldn't remove moderator": "toastCouldnTRemoveModerator",
    "Couldn't send message": "toastCouldnTSendMessage",
    "Couldn't update message": "toastCouldnTUpdateMessage",
    "Couldn't delete message": "toastCouldnTDeleteMessage",
    "Couldn't update notification settings": "toastCouldnTUpdateNotificationSettings",
    "Couldn't forward message": "toastCouldnTForwardMessage",
    "Couldn't create task": "couldnTCreateTask",
    "Couldn't update task name": "toastCouldnTUpdateTaskName",
    "Could not move the task": "toastCouldNotMoveTheTask",
    "Couldn't update task status": "toastCouldnTUpdateTaskStatus",
    "Couldn't update task priority": "toastCouldnTUpdateTaskPriority",
    "Couldn't update task label": "toastCouldnTUpdateTaskLabel",
    "Couldn't update task description": "toastCouldnTUpdateTaskDescription",
    "Couldn't update start date": "toastCouldnTUpdateStartDate",
    "Couldn't update due date": "couldnTUpdateDueDate",
    "Couldn't update assignee": "toastCouldnTUpdateAssignee",
    "Couldn't archive task": "toastCouldnTArchiveTask",
    "Couldn't restore task": "toastCouldnTRestoreTask",
    "Couldn't add the subtask": "failedToCreateSubTask",
    "Couldn't add attachment": "toastCouldnTAddAttachment",
    "Couldn't remove attachment": "toastCouldnTRemoveAttachment",
    "Couldn't send reply": "toastCouldnTSendReply",
    "Couldn't update reply": "toastCouldnTUpdateReply",
    "Couldn't delete reply": "toastCouldnTDeleteReply",
    "Couldn't add comment": "toastCouldnTAddComment",
    "Couldn't update comment": "toastCouldnTUpdateComment",
    "Couldn't remove comment": "toastCouldnTRemoveComment",
    "Couldn't update reaction": "toastCouldnTUpdateReaction",
    "Couldn't remove reaction": "toastCouldnTRemoveReaction",
    "Couldn't create document": "toastCouldnTCreateDocument",
    "Couldn't update document": "toastCouldnTUpdateDocument",
    "Couldn't delete document": "toastCouldnTDeleteDocument",
    "Couldn't delete board": "toastCouldnTDeleteBoard",
    "Couldn't update permissions": "toastCouldnTUpdatePermissions",
    "Couldn't update board sharing": "toastCouldnTUpdateBoardSharing",
    "Couldn't search users": "toastCouldnTSearchUsers",
    "Couldn't search private documents": "toastCouldnTSearchPrivateDocuments",
    "Couldn't search public documents": "toastCouldnTSearchPublicDocuments",
    "Couldn't update status": "toastCouldnTUpdateStatus",
    "Couldn't clear status": "toastCouldnTClearStatus",
    "Couldn't update profile": "toastCouldnTUpdateProfile",
    "Couldn't register notifications": "toastCouldnTRegisterNotifications",
    "Search failed": "toastSearchFailed",
    "Global search failed": "toastGlobalSearchFailed",
    "Couldn't join call": "toastCouldnTJoinCall",
    "Couldn't start recording": "toastCouldnTStartRecording",
    "Couldn't stop recording": "toastCouldnTStopRecording",
    "Couldn't add admin": "toastCouldnTAddAdmin",
    "Couldn't deactivate user": "toastCouldnTDeactivateUser",
    "Couldn't activate user": "toastCouldnTActivateUser",
    "Logout failed": "toastLogoutFailed",
    "Couldn't send invitation": "toastCouldnTSendInvitation",
    "Couldn't remove invitation": "toastCouldnTRemoveInvitation",
    "Couldn't save email configuration": "toastCouldnTSaveEmailConfiguration",
    "Couldn't perform email logo operation": "toastCouldnTPerformEmailLogoOperation",
    "Couldn't create webhook": "toastCouldnTCreateWebhook",
    "Couldn't connect GitHub": "couldnTConnectGitHub",
    "Couldn't disconnect GitHub": "toastCouldnTDisconnectGitHub",
    "Couldn't link repository": "toastCouldnTLinkRepository",
    "Couldn't update automation rules": "toastCouldnTUpdateAutomationRules",
    "Couldn't update branch format": "toastCouldnTUpdateBranchFormat",
    "Couldn't link task to GitHub": "toastCouldnTLinkTaskToGitHub",
    "Couldn't unlink task from GitHub": "toastCouldnTUnlinkTaskFromGitHub",
    "Couldn't create branch": "toastCouldnTCreateBranch",
    "Couldn't retry sync": "toastCouldnTRetrySync",
    "Couldn't start refresh": "toastCouldnTStartRefresh",
    "Couldn't create pull request": "toastCouldnTCreatePullRequest",
    "Couldn't link tasks": "toastCouldnTLinkTasks",
    "Couldn't unlink tasks": "toastCouldnTUnlinkTasks",
    "Couldn't import issues": "toastCouldnTImportIssues",
    "Couldn't import PRs": "toastCouldnTImportPRs",
    "Couldn't restore items": "toastCouldnTRestoreItems",
    "Couldn't start archive job": "toastCouldnTStartArchiveJob",
    "Couldn't update policy": "toastCouldnTUpdatePolicy",
    "Couldn't undo archive job": "toastCouldnTUndoArchiveJob",
    "Done": "done",
    "Couldn't finish that": "toastCouldnTFinishThat",
}

export const usePost = () => {
    const [, setIsSubmitting] = useState<boolean>(false)
    const busy = React.useRef(false)
    const { toast } = useToast()
    const { t: i18nT } = useTranslation()

    const makeRequest = React.useCallback(async <T, R = GenericResponse>(options: UsePostOptions<T>): Promise<R | undefined> => {
        const { apiEndpoint, payload, appendToUrl, url: urlOverride, onSuccess, showToast } = options

        // Get success and error messages based on the API endpoint
        const { success: successMessage, error: errorMessage } = endpointMessages[apiEndpoint] || {
            success: "Done.",
            error: "Couldn't finish that.",
        }
        const successText = successTitle(successMessage)
        const errorText = failureTitle(errorMessage)
        const successKey = postToastKeys[successText]
        const errorKey = postToastKeys[errorText]
        // When this hook says what went wrong, the global error toast stands
        // down for the request: there is one toast on screen at a time, and
        // the two used to replace each other, the vaguer one last. Left to the
        // global toast, a failure still leads with the caller's failureTitle,
        // carried on the request (DESIGN-REVIEWER-10, HOUSE-2).
        const ownsErrorToast = !options.quiet && !!(showToast || options.showErrorToast)
        const config =
            ownsErrorToast || options.quiet || options.showErrorToast === false
                ? { suppressErrorToast: true }
                : options.failureTitle
                  ? { failureTitle: options.failureTitle }
                  : undefined

        busy.current = true
        setIsSubmitting(true)
        try {
            const method = options.method || "POST"
            const url = urlOverride || `${apiEndpoint}${appendToUrl ? appendToUrl : ""}`
            
            let response;
            if (method === "GET") {
                response = await axiosInstance.get(url, config)
            } else if (method === "DELETE") {
                response = await axiosInstance.delete(url, config)
            } else if (method === "PUT") {
                response = await axiosInstance.put(url, payload, config)
            } else if (method === "PATCH") {
                response = await axiosInstance.patch(url, payload, config)
            } else {
                response = await axiosInstance.post(url, payload, config)
            }

            // Held by the project's rules: their words (lib/rules/held) stand for the success toast.
            const said = response.data as ErrorResponse | undefined
            if (said?.code === "approval" || said?.code === "status_rule") {
                if (!options.quiet) void import("@/lib/rules/held").then((m) => m.sayHeld(toast, said))
            } else if (showToast && !options.quiet) {
                toast({ title: successKey ? i18nT(successKey, { defaultValue: successText }) : successText })
            }
            if (onSuccess) {
                onSuccess()
            }
            return response.data.data ?? response.data
        } catch (e) {
            const error = e as AxiosError<ErrorResponse>
            
            // One toast: what didn't happen, in the person's words, and why, in
            // the server's (or what its status means when its message is a bare
            // "no"), or that nothing answered at all. The demo explaining itself
            // (code "demo") keeps its own title and words.
            if (ownsErrorToast) {
                const data = error.response?.data
                if (data?.code === "approval") {
                    void import("@/lib/rules/held").then((m) => m.sayHeld(toast, data))
                } else if (isDemoRefusal(data)) {
                    toast({ variant: "destructive", ...errorToastCopyKeys(error.response?.status, data?.msg, data?.code) })
                } else {
                    const copy = error.response ? errorToastCopyKeys(error.response.status, data?.msg || data?.message, data?.code) : null
                    const description = copy ? copy.description : apiErrorMessage(e, i18nT("tryAgainInAMoment"), i18nT)
                    toast({
                        title: options.failureTitle || (errorKey ? i18nT(errorKey, { defaultValue: errorText }) : errorText),
                        description,
                        descriptionKey: copy?.descriptionKey,
                        variant: "destructive",
                    })
                }
            }
            
            throw e; // Re-throw to allow component-level catch (e.g. for optimistic rollbacks)
        } finally {
            busy.current = false
            setIsSubmitting(false)
        }
    }, [toast, i18nT]);

    // One object for life: a new one re-ran all keyed on `post` (loops; V-791). The state
    // draws the caller again; isSubmitting reads busy, set outside render (usePostFlip.test).
    return React.useMemo(() => ({ makeRequest, get isSubmitting() { return busy.current } }), [makeRequest])
}
