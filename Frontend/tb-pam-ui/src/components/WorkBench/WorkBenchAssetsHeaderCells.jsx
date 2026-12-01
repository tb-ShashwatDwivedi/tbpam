import { ArrowUpRight } from "lucide-react";
import { resolveCoreUrl } from "../../utils/resolveCoreUrl";
import { getApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import toast from "react-hot-toast";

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

export const WorkBenchAssetsHeaderCells = (authToken) => {
  const handleRedirect = async (row) => {
    const toastId = toast.loading("Preparing secure connection...", { id: "workbench-connect" });

    try {
      if (!authToken) {
        toast.dismiss(toastId);
        toast.error("Authentication token not available. Sign in again.", {
          id: "workbench-connect",
        });
        return;
      }

      const accessRes = await getApiData(
        PAM_BACKEND_API.ASSET_REQUEST_ACCESS_CHECK(row.identifier)
      );

      if (!accessRes?.data?.allowed) {
        toast.dismiss(toastId);
        toast.error(
          accessRes?.message ||
            "You are not allowed to use this asset. Please request access first.",
          { id: "workbench-connect" }
        );
        return;
      }

      const res = await getApiData(
        PAM_BACKEND_API.CONNECTION_VAULT(row.identifier, row.protocol)
      );

      if (res?.success === true) {
        const encodedId = encodeGuacamoleIdentifierCompatible(
          row.identifier,
          "c",
          "postgresql"
        );

        const { coreUrl } = await resolveCoreUrl();
        const redirectUrl = `${coreUrl}${encodedId}?token=${authToken}`;
        toast.dismiss(toastId);
        toast.success("Redirecting…");
        window.open(redirectUrl, "_blank");
      } else {
        toast.dismiss(toastId);
        toast.error(res?.message || "Unable to establish connection", {
          id: "workbench-connect",
        });
      }
    } catch (error) {
      console.error("Error generating redirect URL:", error);
      toast.dismiss(toastId);
      const apiMsg =
        error?.response?.data?.message ||
        error?.response?.data?.detail ||
        error?.message;
      toast.error(
        apiMsg ||
          "Could not open this asset. Check Vault/HSM status or request access, then refresh.",
        { id: "workbench-connect" }
      );
    }
  };

  return [
    {
      key: "name",
      header: "Name",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.name}</span>,
    },
    {
      key: "identifier",
      header: "Identifier",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.identifier}</span>,
    },
    {
      key: "parentIdentifier",
      header: "Parent",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.parentIdentifier}</span>,
    },
    {
      key: "protocol",
      header: "Protocol",
      flex: 1,
      renderCell: (row) => (
        <span className="uppercase">{row?.row?.protocol || "-"}</span>
      ),
    },
    {
      key: "action",
      header: "Action",
      flex: 1,
      renderCell: (row) => (
        <button
          type="button"
          onClick={() => handleRedirect(row?.row)}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
        >
          <ArrowUpRight className="w-5 h-5 text-blue-500 hover:text-blue-700" />
        </button>
      ),
    },
  ];
};
