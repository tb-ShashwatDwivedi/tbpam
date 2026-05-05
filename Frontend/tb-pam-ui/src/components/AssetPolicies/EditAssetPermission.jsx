import CreateAssetPermission from "./CreateAssetPermission";
import { getApiData } from "../../utils/api_new";
import { useEffect, useState } from "react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const EditAssetPermission = ({ asset_id, editAsset, setEditAsset, setReload, reload,  isOpen, setIsOpen}) => {
  const [assetDetails, setAssetDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const getAssetDetails = async () => {
    try {
      setIsLoading(true);
      const response = await getApiData(
        PAM_BACKEND_API.EDIT_ASSET_PERMISSION(asset_id)
      );
      setAssetDetails(response?.data);
    } catch (error) {
      console.log(
        "---------------ERROR WHILE GETTING ASSET DETAILS----IN---------",
        error
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    getAssetDetails()
    console.log(assetDetails)

  }, [asset_id]);
  console.log(assetDetails,setEditAsset,editAsset)
    
  return (
    <CreateAssetPermission
      assetDetails={assetDetails}
      editAsset={editAsset}
      setEditAsset={setEditAsset}
      setReload={setReload}
      reload={reload}
      isLoading={isLoading}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
    />
  );
};

export default EditAssetPermission;
