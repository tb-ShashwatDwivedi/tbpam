// import { mapping } from "../testapi/mapping";

import { mapping } from "./mapping";

// Function to get field type from mapping
export const getFieldType = (fieldPath) => {
    const pathParts = fieldPath.split('.');
    let currentLevel = mapping[0].properties;

    for (let i = 0; i < pathParts.length; i++) {
        const part = pathParts[i];
        if (currentLevel[part] && currentLevel[part].properties) {
            currentLevel = currentLevel[part].properties;
        } else if (currentLevel[part]) {
            return currentLevel[part].type;
        } else {
            return 'keyword'; // default fallback
        }
    }
    return 'keyword'; // default fallback
};