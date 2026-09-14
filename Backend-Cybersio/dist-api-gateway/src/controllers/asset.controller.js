const assetService = require("../services/assetService");
const logger = require("../utils/logger");
const { query } = require("../database/db");

const assetController = {};

const getActivePlatformLicense = async () => {
    const result = await query(
        `SELECT *
         FROM platform_license
         WHERE status IN ('active', 'validated')
           AND start_date <= NOW()
           AND grace_end_date >= NOW()
         ORDER BY updated_at DESC
         LIMIT 1`
    );
    return result?.rows?.[0] || null;
};

const assertAssetCapacity = (platformLicense, toAdd) => {
    if (!platformLicense) {
        const err = new Error("No active platform license found");
        err.status = 403;
        throw err;
    }

    const nextCount = Number(platformLicense.current_assets || 0) + Number(toAdd || 0);
    if (nextCount > Number(platformLicense.max_assets || 0)) {
        const err = new Error("Asset limit reached");
        err.status = platformLicense.enforcement_mode === "soft" ? 429 : 403;
        throw err;
    }
};

const adjustPlatformAssetUsage = async (licenseId, delta) => {
    if (!licenseId) return;
    if (!Number.isFinite(delta) || delta === 0) return;

    if (delta > 0) {
        await query(
            `UPDATE platform_license
             SET current_assets = LEAST(current_assets + $1, max_assets),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [delta, licenseId],
            { isWrite: true }
        );
        return;
    }

    await query(
        `UPDATE platform_license
         SET current_assets = GREATEST(current_assets - $1, 0),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [Math.abs(delta), licenseId],
        { isWrite: true }
    );
};

assetController.createAsset = async (req, res) => {
    const payload = req.body || {};
    
    try {
        const platformLicense = await getActivePlatformLicense();
        assertAssetCapacity(platformLicense, 1);

        const assetResult = await assetService.createAsset(payload);
        try {
            await adjustPlatformAssetUsage(platformLicense.id, 1);
        } catch (licenseError) {
            logger.error("Failed to update platform license asset count after create", {
                error: licenseError.message
            });
        }

        const asset = assetResult?.rows?.[0] || assetResult;
        return res.status(201).json({ message: "Asset created successfully", asset });
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to create asset", {
            error: error.message,
            user_name: req?.body?.user_name,
            ip_address: req?.body?.ip_address,
            mac_address: req?.body?.mac_address,
            asset_type: req?.body?.asset_type
        });
        return res.status(status).json({ error: "Failed to create asset", message: error.message });
    }
};

assetController.bulkCreateAssets = async (req, res) => {
    try {
        const platformLicense = await getActivePlatformLicense();
        const assets = Array.isArray(req.body) ? req.body : req.body?.assets;
        const requestedCount = Array.isArray(assets) ? assets.length : 0;

        assertAssetCapacity(platformLicense, requestedCount);
        const result = await assetService.bulkCreateAssets(req.body);
        if (result?.count > 0) {
            try {
                await adjustPlatformAssetUsage(platformLicense.id, result.count);
            } catch (licenseError) {
                logger.error("Failed to update platform license asset count after bulk create", {
                    error: licenseError.message,
                    count: result.count
                });
            }
        }
        return res.status(201).json({
            message: "Assets created successfully",
            count: result.count,
            assets: result.assets
        });
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to bulk create assets", {
            error: error.message,
            code: error.code
        });
        return res.status(status).json({ error: "Failed to bulk create assets", message: error.message });
    }
};

assetController.getAllAssets = async (req, res) => {
    const page = parseInt(req.query.page) || 0;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.search || '';
    try {
        const result = await assetService.getAllAssets(page, limit, search);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to get all assets", {
            error: error.message,
            page: req?.query?.page,
            limit: req?.query?.limit,
            search: req?.query?.search
        });
        return res.status(status).json({ message: "Failed to get all assets", error: error.message });
    }
};
assetController.dataForOtherServices = async (req, res) => {
    const ip_address = req.query.ip;
    try {
        const result = await assetService.dataForOtherServices(ip_address);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to get data for other services", {
            error: error.message,
            ip_address: ip_address
        });
        return res.status(status).json({ message: "Failed to get data for other services", error: error.message });
    }
};
assetController.importAssets = async (req, res) => {
    const file = req.file;
    try {
        if (!file) {
            return res.status(400).json({ message: "CSV file is required" });
        }
        const result = await assetService.importAssets(file);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to import assets", {
            error: error.message,
            file: file
        });
        return res.status(status).json({ message: "Failed to import assets", error: error.message });
    }
};
assetController.deleteAsset = async (req, res) => {
    const assetIds = req.body.asset_ids;
    try {
        const platformLicense = await getActivePlatformLicense();
        const result = await assetService.deleteAsset(assetIds);
        const deletedCount = Array.isArray(result) ? result.length : 0;
        if (deletedCount > 0 && platformLicense?.id) {
            try {
                await adjustPlatformAssetUsage(platformLicense.id, -deletedCount);
            } catch (licenseError) {
                logger.error("Failed to update platform license asset count after delete", {
                    error: licenseError.message,
                    deleted_count: deletedCount
                });
            }
        }
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to delete assets", {
            error: error.message,
            asset_ids: assetIds
        });
        return res.status(status).json({ message: "Failed to delete assets", error: error.message });
    }
};

assetController.updateAsset = async (req, res) => {
    const assetId = req.params.asset_id;
    const assetData = req.body;
    try {
        const result = await assetService.updateAsset(assetId, assetData);
        return res.status(200).json(result);
    } catch (error) {
        const status = error.status || 500;
        logger.error("Failed to update asset", {
            error: error.message,
            asset_id: assetId,
            asset_name: assetData.asset_name,
            user_name: assetData.user_name,
            ip_address: assetData.ip_address,
            mac_address: assetData.mac_address,
            asset_type: assetData.asset_type,
            operating_system: assetData.operating_system,
            protocol: assetData.protocol
        });
        return res.status(status).json({ message: "Failed to update asset", error: error.message });
    }
};
module.exports = assetController;