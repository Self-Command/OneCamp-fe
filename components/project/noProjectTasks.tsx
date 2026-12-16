"use client"

import { useDispatch } from "react-redux"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { SpotTasks } from "@/components/ui/graphics/spots"
import { useAppRouter } from "@/lib/navigation/appRouter"
import { useProjectHue } from "@/lib/projectHue"
import { openUI } from "@/store/slice/uiSlice"
import { useTranslation } from "@/lib/utils/i18n"

/** An empty project, on its list, board and phone list (PROJECTS-24); Import for workspace admins. */
export function NoProjectTasks({ projectId, canCreate, admin }: { projectId: string; canCreate: boolean; admin: boolean }) {
  const { t: i18nT } = useTranslation()
  const dispatch = useDispatch()
  const router = useAppRouter()
  return (
    <EmptyState
      illustration={<SpotTasks hue={useProjectHue(projectId)} />}
      title={i18nT("noTasksYet")}
      description={admin ? i18nT("noTasksForAdmin") : i18nT("noTasksForMember")}
      action={
        (canCreate || admin) && (
          <div className="flex items-center gap-2">
            {canCreate && <Button size="sm" onClick={() => dispatch(openUI({ key: "createTask", data: { projectId } }))}>{i18nT("newTask")}</Button>}
            {admin && <Button size="sm" variant="secondary" onClick={() => router.push("/app/admin?tab=import")}>{i18nT("import")}</Button>}
          </div>
        )
      }
    />
  )
}
