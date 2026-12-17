"use client"
import { useTranslation } from "@/lib/utils/i18n";

import {usePathname} from "next/navigation";
import { PhoneConversationTitle } from "@/components/navigationBar/mobile/phoneConversationTitle";
import {MobileTopNavigationBarSecondTeam} from "@/components/navigationBar/mobile/mobileTopNavigationBarSecondTeam";
import {
    MobileTopNavigationBarSecondProject
} from "@/components/navigationBar/mobile/mobileTopNavigationBarSecondProject";
import {MobileTopNavigationBarSecondDoc} from "@/components/navigationBar/mobile/mobileTopNavigationBarSecondDoc";
import {MobileTopNavigationBarSecondBoard} from "@/components/navigationBar/mobile/mobileTopNavigationBarSecondBoard";
import { Suspense } from "react";
import { phoneSettingsTitle, phoneSettingsTitleKey } from "@/lib/adminSections";
import { AdminPhoneTitle } from "@/components/admin/AdminPhoneBar";
import { projectRouteOf } from "@/lib/projectRoute";

export function MobileTopNavigationBarSecond() {
    const { t: i18nT } = useTranslation();
    const pathname = usePathname();
    const path = pathname.split('/');


    const renderPageName = () => {
        switch (path[2]) {
            case "home":
                return i18nT("home");
            case "admin":
                // The section that is open, by its own name (lib/adminSections).
                return <Suspense fallback={i18nT("admin")}><AdminPhoneTitle/></Suspense>
            case "team":
                if (path.length < 4)
                    return i18nT("teams");
                if (path.length < 5)
                    return <MobileTopNavigationBarSecondTeam teamId={path[3]}/>
                break;
            case "ai":
                if (path[3] === "memory")
                    return i18nT("memory");
                // Its name everywhere else: the top bar's button, the panel,
                // Home's "Ask OneCamp AI".
                return "OneCamp AI"
            case "calendar":
                if (path.length < 4)
                    return i18nT("calendar");
                if (path[3] === "booking")
                    return i18nT("bookingPages");
                if (path.length < 6)
                    return i18nT("event");
                break;
            case "profile":
                return i18nT("yourProfile2");
            case "later":
                return i18nT("later");
            case "inbox":
                return i18nT("inbox");
            case "mail":
                return i18nT("mail");
            case "create":
                if (path.length < 5) {
                    const createKeys: Record<string, string> = {
                        task: "newTask",
                        project: "newProject",
                        team: "newTeam",
                        doc: "newDoc",
                        board: "newBoard",
                        channel: "newChannel",
                    }
                    const createKey = createKeys[path[3]]
                    // Sentence case: "New task", not "Create Task".
                    return createKey ? i18nT(createKey) : i18nT("newNamedItem", { value0: path[3] })
                }
                break
            case "meet":
                switch (path[3]) {
                    case "ch":
                        return <PhoneConversationTitle kind="channel" id={path[4]}/>
                    case "chat":
                        return <PhoneConversationTitle kind="dm" id={path[4]}/>
                    case "grp":
                        return <PhoneConversationTitle kind="group" id={path[4]}/>

                }
                break
            case "settings": {
                // Each section by the name its page and the list of sections
                // give it (lib/settingsSections), so the bar can't drift from
                // them: it said "Agents & skills" over "Agents and skills", and
                // "Settings" over "Your AI assistants", which had no case.
                // Profile included: it said "Settings" over the profile page.
                const title = phoneSettingsTitle(pathname, null);
                const key = phoneSettingsTitleKey(pathname, null);
                return key ? i18nT(key, { defaultValue: title }) : title;
            }

            case "tables":
                if (path.length < 4)
                    return i18nT("tables");
                return i18nT("table");

            case "templates":
                return i18nT("templates");

            case "goals":
                return path.length < 4 ? i18nT("goals") : i18nT("goal");

            case "posts":
                return i18nT("yourPosts")

            case "recordings":
                return i18nT("meetingNotesNav")
            case "search":
                return i18nT("search");
            case "project": {
                const route = projectRouteOf(pathname)
                if (route) {
                    if (route.page === "Dashboards") return i18nT("dashboards")
                    return route.page ?? (route.id ? <MobileTopNavigationBarSecondProject projectUUID={route.id}/> : i18nT("projects"))
                }
                break
            }
            case "channel":
                if (path.length < 4)
                    return i18nT("channels");
                if (path.length < 5)
                    return <PhoneConversationTitle kind="channel" id={path[3]}/>
                if (path.length < 6) {

                    if(path[4] == "recording") {
                        return i18nT("meetingNotesNav")
                    }

                    return i18nT("thread")
                }
                break;
            case "myTask":
                if (path.length < 4)
                    return i18nT("myTasks");
                if (path.length < 5)
                    return
                break;
            case "task":
                return i18nT("task")


            case "doc":
                if (path.length < 4)
                    return i18nT("docs");
                // The docs' trash is a page of its own, not a doc.
                if (path[3] === "trash")
                    return i18nT("trash");
                if (path.length < 5)
                    return <MobileTopNavigationBarSecondDoc docId={path[3]}/>;
                if (path.length < 6)
                    // A doc's comments page lists all of them, and names the doc.
                    return <MobileTopNavigationBarSecondDoc docId={path[3]} page={i18nT("comments")}/>;
                if (path.length < 7)
                    // One thread of them, or a new one (B7).
                    return path[5] === "new" ? i18nT("newComment") : i18nT("thread");
                break;
            case "board":
                if (path.length < 4)
                    return i18nT("whiteboardsNav");
                if (path.length < 5)
                    return <MobileTopNavigationBarSecondBoard boardId={path[3]}/>;
                break;
            case "calls":
                return i18nT("calls")

            case "user":
                if (path.length > 4)
                    return <PhoneConversationTitle kind="group" id={path[4]}/>
                // Without this, the case fell through to "chat" below, which asked
                // the chat lookup to name a conversation using a user id. It found
                // nothing, so a profile arrived with an empty title bar.
                return i18nT("profile");
            case "chat":
                if (path.length < 4)
                    return i18nT("directMessages");

                if (path[3] == 'group') {

                    if (path.length < 6)
                        return <PhoneConversationTitle kind="group" id={path[4]}/>
                    if (path.length < 7){
                        if(path[5] == "recording") {
                            return i18nT("meetingNotesNav")
                        }
                        return i18nT("thread")

                    }
                }
                if (path.length < 5)
                    return <PhoneConversationTitle kind="dm" id={path[3]}/>
                if (path.length < 6) {

                    if(path[4] == "recording") {
                        return i18nT("meetingNotesNav")
                    }
                    return i18nT("thread")
                }
                break;

            case "forward":
                return i18nT("mobileForwardMessage");


            default:
                return <></>;
        }
    };

    return (
        // 17/22 at 590 (design v3, Ph1), as the bar titles a channel, a person
        // or a project.
        <div data-phone-title="" className='text-title-3 leading-[22px] text-ink text-center min-w-0 truncate'>
            {renderPageName()}
        </div>
    );
}
