"use client";

import {useFetch} from "@/hooks/useFetch";
import {GetEndpointUrl} from "@/services/endPoints";
import {useEffect, useState} from "react";
import {TeamProjectListResult} from "@/components/team/TeamProjectListResult";
import {TeamInfoRawInterface} from "@/types/team";
import {ProjectInfoInterface} from "@/types/project";
import {LoadingStateCircle} from "@/components/loading/loadingStateCircle";
import { StatePlaceholder } from "@/components/ui/StatePlaceholder"
import { ErrorState } from "@/components/ui/error-state";
import { useTranslation } from "@/lib/utils/i18n";

export const TeamListTabProject = ({searchQuery,teamId}:{searchQuery: string, teamId:string}) => {
    const { t: i18nT } = useTranslation()

    const teamProjectList = useFetch<TeamInfoRawInterface>(teamId ? GetEndpointUrl.GetTeamProjectList + '/' + teamId :'')

    const [searchProjectList, setSearchProjectList] = useState<ProjectInfoInterface[]>([])

    const [sortedProjectList, setSortedProjectList] = useState<ProjectInfoInterface[]>([])


    useEffect(()=>{

        if(searchQuery.trim().length == 0) return

        const filteredProject =
            searchQuery === ''
                ? teamProjectList.data?.data.team_projects || [] as ProjectInfoInterface[]
                : teamProjectList.data?.data.team_projects?.filter((project) =>
                project.project_name
                    .toLowerCase()
                    .replace(/\s+/g, '')
                    .includes(searchQuery.toLowerCase().replace(/\s+/g, ''))
            ) || [] as ProjectInfoInterface[]

        setSearchProjectList(filteredProject);

    }, [searchQuery])

    const renderChannelList =  searchQuery && searchProjectList ? searchProjectList: teamProjectList.data?.data.team_projects


    useEffect(() => {

        if(renderChannelList) {
            setSortedProjectList(renderChannelList)
        }


    }, [renderChannelList]);

    if(teamProjectList.isLoading) {
        return <LoadingStateCircle/>
    }

    return (
        <>
            { sortedProjectList.length > 0 ?
                <TeamProjectListResult projectList={sortedProjectList} isAdmin={teamProjectList.data?.data.team_is_admin || false} teamId={teamId} isUsersProject={false}/>:

                teamProjectList.isError ? (
                    <div className="flex flex-col items-center justify-center py-10 px-4 w-full h-full min-h-[40vh]">
                        <ErrorState subject="this team's projects" subjectKey="errorLoadThisTeamSProjects" onRetry={() => void teamProjectList.mutate()} />
                    </div>
                ) :
                !searchQuery && (
                    <div className="flex flex-col items-center justify-center py-10 px-4 w-full h-full min-h-[40vh]">
                        <StatePlaceholder
                            type="empty"
                            title={i18nT("noProjectsYet")}
                            description={i18nT("teamProjectsEmptyDesc")}
                        />
                    </div>
                )
            }

            {searchQuery && searchProjectList && searchProjectList.length == 0 && (
                <div className="flex flex-col items-center justify-center py-10 px-4 w-full h-full min-h-[40vh]">
                    <StatePlaceholder
                        type="search"
                        title={i18nT("teamProjectsNoMatches")}
                        description={i18nT("teamProjectsNoMatchesDesc")}
                    />
                </div>
            )}
        </>
    )
}
