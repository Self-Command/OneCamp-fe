"use client"
import { useTranslation } from "@/lib/utils/i18n";

import {Button} from "@/components/ui/button";
import {Controller, useForm} from "react-hook-form";
import {z} from "zod";
import {zodResolver} from "@hookform/resolvers/zod";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {usePost} from "@/hooks/usePost";
import {GetEndpointUrl, PostEndpointUrl} from "@/services/endPoints";
import {useEffect, useMemo, useState} from "react";
import type {Resolver} from "react-hook-form";
import {useFetch} from "@/hooks/useFetch";
import { useTeamNameCheck } from "@/components/dialog/useTeamNameCheck";
import { TeamNameStatus } from "@/components/dialog/teamNameStatus";

import {TeamInfoRawInterface} from "@/types/team";
import {useDispatch} from "react-redux";
import {updateUserTeamList} from "@/store/slice/userSlice";
import { nameSchema, translatedNameProblemText } from "@/lib/validation/names";

type UpdateTeamFormValues = { team_name: string; team_uuid: string };

interface EditTeamDialogProps {
    dialogOpenState: boolean;
    setOpenState: (state: boolean) => void;
    teamId: string
}

const EditTeamNameDialog: React.FC<EditTeamDialogProps> = ({
                                                              dialogOpenState,
                                                              setOpenState,
                                                              teamId
                                                          }) => {
      const { t: i18nT } = useTranslation();
    
    const teamInfo = useFetch<TeamInfoRawInterface>(`${teamId ? GetEndpointUrl.GetTeamInfo+'/'+teamId : ''}`);
    const resolver = useMemo<Resolver<UpdateTeamFormValues>>(
        () => zodResolver(z.object({
            team_name: nameSchema("workspace", i18nT("teamName2"), translatedNameProblemText(i18nT)),
            team_uuid: z.string(),
        })),
        [i18nT],
    );
    const [originalTeamName, setOriginalTeamName] = useState(''); // Track original name

    const {
        control,
        handleSubmit,
        reset,
        watch,
        formState: { isValid },
    } = useForm<UpdateTeamFormValues>({
        resolver,
        mode: "onChange",
        defaultValues: {
            team_name: "",
            team_uuid: teamId,
        },
    });

    useEffect(() => {
        if (teamInfo.data?.data) {
            const originalName = teamInfo.data?.data.team_name;
            reset({
                team_name: originalName,
                team_uuid: teamId
            });
            setOriginalTeamName(originalName); // Set original name
        }
    }, [teamInfo.data?.data]);

    const dispatch = useDispatch();
    const { makeRequest, isSubmitting } = usePost();
    const onSubmit =  (data: UpdateTeamFormValues) => {
         makeRequest<UpdateTeamFormValues>({
            payload: data,
            apiEndpoint: PostEndpointUrl.UpdateTeamName,
            showToast: true
        }).then(()=> {

             dispatch(updateUserTeamList({teamName: data.team_name, teamUUID: data.team_uuid}));
             teamInfo.mutate()
             closeModal();
         });

    };

    const closeModal = () => {
        reset();
        setOpenState(false);
    };

    const teamName = watch("team_name");
    const name = useTeamNameCheck(teamName, { valid: isValid, original: originalTeamName });

    return (
        <Dialog onOpenChange={closeModal} open={dialogOpenState}>
            <DialogContent className="max-w-[95vw] md:max-w-[30vw]">
                <DialogHeader>
                    <DialogTitle className="text-start">{i18nT("renameTeam")}</DialogTitle>
                    <DialogDescription className="sr-only">{i18nT("giveTheTeamANew")}</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)}>
                    <div className="grid gap-2 py-4">
                        <Label htmlFor="team-name">{i18nT("teamName2")}</Label>
                        <Controller
                            name="team_name"
                            control={control}
                            render={({field, fieldState: {error}}) => (
                                <>
                                    <Input {...field} id="team-name" autoFocus aria-describedby="team-name-status" />
                                    <TeamNameStatus id="team-name-status" error={error?.message} {...name} />
                                </>
                            )}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={closeModal}>{i18nT("cancel")}</Button>
                        <Button type="submit" disabled={!isValid || name.unchanged || !name.available} busy={isSubmitting}>
                            {isSubmitting ? i18nT("saving") : i18nT("saveName")}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default EditTeamNameDialog;
