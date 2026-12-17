"use client"
import { useTranslation } from "@/lib/utils/i18n";

import {useMemo} from "react";
import type {Resolver} from "react-hook-form";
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
import { useDispatch } from "react-redux";
import { docRenamed } from "@/lib/docCache";
import { nameSchema, translatedNameProblemText } from "@/lib/validation/names";


type UpdateDocFormValues = { doc_title: string };

interface UpdateDocDialogProps {
    dialogOpenState: boolean;
    setOpenState: (state: boolean) => void;
    currentDocTitle: string;
    docId: string;
}

const UpdateDocTitleDialog: React.FC<UpdateDocDialogProps> = ({
                                                                  dialogOpenState,
                                                                  setOpenState,
                                                                currentDocTitle,
                                                                docId,
                                                              }) => {
      const { t: i18nT } = useTranslation();
    
    const resolver = useMemo<Resolver<UpdateDocFormValues>>(
        () => zodResolver(z.object({
            doc_title: nameSchema("title", i18nT("docTitle"), translatedNameProblemText(i18nT)),
        })),
        [i18nT],
    );
    const {
        control,
        handleSubmit,
        reset,
        formState: { isValid },
    } = useForm<UpdateDocFormValues>({
        resolver,
        mode: "onChange",
        defaultValues: {
            doc_title: currentDocTitle,
        },
    });


    const { makeRequest, isSubmitting } = usePost();
    const dispatch = useDispatch();

    const onSubmit = (data: UpdateDocFormValues) => {
        makeRequest({
            apiEndpoint: PostEndpointUrl.UpdateDoc,
            payload: {
                doc_uuid: docId,
                doc_title: data.doc_title,
            }
        }).then(()=> {
            docRenamed(dispatch, docId, data.doc_title.trim());
            closeModal()
        }).catch(() => {
            // usePost has said it wasn't renamed; the dialog stays open.
        });

    };

    const closeModal = () => {
        reset();
        setOpenState(false);
    };

    return (
        <Dialog onOpenChange={closeModal} open={dialogOpenState}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    {/* It said "Create Document" over a rename. */}
                    <DialogTitle className="text-start">{i18nT("renameDoc")}</DialogTitle>
                    <DialogDescription className="sr-only">
                        {i18nT("giveThisDocANew")}</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
                    <div className="grid gap-2">
                        <Label htmlFor="docTitle">{i18nT("title")}</Label>
                        <Controller
                            name="doc_title"
                            control={control}
                            render={({field, fieldState: {error}}) => (
                                <>
                                    <Input
                                        {...field}
                                        id="docTitle"
                                        placeholder={i18nT("untitled")}
                                        autoFocus
                                        aria-invalid={!!error}
                                    />
                                    {error && (
                                        <p className="text-sm text-danger-ink">{error.message}</p>
                                    )}
                                </>
                            )}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={closeModal}>
                            {i18nT("cancel")}</Button>
                        <Button
                            type="submit"
                            disabled={!isValid} busy={isSubmitting}
                        >
                            {isSubmitting ? i18nT("saving") : i18nT("save")}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default UpdateDocTitleDialog;
