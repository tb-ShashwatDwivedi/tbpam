const { query } = require('../database/db');

async function getProfiles(profileName, productName) {
  let sql = `
    SELECT
      profile_id,
      profile_name,
      profile_description,
      product_name,
      created_at,
      updated_at
    FROM profile
  `;

  const filters = [];
  const params = [];

  if (profileName) {
    params.push(profileName);
    filters.push(`profile_name = $${params.length}`);
  }

  if (productName) {
    params.push(productName);
    filters.push(`product_name = $${params.length}`);
  }

  if (filters.length) {
    sql += ` WHERE ${filters.join(' AND ')}`;
  }

  sql += ' ORDER BY profile_id ASC';

  const result = await query(sql, params);
  return result.rows;
}

async function getProfileByIdAndProduct(profileId, productName) {
  const sql = `
    SELECT
      profile_id,
      profile_name,
      profile_description,
      product_name
    FROM profile
    WHERE profile_id = $1
      AND product_name = $2
    LIMIT 1
  `;

  const result = await query(sql, [profileId, productName]);
  return result.rows[0] || null;
}

async function mapUsersToProfile(userIds, profileId, productName) {
  const deduplicatedUserIds = [...new Set(userIds)];
  const profile = await getProfileByIdAndProduct(profileId, productName);

  if (!profile) {
    const err = new Error('Profile not found for the given profile_id and product_name');
    err.status = 404;
    throw err;
  }

  const deleteSql = `
    DELETE FROM profile_user_mapping pum
    USING profile p
    WHERE pum.profile_id = p.profile_id
      AND p.product_name = $1
      AND pum.user_id IN (
        SELECT uid::uuid
        FROM unnest($2::text[]) AS uid
      )
    RETURNING pum.user_id, pum.profile_id
  `;

  const deletedResult = await query(
    deleteSql,
    [productName, deduplicatedUserIds],
    { isWrite: true }
  );

  const insertSql = `
    INSERT INTO profile_user_mapping (
      user_id,
      profile_id
    )
    SELECT
      uid::uuid,
      $2::int
    FROM unnest($1::text[]) AS uid
    ON CONFLICT (user_id, profile_id) DO NOTHING
    RETURNING user_id, profile_id, created_at, updated_at
  `;

  const insertedResult = await query(
    insertSql,
    [deduplicatedUserIds, profileId],
    { isWrite: true }
  );

  return {
    profile,
    removed: deletedResult.rows,
    inserted: insertedResult.rows,
  };
}

async function unmapUsersFromProfile(userIds, profileId) {
  const deduplicatedUserIds = [...new Set(userIds)];
  const sql = `
    DELETE FROM profile_user_mapping
    WHERE profile_id = $2::int
      AND user_id IN (
        SELECT uid::uuid
        FROM unnest($1::text[]) AS uid
      )
    RETURNING user_id, profile_id
  `;

  const deletedResult = await query(sql, [deduplicatedUserIds, profileId], { isWrite: true });
  const deletedUserIdSet = new Set(deletedResult.rows.map((row) => row.user_id));
  const notMapped = deduplicatedUserIds.filter((userId) => !deletedUserIdSet.has(userId));

  return {
    deleted: deletedResult.rows,
    notMapped,
  };
}

function formatUserProfilesSummary(profiles) {
  return (profiles || []).map((profile) => ({
    profile_name: profile.profile_name,
    product_name: profile.product_name,
  }));
}

async function getUserProfilesSummary(userId) {
  if (!userId) {
    return [];
  }

  const profiles = await getProfilesByUserId(userId);
  return formatUserProfilesSummary(profiles);
}

async function getProfilesSummaryByUserIds(userIds) {
  const uniqueUserIds = [...new Set((userIds || []).filter(Boolean))];
  if (!uniqueUserIds.length) {
    return new Map();
  }

  const sql = `
    SELECT
      pum.user_id,
      p.profile_name,
      p.product_name
    FROM profile_user_mapping pum
    INNER JOIN profile p
      ON p.profile_id = pum.profile_id
    WHERE pum.user_id = ANY($1::uuid[])
    ORDER BY pum.user_id ASC, p.profile_id ASC
  `;

  const result = await query(sql, [uniqueUserIds]);
  const profilesByUserId = new Map();

  for (const row of result.rows) {
    if (!profilesByUserId.has(row.user_id)) {
      profilesByUserId.set(row.user_id, []);
    }

    profilesByUserId.get(row.user_id).push({
      profile_name: row.profile_name,
      product_name: row.product_name,
    });
  }

  return profilesByUserId;
}

async function getProfilesByUserId(userId) {
  const sql = `
    SELECT
      p.profile_id,
      p.profile_name,
      p.profile_description,
      p.product_name,
      pum.created_at AS mapped_at
    FROM profile_user_mapping pum
    INNER JOIN profile p
      ON p.profile_id = pum.profile_id
    WHERE pum.user_id = $1
    ORDER BY p.profile_id ASC
  `;

  const result = await query(sql, [userId]);
  return result.rows;
}

module.exports = {
  getProfiles,
  getProfileByIdAndProduct,
  mapUsersToProfile,
  unmapUsersFromProfile,
  getProfilesByUserId,
  getUserProfilesSummary,
  getProfilesSummaryByUserIds,
  formatUserProfilesSummary,
};
