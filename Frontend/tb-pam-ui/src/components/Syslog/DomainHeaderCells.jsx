// import { Terminal } from "lucide-react";

import toast from "react-hot-toast";

export const DomainHeaderCells = (onDeleteClick) => {
  return [
    {
      key: "identifier",
      header: "identifier",
      flex: 1,
    },
    {
      key: "workgroup",
      header: "workgroup",
      flex: 1,
    },
    {
      key: "adfqdn",
      header: "adf qdn",
      flex: 1,
    },
    {
      key: "adipv4",
      header: "adi pv4",
      flex: 1,
    },
    {
      key: "domainjoined",
      header: "domain joined",
      flex: 1,
    },
   
    {
      key: "Execute",
      header: "Execute",
      flex: 1,
      renderCell: (row) => (
        <div className="flex justify-center gap-1 items-center">
        <div
            className="flex justify-center w-22 gap-1 p-2 border-1 text-green-500 border-black dark:border-white bg-slate-300 dark:bg-slate-600 rounded"
            onClick={() =>
                toast.success("Comming soon")
            }

        >
           Delete  
        </div>
        <div className="flex justify-center w-22 p-2 gap-1 border-1 border-black dark:border-white text-red-500 bg-slate-300 dark:bg-slate-600 rounded"
            onClick={() =>
                toast.success("Comming soon")
                // onDeleteClick(row?.row?.id, row?.row?.account)
            }
        >
         Clone
        </div>
    </div>
      ),
    },
  ];
};