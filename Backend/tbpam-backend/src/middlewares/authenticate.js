import { TBPAM_TOKEN } from "../constants/constant.js";
import { getCurrentUser } from "../helpers/apiHelperFunction.js";

export const authenticate = async (req, res, next) => {
    try {
        // Prefer tbpam_token (Guacamole session); fall back to access_token (same as permission PATCH curl)
        const token = req.headers['tbpam_token'] || req.headers[TBPAM_TOKEN];
        if (!token) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        req.pam_auth_token = token;
        
        // Get current user info from Guacamole
        try {
            const currentUser = await getCurrentUser(token);
            req.pam_current_user = {
                ...currentUser,
                source_ip: req.headers['x-forwarded-for'] || req.ip || req.connection.remoteAddress || 'unknown'
            };
        } catch (userError) {
            // Don't fail auth if user info fetch fails, but log it
            console.warn('[authenticate] Failed to fetch user info:', userError.message);
            req.pam_current_user = { 
                username: 'unknown', 
                source_ip: req.headers['x-forwarded-for'] || req.ip || req.connection.remoteAddress || 'unknown' 
            };
        }
        
        next();
    } catch (error) {
        return res.status(401).json({message: 'Unauthorized'});
    }
}