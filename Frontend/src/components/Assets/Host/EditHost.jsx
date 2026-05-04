import React, { useContext, useEffect, useState } from "react";
import { getApiData } from "../../../utils/api_new";
import AssetsForm from "../AssetsForm";
import { HostPlatformsContext } from "../Assets";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";

const EditHost = ({
  isOpen,
  setIsOpen,
  hostId,
  setIsEdit,
  setReload,
}) => {
  const [hostDetails, setHostDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const { hostPlatforms, nodes } = useContext(HostPlatformsContext);

  const getHostDetails = async () => {
    try {
      setIsLoading(true);
      const response = await getApiData(
        PAM_BACKEND_API.EDIT_HOST(hostId)
      );
      setHostDetails(response?.data);
    } catch (error) {
      console.error("ERROR FETCHING HOST DETAILS", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && hostId) {
      getHostDetails();
    }
  }, [hostId, isOpen]);

  return (
    <AssetsForm
      isEdit={true}
      isOpen={isOpen}
      setIsOpen={(val) => {
        setIsOpen(val);
        if (!val) setIsEdit(false);
      }}
      hostDetails={hostDetails}
      setReload={setReload}
      platforms={hostPlatforms}
      nodes={nodes}
      isLoading={isLoading}
    />
  );
};

export default EditHost;
