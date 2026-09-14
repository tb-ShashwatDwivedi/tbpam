const { query } = require('../database/db');
const { buildSummary } = require('../services/auditlogs');
const jwt = require('jsonwebtoken');

const getTokenUsername = (req) => {
    try {
        const authHeader = req.headers?.authorization || '';
        if (!authHeader.startsWith('Bearer ')) return null;
        const token = authHeader.slice(7).trim();
        if (!token) return null;

        const decoded = jwt.decode(token) || {};
        return (
            decoded.username ||
            decoded.preferred_username ||
            decoded.email ||
            null
        );
    } catch (error) {
        return null;
    }
};

const auditMiddleware = ({
    productId = null,
    serviceName = null,
} = {}) => {
    console.log("auditMiddleware:::::::tt",productId, serviceName);
    return (req, res, next) => {
       

        const start = Date.now();

        res.on("finish", async () => {
            try {
                // if (req.method === "GET" || req.originalUrl === 'api/auth/refresh-token') return;

                // Skip refresh-token endpoint from audit logs

                // console.log("req.path:::::::",req.path);
                // fix this soon  this if-else block is not good
                if (req.path === "/api/auth/refresh-token") {
                    return;
                }
                if (req.path === "/tbsiem/download/csv/history") {
                  
                    return;
                }
                if (req.path === "/api/v1/rbac/catalog/external-user-role-mappings") {
                  
                    return;
                }
                const requestPath = (req.originalUrl || req.path || "").split("?")[0];
                if (/^\/api\/v1\/rbac\/catalog\/external-user-role-mappings\/role\/[^/]+$/.test(requestPath)) {
                    return;
                }

                const isGet = req.method === "GET";
                const pathStr = (req.originalUrl || req.path || "").toLowerCase();
                const isDownloadGet = isGet && (pathStr.includes("download") || pathStr.includes("export"));

                // For GET, only log download-style endpoints
                if (isGet && !isDownloadGet) {
                    return;
                }

                const responseTime = Date.now() - start;
                const tokenUsername = getTokenUsername(req);
                const isDeleteUserApi = req.method === 'DELETE' && requestPath.startsWith('/api/auth/');
                const isCreateUserApi =
                    req.method === 'POST' &&
                    (requestPath === '/api/auth/register' || requestPath === '/api/auth/signup');
                const isUpdateUserByUsernameApi =
                    req.method === 'PUT' &&
                    /^\/api\/auth\/users\/by-username\/[^/?#]+$/.test(requestPath);
                const isUpdateUserApi =
                    req.method === 'PUT' &&
                    /^\/api\/auth\/[^/?#]+$/.test(requestPath) &&
                    !isUpdateUserByUsernameApi;
                const isUpdateUserStatusApi =
                    req.method === 'PATCH' && /^\/api\/auth\/[^/?#]+\/status$/.test(requestPath);
                const isDeactivateRoleApi =
                    req.method === 'PATCH' &&
                    /^\/api\/v1\/rbac\/roles\/[^/?#]+\/deactivate$/.test(requestPath);
                const isLicenseMutatingApi =
                    /^\/api\/v1\/license/.test(requestPath) &&
                    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method);
                const licenseActionMatch = requestPath.match(
                    /^\/api\/v1\/license\/(?:product-licenses|platform-license|(\d+)\/(activate|deactivate|renew|revoke|expire))$/
                );
                const deletedUserFromPath = isDeleteUserApi
                    ? (requestPath.match(/^\/api\/auth\/([^/?#]+)$/)?.[1] || null)
                    : null;
                const deletedUserIdentifier = isDeleteUserApi
                    ? (
                        req.body?.deletedUsername ||
                        req.body?.username ||
                        req.body?.email ||
                        req.query?.username ||
                        req.query?.email ||
                        req.params?.username ||
                        req.params?.userId ||
                        deletedUserFromPath ||
                        null
                    )
                    : null;

                const actorUsername =
                    req.user?.username ||
                    tokenUsername ||
                    req.body?.currentUsername ||
                    req.body?.currentUserName ||
                    req.body?.requestedBy ||
                    req.body?.updatedBy ||
                    req.body?.username ||
                    req.body?.email ||
                   
                    null;

                let deletedUsername = null;
                let targetUserId = null;
                if (isDeleteUserApi || isUpdateUserApi || isUpdateUserStatusApi || isUpdateUserByUsernameApi) {
                    targetUserId =
                        req.params?.userId ||
                        requestPath.match(/^\/api\/auth\/([^/?#]+)(?:\/status)?$/)?.[1] ||
                        null;
                }
                if (isUpdateUserByUsernameApi) {
                    deletedUsername =
                        req.params?.username ||
                        requestPath.match(/^\/api\/auth\/users\/by-username\/([^/?#]+)$/)?.[1] ||
                        null;
                }
                if (targetUserId) {
                    const targetUserResult = await query(
                        `SELECT user_name FROM users WHERE user_id = $1 LIMIT 1`,
                        [targetUserId]
                    );
                    deletedUsername = targetUserResult.rows?.[0]?.user_name || null;
                }

                const username = actorUsername;

                const userId =
                    req.user?.userId || null;

                let summary = buildSummary(req.method, req.originalUrl, res.statusCode);
                const outcome = res.statusCode >= 200 && res.statusCode < 300 ? 'Success' : 'Failed';
                if (isDeleteUserApi) {
                    const deletedUserSummaryName = deletedUsername || deletedUserIdentifier;
                    summary = deletedUserSummaryName
                        ? `Delete User (${deletedUserSummaryName}) - ${outcome}`
                        : `Delete User - ${outcome}`;
                }
                if (isCreateUserApi) {
                    const createdUsername =
                        req.body?.username ||
                        req.body?.email ||
                        null;
                    summary = createdUsername
                        ? `User Create (${createdUsername}) - ${outcome}`
                        : `User Create - ${outcome}`;
                }
                if (isUpdateUserApi || isUpdateUserByUsernameApi) {
                    const updatedUsername =
                        req.params?.username ||
                        req.body?.username ||
                        deletedUsername ||
                        targetUserId ||
                        null;
                    summary = updatedUsername
                        ? `Update User (${updatedUsername}) - ${outcome}`
                        : `Update User - ${outcome}`;
                }
                if (isUpdateUserStatusApi) {
                    const statusUsername = deletedUsername || targetUserId || null;
                    summary = statusUsername
                        ? `Update User Status (${statusUsername}) - ${outcome}`
                        : `Update User Status - ${outcome}`;
                }
                if (isDeactivateRoleApi) {
                    const roleName =
                        req.params?.role ||
                        requestPath.match(/^\/api\/v1\/rbac\/roles\/([^/?#]+)\/deactivate$/)?.[1] ||
                        null;
                    summary = roleName
                        ? `Deactivate Role (${roleName}) - ${outcome}`
                        : `Deactivate Role - ${outcome}`;
                }
                if (isLicenseMutatingApi) {
                    let licenseProductName = null;
                    if (licenseActionMatch) {
                        const [, licenseId] = licenseActionMatch;
                        if (licenseId) {
                            const licenseResult = await query(
                                `SELECT p.name AS product_name
                                 FROM product_licenses l
                                 LEFT JOIN products p ON p.product_id = l.product_id
                                 WHERE l.license_id = $1
                                 LIMIT 1`,
                                [licenseId]
                            );
                            licenseProductName = licenseResult.rows?.[0]?.product_name || null;
                        }
                    }

                    if (requestPath.endsWith('/product-licenses')) {
                        summary = `Product License Create - ${outcome}`;
                    } else if (requestPath.endsWith('/platform-license')) {
                        summary = `Platform License Save - ${outcome}`;
                    } else if (licenseActionMatch) {
                        const [, licenseId, action] = licenseActionMatch;
                        const label = action
                            ? action.charAt(0).toUpperCase() + action.slice(1)
                            : 'Update';
                        const licenseIdentifier = licenseProductName || licenseId;
                        summary = licenseIdentifier
                            ? `Product License ${label} (${licenseIdentifier}) - ${outcome}`
                            : `Product License ${label} - ${outcome}`;
                    } else {
                        summary = `License Configuration - ${outcome}`;
                    }
                }
                await query(
                    `
                    INSERT INTO cybersio_audit_logs
                    (user_id, username, product_id, service_name,
                     method, endpoint, status_code,
                     ip_address, user_agent, response_time_ms, metadata, summary)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                    `,
                    [
                        userId,
                        username,
                        productId,
                        serviceName,
                        req.method,
                        req.originalUrl,
                        res.statusCode,
                        req.ip,
                        req.headers["user-agent"],
                        responseTime,
                        {
                            query: req.query,
                            params: req.params,
                            deletedUser: deletedUsername || deletedUserIdentifier,
                            targetUserId
                        },
                        summary
                    ],
                    { isWrite: true }
                );

            } catch (err) {
                console.error("Audit log error:", err);
            }
        });

        next();
    };
};

module.exports = { auditMiddleware };