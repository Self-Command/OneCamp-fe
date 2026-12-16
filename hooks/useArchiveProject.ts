"use client"

import { useCallback } from "react"
import { useConfirm } from "@/hooks/useConfirm"
import { usePost } from "@/hooks/usePost"
import { PostEndpointUrl } from "@/services/endPoints"
import type { ProjectAddOrRemoveInterface } from "@/types/project"
import { useTranslation } from "@/lib/utils/i18n"

/**
 * Archiving a project, and restoring one, after one question: the one way
 * the app does it, from the project's own actions, its team's page and the
 * phone's long press. The team page and the long press each had their own
 * copy, and the project itself had none (PTC-13); one asked "UnArchive
 * project" (PTC-55). `done` runs once the server has taken it.
 */
export function useArchiveProject() {
  const { t: i18nT } = useTranslation()
  const confirm = useConfirm()
  const post = usePost()

  const archive = useCallback(
    (projectId: string, { name, done }: { name?: string; done?: () => void } = {}) =>
      confirm({
        title: i18nT("archiveProject"),
        description: name ? i18nT("archiveNamedProjectDescription", { value0: name }) : i18nT("archiveThisProjectDescription"),
        confirmText: i18nT("archiveProject"),
        destructive: true,
        onConfirm: () =>
          post.makeRequest<ProjectAddOrRemoveInterface>({ apiEndpoint: PostEndpointUrl.DeleteProject, payload: { project_uuid: projectId } }).then(() => done?.()),
      }),
    [confirm, post, i18nT],
  )

  const restore = useCallback(
    (projectId: string, { name, done }: { name?: string; done?: () => void } = {}) =>
      confirm({
        title: i18nT("restoreProject"),
        description: name ? i18nT("restoreNamedProjectDescription", { value0: name }) : i18nT("restoreThisProjectDescription"),
        confirmText: i18nT("restoreProject"),
        onConfirm: () =>
          post.makeRequest<ProjectAddOrRemoveInterface>({ apiEndpoint: PostEndpointUrl.UndeleteProject, payload: { project_uuid: projectId } }).then(() => done?.()),
      }),
    [confirm, post, i18nT],
  )

  return { archive, restore }
}
