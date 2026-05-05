import { ArrowUpRight } from "lucide-react";
import { fetchConfig } from "../../../../shared-lib/src/config";
import { getApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import toast from "react-hot-toast";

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

export const WorkBenchAssetsHeaderCells = (authToken) => {

const handleRedirect = async (row) => {
 const toastId = toast.loading("Preparing secure connection...");

  const user = JSON.parse(localStorage.getItem("user_info"))
  if(!user){
    toast.error("User not found")
    return
  }
  try {
    if (!authToken) {
      toast.dismiss(toastId);
      toast.error("Authentication token not available");
      return;
    }
 
   // 1. Get live monitoring key first (required for redirect URL)
 
    const res = await getApiData(
      PAM_BACKEND_API.CONNECTION_VAULT(row.identifier,row.protocol)
    );

    if (res?.success === true) {
      // Encode the connection identifier
      const encodedId = encodeGuacamoleIdentifierCompatible(
        row.identifier,
        "c",
        "postgresql"
      );

      const config = await fetchConfig();
      console.log(config.BASE_URL)
      const redirectUrl = `${config.BASE_URL}${encodedId}?token=${authToken}`;

      // Simple debug timestamp (avoid CORS fetch to this URL)
      const start = Date.now();
      console.log("Workbench redirect URL debug:", {
        timestamp: start,
        iso: new Date(start).toISOString(),
        url: redirectUrl,
      });

      toast.dismiss(toastId);
      toast.success("Redirecting…");
      window.open(redirectUrl, "_blank");
      // setTimeout(async () => {
      //   const maxAttempts = 4; // 1 initial + 3 retries
      //   for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      //     try {
      //       await getApiData( 
      //         PAM_BACKEND_API.GET_CONNECTION(user?.username, row.identifier)
      //       );
      //       break;
      //     } catch {
      //       if (attempt === maxAttempts) {
      //         break;
      //       }
      //     }
      //   }
      // }, 7000);
    } else {
      toast.dismiss(toastId);
      toast.error("Unable to establish connection");
    }
  } catch (error) {
    console.error("Error generating redirect URL:", error);
    toast.dismiss(toastId);
    toast.error("This session is not active anymore, Please refresh the table!");
  }
};

  return [
        {
            key: "name",
            header: "Name",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.name}</span>
        },
        {
      key: "identifier",
      header: "Identifier",
            flex: 1,
      renderCell: (row) => <span>{row?.row?.identifier}</span>
        },
        {
      key: "parentIdentifier",
      header: "Parent",
            flex: 1,
      renderCell: (row) => <span>{row?.row?.parentIdentifier}</span>
    },
    {
      key: "protocol",
      header: "Protocol",
      flex: 1,
      renderCell: (row) => <span className="uppercase">{row?.row?.protocol || "-"}</span>
        },
        {
            key: "action",
            header: "Action",
            flex: 1,
      renderCell: (row) => (
        <button
          onClick={() => handleRedirect(row?.row)}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
        >
          <ArrowUpRight className="w-5 h-5 text-blue-500 hover:text-blue-700" />
        </button>
            )
        },
  ];
};