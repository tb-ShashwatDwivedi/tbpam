import axios from "axios";
import { getBackendAPI } from "../config/getBackendAPI";

export const fetchUserRoles = async () => {
  try {

    let roles = JSON.parse(localStorage.getItem("user_info"));
    
    roles = roles?.user_details?.user_role;

    let api = await getBackendAPI();
    if(api)api += `/v1/role/get?role_id=${roles}`;

    const resp = await axios.get(api);

    console.log('resp: ', resp)

    return resp?.data?.role_details[0]?.role_privilege || [];

  } catch (error) {
    console.error('Failed to fetch user roles:', error);
    return [];
  }
}