"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { Plus, Users } from "@/lib/icons"
import { ClipboardList } from "lucide-react"
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerHeader,
    DrawerTitle,
} from "@/components/ui/drawer"
import { SheetCancel, SheetGroup } from "@/components/ui/sheet-menu"
import { useRouter } from "next/navigation"
import {
    app_create_task_path,
    app_project_path,
    app_team_path,
} from "@/types/paths"
import { DrawerItem } from "@/components/drawers/drawerItem"

interface MyTaskOptionsDrawerProps {
    drawerOpenState: boolean
    setOpenState: (state: boolean) => void
}

export function MyTaskOptionsDrawer({
    drawerOpenState,
    setOpenState,
}: MyTaskOptionsDrawerProps) {
      const { t: i18nT } = useTranslation();
    
    const router = useRouter()
    const closeDrawer = () => setOpenState(false)

    const handleNavigate = (path: string) => {
        closeDrawer()
        router.push(path)
    }

    return (
        <Drawer detent="menu" onOpenChange={closeDrawer} open={drawerOpenState}>
            <DrawerContent>
                <DrawerHeader className="sr-only">
                    <DrawerTitle>{i18nT("myTasks")}</DrawerTitle>
                    <DrawerDescription>{i18nT("taskAndNavigationActions")}</DrawerDescription>
                </DrawerHeader>
                <div className="pb-2">
                    <SheetGroup label={i18nT("myTasks")}>
                    <DrawerItem
                        icon={Plus}
                        label={i18nT("createTask")}
                        onClick={() => handleNavigate(app_create_task_path)}
                    />
                    <DrawerItem
                        icon={Users}
                        label={i18nT("teams")}
                        onClick={() => handleNavigate(app_team_path)}
                    />
                    <DrawerItem
                        icon={ClipboardList}
                        label={i18nT("projects")}
                        onClick={() => handleNavigate(app_project_path)}
                    />
                </SheetGroup>
                    <SheetCancel />
                </div>
            </DrawerContent>
        </Drawer>
    )
}
