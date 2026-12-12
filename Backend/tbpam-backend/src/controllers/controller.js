import { getHelperFunction } from "../helpers/apiHelperFunction.js";
import { BACKEND_API } from "../constants/backend_api.js";
import { service } from "../services/service.js";
import { filterCoreSyncKeys, trustedEffectiveKeys, TBPAM_ADMINISTER_KEY } from "../helpers/guacamoleRbac.js";
import { fetchPamEffectiveKeys, hasPamPermission } from "../middlewares/pamPermission.js";
import { userBearerFromRequest } from "../services/cybersioInternalClient.js";
import { DASHBOARD_CHART_REFRESH_INTERVAL } from "../constants/constant.js";
import { response } from "express";
import { runDiscoverAccountPlaybookStreaming, runDiscoverAccountPlaybook } from "../helpers/helpers.js";
import { createPamLaunchSession } from "../services/pamSessionService.js";

const parseTimeParam = (val) => {
    if (val == null || val === '') return null;
    const str = String(val).trim();
    if (/^\d{10}$/.test(str)) return parseInt(str, 10) * 1000;
    if (/^\d{13,}$/.test(str)) return parseInt(str, 10);
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.getTime();
};

// controllers
export const
    controller = {}

controller.getAuthToken = async (req, res) => {
    try {
        // console.log("-------------request object of getAuthToken-------", req.headers['x-forwarded-for']);
        const username = req.query.username || '';
        const password = req.query.password || '';
        const guac_totp = req?.query?.['guac-totp'] || '';
        console.log("-------------get auth token request object-------", req?.query);
        let form_data = {};
        if (guac_totp !== undefined && guac_totp !== null && guac_totp !== '') {
            form_data = { username: username, password: password, 'guac-totp': guac_totp };
        } else {
            form_data = { username: username, password: password };
        }
        const response = await service.getAuthToken({ url: BACKEND_API.GET_TOKENS, form_data: form_data, source_ip: req.headers['x-forwarded-for'] });

        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.ssoSession = async (req, res) => {
    try {
        const response = await service.ssoSession({
            username: req.body?.username,
            source_ip: req.headers['x-forwarded-for'],
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.resolveCoreUrl = async (req, res) => {
    try {
        const token =
            req.query.token
            || req.headers['tbpam_token']
            || req.headers['pam_token']
            || req.headers['Guacamole-Token'];

        const response = await service.resolveCoreUrl(token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.listCores = async (req, res) => {
    try {
        const response = await service.listCores();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.createPamLaunchSession = async (req, res) => {
    try {
        const { connectionId, protocol } = req.body ?? {};
        const user = req.pam_current_user ?? {};
        const result = await createPamLaunchSession({
            connectionId,
            protocol,
            username: user.username,
            tenantId: user.tenantId ?? null,
            userId: user.userId ?? null,
            sourceIp: user.source_ip ?? 'unknown',
        });
        return res.status(result.status || (result.success ? 200 : 500)).json(result);
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error?.message || 'Failed to create PAM launch session',
        });
    }
};

controller.logout = async (req, res) => {
    try {
        const response = await service.logout(req.pam_auth_token);
        console.log("-------------logout response-------", response);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });

    }
}

controller.dashboardKpi = async (req, res) => {
    try {
        const response = await service.getDashboardKpi(req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}


controller.pamKpis = async (req, res) => {
    try {
        const response = await service.getPamKpis({
            thresholdDays: req.query.threshold_days,
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.pamKpiGraphs = async (req, res) => {
    try {
        const response = await service.getPamKpiGraphs();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.dashboardCards = async (req, res) => {
    try {
        const response = await service.getDashboardCards(req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}



controller.getLoginAttemptsWeekly = async (req, res) => {
    try {
        const response = await service.getLoginAttemptsWeekly();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getConnectionTrendsByProtocol = async (req, res) => {
    try {
        const response = await service.getConnectionTrendsByProtocol();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getLoginLogsDashboard = async (req, res) => {
    try {
        const response = await service.getLoginLogsDashboard(req.pam_auth_token);
        res.status(response.status || 200).json(response);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getChartData = async (req, res) => {
    try {

        const after = parseInt(req.query.after || '-50');
        const before = req.query.before || 0;
        const points = req.query.points || 300;

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.flushHeaders();

        const send_chart_data = async () => {
            try {
                const diskSpaceChartData = await service.getChartData('disk_space._boot', after, before, points);
                res.write(`event: disk_space\n`);
                res.write(`data: ${JSON.stringify(diskSpaceChartData)} \n\n`);

                const ramChartData = await service.getChartData('system.ram', after, before, points);
                res.write(`event: ram_usage\n`);
                res.write(`data: ${JSON.stringify(ramChartData)} \n\n`);

                const cpuChartData = await service.getChartData('system.cpu', after, before, points);
                res.write(`event: cpu_usage\n`);
                res.write(`data: ${JSON.stringify(cpuChartData)} \n\n`);

                const ioChartData = await service.getChartData('system.io', after, before, points);
                res.write(`event: system_io_usage\n`);
                res.write(`data: ${JSON.stringify(ioChartData)} \n\n`);

            } catch (error) {
                console.error("Error fetching chart data:", error);
                res.write(`data: ${JSON.stringify({ status: 500, error: 'Error fetching chart data' })}\n\n`);
            }
        }
        send_chart_data();
        const interval = setInterval(send_chart_data, DASHBOARD_CHART_REFRESH_INTERVAL);

        res.on('close', () => {
            clearInterval(interval);
            res.end();
        });
    } catch (error) {
        console.log("------------ERROR WHILE GETTING RAM CHART DATA--------------------", error?.data || error?.response?.data || error?.message);
        res.status(500).json({ message: "Internal server error" });
    }
}

controller.workbenchAssets = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 0;
        const limit = parseInt(req.query.limit, 10) || 10;
        const search = req.query.search || '';
        const protocol = req.query.protocol || '';
        const authMode = req.query.auth_mode || req.query.authMode || '';
        const eligibility = req.query.eligibility || '';
        const userScoped =
            req.query.user_scoped === 'true' || req.query.user_scoped === '1';
        const username = req.pam_current_user?.username || '';
        /* The tbpam.administer IAM role is the source of truth for "this user
           administers the product"; the Guacamole ADMINISTER permission is only
           its mirror and can lag behind a role change. A holder of the role
           must see every asset, not just the ones they were granted. */
        let adminByRole = false;
        try {
            /* Bounded: a slow identity service must not hold up the listing -
               the Guacamole permission stays the fallback. */
            const iamKeys = await fetchPamEffectiveKeys(username, req, { timeoutMs: 5000 });
            adminByRole = hasPamPermission(iamKeys, TBPAM_ADMINISTER_KEY);
        } catch {
            adminByRole = false; // IAM unreachable - fall back to the Guacamole permission
        }
        const response = await service.workbenchAssets({
            page,
            limit,
            search,
            protocol,
            authMode,
            eligibility,
            username,
            userScoped,
            adminByRole,
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

controller.tree = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 1000;
        const search = req.query.search || '';
        const response = await service.tree({ token: req.pam_auth_token, page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.activeConnections = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const response = await service.activeConnections({
            token: req.pam_auth_token,
            username: req.pam_current_user?.username,
            page,
            limit,
            search,
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.historyConnections = async (req, res) => {
    try {
        const search_query = req.query.search || '';
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const interval = req.query.interval || '100d';
        const startDate = parseTimeParam(req.query.startDate);
        const endDate = parseTimeParam(req.query.endDate);
        const response = await service.historyConnections({
            search_query,
            token: req.pam_auth_token,
            page,
            limit,
            search,
            interval,
            startDate,
            endDate
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.historyConnectionsExport = async (req, res) => {
    try {
        const interval = req.query.interval || '1d';
        const search = req.query.search || '';
        const search_query = req.query.search || '';
        const response = await service.historyConnectionsExport({
            token: req.pam_auth_token,
            search,
            search_query,
            interval
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.sftpExport = async (req, res) => {
    try {
        const interval = req.query.interval || '';
        const search = req.query.search || '';
        const status = req.query.status || ""
        const response = await service.sftpExportLogs({
            token: req.pam_auth_token,
            search,
            interval,
            status,
        })
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });

    }
}
controller.users = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 1000;
        const search = req.query.search || '';
        const response = await service.users({ token: req.pam_auth_token, page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.createUser = async (req, res) => {
    try {
        const response = await service.createUser(req.body, req.pam_auth_token, req.pam_current_user);
        if (response?.success === false && response?.status) {
            return res.status(response.status).json({ message: response.message });
        }
        if (response?.status === 400 || response?.status === 409) {
            return res.status(response.status).json({ message: response.message });
        }
       res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.syncCorePermissionsFromInternal = async (req, res) => {
    const username = String(req.body?.username || '').trim();
    if (!username) return res.status(400).json({ message: 'username is required' });
    const keys = trustedEffectiveKeys(req.headers['x-auth-v2-service-key'], req.body?.effectivePermissions);
    const result = await service.syncCorePermissions(username, keys);
    return res.status(200).json(result);
};

controller.syncIamUsersToCore = async (req, res) => {
    try {
        const usernames = Array.isArray(req.body?.usernames) ? req.body.usernames : [];
        const userIds = Array.isArray(req.body?.userIds) ? req.body.userIds : [];
        const keys = Array.isArray(req.body?.keys) ? req.body.keys.filter((key) => typeof key === 'string') : undefined;
        const roleId = req.body?.roleId;
        const mapFromRole = req.body?.mapFromRole === true;
        if (!usernames.length && !userIds.length && !roleId) {
            return res.status(400).json({ message: 'usernames, userIds, or roleId is required' });
        }
        const permissionIds = Array.isArray(req.body?.permissionIds)
            ? req.body.permissionIds.filter((id) => id != null && String(id).trim())
            : [];
        const result = await service.syncIamUsersToCore({
            usernames,
            userIds,
            roleId,
            permissionIds,
            keys,
            userBearer: userBearerFromRequest(req),
            mapFromRole: mapFromRole || (Boolean(roleId) && permissionIds.length > 0),
        });
        return res.status(200).json({ status: 200, ...result });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};

controller.upsertUserFromInternal = async (req, res) => {
    try {
        const currentUser = {
            username: process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin',
            source_ip: req.headers?.['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown',
        };
        const body = { ...req.body };
        if (req.params?.username && !body.username) {
            body.username = req.params.username;
        }
        const response = await service.updateCybersioUserByUsername(body, currentUser);
        if (response?.status === 400 || response?.success === 400) {
            return res.status(400).json({ message: response.message });
        }
        if (response?.status === 404) {
            return res.status(404).json({ message: response.message });
        }
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.createUserWithAdminToken = async (req, res) => {
    try {
        const currentUser = {
            username: process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin',
            source_ip: req.headers?.['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown',
        };
        const data = req?.body
        const normalized_payload = {
            username: data?.username || '',
            password: data?.password || '',
            attributes : {
                "guac-email-address" : data?.email || ''
            }
        }
        const response = await service.createUserWithAdminToken(normalized_payload, currentUser);
        console.log("-------------createUserWithAdminToken response-------", response);
        if (response?.status === 400 || response?.status === 409) {
            return res.status(response.status).json({ message: response.message });
        }
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getUser = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getUser(id, req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getUserPermissions = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getUserPermissions(id, req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.patchUserSystemPermissions = async (req, res) => {
    try {
        const keys = Array.isArray(req.body?.keys)
            ? filterCoreSyncKeys(req.body.keys)
            : null;
        if (!keys) return res.status(400).json({ message: 'keys is required' });
        const result = await service.syncCorePermissions(req.params.id, keys);
        const status = result?.ok || result?.skipped ? 200 : (result?.status ?? 400);
        return res.status(status).json({ status, ...result });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
}

controller.getUserEffectivePermissions = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getUserEffectivePermissions(id, req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.updateUser = async (req, res) => {
    try {
        const id = req.params.id;
        const data = req.body;
        const response = await service.updateUser(id, data, req.pam_auth_token, req.pam_current_user);
        if (response?.success === false && response?.status) {
            return res.status(response.status).json({ message: response.message });
        }
        if (response?.status === 400 || response?.status === 409) {
            return res.status(response.status).json({ message: response.message });
        }
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.updateUserWithAdminToken = async (req, res) => {
    try {
        const id = req.params.id;
        const data = req.body;
        const currentUser = {
            username: process.env.TBPAM_CORE_API_ADMIN_USER || 'guacadmin',
            source_ip: req.headers?.['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown',
        };
        const response = await service.updateUserWithAdminToken(id, data, currentUser);
        if (response.success === 400) {
            return res.status(400).json({ message: response.message });
        }
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.updateCybersioUserByUsername = async (req, res) => {
    try {
        const currentUser = req.pam_current_user || {
            username: req.body?.updated_by || process.env.TBPAM_CORE_API_ADMIN_USER || 'cybersio',
            source_ip: req.headers?.['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown',
        };
        const response = await service.updateCybersioUserByUsername(req.body, currentUser);
        if (response?.status === 400 || response?.success === 400) {
            return res.status(400).json({ message: response.message });
        }
        if (response?.status === 404) {
            return res.status(404).json({ message: response.message });
        }
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.deleteUserByUsername = async (req, res) => {
    try {
        const response = await service.deleteUserByUsername(req.body, req.pam_current_user);
        if (response?.success === 400) {
            return res.status(400).json({ message: response.message });
        }
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.deleteUser = async (req, res) => {
    try {
        const id = req.params.id;
        /* The user's own CyberSIO access token is forwarded so the identity
           service copy of the user is deleted as well. */
        const response = await service.deleteUser(id, req.pam_auth_token, req.pam_current_user, {
            userBearer: userBearerFromRequest(req),
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.groups = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 1000;
        const search = req.query.search || '';
        const response = await service.groups({ token: req.pam_auth_token, page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.createGroup = async (req, res) => {
    try {
        const response = await service.createGroup(req.body, req.pam_auth_token, req.pam_current_user);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.updateGroup = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.updateGroup(id, req.body, req.pam_auth_token, req.pam_current_user);
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.groupPermission = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.groupPermission(id, req.body, req.pam_auth_token);
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.groupUserGroup = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.groupUserGroup(id, req.body, req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.memberUsers = async (req, res) => {
    try {
        const id = req.params.id
        const response = await service.memberUsers(id, req.body, req.pam_auth_token);
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.memberUserGroups = async (req, res) => {
    try {
        const id = req.params.id
        const response = await service.memberUserGroups(id, req.body, req.pam_auth_token);
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.groupsDetail = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.groupsDetail(id, req.pam_auth_token);
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.deleteGroup = async (req, res) => {
    try {
        const id = req.params.id
        const response = await service.deleteGroup(id, req.pam_auth_token, req.pam_current_user);
        return res.status(response.status).json(response);
    } catch (error) {
        res.status(error?.status || 500).json({ message: error?.message || 'Internal Server Error' });
    }
}

controller.connections = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const response = await service.connections({ token: req.pam_auth_token, page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}
controller.createConnection = async (req, res) => {
    try {
        const response = await service.createConnection(req.body, req.pam_auth_token, req.pam_current_user);
        const sharing_profile_name = `monitor_${response.data?.name}_${response.data?.id}`;
        const asset_id_for_sharing_profile = response.data?.identifier;

        const sharingProfileData = {
            primaryConnectionIdentifier: String(asset_id_for_sharing_profile),
            name: sharing_profile_name,
            parameters: { "read-only": "true" },
            attributes: {}
        };
        const sharingProfileResponse = await service.createSharingProfile(sharingProfileData, req.pam_auth_token);


        res.status(response?.status || 200).json({ ...response, sharingProfile: sharingProfileResponse.data });
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.createConnectionGroup = async (req, res) => {
    try {
        const response = await service.createConnectionGroup(req.body, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.updateConnection = async (req, res) => {
    try {
        const id = req.params.id;
        const data = req.body;
        const response = await service.updateConnection(id, data, req.pam_auth_token, req.pam_current_user);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.killConnection = async (req, res) => {
    try {
        const data = req.body;
        const response = await service.killConnection(
            data,
            req.pam_auth_token,
            req.pam_current_user?.username,
        );
        // res.status(response.status).json(response);
        res.send(response);

    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server error' })
    }
}

controller.getConnection = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getConnection(id, req.pam_auth_token);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.deleteConnection = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.deleteConnection(id, req.pam_auth_token, req.pam_current_user);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getConnectionVault = async (req, res) => {
    try {
        const id = req.params.id;
        const rawProtocol = req.query.protocol;
        const protocol = rawProtocol == null || rawProtocol === '' || rawProtocol === 'undefined'
            ? ''
            : String(rawProtocol);

        const response = await service.getConnectionVault(id, protocol, req.pam_auth_token, req.pam_current_user);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server error' });
    }
}

controller.assignConnectionToUser = async (req, res) => {
    try {
        const userId = req.params.id;
        const payload = req.body;
        const response = await service.assignConnectionToUser(
            userId,
            payload,
            req.pam_auth_token,
            req.pam_current_user,
        );
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.assignConnectionToGroup = async (req, res) => {
    try {
        const userId = req.params.id;
        const payload = req.body;
        const response = await service.assignGroupToUser(userId, payload, req.pam_auth_token);
        res.status(response?.status || 500).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

// Sharing Profiles Controllers
controller.createSharingProfile = async (req, res) => {
    try {
        const response = await service.createSharingProfile(req.body, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getSharingProfiles = async (req, res) => {
    try {
        const response = await service.getSharingProfiles(req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getSharingProfile = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getSharingProfile(id, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.updateSharingProfile = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.updateSharingProfile(id, req.body, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.deleteSharingProfile = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.deleteSharingProfile(id, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getConnectionInfo = async (req, res) => {
    try {
        const username = req.query.username;
        const connectionId = req.query.connectionId;

        if (!username || !connectionId) {
            return res.status(400).json({
                success: false,
                message: 'Username and connectionId are required as query parameters'
            });
        }

        const response = await service.getConnectionInfo(username, connectionId, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.generateAndStoreMonitoringKey = async (req, res) => {
    try {
        const { sessionId } = req.body;

        if (!sessionId) {
            return res.status(400).json({
                success: false,
                message: 'Session ID is required in request body'
            });
        }

        // Use the token from the request header (user's own token)
        const response = await service.generateAndStoreMonitoringKey(sessionId, req.pam_auth_token);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getStoredMonitoringKey = async (req, res) => {
    try {
        const sessionId = req.params.sessionId;

        if (!sessionId) {
            return res.status(400).json({
                success: false,
                message: 'Session ID is required'
            });
        }

        const response = await service.getStoredMonitoringKey(sessionId);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.cleanupExpiredMonitoringKeys = async (req, res) => {
    try {
        const response = await service.cleanupExpiredMonitoringKeys();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.test = async (req, res) => {
    try {
        const response = await service.test();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

// vault controllers

controller.getDashboardData = async (req, res) => {
    try {
        const response = await service.getDashboardData();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getTotalManagedCredentials = async (req, res) => {
    try {
        const response = await service.getTotalManagedCredentials();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getRotationToday = async (req, res) => {
    try {
        const response = await service.getRotationToday();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getEscrowEntries = async (req, res) => {
    try {
        const response = await service.getEscrowEntries();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getBreakGlassReadiness = async (req, res) => {
    try {
        const response = await service.getBreakGlassReadiness();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getHsmDashboardMetrics = async (req, res) => {
    try {
        const response = await service.getHsmDashboardMetrics();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getHaStatus = async (req, res) => {
    try {
        const response = await service.getHaStatus();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getHealthStatus = async (req, res) => {
    try {
        const response = await service.getHealthStatus();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getSecretEngine = async (req, res) => {
    try {
        const response = await service.getSecretEngine();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({
            success: false,
            message: error.message || 'Failed to fetch secret engines. Please try again later.',
        });
    }
}

controller.createSecretEngine = async (req, res) => {
    try {
        const path = req.params.path;
        const secretEngineData = req.body;

        if (!path) {
            return res.status(400).json({
                success: false,
                message: 'Secret engine path is required'
            });
        }

        const response = await service.createSecretEngine(path, secretEngineData);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.deleteSecretEngine = async (req, res) => {
    try {
        const path = req.params.path;

        if (!path) {
            return res.status(400).json({
                success: false,
                message: 'Secret engine path is required'
            });
        }

        const response = await service.deleteSecretEngine(path);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getAuthenticationMethod = async (req, res) => {
    try {
        const response = await service.getAuthenticationMethod();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getAclPolicies = async (req, res) => {
    try {

        const response = await service.getAclPolicies();
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getAclPolicy = async (req, res) => {
    try {
        const policyName = req.params.policyName;
        const response = await service.getAclPolicy(policyName);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}
controller.createAclPolicy = async (req, res) => {
    try {
        const policyName = req.params.policyName;
        const policyData = req.body;

        if (!policyName) {
            return res.status(400).json({
                success: false,
                message: 'Policy name is required'
            });
        }

        const response = await service.createAclPolicy(policyName, policyData);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.deleteAclPolicy = async (req, res) => {
    try {
        const policyName = req.params.policyName;

        if (!policyName) {
            return res.status(400).json({
                success: false,
                message: 'Policy name is required'
            });
        }

        const response = await service.deleteAclPolicy(policyName);
        // res.status(response?.status || 204).json(response);
        res.send({ status: 204, message: 'Policy deleted successfully' })

    } catch (error) {
        // res.status(error.status || 500).json({message: error.message || 'Internal Server Error'} );
        res.send({ status: 400, message: error.message || 'Internal Server Error' })
    }
}

controller.enableAuthMethod = async (req, res) => {
    try {
        const path = req.params.path;
        const authData = req.body;

        if (!path) {
            return res.status(400).json({
                success: false,
                message: 'Authentication method path is required'
            });
        }

        const response = await service.enableAuthMethod(path, authData, req.pam_current_user);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.disableAuthMethod = async (req, res) => {
    try {
        const path = req.params.path;

        if (!path) {
            return res.status(400).json({
                success: false,
                message: 'Authentication method path is required'
            });
        }

        const response = await service.disableAuthMethod(path, req.pam_current_user);
        // res.status(response?.status || 204).json(response);
        res.send({ status: 204, message: 'Authentication method disabled successfully' })
    } catch (error) {
        // res.status(error.status || 500).json({message: error.message || 'Internal Server Error'} );
        res.send({ status: 400, message: error.message || 'Internal Server Error' })
    }
}

controller.tuneAuthMethod = async (req, res) => {
    try {
        const path = req.params.path;
        const tuneData = req.body;

        if (!path) {
            return res.status(400).json({
                success: false,
                message: 'Authentication method path is required'
            });
        }

        const response = await service.tuneAuthMethod(path, tuneData);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

// Vault Secret Metadata Controllers
controller.listSecretsRoot = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;
        if (path) {
            const response = await service.listSecretsByPath(secret, path);
            console.log
            res.status(response?.status || 200).json(response);
        } else {
            const response = await service.listSecretsRoot(secret);
            res.status(response?.status || 200).json(response);
        }
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.listSecretsByPath = async (req, res) => {
    try {

        const secret = req.params.secret;
        const path = req.params.path;

        if (!path) {
            return res.status(400).json({
                success: false,
                message: 'Secret path is required'
            });
        }

        const response = await service.listSecretsByPath(secret, path);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getSecretMetadata = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;
        const secretPath = req.params.secretPath;

        if (!secretPath) {
            return res.status(400).json({
                success: false,
                message: 'Secret path is required'
            });
        }

        const response = await service.getSecretMetadata(secret, path, secretPath);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.getSecretMetadataKeys = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;
        const secretPath = req?.params?.secretPath;

        console.log("--------------------------------secret , path--------------------------------", secret, path);
        let response;
        if (secretPath) {
            response = await service.getSecretMetadataKeys(secret, path, secretPath);
        } else {
            response = await service.getSecretMetadataKeys(secret, path);
        }
        res.status(response?.status || 200).json(response || []);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

// Combined API: Get both metadata and data keys by path
controller.getCombinedSecretByPath = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;

        if (!secret || !path) {
            return res.status(400).json({
                success: false,
                message: 'Secret and path are required'
            });
        }

        const response = await service.getCombinedSecretByPath(secret, path);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

// Combined API: Get both metadata and data keys by secret path
controller.getCombinedSecretBySecretPath = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;
        const secretPath = req.params.secretPath;

        if (!secret || !path || !secretPath) {
            return res.status(400).json({
                success: false,
                message: 'Secret, path, and secretPath are required'
            });
        }

        const response = await service.getCombinedSecretBySecretPath(secret, path, secretPath);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.createSecret = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;
        const secretData = req.body;

        if (!secret || !path) {
            return res.status(400).json({
                success: false,
                message: 'Secret and path are required'
            });
        }

        if (!secretData || Object.keys(secretData).length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Secret data is required in request body'
            });
        }

        const response = await service.createSecret(secret, path, secretData, req.pam_current_user);
        res.status(response?.status || 200).json(response);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.deleteSecretMetadata = async (req, res) => {
    try {
        const secret = req.params.secret;
        const path = req.params.path;

        console.log("secret , path", secret, path);

        if (!secret || !path) {
            return res.status(400).json({
                success: false,
                message: 'Secret and path are required'
            });
        }

        const response = await service.deleteSecretMetadata(secret, path, req.pam_current_user);
        // res.status(response?.status || 204).json(response);
        res.send({ status: 204, message: 'Secret metadata deleted successfully' })
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Internal Server Error' });
    }
}

controller.saveScript = async (req, res) => {
    try {
        const { policies } = req.body;

        if (!policies?.password || !policies?.ban) {
            return res.status(400).json({
                success: false,
                message: "Invalid payload: policies.password and policies.ban are required"
            });
        }

        const remoteServer = {
            ip: process.env.TBPAM_CORE_HOST || "192.168.0.184",
            username: process.env.TBPAM_CORE_USERNAME || "root",
            password: process.env.TBPAM_CORE_PASSWORD || "1234",
            port: parseInt(process.env.TBPAM_CORE_SSH_PORT || "22")
        };

        const response = await service.configurePasswordPolicy({
            policies,
            remoteServer
        });

        return res.status(response.status || 200).json(response);

    } catch (error) {
        console.error("Error in saveScript:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Internal Server Error"
        });
    }
};

controller.getPasswordPolicy = async (req, res) => {
    try {
        const remoteServer = {
            ip: process.env.TBPAM_CORE_HOST || "192.168.0.184",
            username: process.env.TBPAM_CORE_USERNAME || "root",
            password: process.env.TBPAM_CORE_PASSWORD || "1234",
            port: parseInt(process.env.TBPAM_CORE_SSH_PORT || "22")
        };

        const response = await service.getPasswordPolicy(remoteServer);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}


// Login Logs Controllers
controller.createLoginLog = async (req, res) => {
    try {
        const response = await service.createLoginLog(req.body);
        res.status(response.status || 201).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getLoginLogs = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const interval = req.query.interval || '';
        const response = await service.getLoginLogs({ page, limit, search, interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getLoginLogById = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getLoginLogById(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getLoginLogsStats = async (req, res) => {
    try {
        const interval = req.query.interval || '1d';
        const response = await service.getLoginLogsStats({ interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getLoginLogsByInterval = async (req, res) => {
    try {
        const search = req.query.search || '';
        const interval = req.query.interval || '1d';
        const response = await service.getLoginLogsByInterval({ interval, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.getApiKeyLoginLogs = async (req, res) => {
    try {
        const search = req.query.search || '';
        const interval = req.query.interval || '1d';

        const response = await service.getApiKeyLoginLogs({ search, interval });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getApiKeyAdminEventLogs = async (req, res) => {
    try {
        const search = req.query.search || '';
        const interval = req.query.interval || '1d';

        const response = await service.getApiKeyAdminEventLogs({ search, interval });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getApiKeySessionHistoryLogs = async (req, res) => {
    try {
        const search = req.query.search || '';
        const interval = req.query.interval || '1d';

        const response = await service.getApiKeySessionHistoryLogs({ search, interval });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getApiKeyHsmEventLogs = async (req, res) => {
    try {
        const search = req.query.search || '';
        const interval = req.query.interval || '1d';

        const response = await service.getApiKeyHsmEventLogs({ search, interval });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getCommandMonitoringByInterval = async (req, res) => {
    try {
        const interval = req.query.interval || '1d';
        const search = req.query.search || '';
        const type = req.query.type || '';
        const response = await service.getCommandMonitoringByInterval({ interval, type, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.updateLoginLog = async (req, res) => {
    try {
        const sessionId = req.params.sessionId;
        const data = req.body;
        const response = await service.updateLoginLog(sessionId, data);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

controller.deleteLoginLog = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.deleteLoginLog(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

// Command Monitoring controller

controller.getCommandMonitoringData = async (req, res) => {
    try {
        const connection_id = req?.query?.connection_id;
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const response = await service.getCommandMonitoringData({ connection_id, page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

// Command Groups Controllers

controller.getCommandGroups = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const response = await service.getCommandGroups({ page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getCommandGroup = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getCommandGroup(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.createCommandGroup = async (req, res) => {
    try {
        const response = await service.createCommandGroup(req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.updateCommandGroup = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.updateCommandGroup(id, req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.deleteCommandGroup = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.deleteCommandGroup(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

// ACL Policy Controllers

controller.getCommandAclPolicies = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const response = await service.getCommonAclPolicies({ page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getCommandAclPolicy = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getCommandAclPolicy(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.createCommandAclPolicy = async (req, res) => {
    try {
        console.log("superhero",req)
        
        const response = await service.createCommandAclPolicy(req.body,req.pam_current_user.username);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.updateCommandAclPolicy = async (req, res) => {
    try {
        const id = req.params.id;
        console.log(req.pam_auth_token, req.TBPAM_TOKEN,req)

        const response = await service.updateCommandAclPolicy(id, req.body,req.pam_current_user.username);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.deleteCommandAclPolicy = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.deleteCommandAclPolicy(id, req.pam_current_user?.username);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.syncCommandLogs = async (req, res) => {
    try {
        const response = await service.syncCommandLogs();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getCommandAclDashboardData = async (req, res) => {
    try {
        const response = await service.getCommandAclDashboardData();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getCommandLogs = async (req, res) => {
    try {
        const { page, limit, type, username, asset_ip, search, start_date, end_date, interval } = req.query;
        const response = await service.getCommandLogs({
            page,
            limit,
            type,
            username,
            asset_ip,
            search,
            start_date,
            end_date,
            interval
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.exportCommandLogs = async (req, res) => {
    try {
        const { type, username, asset_ip, search, start_date, end_date, interval } = req.query;
        const response = await service.exportCommandLogs({
            type,
            username,
            asset_ip,
            search,
            start_date,
            end_date,
            interval
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
};

controller.getCommandLogUsers = async (req, res) => {
    try {
        const search = req.query.search || '';
        const response = await service.getCommandLogUsers({ search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
};

controller.authModeSwitching = async (req, res) => {
    try {
        if (!req.body.auth_mode) {
            return res.status(400).json({
                success: false,
                message: 'Auth mode is required'
            });
        }
        const response = await service.authModeSwitching(req.body);
        res.status(response.status || 200).json(response);
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getAuthModeSwitching = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const response = await service.getAuthModeSwitching({ page, limit, search });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

// IP Reputation Controllers
controller.getIpReputations = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const reputation = req.query.reputation || '';
        const source = req.query.source || '';
        const response = await service.getIpReputations({ page, limit, search, reputation, source });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getIpReputation = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.getIpReputation(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.createIpReputation = async (req, res) => {
    try {
        const response = await service.createIpReputation(req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.updateIpReputation = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.updateIpReputation(id, req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.deleteIpReputation = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await service.deleteIpReputation(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.verifyJiraTicket = async (req, res) => {
    try {
        const { issueKey } = req.params;
        console.log("issueKey", issueKey)
        if (!issueKey) {
            return res.status(400).json({ success: false, message: 'issueKey is required' });
        }
        const response = await service.verifyJiraTicket(issueKey);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getThreatLogs = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const interval = req.query.interval || '1d';
        const response = await service.getThreatLogs({ page, limit, search, interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}
controller.exportThreatLogs = async (req, res) => {
    try {
        const interval = req.query.interval || '1d';
        const response = await service.exportThreatLogs({ interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

// SFTP File Logs Controllers

controller.getSftpFileLogs = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const interval = req.query.interval || '';
        const transfer_type = req.query.transfer_type || '';
        const status = req.query.status || '';
        const response = await service.getSftpFileLogs({ page, limit, search, interval, transfer_type, status });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

controller.getSftpFileLogStats = async (req, res) => {
    try {
        const interval = req.query.interval || '';
        const response = await service.getSftpFileLogStats({ interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error'
        });
    }
}

const persistAccountDiscoveryRunHistory = async ({
    requestType,
    assetName,
    ips,
    discoveryRunId,
    output,
    exitCode,
    hostsProcessed,
    accountsStored,
    dateStart,
    errorMessage,
}) => {
    const failed =
        exitCode != null
            ? exitCode !== 0
            : Boolean(
                output &&
                    (String(output).includes('fatal:') || String(output).includes('UNREACHABLE!')),
            );
    return service.storeAccountDiscoveryExecutionHistory({
        task: assetName || requestType || 'Account Discovery',
        trigger_mode: assetName || requestType || (Array.isArray(ips) ? ips.join(', ') : String(ips || '')),
        date_start: dateStart,
        date_finished: new Date(),
        status: errorMessage || failed ? 'Failed' : 'Success',
        playbook_response: output,
        discovery_run_id: discoveryRunId,
        request_type: requestType,
        asset_name: assetName,
        resolved_hosts: ips,
        exit_code: exitCode,
        hosts_processed: hostsProcessed,
        accounts_stored: accountsStored,
        error_message: errorMessage,
    });
};

// Account Discovery (targets resolved from Guacamole: connection_name → hostname parameter)
controller.streamAccountDiscovery = async (req, res) => {
    const requestType = req.query.request_type || req.query.type;
    const assetName = req.query.asset_name;
    const dateStart = new Date();
    let ips;
    try {
        ips = await service.resolveAccountDiscoveryIpTargets({ requestType, assetName });
    } catch (err) {
        const status = err.statusCode || 500;
        return res.status(status).json({
            success: false,
            message: err.message || 'Failed to resolve discovery targets',
        });
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const sendEvent = (event, data) => {
        const payload = typeof data === 'string' ? data : JSON.stringify(data);
        res.write(`event: ${event}\ndata: ${payload}\n\n`);
        if (typeof res.flush === 'function') res.flush();
    };
    let output = '';
    let exitCode = 1;
    let discoveryRunId;
    try {
        await service.ensureHostsInInventory(ips);
        const playbookResult = await runDiscoverAccountPlaybookStreaming(ips, {
            onLine: (line) => sendEvent('log', line),
        });
        output = playbookResult.output;
        exitCode = playbookResult.code;
        discoveryRunId = `run_${Date.now()}`;
        const { inserted, hosts } = await service.storeDiscoveredAccounts(output, discoveryRunId);
        const historyRes = await persistAccountDiscoveryRunHistory({
            requestType,
            assetName,
            ips,
            discoveryRunId,
            output,
            exitCode,
            hostsProcessed: hosts,
            accountsStored: inserted,
            dateStart,
        });
        const accountsRes = await service.getDiscoveredAccounts({
            discovery_run_id: discoveryRunId,
            page: 0,
            limit: 500,
        });
        sendEvent('done', {
            success: exitCode === 0,
            exitCode,
            hostsProcessed: hosts,
            accountsStored: inserted,
            resolved_hosts: ips,
            discovery_run_id: discoveryRunId,
            execution_history_id: historyRes?.data?.id,
            accounts: accountsRes?.data || [],
        });
    } catch (err) {
        console.error('[account-discovery] Stream error:', err);
        try {
            await persistAccountDiscoveryRunHistory({
                requestType,
                assetName,
                ips,
                discoveryRunId: discoveryRunId || `run_${Date.now()}`,
                output,
                exitCode,
                dateStart,
                errorMessage: err.message || 'Playbook execution failed',
            });
        } catch (historyErr) {
            console.error('[account-discovery] Failed to store execution history:', historyErr);
        }
        sendEvent('error', { message: err.message || 'Playbook execution failed' });
    } finally {
        res.end();
    }
};

controller.runAccountDiscovery = async (req, res) => {
    const dateStart = new Date();
    try {
        const body = req.body || {};
        const requestType = body.request_type || body.type;
        const assetName = body.asset_name;
        const ips = await service.resolveAccountDiscoveryIpTargets({ requestType, assetName });
        await service.ensureHostsInInventory(ips);
        const output = await runDiscoverAccountPlaybook(ips);
        const discoveryRunId = `run_${Date.now()}`;
        const { inserted, hosts } = await service.storeDiscoveredAccounts(output, discoveryRunId);
        const historyRes = await persistAccountDiscoveryRunHistory({
            requestType,
            assetName,
            ips,
            discoveryRunId,
            output,
            hostsProcessed: hosts,
            accountsStored: inserted,
            dateStart,
        });
        const accountsRes = await service.getDiscoveredAccounts({
            discovery_run_id: discoveryRunId,
            page: 0,
            limit: 500,
        });
        res.status(200).json({
            success: true,
            message: 'Account discovery completed',
            data: {
                resolved_hosts: ips,
                hostsProcessed: hosts,
                accountsStored: inserted,
                discovery_run_id: discoveryRunId,
                execution_history_id: historyRes?.data?.id,
                accounts: accountsRes?.data || [],
            },
        });
    } catch (err) {
        console.error('[account-discovery] Run error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({
            success: false,
            message: err.message || 'Account discovery failed',
        });
    }
};

controller.storeAccountDiscoveryExecutionHistory = async (req, res) => {
    try {
        const body = req.body || {};
        const response = await service.storeAccountDiscoveryExecutionHistory(body);
        res.status(response.status || 201).json(response);
    } catch (err) {
        console.error('[account-discovery] Store execution history error:', err);
        res.status(500).json({
            success: false,
            message: err.message || 'Failed to store execution history',
        });
    }
};

controller.getAccountDiscoveryExecutionHistory = async (req, res) => {
    try {
        const { page = 0, limit = 50, search, status, discovery_run_id } = req.query;
        const response = await service.getAccountDiscoveryExecutionHistory({
            page: parseInt(page, 10),
            limit: parseInt(limit, 10),
            search: search !== undefined && search !== null ? String(search).trim() : '',
            status,
            discovery_run_id,
        });
        res.status(response.status || 200).json(response);
    } catch (err) {
        console.error('[account-discovery] Get execution history error:', err);
        res.status(500).json({
            success: false,
            message: err.message || 'Failed to fetch execution history',
        });
    }
};

controller.getAccountDiscoveryExecutionHistoryById = async (req, res) => {
    try {
        const response = await service.getAccountDiscoveryExecutionHistoryById(req.params.id);
        res.status(response.status || 200).json(response);
    } catch (err) {
        console.error('[account-discovery] Get execution history by id error:', err);
        res.status(500).json({
            success: false,
            message: err.message || 'Failed to fetch execution history',
        });
    }
};

// ─── Reports Controllers ──────────────────────────────────────────────────────

controller.generateReport = async (req, res) => {
    try {
        const { type, format, dateRange, table, emailDistribution, generated_by, sendEmail, emailOnly } = req.body;
        const generatedBy = generated_by || 'system';
        const response = await service.generateReport({
            type,
            format,
            dateRange,
            table,
            emailDistribution,
            generatedBy,
            sendEmail: sendEmail === true || emailOnly === true,
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getReportHistory = async (req, res) => {
    try {
        const { page, limit, search, trigger, interval } = req.query;
        const response = await service.getReportHistory({ page, limit, search, trigger, interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getReportStats = async (req, res) => {
    try {
        const response = await service.getReportStats();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getReportSchedules = async (req, res) => {
    try {
        const { page, limit, interval } = req.query;
        const response = await service.getReportSchedules({ page, limit, interval });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.createReportSchedule = async (req, res) => {
    try {
        const response = await service.createReportSchedule(req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.updateReportSchedule = async (req, res) => {
    try {
        const { id } = req.params;
        const response = await service.updateReportSchedule(id, req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.deleteReportSchedule = async (req, res) => {
    try {
        const { id } = req.params;
        const response = await service.deleteReportSchedule(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.toggleReportScheduleStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const response = await service.toggleReportScheduleStatus(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

controller.getDiscoveredAccounts = async (req, res) => {
    try {
        const { asset_name, asset_hostname, discovery_run_id, page = 0, limit = 50, search } = req.query;
        const response = await service.getDiscoveredAccounts({
            asset_name,
            asset_hostname,
            discovery_run_id,
            search: search !== undefined && search !== null ? String(search).trim() : '',
            page: parseInt(page, 10),
            limit: parseInt(limit, 10),
        });
        res.status(response.status || 200).json(response);
    } catch (err) {
        console.error('[account-discovery] Get accounts error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({ success: false, message: err.message || 'Failed to fetch discovered accounts' });
    }
};
controller.createScript = async (req, res) => {
    try {
        const { script_name, type, tags, description, script_content, asset_ids } = req.body;
        const response = await service.createScript({
            username: req.pam_current_user.username,
            script_name,
            type,
            tags,
            description,
            script_content,
            asset_ids,
        })
        res.status(response.status || 200).json(response)
    } catch (err) {
        const status = err.statusCode || 500;
        res.status(status).json({ success: false, message: err.message || 'Failed to create script.' });

    }
}
controller.updateScript = async (req, res) => {
    try {
        const { id } = req.params
        const { script_name, type, tags, description, script_content, asset_ids } = req.body;
        const response = await service.updateScript({
            scriptId: id,
            username: req.pam_current_user.username,
            script_name,
            type,
            tags,
            description,
            script_content,
            asset_ids,
        })
        res.status(response.status || 200).json(response)
    } catch (error) {
        const status = err.statusCode || 500;
        res.status(status).json({ success: false, message: err.message || "Failed to update script." })
    }
}
controller.scriptExecution = async (req, res) => {
    try {
        const { id } = req.params;
        const { asset_ids } = req.body;
        const response = await service.scriptExecution({ scriptId: id, asset_ids, username: req.pam_current_user.username })
        res.status(response.status || 200).json(response);
    }
    catch (error) {
        const status = error.statusCode || 500;
        res.status(status).json({ success: false, message: error.message || "Failed to run script." })

    }
}

controller.scriptDelete = async (req, res) => {
    try {
        const { id } = req.params;
        const response = await service.scriptDelete(id);
        return res.status(response.status || 200).json(response);
    } catch (error) {
        const status = error.statusCode || 500
        res.status(status).json({ success: false, message: error.message || "Failed to delete script" })
    }
}

controller.getScriptHistory = async (req, res) => {
    try {
        const { page, limit, search, interval } = req.query;
        const response = await service.getScriptHistory({ page, limit, search, interval });
        return res.status(response.status || 200).json(response)
    } catch (error) {
        const status = error.statusCode || 500;
        res.status(status).json({ success: false, message: error.message || "Failed to load Script Execution data" })
    }
}

controller.getScript = async (req, res) => {
    try {
        const { page, limit, search, interval } = req.query;
        const response = await service.getScript({ page, limit, search, interval });
        return res.status(response.status || 200).json(response)
    }
    catch (error) {
        const status = error.statusCode || 500;
        res.status(status).json({ success: false, message: error.message || "Failed to load Scripts" })
    }
}

controller.currentAssets = async (req, res) => {
    try {
        const response = await service.getCurrentAssets();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

controller.scriptDashboard = async (req, res) => {
    try {
        const interval = req.query.interval || '';
        const response = await service.getDashboardStats({ interval });
        return res.status(response.status || 200).json(response)
    } catch (error) {
        const status = error.statusCode || 500;
        res.status(status).json({ success: false, message: error.message || "Failed to load script data" })
    }
}

