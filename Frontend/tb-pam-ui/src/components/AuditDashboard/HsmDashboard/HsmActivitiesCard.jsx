import { Activity } from "lucide-react";
import { Card } from "@tb/cybersio-platform-shared";
import { Table } from '@tb/cybersio-platform-shared';
import { useEffect } from "react";
import { getApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import { HsmActivitiesHeaderCells } from "./HsmActivitiesHeaderCells";

const formatTimeAgo = (iso) => {
    if (!iso) return "—";
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return "—";

    const diffMs = Date.now() - ts;
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin} min ago`;

    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} h ago`;

    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} d ago`;
};

const getStatusBadge = (message) => {
    const m = (message || "").toLowerCase();
    const isSuccess = m.includes("successful") || m.includes("success");
    const isFailure = m.includes("failure") || m.includes("fail");
    const isGlassBreak = m.includes("glass break");

    if (isSuccess) {
        return (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 uppercase">
                success
            </span>
        );
    }
    if (isFailure) {
        return (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400 uppercase">
                failure
            </span>
        );
    }
    if (isGlassBreak) {
        return (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400 uppercase">
                glass break
            </span>
        );
    }

    return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600 dark:bg-gray-500/10 dark:text-gray-400 uppercase">
            event
        </span>
    );
};

const HsmActivitiesCard = ({ events = [] }) => {
    const hsmEvents = Object.values(events || {}).filter(
        (e) => e && typeof e === "object" && (e.event_type || "").toLowerCase() === "hsm_events"
    );
console.log("this is events",hsmEvents)
    //   const event_type="event_type"
    if (hsmEvents.length === 0) {
        return (
            <Card className="border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
                <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                        HSM Activities
                    </span>
                    <Activity className="w-4 h-4 text-gray-400 dark:text-slate-500" />
                </div>
                <p className="text-sm text-gray-500 dark:text-slate-400">
                    No recent HSM events.
                </p>
            </Card>
        );
    }

    return (
        <>
            <div className="text-xl font-medium text-black dark:text-white mb-2">            
                    Rotation Table
            </div>
            <Table
                apiEndpoint={PAM_BACKEND_API.NOTIFICATION_HSM_EVENTS}
                showColumnSelector={false}
                max={5}
                pagination={true}
                columns={HsmActivitiesHeaderCells()}
                emptyMessage="No active connections"
            />
        </>
    );
};

export default HsmActivitiesCard;
