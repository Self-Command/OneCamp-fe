"use client"
import { useTranslation } from "@/lib/utils/i18n";

import {Button} from "@/components/ui/button";
import {Controller, useForm} from "react-hook-form";
import {z} from "zod";
import {zodResolver} from "@hookform/resolvers/zod";
import {useMemo} from "react";
import type {Resolver} from "react-hook-form";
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
import {PostEndpointUrl} from "@/services/endPoints";
import {TeamInfoInterface} from "@/types/team";
import { useTeamNameCheck } from "@/components/dialog/useTeamNameCheck";
import { TeamNameStatus } from "@/components/dialog/teamNameStatus";
import {addUserTeamList} from "@/store/slice/userSlice";
import {useDispatch, useSelector} from "react-redux";
import {RootState} from "@/store/store";
import {openUI} from "@/store/slice/uiSlice";
import { nameSchema, translatedNameProblemText } from "@/lib/validation/names";


type CreateTeamFormValues = { team_name: string };

interface CreateTeamDialogProps {
  dialogOpenState: boolean;
  setOpenState: (state: boolean) => void;
}

const CreateTeamDialog: React.FC<CreateTeamDialogProps> = ({
                                                             dialogOpenState,
                                                             setOpenState,
                                                           }) => {
    const { t: i18nT } = useTranslation();
  
  const resolver = useMemo<Resolver<CreateTeamFormValues>>(
    () => zodResolver(z.object({
      team_name: nameSchema("workspace", i18nT("teamName2"), translatedNameProblemText(i18nT)),
    })),
    [i18nT],
  );

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isValid },
  } = useForm<CreateTeamFormValues>({
    resolver,
    mode: "onChange",
    defaultValues: {
      team_name: "",
    },

  });

  const { makeRequest, isSubmitting } = usePost();

  const dispatch = useDispatch()
  const next = useSelector((state: RootState) => state.ui.createTeam.data?.then as string | undefined)


  const onSubmit =  (data: CreateTeamFormValues) => {
    makeRequest<CreateTeamFormValues, TeamInfoInterface>({
      payload: data,
      apiEndpoint: PostEndpointUrl.CreateTeam
    }).then((res)=>{
      // Kept open on a failure, so what was typed isn't lost.
      if (!res) return
      dispatch(addUserTeamList({teamUser:res}))
      closeModal()
      // Opened from "New project" with no team yet: carry on to the project.
      if (next === "createProject") dispatch(openUI({ key: "createProject" }))
    });

  };

  // Close the dialog
  const closeModal = () => {
    reset()
    setOpenState(false);
  };

  const team_name = watch('team_name')
  const name = useTeamNameCheck(team_name, { valid: isValid })

  return (
      <Dialog onOpenChange={closeModal} open={dialogOpenState}>
        <DialogContent className="max-w-[95vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-start">{i18nT("newTeam")}</DialogTitle>
            <DialogDescription>{i18nT("aTeamHoldsItsOwn")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="grid gap-2 py-4">
              <Label htmlFor="team-name">{i18nT("teamName2")}</Label>
              <Controller
                  name="team_name"
                  control={control}
                  render={({ field, fieldState: { error } }) => (
                      <>
                        <Input {...field} id="team-name" placeholder={i18nT("design")} autoFocus aria-describedby="team-name-status" />
                        <TeamNameStatus id="team-name-status" error={error?.message} {...name} />
                      </>
                  )}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={closeModal}>{i18nT("cancel")}</Button>
              <Button type="submit" disabled={!isValid || !name.available} busy={isSubmitting}>
                {isSubmitting ? i18nT("creating") : i18nT("createTeam")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
  );
};

export default CreateTeamDialog;
