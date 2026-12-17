import { clockTime } from "@/lib/utils/date/clock";
import type { DateWord } from "@/lib/utils/date/dateWords";

export function formatTimeForReplyCount(dateString: string | number, t?: DateWord): string {
    if (typeof dateString === "number") {
        dateString = dateString * 1000; // Convert seconds to milliseconds
    }
    const dateObject = new Date(dateString);
    const currentDate = new Date();
    const timeDiff = currentDate.getTime() - dateObject.getTime();
    const secondsDiff = timeDiff / 1000;
    const daysDiff = Math.floor(secondsDiff / (3600 * 24));
    const monthsDiff = Math.floor(daysDiff / 30);
    const yearsDiff = Math.floor(daysDiff / 365);

    // Today
    if (dateObject.toDateString() === currentDate.toDateString()) {
        const clock = clockTime(dateObject);
        return t ? t("todayAt", { defaultValue: `Today at ${clock}`, value0: clock }) : `Today at ${clock}`;
    }
    // Yesterday
    else if (daysDiff <= 1) {
        const clock = clockTime(dateObject);
        return t ? t("yesterdayAt", { defaultValue: `Yesterday at ${clock}`, value0: clock }) : `Yesterday at ${clock}`;
    }
    // Less than a month
    else if (daysDiff < 30) {
        return daysDiff === 1
            ? (t ? t("timeAgoOneDay", { defaultValue: "1 day ago" }) : "1 day ago")
            : (t ? t("timeAgoDays", { defaultValue: `${daysDiff} days ago`, value0: daysDiff }) : `${daysDiff} days ago`);
    }
    // Months ago
    else if (monthsDiff < 12) {
        return monthsDiff === 1
            ? (t ? t("timeAgoOneMonth", { defaultValue: "1 month ago" }) : "1 month ago")
            : (t ? t("timeAgoMonths", { defaultValue: `${monthsDiff} months ago`, value0: monthsDiff }) : `${monthsDiff} months ago`);
    }
    // Years ago
    else {
        return yearsDiff === 1
            ? (t ? t("timeAgoOneYear", { defaultValue: "1 year ago" }) : "1 year ago")
            : (t ? t("timeAgoYears", { defaultValue: `${yearsDiff} years ago`, value0: yearsDiff }) : `${yearsDiff} years ago`);
    }
}
