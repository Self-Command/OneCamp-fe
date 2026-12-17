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
import {PostEndpointUrl} from "@/services/endPoints";
import {Switch} from "@/components/ui/switch";
import { AlertCircle, CheckCircle, Loader2, Lock } from "@/lib/icons";
import { Tile } from "@/components/ui/graphics/Tile";
import {useMemo} from "react";
import { useChannelNameCheck } from "@/hooks/useChannelNameCheck";
import {ChannelInfoInterface} from "@/types/channel";
import {app_channel_path} from "@/types/paths";
import { channelSlug, isValidName, nameSchema, translatedNameProblemText } from "@/lib/validation/names";
import type {Resolver} from "react-hook-form";
import {useRouter} from "next/navigation";

type CreateChannelFormValues = { channel_name: string; channel_private: boolean };

interface CreateTeamDialogProps {
    dialogOpenState: boolean;
    setOpenState: (state: boolean) => void;
}

/**
 * A new channel (design v3 chat, C53): a 480px dialog at r16 and e4, its
 * title and one line saying what a channel is, the name behind a fixed #
 * (typed lowercase, spaces becoming hyphens, as channel names are written),
 * its availability said under it as it is typed, and Private as a setting
 * row with its tile and switch.
 *
 * It asked for a second step before Create would wake up: "Check
 * availability", an orange button beside the field (two orange buttons in one
 * small dialog), squeezing the field to half the width on a phone. The name
 * is checked by itself a moment after typing stops, as Edit channel's is.
 * The labels were in title case ("Channel Name", "Channel Private", "Create
 * Channel") and the switch sat straight after its label instead of at the
 * row's end.
 */
const CreateChannelDialog: React.FC<CreateTeamDialogProps> = ({
                                                                  dialogOpenState,
                                                                  setOpenState,
                                                              }) => {
      const { t: i18nT } = useTranslation();
    
    const resolver = useMemo<Resolver<CreateChannelFormValues>>(
        () => zodResolver(z.object({
            channel_name: nameSchema("workspace", i18nT("channelName"), translatedNameProblemText(i18nT)),
            channel_private: z.boolean(),
        })),
        [i18nT],
    );
    const {
        control,
        handleSubmit,
        reset,
        watch,
        formState: { isValid, errors },
    } = useForm<CreateChannelFormValues>({
        resolver,
        mode: "onChange",
        defaultValues: {
            channel_name: "",
            channel_private: false,
        },
    });

    const router = useRouter()

    const { makeRequest, isSubmitting } = usePost();

    const ch_name = watch("channel_name");
    const nameSyntaxValid = useMemo(() => isValidName("workspace", ch_name), [ch_name]);

    // Checked a moment after typing stops, only for a name that could be one.
    const { taken: nameTaken, free: nameAvailable, checking: waitingForCheck } = useChannelNameCheck(
        nameSyntaxValid ? ch_name.trim() : "",
    );

    // Handle form submission
    const onSubmit = (data: CreateChannelFormValues) => {
        makeRequest<CreateChannelFormValues, ChannelInfoInterface>({
            payload: data,
            apiEndpoint: PostEndpointUrl.CreateChannel,
        }).then((res)=> {

            if(res) {
                router.push(app_channel_path +'/'+res.ch_uuid);

            }
            closeModal()
        }).catch(() => {
            // makeRequest re-throws so callers can roll back optimistic updates, so without this
            // a failed create left an unhandled promise rejection.
            //
            // The dialog deliberately stays open. usePost has already shown why it failed, and
            // for the common case — "A channel named general already exists" — the useful thing
            // is to keep what they typed so they can adjust it, rather than reset the form and
            // make them start over.
        });

    };

    // Close the dialog
    const closeModal = () => {
        reset();
        setOpenState(false);
    };

    return (
        <Dialog onOpenChange={closeModal} open={dialogOpenState}>
            <DialogContent className="max-w-[95vw] bg-sheet shadow-e4 sm:max-w-[480px]">
                <DialogHeader className="space-y-1">
                    <DialogTitle className="text-start text-title-3 font-semibold text-ink">{i18nT("newChannel")}</DialogTitle>
                    <DialogDescription className="text-start text-ui text-ink-2">
                        {i18nT("channelsAreWhereATeam")}</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                    <div className="space-y-1.5">
                        <Label htmlFor="newChannelName" className="text-ui-sm font-medium text-ink">{i18nT("channelName")}</Label>
                        <Controller
                            name="channel_name"
                            control={control}
                            render={({field}) => (
                                <div className="relative">
                                    {/* Decoration: the # is how a channel is written, not part of its name. */}
                                    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ui text-ink-3">#</span>
                                    <Input
                                        {...field}
                                        onChange={(e) => field.onChange(channelSlug(e.target.value))}
                                        id="newChannelName"
                                        placeholder="launch-week"
                                        className="pl-7"
                                        autoFocus
                                        autoComplete="off"
                                        spellCheck={false}
                                        aria-describedby="newChannelNameStatus"
                                    />
                                </div>
                            )}
                        />
                        {/* Validation and availability, one line, its room kept so
                            nothing below jumps as it changes. */}
                        <div id="newChannelNameStatus" data-name-status="" className="min-h-5 text-meta" aria-live="polite">
                            {errors.channel_name ? (
                                <span className="flex items-center gap-1.5 text-danger-ink">
                                    <AlertCircle className="size-3.5" aria-hidden="true" />
                                    {errors.channel_name.message}
                                </span>
                            ) : waitingForCheck ? (
                                <span className="flex items-center gap-1.5 text-ink-3">
                                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                    {i18nT("checking4")}{ch_name.trim()}…
                                </span>
                            ) : nameAvailable ? (
                                <span className="flex items-center gap-1.5 text-success-ink">
                                    <CheckCircle className="size-3.5" aria-hidden="true" />
                                    #{ch_name.trim()} {i18nT("isFree")}</span>
                            ) : nameTaken ? (
                                <span className="flex items-center gap-1.5 text-danger-ink">
                                    <AlertCircle className="size-3.5" aria-hidden="true" />
                                    {i18nT("takenTry")}{ch_name.trim()}-2
                                </span>
                            ) : null}
                        </div>
                    </div>

                    <Controller
                        name="channel_private"
                        control={control}
                        render={({field}) => (
                            <div data-setting-row="" className="flex min-h-14 items-center gap-3 rounded-xl bg-raised px-3 py-2.5 shadow-e1">
                                <Tile hue="lake" size="md"><Lock aria-hidden="true" /></Tile>
                                <div className="min-w-0 flex-1">
                                    <Label htmlFor="new-channel-private" className="text-ui font-medium text-ink">{i18nT("privateChannel")}</Label>
                                    <p className="text-meta text-ink-3 text-pretty">{i18nT("onlyInvitedMembersCanFind2")}</p>
                                </div>
                                <Switch id="new-channel-private" checked={field.value} onCheckedChange={field.onChange} />
                            </div>
                        )}
                    />

                    <DialogFooter className="gap-2 sm:gap-2">
                        <Button type="button" variant="ghost" onClick={closeModal} disabled={isSubmitting}>
                            {i18nT("cancel")}</Button>
                        <Button
                            type="submit"
                            disabled={!isValid || !nameAvailable} busy={isSubmitting}
                        >
                            {isSubmitting ? i18nT("creating") : i18nT("createChannel")}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default CreateChannelDialog;
