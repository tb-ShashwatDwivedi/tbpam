import { Trash2, ArrowUpRight } from "lucide-react";
import toast from "react-hot-toast";
import { getApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import { fetchConfig } from '@tb/cybersio-platform-shared';

const clearGuacAuthTokenFromStorage = (storage, contextLabel) => {
  if (!storage) return false;
  const before = storage.getItem("GUAC_AUTH_TOKEN");
  if (before) {
    storage.removeItem("GUAC_AUTH_TOKEN");
    const after = storage.getItem("GUAC_AUTH_TOKEN");
    const cleared = !after;
    console.info(
      `[ActiveConnection] ${contextLabel}: GUAC_AUTH_TOKEN ${cleared ? "cleared" : "not cleared"}`,
    );
    return cleared;
  }
  console.info(`[ActiveConnection] ${contextLabel}: GUAC_AUTH_TOKEN not present`);
  return true;
};

const tryClearGuacAuthToken = (popupWindow, iframeElement) => {
  // Always clear in popup context first.
  try {
    clearGuacAuthTokenFromStorage(popupWindow?.localStorage, "popup");
  } catch (error) {
    console.warn("[ActiveConnection] popup localStorage access blocked:", error);
  }

  // Try iframe storage too. This works only if iframe is same-origin.
  try {
    const iframeStorage = iframeElement?.contentWindow?.localStorage;
    clearGuacAuthTokenFromStorage(iframeStorage, "iframe");
  } catch (error) {
    console.warn(
      "[ActiveConnection] iframe localStorage not accessible (likely cross-origin):",
      error,
    );
  }
};

const encodeGuacamoleIdentifierCompatible = (connectionId, type, authProvider) => {
  const parts = [connectionId, type, authProvider];
  const identifier = parts.join("\0");
  const bytes = [];
  for (let i = 0; i < identifier.length; i++) {
    bytes.push(identifier.charCodeAt(i));
  }
  const binaryString = String.fromCharCode.apply(null, bytes);
  return btoa(binaryString).replace(/=/g, "");
};

export const ActiveConnectionHeaderCells = (onDeleteClick) => {

  const handleRedirect = async (row) => {
    try {
      // ✅ Middleware-style API check
      const response = await getApiData(
        `${PAM_BACKEND_API.USERS}?page=0&limit=1`
      );
  
      if (!response?.status === 200) {
        toast.error("Unable to establish connection");
        return;
      }
  
    } catch (error) {
      console.error("Error Connection:", error);
      toast.error("Unable to establish connection");
      return;
    }
  
    const toastId = toast.loading("Preparing secure connection...");

    // ✅ Open popup IMMEDIATELY before async to avoid popup blocker
    const width = 900;
    const height = 600;
    const left = window.screenX + (window.innerWidth - width) / 2;
    const top = window.screenY + (window.innerHeight - height) / 2;
    const popupName = `WorkbenchPopup_${Date.now()}_${Math.random()}`;

    const popup = window.open(
      "",
      popupName,
      `width=${width},height=${height},top=${top},left=${left},resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      toast.dismiss(toastId);
      toast.error("Popup blocked by browser");
      return;
    }

    // Show loading while APIs resolve
    popup.document.open();
    popup.document.write(`
      <html>
        <head>
          <title>Connecting...</title>
          <style>
            body {
              margin: 0;
              background: #0f172a;
              color: white;
              font-family: Arial, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              font-size: 18px;
            }
          </style>
        </head>
        <body>Connecting securely, please wait...</body>
      </html>
    `);
    popup.document.close();

    try {
      // 1. Get live monitoring key
      const liveRes = await getApiData(PAM_BACKEND_API.LIVE_MONITORING(row.identifier));
      const liveKey = liveRes?.data?.monitoring_key;

      if (!liveKey) {
        toast.dismiss(toastId);
        toast.error("Monitoring key not found");
        popup.close();
        return;
      }

      // 2. Validate connection
      const res = await getApiData(PAM_BACKEND_API.CONNECTION_VAULT(row.identifier, row.protocol));

      if (res?.success === true) {
        encodeGuacamoleIdentifierCompatible(row.identifier, "c", "postgresql");

        const config = await fetchConfig();
        const redirectUrl = `${config.BASE_URL}?key=${liveKey}`;
        console.log("redirecturl>>>>>",redirectUrl)

        toast.dismiss(toastId);
        toast.success("Opening connection...");

        // ✅ dangerouslySetInnerHTML equivalent — full page iframe
        // iframe forces Guacamole to load in its own browsing context
        // so the hash #/client/ is passed directly to Guacamole's router
        // inside the iframe and NOT intercepted by the popup window's context
        popup.document.open();
        popup.document.write(`<!DOCTYPE html>
<html>
  <head>
    <title>Secure Connection</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { background: #0f172a; overflow: hidden; }
      #loader {
        position: fixed;
        inset: 0;
        background: #0f172a;
        color: white;
        font-family: Arial, sans-serif;
        font-size: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10;
      }
      iframe {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        border: none;
      }
    </style>
  </head>
  <body>
    <div id="loader">Connecting securely...</div>
    <iframe
      id="guac-frame"
      src="${redirectUrl}"
      allowfullscreen
      onload="document.getElementById('loader').style.display='none'"
    ></iframe>
  </body>
</html>`);
        popup.document.close();
        const iframe = popup.document.getElementById("guac-frame");
        const handleIframeLoad = () => {
          tryClearGuacAuthToken(popup, iframe);
        };

        // Attempt once immediately for same-origin popups and once after iframe load.
        tryClearGuacAuthToken(popup, iframe);
        iframe?.addEventListener("load", handleIframeLoad);

      } else {
        toast.dismiss(toastId);
        toast.error("Unable to establish connection");
        popup.close();
      }

    } catch (error) {
      console.error("Error generating redirect URL:", error);
      toast.dismiss(toastId);
      toast.error("This Session is not active anymore, Please refresh the Table!");
      popup.close();
    }
  };

  return [
    {
      key: "username",
      header: "Username",
      flex: 1,
      renderCell: ({ row }) => <span>{row?.username || "-"}</span>,
    },
    {
      key: "connection_name",
      header: "Connection Name",
      flex: 1,
      renderCell: ({ row }) => <span>{row?.connection_name || "-"}</span>,
    },
    {
      key: "remoteHost",
      header: "Remote Host",
      flex: 1,
      renderCell: ({ row }) => <span>{row?.remoteHost || "-"}</span>,
    },
    {
      key: "startDate",
      header: "Start Date",
      flex: 1,
      renderCell: ({ row }) => {
        if (!row?.startDate) return "-";
        const date = new Date(row.startDate);
        return (
          <span>
            {date.toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            })}
          </span>
        );
      },
    },
    {
      key: "connectable",
      header: "Connectable",
      flex: 1,
      renderCell: ({ row }) => (
        <span className={`font-medium ${row?.connectable ? "text-green-600" : "text-red-600"}`}>
          {row?.connectable ? "Yes" : "No"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      flex: 1,
      renderCell: (row) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleRedirect(row?.row)}
            className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
          >
            <ArrowUpRight className="w-5 h-5 text-blue-500 hover:text-blue-700" />
          </button>
          <Trash2
            className="delete-table-icons"
            onClick={() => onDeleteClick(row?.row?.identifier, row?.row?.username)}
          />
        </div>
      ),
    },
  ];
};