"use client"

import { useTranslation } from "@/lib/utils/i18n"
import { useFetch } from "@/hooks/useFetch"
import { GetEndpointUrl } from "@/services/endPoints"
import { ProjectInfoRawInterface } from "@/types/project"
import { ProjectTile } from "@/components/ui/graphics/ProjectTile"

export function MobileTopNavigationBarSecondProject({ projectUUID }: { projectUUID: string }) {
    const { t: i18nT } = useTranslation()
    const projectInfo = useFetch<ProjectInfoRawInterface>(
        GetEndpointUrl.GetProjectInfo + "/" + projectUUID,
    )

    const projectName = projectInfo.data?.data.project_name || i18nT("project")

    return (
        <div className="flex justify-center items-center gap-2 min-w-0 px-2">
            <ProjectTile id={projectInfo.data?.data.project_uuid || projectUUID} />
            <span className="text-base font-semibold text-foreground truncate">
                {projectName}
            </span>
        </div>
    )
}
