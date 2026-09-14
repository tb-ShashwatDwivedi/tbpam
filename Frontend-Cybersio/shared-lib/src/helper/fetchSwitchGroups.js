// import Axios from 'axios';
import axios from 'axios';
import { NAC_API } from '../pages/NAC/common/api';
import { getBackendAPI } from '../config/getBackendAPI';

const fetchSwitchGroups = async (forced_fetch=false)=> {
  try {
        const switchGroups = localStorage.getItem('switch_groups');
        if (switchGroups && !forced_fetch) {
            const parsed = JSON.parse(switchGroups);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed;
            }
        }
        
        let api = await getBackendAPI();
        if(api)api+=NAC_API.SWITCH_GROUPS;
        const response = await axios.get(api);
        if (response.status !== 200) {
            throw new Error('Network response was not ok');
        }
        const groupIds = response?.data?.count_details?.map(item => item.id) || [];

        localStorage.setItem('switch_groups', JSON.stringify(groupIds));
        return groupIds;
  } catch (error) {
        console.error('Error fetching switch groups:', error);
        return [];
  }
};

export default fetchSwitchGroups;