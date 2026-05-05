import { handler } from "../errorHandler/handler";
import { SUCCESS_TYPES } from "../errorHandler/types/successTypes";
import { WARNING_TYPES } from "../errorHandler/types/warningTypes";

export const getCombinedResult = (results, heading) => {
    const resultCodes = new Set(results.map(rs => rs.code));
    
    let result_code = '';

    if (resultCodes.size === 1 && resultCodes.has(200)) {
        result_code = "success"; // All codes are 200
    } else if (resultCodes.has(200)) {
        result_code = "warning"; // At least one 200, but not all
    } else {
        result_code = "failed"; // No 200, all failed
    }


    if(result_code === 'success'){
        handler(SUCCESS_TYPES.UPDATE_SUCCESS, heading);
    }

    if (result_code === 'failed') {
        throw new Error("Processing failed: No success codes (200) found.");
    }
    
    if(result_code === 'warning'){
        handler(WARNING_TYPES.UPDATE_WARNING, result_code.map((res)=>{
            if(res.code === 200){
                return `SUCCESS: ${res.username} - ${res.userId}`;
            }
            return `ERROR: ${res.username} - ${res.userId}`;
        }))
    } 

    return;
};