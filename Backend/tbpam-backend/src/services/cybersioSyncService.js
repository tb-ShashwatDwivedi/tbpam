import axios from 'axios';
import https from 'https';
import { query } from '../config/db.js';

const CYBERSIO_BASE_URL =
    process.env.CYBERSIO_API_URL || 'https://localhost:5002';

const cybersioClient = axios.create({
    httpsAgent: new https.Agent({
        rejectUnauthorized: false,
        requestCert: false
    }),
    headers: {
        'Content-Type': 'application/json'
    }
});

const buildFallbackEmail = (username) =>
    `${username}@tbpam.local`;

const extractErrorMessage = (error) =>
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.message ||
    'Unknown error';

/* -------------------------------------------------------------------------- */
/*                              AUTH API HELPERS                              */
/* -------------------------------------------------------------------------- */

const cybersioLoginApi = async (username, password) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/login`;

    const response = await cybersioClient.post(
        url,
        {
            username,
            password
        },
        {
            timeout: 15000
        }
    );

    return response.data;
};

const cybersioGetUserByUsername = async (username) => {
    const url =
        `${CYBERSIO_BASE_URL}/api/auth/users/by-username/` +
        encodeURIComponent(username);

    const response = await cybersioClient.get(url, {
        timeout: 15000
    });

    return response.data;
};

const cybersioRegisterApi = async (
    username,
    password,
    tenantHint
) => {
    const url = `${CYBERSIO_BASE_URL}/api/auth/register`;

    const payload = {
        username,
        email: buildFallbackEmail(username),
        password,
        first_name: username,
        last_name: '',
        user_active_status: true,
        roles: ['cyb.user'],
        groups: [],
        tenant_hint: tenantHint || 'default'
    };

    const response = await cybersioClient.post(url, payload, {
        timeout: 30000
    });

    return response.data;
};

/* -------------------------------------------------------------------------- */
/*                            TENANT RESOLUTION                               */
/* -------------------------------------------------------------------------- */

export const deriveTenantHint = async (username) => {
    if (!username) {
        return 'default';
    }

    try {
        const result = await query(
            `
            SELECT ttum.tenant_id
            FROM tbpam_tenant_user_map ttum
            JOIN guacamole_entity ge
                ON ge.entity_id = ttum.entity_id
            WHERE ge.name = $1
              AND ge.type = 'USER'
            LIMIT 1
            `,
            [username]
        );

        if (
            result.rowCount > 0 &&
            result.rows[0].tenant_id
        ) {
            return result.rows[0].tenant_id;
        }
    } catch (error) {
        console.warn(
            `[CybersioSync] tenant lookup failed for "${username}": ${error.message}`
        );
    }

    return 'default';
};

/* -------------------------------------------------------------------------- */
/*                              RBAC HELPERS                                  */
/* -------------------------------------------------------------------------- */

const cybersioGetDefaultRoleId = async () => {
    const url =
        `${CYBERSIO_BASE_URL}/api/v1/rbac/roles/tbpam-default`;

    const response = await cybersioClient.get(url, {
        timeout: 15000
    });

    const roleId =
        response.data?.data?.role?.id;

    if (!roleId) {
        throw new Error(
            'Default role id missing from response'
        );
    }

    return roleId;
};

const cybersioMapExternalUserRole = async (
    username,
    roleId
) => {
    const url =
        `${CYBERSIO_BASE_URL}/api/v1/rbac/catalog/external-user-role-mappings`;

    const response = await cybersioClient.post(
        url,
        {
            user_id: username,
            role_id: roleId
        },
        {
            timeout: 15000
        }
    );

    return response.data;
};

const assignDefaultRoleToUser = async (username) => {
    try {
        const roleId =
            await cybersioGetDefaultRoleId();

        await cybersioMapExternalUserRole(
            username,
            roleId
        );

        console.log(
            `[CybersioSync] Assigned default role (${roleId}) to "${username}"`
        );
    } catch (error) {
        console.warn(
            `[CybersioSync] Failed to assign default role to "${username}": ${extractErrorMessage(
                error
            )}`
        );
    }
};

/* -------------------------------------------------------------------------- */
/*                              UTILITY METHODS                               */
/* -------------------------------------------------------------------------- */

const isUserNotFoundError = (error) => {
    const message =
        extractErrorMessage(error).toLowerCase();

    return (
        error?.response?.status === 404 ||
        message.includes('not found')
    );
};

/* -------------------------------------------------------------------------- */
/*                          MAIN SYNC ENTRYPOINT                              */
/* -------------------------------------------------------------------------- */

export const syncUserWithCybersio = async (
    username,
    password
) => {
    console.log("-------------username-------", username);
    console.log("-------------password-------", password);
    if (!username || !password) {
        return {
            cybersioToken: null,
            cybersioUser: null,
            synced: false
        };
    }

    try {
        /* ------------------------------------------------------------------ */
        /* STEP 1 - FIND USER                                                 */
        /* ------------------------------------------------------------------ */

        const lookupResult =
            await cybersioGetUserByUsername(
                username
            );
        console.log("-------------lookupResult-------", lookupResult);

        console.log(
            `[CybersioSync] User "${username}" found in Cybersio`
        );

        /* ------------------------------------------------------------------ */
        /* STEP 2 - LOGIN TO GET TOKEN                                        */
        /* ------------------------------------------------------------------ */

        try {
            const loginResult =
                await cybersioLoginApi(
                    username,
                    password
                );

            console.log(
                `[CybersioSync] User "${username}" authenticated`
            );

            return {
                cybersioToken:
                    loginResult?.token || null,
                cybersioUser:
                    loginResult?.user ||
                    lookupResult?.user ||
                    null,
                synced: true
            };
        } catch (loginError) {
            console.warn(
                `[CybersioSync] Login failed for "${username}": ${extractErrorMessage(
                    loginError
                )}`
            );

            return {
                cybersioToken: null,
                cybersioUser:
                    lookupResult?.user || null,
                synced: true
            };
        }
    } catch (lookupError) {
        if (!isUserNotFoundError(lookupError)) {
            console.warn(
                `[CybersioSync] Lookup failed for "${username}": ${extractErrorMessage(
                    lookupError
                )}`
            );

            return {
                cybersioToken: null,
                cybersioUser: null,
                synced: false
            };
        }

        console.log(
            `[CybersioSync] User "${username}" not found. Creating user...`
        );
    }

    /* ---------------------------------------------------------------------- */
    /* STEP 3 - REGISTER USER                                                 */
    /* ---------------------------------------------------------------------- */

    try {
        const tenantHint =
            await deriveTenantHint(username);

        const registerResult =
            await cybersioRegisterApi(
                username,
                password,
                tenantHint
            );

        console.log(
            `[CybersioSync] User "${username}" created (tenant=${tenantHint})`
        );

        await assignDefaultRoleToUser(
            username
        );

        return {
            cybersioToken:
                registerResult?.token || null,
            cybersioUser:
                registerResult?.user || null,
            synced: true
        };
    } catch (registerError) {
        const errorMessage =
            extractErrorMessage(registerError);

        const isAlreadyExists =
            errorMessage
                .toLowerCase()
                .includes('already exists') ||
            errorMessage
                .toLowerCase()
                .includes('duplicate');

        if (isAlreadyExists) {
            try {
                const lookupResult =
                    await cybersioGetUserByUsername(
                        username
                    );

                console.log(
                    `[CybersioSync] User "${username}" already exists`
                );

                return {
                    cybersioToken: null,
                    cybersioUser:
                        lookupResult?.user ||
                        null,
                    synced: true
                };
            } catch (lookupError) {
                console.warn(
                    `[CybersioSync] Existing user lookup failed: ${extractErrorMessage(
                        lookupError
                    )}`
                );
            }
        }

        console.error(
            `[CybersioSync] Registration failed for "${username}": ${errorMessage}`
        );

        return {
            cybersioToken: null,
            cybersioUser: null,
            synced: false
        };
    }
};