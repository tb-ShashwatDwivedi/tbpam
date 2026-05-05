import React, { useEffect, useState } from 'react'
import { getApiData } from '../../utils/api_new'
import CreateAccount from './CreateAccount'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'

const EditAccount = ({ editAccount, isOpen, setIsOpen, account_id, setEditAccount, setReload, reload}) => {
    const [isLoading, setIsLoading] = useState(false)
    const [accountDetails, setAccountDetails] = useState(null)

    const getAccountDetails = async () => {
        try {
            setIsLoading(true)
            const response = await getApiData(PAM_BACKEND_API.EDIT_ACCOUNT(account_id))
            setAccountDetails(response?.data)
        } catch (error) {
            console.log("---------------ERROR WHILE GETTING ACCOUNT DETAILS----IN---------", error)
        }
        finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        getAccountDetails()
    }, [account_id])

  return (
    <>
      <CreateAccount
        editAccount={editAccount}
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        onSuccess={() => {
          setReload(!reload);
        }}
        setEditAccount={setEditAccount}
        accountDetails={accountDetails}
        isLoading={isLoading}
        setReload={setReload}
      />
    </>
  );
}

export default EditAccount