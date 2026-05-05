const baseRoles = [
    { label: "Admin", value: "admin" },
    // { label: "NAC User", value: "nacUser" },
    // { label: "Nac Admin", value: "nacadmin" },
    // { label: "Syslog Admin", value: "syslogAdmin" },
    // { label: "Syslog User", value: "syslogUser" },
];

const parseData = (data) => {
    const result = {};

    // Iterate through each item in the array
    data.forEach(item => {
        console.log('item : ', item);
        
        // Check for truthy values (string "1", number 1, boolean true)
        if(item?.logs === "1" || item?.logs === 1 || item?.logs === true) {
            result.logs = true;
        }

        if(item?.nac === "1" || item?.nac === 1 || item?.nac === true) {
            result.nac = true;
        }
        
        if(item?.iam === "1" || item?.iam === 1 || item?.iam === true) {
            result.iam = true;
        }
        
        if(item?.tacacs === "1" || item?.tacacs === 1 || item?.tacacs === true) {
            result.tacacs = true;
        }
        
    });

    console.log('result : ', result);
    return result;
};

const checkRoleNotIncluded = (roles, str) => {
    return !roles.find((role) => role?.value.includes(str));
}

export function findOptionsToAssignRole(configuration) {
    console.log('configurations : ', configuration, typeof configuration);

    // Start with base roles
    const roles = [...baseRoles];

    // Handle case when no configuration is provided
    if (!configuration || !configuration.Configuration) {
        return roles;
    }

    try {
        const new_configuration = JSON.parse(configuration.Configuration);
        console.log('new: ', new_configuration, typeof new_configuration);
        const results = parseData(new_configuration);

        if(results.nac && checkRoleNotIncluded(roles, 'nac')) {
            roles.push({ label: "NAC User", value: "nacUser" });
            roles.push({ label: "NAC Admin", value: "nacadmin" });
        }
        // if(results.tacacs && checkRoleNotIncluded(roles, 'nacTACACS')){
        //     roles.push({ label: "NAC TACACS", value: "nacTACACS" });
        // }
        if(results.logs && checkRoleNotIncluded(roles, 'syslog')) {
            roles.push({ label: "Syslog Admin", value: "syslogAdmin" });
            roles.push({ label: "Syslog User", value: "syslogUser" });
        }
        if(results.iam && checkRoleNotIncluded(roles, 'iam')) {
            roles.push({ label: "IAM Admin", value: "iamAdmin" });
            roles.push({ label: "IAM User", value: "iamUser" });
        }
        return roles;
    } catch (error) {
        console.error('Error parsing configuration:', error);
        throw error;
    }
}