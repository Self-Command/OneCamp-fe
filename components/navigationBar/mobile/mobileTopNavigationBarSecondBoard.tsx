"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useFetch } from "@/hooks/useFetch";
import { GetEndpointUrl } from "@/services/endPoints";
import type { BoardInfoResponse } from "@/types/board";

export function MobileTopNavigationBarSecondBoard({ boardId }: { boardId: string }) {
      const { t: i18nT } = useTranslation();
    
    const boardInfo = useFetch<BoardInfoResponse>(boardId ? `${GetEndpointUrl.GetBoardInfo}/${boardId}` : '');
    const storedTitle = boardInfo.data?.data?.board_title
    const title = storedTitle && storedTitle !== "Untitled board" ? storedTitle : i18nT("untitledBoard")

    return (
        <div className="text-base font-semibold text-foreground text-center truncate">
            {title}
        </div>
    );
}
