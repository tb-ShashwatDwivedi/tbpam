import { DatabaseZap, Logs, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

export const ExecutionHistoryHeaderCells = (onDeleteClick) => {
    return [
        {
            key: "task",
            header: "task",
            flex: 1,
        },
        {
            key: "triggerMode",
            header: "trigger Mode",
            flex: 1,
        },
        {
            key: "dateStart",
            header: "date Start",
            flex: 1,
        },
        {
            key: "dateFinnished",
            header: "date Finnished",
            flex: 1,
        },
        {
            key: "status",
            header: "status",
            flex: 1,
        },
        {
            key: "login_state",
            header: "Login State",
            flex: 1,
            renderCell: (row) => {
                const state = row?.row?.login_state;
                return (
                    <span
                        className={
                            state === "Success"
                                ? "text-green-500 font-semibold"
                                : "text-red-500 font-semibold"
                        }
                    >
                        {state}
                    </span>
                );
            },
        },
        {
            key: "actions",
            header: "Action",
            flex: 1,
            renderCell: (row) => (
                <div className="flex justify-center gap-1 items-center">

                    <div

                        className="flex justify-center w-22 gap-1 p-2 border-1 border-black dark:border-white bg-slate-300 dark:bg-slate-600 rounded"
                        onClick={() =>
                            toast.success("Comming soon")
                        }

                    >
                        <Logs
                            className=" cursor-pointer"
                            size={24}
                            color="orange"
                        />
                        Logs
                    </div>
                    <div className="flex justify-center w-22 p-2 gap-1 border-1 border-black dark:border-white bg-slate-300 dark:bg-slate-600 rounded"
                        onClick={() =>
                            toast.success("Comming soon")
                            // onDeleteClick(row?.row?.id, row?.row?.account)
                        }
                    >
                        <DatabaseZap
                            className=" cursor-pointer"
                            size={24}
                        />
                        Report
                    </div>
                </div>
            ),
        },
    ];
};