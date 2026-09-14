const { query } = require('../database/db');
const { getPrimaryDatabase } = require('../config/ha_config');
const encryptData = require('../utils/encryptData');
const { createPagination } = require('../utils/pagination');
const csvParser = require('../utils/csvParser');
const assetService = {};

const REQUIRED_ASSET_FIELDS = ['asset_name', 'user_name', 'ip_address', 'asset_type', 'password'];

function pickAssetRow(raw = {}) {
    return {
        asset_id: raw.asset_id ?? raw.assetId ?? null,
        asset_name: raw.asset_name ?? raw.assetName,
        user_name: raw.user_name ?? raw.userName,
        ip_address: raw.ip_address ?? raw.ipAddress,
        mac_address: raw.mac_address ?? raw.macAddress ?? null,
        asset_type: raw.asset_type ?? raw.assetType,
        password: raw.password,
        operating_system: raw.operating_system ?? raw.operatingSystem ?? null,
        protocol: raw.protocol ?? null,
        last_seen_at: raw.last_seen_at ?? raw.lastSeenAt ?? null,
        created_at: raw.created_at ?? raw.createdAt ?? null,
        updated_at: raw.updated_at ?? raw.updatedAt ?? null
    };
}

function validateBulkRow(row, index) {
    for (const key of REQUIRED_ASSET_FIELDS) {
        if (row[key] === undefined || row[key] === null || String(row[key]).trim() === '') {
            const err = new Error(`Row ${index}: missing required field "${key}"`);
            err.status = 400;
            throw err;
        }
    }
}

assetService.bulkCreateAssets = async (assetsInput) => {
    const list = Array.isArray(assetsInput) ? assetsInput : assetsInput?.assets;
    if (!Array.isArray(list) || list.length === 0) {
        const err = new Error('Request body must include a non-empty "assets" array');
        err.status = 400;
        throw err;
    }

    const pool = await getPrimaryDatabase();
    if (!pool) {
        const err = new Error('Database pool is not available');
        err.status = 503;
        throw err;
    }

    const client = await pool.connect();
    const inserted = [];

    const insertSql = `
        INSERT INTO cybersio_assets (
            asset_id,
            asset_name,
            user_name,
            ip_address,
            mac_address,
            asset_type,
            password,
            operating_system,
            protocol,
            last_seen_at,
            created_at,
            updated_at
        ) VALUES (
            COALESCE($1::uuid, gen_random_uuid()),
            $2,
            $3,
            $4::inet,
            $5,
            $6,
            $7,
            $8,
            $9,
            $10,
            COALESCE($11::timestamp, CURRENT_TIMESTAMP),
            COALESCE($12::timestamp, CURRENT_TIMESTAMP)
        )
        RETURNING *
    `;

    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;

        for (let i = 0; i < list.length; i++) {
            const row = pickAssetRow(list[i]);
            validateBulkRow(row, i);

            const encryptedPassword = encryptData.encrypt(row.password);
            const params = [
                row.asset_id,
                row.asset_name,
                row.user_name,
                row.ip_address,
                row.mac_address,
                row.asset_type,
                encryptedPassword,
                row.operating_system,
                row.protocol,
                row.last_seen_at,
                row.created_at,
                row.updated_at
            ];

            const res = await client.query(insertSql, params);
            inserted.push(res.rows[0]);
        }

        await client.query('COMMIT');
        return { assets: inserted, count: inserted.length };
    } catch (e) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (_) {
                /* ignore rollback errors */
            }
        }
        if (!e.status) {
            e.status = e.code && String(e.code).startsWith('23') ? 409 : 500;
        }
        throw e;
    } finally {
        client.release();
    }
};

assetService.createAsset = async (assetData) => {
    const { asset_name, user_name, ip_address, mac_address, asset_type, password, operating_system, protocol } = assetData;
    if (!asset_name || !user_name || !ip_address || !asset_type || !password) {
        const error = new Error('Missing required fields');
        error.status = 400;
        throw error;
    }
    const encryptedPassword = encryptData.encrypt(password);
    const asset = await query(
        `INSERT INTO cybersio_assets (asset_name, user_name, ip_address, mac_address, asset_type, password, operating_system, protocol) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [asset_name, user_name, ip_address, mac_address, asset_type, encryptedPassword, operating_system, protocol]
    );
    return asset;
};
assetService.getAllAssets = async (page, limit, search) => {
    const offset = page * limit;
    const assets = await query(
        `SELECT * FROM cybersio_assets
         WHERE
           asset_name ILIKE $1 OR
           user_name ILIKE $1 OR
           ip_address::TEXT ILIKE $1 OR
           mac_address ILIKE $1 OR
           asset_type ILIKE $1
         LIMIT $2 OFFSET $3`,
        [`%${search}%`, limit, offset]
    );
    const total = await query(
        `SELECT COUNT(*) FROM cybersio_assets
         WHERE
           asset_name ILIKE $1 OR
           user_name ILIKE $1 OR
           ip_address::TEXT ILIKE $1 OR
           mac_address ILIKE $1 OR
           asset_type ILIKE $1`,
        [`%${search}%`]
    );
    const pagination = createPagination({
        page,
        limit,
        total: parseInt(total.rows[0].count, 10)
    });
    return { data: assets.rows, pagination };

};
assetService.dataForOtherServices = async (ip_address) => {
    const result = await query(
        `SELECT user_name, ip_address, password FROM cybersio_assets WHERE ip_address = $1`,
        [ip_address]
    );

    if (result.rows.length === 0) {
        throw new Error("Asset not found");
    }

    const asset = result.rows[0];

    const decryptedPassword = encryptData.decrypt(asset.password);
    const data = {
        user_name: asset.user_name,
        ip_address: asset.ip_address,
        password: decryptedPassword
    };

    return data;
};
assetService.deleteAsset = async (assetIds = []) => {
    if (assetIds.length === 0) {
        throw new Error("Asset IDs are required");
    }
    const result = await query(
        `DELETE FROM cybersio_assets WHERE asset_id = ANY($1) RETURNING *`,
        [assetIds]
    );
    return result.rows;
};
assetService.importAssets = async (file) => {
    const data = await csvParser.parseCsvFile(file);
    return data;
};

assetService.updateAsset = async (assetId, assetData) => {
    const { asset_name, user_name, ip_address, mac_address, asset_type, password, operating_system, protocol } = assetData;
  
    let queryText;
    let values;
  
    if (password) {
      const encryptedPassword = encryptData.encrypt(password);
  
      queryText = `
        UPDATE cybersio_assets 
        SET asset_name = $1,
            user_name = $2,
            ip_address = $3,
            mac_address = $4,
            asset_type = $5,
            password = $6,
            operating_system = $7,
            protocol = $8
        WHERE asset_id = $9
        RETURNING *;
      `;
  
      values = [
        asset_name,
        user_name,
        ip_address,
        mac_address,
        asset_type,
        encryptedPassword,
        operating_system,
        protocol,
        assetId
      ];
  
    } else {
      queryText = `
        UPDATE cybersio_assets 
        SET asset_name = $1,
            user_name = $2,
            ip_address = $3,
            mac_address = $4,
            asset_type = $5,
            operating_system = $6,
            protocol = $7
        WHERE asset_id = $8
        RETURNING *;
      `;
  
      values = [
        asset_name,
        user_name,
        ip_address,
        mac_address,
        asset_type,
        operating_system,
        protocol,
        assetId
      ];
    }
  
    const result = await query(queryText, values);
    return result.rows[0];
  };
module.exports = assetService;