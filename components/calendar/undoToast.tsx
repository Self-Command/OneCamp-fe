"use client";

import { ToastAction } from "@/components/ui/toast";
import { useTranslation } from "@/lib/utils/i18n";

function UndoMoveAction({ onUndo }: { onUndo: () => void }) {
    const { t: i18nT } = useTranslation();
    return (
        <ToastAction altText={i18nT("undoMove")} onClick={onUndo}>
            {i18nT("undo")}
        </ToastAction>
    );
}

/** A moved event's Undo, in a chunk of its own: the toast's code stays off the calendar's first load and its panels. */
export const undoAction = (onUndo: () => void) => <UndoMoveAction onUndo={onUndo} />;

/** Any other action a calendar toast offers, from the same chunk: a restored event's Show. */
export const toastAction = (label: string, altText: string, onClick: () => void) => (
    <ToastAction altText={altText} onClick={onClick}>
        {label}
    </ToastAction>
);
