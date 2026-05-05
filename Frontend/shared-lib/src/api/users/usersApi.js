//home Page APIs
import axios from "axios";
import { TBXMS_BACKEND_IP } from "../../config/Config";
import { fetchConfig } from '../../config';

const fetchConfiguration = async () => {
  try {
    const configData = await fetchConfig();
    return configData;
  } catch (error) {
    console.error("Failed to load config", error);
    return {}; // Return an empty object if configuration fails
  }
};
// const URL = `${process.env.REACT_APP_XMSV2_API}`; 
const URL = TBXMS_BACKEND_IP

const pamUserLogin = async (user_data, localIP) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  if (user_data?.totpCode) {
    return axios.get(`${configuration?.BACKEND_URL}/v1/tbpam/getAuthToken?username=${user_data.username}&password=${user_data.password}&guac-totp=${user_data.totpCode}`, {
      headers: {
        "X-Forwarded-For": localIP
      },
    });
  }
  else { 
    return axios.get(`${configuration?.BACKEND_URL}/v1/tbpam/getAuthToken?username=${user_data.username}&password=${user_data.password}`, {
      headers: {
        "X-Forwarded-For": localIP
      },
    });

  }
};

const userLogin = async (user_data) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  return axios.post(`${configuration?.BACKEND_URL}/api/auth/login`, user_data);
  // return axios.post(`http://192.168.0.84:5000/api/auth/login`, user_data);
};
const userSignup = async (user_data) => {
  return axios.post(`${URL}/v2/users/register/`, user_data);
  // return axios.post(`http://192.168.0.84:5000/api/auth/register`, user_data);
};

const userROPC = async (user_data) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  return axios.post(`${configuration?.BACKEND_URL}/api/auth/sso/tbiam/ropc`, user_data);
};

// SSO logout using Keycloak refresh token
const ssoLogout = async (refreshToken) => {
  const configuration = await fetchConfiguration();
  return axios.post(
    `${configuration?.BACKEND_URL}/api/auth/sso/tbiam/logout`,
    { refreshToken },
    { headers: { 'Content-Type': 'application/json' } }
  );
};


export {
  pamUserLogin,
  userLogin,
  userSignup,
  userROPC,
  ssoLogout
};
