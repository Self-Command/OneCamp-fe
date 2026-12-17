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

import {ProjectInfoRawInterface} from "@/types/project";
import {useDispatch} from "react-redux";
import {updateUserProjectList} from "@/store/slice/userSlice";
import { nameSchema, translatedNameProblemText } from "@/lib/validation/names";

type UpdateTeamFormValues = { project_name: string; project_uuid: string };

interface EditTeamDialogProps {
    dialogOpenState: boolean;
    setOpenState: (state: boolean) => void;
    projectId: string
}

const EditTeamNameDialog: React.FC<EditTeamDialogProps> = ({
                                                              dialogOpenState,
                                                              setOpenState,
                                                              projectId
                                                          }) => {
      const { t: i18nT } = useTranslation();
    
    const dispatch = useDispatch();
    const resolver = useMemo<Resolver<UpdateTeamFormValues>>(
        () => zodResolver(z.object({
            project_name: nameSchema("workspace", i18nT("projectName2"), translatedNameProblemText(i18nT)),
            project_uuid: z.string(),
        })),
        [i18nT],
    );
    const projectInfo = useFetch<ProjectInfoRawInterface>(`${projectId ? GetEndpointUrl.GetProjectInfo+'/'+ projectId : ''}`);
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
            project_name: "",
            project_uuid: projectId,
        },
    });


    useEffect(() => {
        if (projectInfo.data?.data) {
            const originalName = projectInfo.data?.data.project_name;
            reset({
                project_name: originalName,
                project_uuid: projectId
            });
            setOriginalTeamName(originalName); // Set original name
        }
    }, [projectInfo.data?.data]);

    const { makeRequest, isSubmitting } = usePost();


    const onSubmit =  (data: UpdateTeamFormValues) => {
         makeRequest<UpdateTeamFormValues>({
            payload: data,
            apiEndpoint: PostEndpointUrl.UpdateProjectName,
            showToast: true
        }).then(()=> {

            dispatch(updateUserProjectList({projectName: data.project_name, projectUUID: data.project_uuid}));
             projectInfo.mutate()
             closeModal();
         });

    };

    const closeModal = () => {
        reset();
        setOpenState(false);
    };



    const p_name = watch("project_name");

    return (
        <Dialog onOpenChange={closeModal} open={dialogOpenState}>
            <DialogContent className="max-w-[95vw] md:max-w-[30vw]">
                <DialogHeader>
                    <DialogTitle className="text-start">{i18nT("renameTheProject")}</DialogTitle>
                    <DialogDescription className="hidden">
                        {i18nT("editProjectName")}</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)}>
                    <div className="grid gap-4 py-4 space-y-3">
                        <div className="grid gap-2">
                            <Label htmlFor="projectName">{i18nT("projectName2")}</Label>
                            <Controller
                                name="project_name"
                                control={control}
                                render={({field, fieldState: {error}}) => (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                {...field}
                                                id="projectName"
                                                placeholder={i18nT("eGQ4Launch")}
                                                autoFocus
                                            />
                                        </div>
                                        <div>
                                            {error && (
                                                <p className="text-xs md:text-sm text-danger-ink">{error.message}</p>
                                            )}

                                        </div>
                                    </>
                                )}
                            />
                        </div>


                    </div>
                    <DialogFooter>
                        <Button
                            type="submit"
                            disabled={!isValid || p_name == originalTeamName} busy={isSubmitting}
                        >
                            {isSubmitting ? i18nT("updating") : i18nT("rename")}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default EditTeamNameDialog;
