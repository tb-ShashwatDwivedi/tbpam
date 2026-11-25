import { TBPAM_TOKEN } from "../constants/constant.js";
import { getCurrentUser, validatePamSessionToken } from "../helpers/apiHelperFunction.js";
import { syncCorePermissionsSoon } from "../services/guacamoleRbacSync.js";

const COOKIE_TOKEN_NAMES = new Set(['tbpam_token', 'pam_token', 'access_token', 'guacamole-token']);

const tokenFromCookie = (req) => {
    const raw = req.headers?.cookie;
    if (!raw || typeof raw !== 'string') return '';
    for (const part of raw.split(';')) {
        const eq = part.indexOf('=');
        if (eq === -1) continue;
        const name = part.slice(0, eq).trim().toLowerCase();
        if (!COOKIE_TOKEN_NAMES.has(name)) continue;
        try {
            const value = decodeURIComponent(part.slice(eq + 1).trim());
            if (value) return value;
        } catch {
            const value = part.slice(eq + 1).trim();
            if (value) return value;
        }
    }
    return '';
};

const extractToken = (req) =>
    req.headers['tbpam_token']
    || req.headers[TBPAM_TOKEN]
    || req.headers['Guacamole-Token']
    || req.headers['pam_token']
    || tokenFromCookie(req);
   
export const authenticate = async (req, res, next) => {
    const token = extractToken(req);
    try {
        // console.log("----------------token new--------------------", token);

        if (!token) { 
            console.log("----------------token not found--------------------");
            return res.status(403).json({ status: 403, message: 'Forbidden', code: 'TOKEN_REQUIRED' });
        }

        let sessionCheck;
        try {
            sessionCheck = await validatePamSessionToken(token);
        } catch (error) {
            console.warn('[authenticate] Session validation request failed:', error.message);
            return res.status(401).json({ message: 'Unauthorized', code: 'SESSION_VALIDATION_FAILED' });
        }

        if (sessionCheck.status === 403) {
            return res.status(401).json({status: 401, message: 'Forbidden', code: 'TOKEN_EXPIRED' });
        }
        if (!sessionCheck.valid) {
            return res.status(401).json({status: 401 ,  message: 'Unauthorized', code: 'INVALID_SESSION' });
        }

        req.pam_auth_token = token;

        try {
            const currentUser = await getCurrentUser(token);
            req.pam_current_user = {
                ...currentUser,
                source_ip: req.headers['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown',
            };
        } catch (userError) {
            console.warn('[authenticate] Failed to fetch user info:', userError.message);
            req.pam_current_user = {
                username: 'unknown',
                source_ip: req.headers['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown',
            };
        }

        try {
            await syncCorePermissionsSoon(req.pam_current_user?.username);
        } catch (syncError) {
            console.warn('[authenticate] Core permission sync failed:', syncError.message);
        }

        next();
    } catch (error) {
        console.error('[authenticate] Unexpected error:', error.message);
        return res.status(401).json({ message: 'Unauthorized' });
    }
};


// import { TBPAM_TOKEN } from "../constants/constant.js";
// import { getCurrentUser } from "../helpers/apiHelperFunction.js";

// export const authenticate = async (req, res, next) => {
//     try {
//         // Prefer tbpam_token (Guacamole session); fall back to access_token (same as permission PATCH curl)
//         const token = req.headers['tbpam_token'] || req.headers[TBPAM_TOKEN] || req.headers['Guacamole-Token'] || req.headers['pam_token'];
//         console.log("----------------token--------------------", token);
//         if (!token) {
//             return res.status(401).json({ message: 'Unauthorized' });
//         } 
//         req.pam_auth_token = token;
        
//         // Get current user info from Guacamole
//         try {
//             const currentUser = await getCurrentUser(token);
//             req.pam_current_user = {
//                 ...currentUser,
//                 source_ip: req.headers['x-forwarded-for'] || req.ip || req.connection.remoteAddress || 'unknown'
//             };
//         } catch (userError) {
//             // Don't fail auth if user info fetch fails, but log it
//             console.warn('[authenticate] Failed to fetch user info:', userError.message);
//             req.pam_current_user = { 
//                 username: 'unknown', 
//                 source_ip: req.headers['x-forwarded-for'] || req.ip || req.connection.remoteAddress || 'unknown' 
//             };
//         }
        
//         next();
//     } catch (error) {
//         return res.status(401).json({message: 'Unauthorized'});
//     }
// }