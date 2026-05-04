import React, { useEffect, useState } from "react";
import CreateUser from "./CreateUser";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { getApiData } from "../../utils/api_new";

    const EditUser = ({isOpen, isEditMode, user_id, closeModal, setReload, reload}) => {
    const [userDetails, setUserDetails] = useState(null)
    const [isLoading, setIsLoading] = useState(false)

    useEffect(() => {
        if (!isEditMode) return;
    
        const getUserDetails = async () => {
          try {
            setIsLoading(true);
            const response = await getApiData(PAM_BACKEND_API.EDIT_USER(user_id));
            setUserDetails(response?.data);
          } finally {
            setIsLoading(false);
          }
        };
    
        getUserDetails();
      }, [user_id, isEditMode]);

    return (
        <CreateUser  isOpen={isOpen}
        editUser={isEditMode}  userDetails={userDetails}  closeModal={closeModal}  setReload={setReload} reload={reload} isLoading={isLoading}/>
    )
}

export default EditUser