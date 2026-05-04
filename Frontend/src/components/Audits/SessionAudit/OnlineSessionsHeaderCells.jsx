import { X, Pause, Play, Monitor } from "lucide-react";
import { useState } from "react";
import { PAM_TOOL_LUNA_URL } from "../../../constants/pam_backend_api";
import { formatDate } from "../../../utils/format_date";

const ActionsCell = ({ row, onTerminateClick, onPauseClick }) => {
  const [isPaused, setIsPaused] = useState(false);

  const handlePauseToggle = async () => {
    const taskName = isPaused ? "unlock_session" : "lock_session";
    try {
      await onPauseClick(row?.row?.id, row?.row?.user, taskName);
      setIsPaused(!isPaused);
    } catch (error) {
      // Don't toggle state if API call fails
      console.error('Pause toggle failed:', error);
    }
  };

  return (
    <div className="flex gap-2">
      <X
        className="w-5 h-5 cursor-pointer text-red-800 hover:text-red-600"
        strokeWidth={3}
        onClick={() => onTerminateClick(row?.row?.id, row?.row?.user)}
      />
      {isPaused ? (
        <Play
          className="w-5 h-5 cursor-pointer text-blue-800 hover:text-blue-600"
          onClick={handlePauseToggle}
        />
      ) : (
        <Pause
          className="w-5 h-5 cursor-pointer text-blue-800 hover:text-blue-600"
          onClick={handlePauseToggle}
        />
      )}
      <Monitor
        className="w-5 h-5 cursor-pointer text-green-800 hover:text-green-600"
        onClick={() => {
          window.open(`${PAM_TOOL_LUNA_URL}/luna/monitor/${row?.row?.id
            }`, "_blank")
        }}
      />
    </div>
  );
};

export const OnlineSessionsHeaderCells = (onTerminateClick, onPauseClick, onMonitorClick) => {
  return [
    {
      key: "user",
      header: "User",
      flex: 1,
    },
    {
      key: "asset",
      header: "Target",
      flex: 1,
    },
    {
      key: "account",
      header: "Account",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.account}</span>,
    },
    {
      key: "protocol",
      header: "Protocols",
      flex: 1,
    },
    {
      key: "date_start", 
      header: "Date start",
      flex: 1,
      renderCell: (row) => {
        return formatDate(row?.row?.date_start);
      } 
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => (
        <ActionsCell
          row={row}
          onTerminateClick={onTerminateClick}
          onPauseClick={onPauseClick}
          onMonitorClick={onMonitorClick}
        />
      ),
    }
  ];
};

export const SessionHeaderCells = () => {
  return [
    {
      key: "user_id", header: "User ID", flex: 1,
    },
    {
      key: "account_id", header: "Account ID", flex: 1,
    },
    {
      key: "login_from", header: "Login from", flex: 1, renderCell: (row) => row?.row?.login_from?.label
    },
    {
      key: "terminal_display", header: "Terminal display", flex: 1,
    },
    {
      key: "error_reason", header: "Error Reason", flex: 1, renderCell: (row) => row?.row?.error_reason?.label || "-"
    },
    {
      key: "org_name", header: "Organization", flex: 1,
    },
    {
      key: "has_replay", header: "Replay", flex: 1, renderCell: (row) => row?.row?.has_replay ? "Yes" : "No"
    },
    {
      key: "can_terminate", header: "Can terminate", flex: 1, renderCell: (row) => row?.row?.can_terminate ? "Yes" : "No"
    },
    {
      key: "comment", header: "Description", flex: 1, renderCell: (row) => row?.row?.comment || "-"
    },
    {
      key: "asset_id", header: "Asset ID", flex: 1,
    },
    {
      key: "remote_addr", header: "Remote addr", flex: 1,
    },
    {
      key: "is_locked", header: "Suspend", flex: 1, renderCell: (row) => row?.row?.is_locked ? "Yes" : "No"
    },
    {
      key: "replay_size", header: "Replay size", flex: 1,
    },
    {
      key: "is_success", header: "Success", flex: 1, renderCell: (row) => row?.row?.is_success ? "Yes" : "No"
    },
    {
      key: "can_replay", header: "Can replay", flex: 1, renderCell: (row) => row?.row?.can_replay ? "Yes" : "No"
    },
    {
      key: "type", header: "Type", flex: 1, renderCell: (row) => row?.row?.type?.label
    },
    {
      key: "duration", header: "Duration", flex: 1,
    },
    {
      key: "command_amount", header: "Total commands", flex: 1,
    },
    {
      key: "org_id", header: "Organization ID", flex: 1,
    },
    {
      key: "is_finished", header: "Finished", flex: 1, renderCell: (row) => row?.row?.is_finished ? "Yes" : "No"
    },
    {
      key: "can_join", header: "Can join", flex: 1, renderCell: (row) => row?.row?.can_join ? "Yes" : "No"
    },
    {
      key: "date_end", header: "Date end", flex: 1,
    },
  ];
};