import { ArrowUpRight } from "lucide-react";
import { resolveCoreUrl } from "../../../utils/resolveCoreUrl";
import { object } from "yup";
// Function to encode Guacamole identifier
const encodeGuacamoleIdentifierCompatible = (connectionId, type, authProvider) => {
  // Build identifier with null bytes
  const parts = [connectionId, type, authProvider];
  const identifier = parts.join('\0');


  // Convert to bytes
  const bytes = [];
  for (let i = 0; i < identifier.length; i++) {
    bytes.push(identifier.charCodeAt(i));
  }

  // Convert byte array to binary string
  const binaryString = String.fromCharCode.apply(null, bytes);

  // Encode to base64 and remove padding
  return btoa(binaryString).replace(/=/g, '');
};

export const HistoryConnectionHeaderCells = (authToken) => {
  const formatDateTime = (ms) => {
    if (!ms) return "N/A";
    const d = new Date(ms);
    return d.toLocaleString(); // local timezone readable
  };

  const formatDuration = (start, end) => {
    if (!start || !end) return "N/A";

    const diff = end - start;
    if (diff <= 0) return "N/A";

    const totalSeconds = Math.floor(diff / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${hours}h ${minutes}m ${seconds}s`;
  };

  const handleRedirect = async (row) => {
    try {
      if (!authToken) {
        console.error("Auth token not available");
        return;
      }
      if (!row?.logs || Object.keys(row.logs).length === 0) return null;

      const logId = Object.keys(row.logs)[0]; // take first log id
      const connectionId = row?.identifier || row?.connectionIdentifier;

      if (!connectionId || !logId) return null;

      // Build the redirect URL with entire authToken object as JSON

      const { recordingUrl } = await resolveCoreUrl();
      console.log(recordingUrl)
      const redirectUrl = `${recordingUrl}/${connectionId}/${logId}?token=${authToken}`;
      window.open(redirectUrl, "_blank");
    } catch (error) {
      console.error("Error generating redirect URL:", error);
    }
  };

  return [

    //   {
    // https://192.168.0.183:8443/tbPAM/#/client/key: "identifier",
    // header: "Identifier",
    //       flex: 1,
    // renderCell: (row) => <span>{row?.row?.identifier}</span>
    //   },
    {
      key: "username",
      header: "Username",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.username}</span>
    },
    {
      key: "connectionName",
      header: "Connection Name",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.connectionName}</span>
    },
    {
      key: "remoteHost",
      header: "Remote Host",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.remoteHost}</span>
    },
    {
      key: "startDate",
      header: "Start Time",
      flex: 1,
      renderCell: ({ row }) => (
        <span>{formatDateTime(row?.startDate)}</span>
      )
    },
    {
      key: "duration",
      header: "Duration",
      flex: 1,
      renderCell: ({ row }) => (
        <span>
          {formatDuration(row?.startDate, row?.endDate)}
        </span>
      )
    },

    {
      key: "action",
      header: "Recording",
      flex: 0.5,
      renderCell: ({ row }) => {
        const hasLogs =
          row?.logs && Object.keys(row.logs).length > 0;

        if (!hasLogs) {
          return <span className="text-gray-400">N/A</span>;
        }

        return (
          <button
            onClick={() => handleRedirect(row)}
            className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
            title="Open Recording"
          >
            <ArrowUpRight className="w-5 h-5 text-blue-600" />
          </button>
        );
      },
    }

  ];
};