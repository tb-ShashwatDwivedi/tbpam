import axios from "axios";
import { NET_BASE_URL } from "../constants/backend_api.js";

export const getNetDataHelperFunction = async (url, params={}, type = "user_detail", raw_response = false) => {
    try {

        // console.log(` net data api url >>>>> ${NET_BASE_URL}${url}`, params);
        const response = await axios.get(`${NET_BASE_URL}${url}`, {
            params: params,
            headers: {
                "Content-Type": "application/json",
            },
        });

        

        if (raw_response) {
            return response;
        }
        
        return {
            status: response?.status,
            message: response?.data?.message || "Fetched successfully",
            data: response?.data,
        }

    } catch (error) {
        console.log(`------------ERROR WHILE GETTING ${type}--------------------`, error);
        return {
            status: 500,
            message: "Internal server error",
        }
    }
}