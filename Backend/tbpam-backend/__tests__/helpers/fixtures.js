import { query } from '../../src/config/db.js';
import { markerId, makeTenantUuid } from './testDb.js';

// Inserts a guacamole_entity + (optional) guacamole_user row tagged with a
// test marker; returns { entityId, name }.
export const makeGuacUserEntity = async (overrides = {}) => {
  const name = overrides.name || markerId('user');
  const { rows } = await query(
    `INSERT INTO guacamole_entity (name, type) VALUES ($1, 'USER') RETURNING entity_id`,
    [name],
    { isWrite: true }
  );
  const entityId = rows[0].entity_id;

  // password columns are NOT NULL; insert dummy values (rows are test-only and
  // will be cleaned up by cleanupTestData).
  await query(
    `INSERT INTO guacamole_user (entity_id, password_hash, password_salt, password_date)
     VALUES ($1, decode('00','hex'), decode('00','hex'), NOW())`,
    [entityId],
    { isWrite: true }
  ).catch(() => {});

  return { entityId, name };
};

export const makeGuacUserGroupEntity = async (overrides = {}) => {
  const identifier = overrides.identifier || markerId('ug');
  const { rows } = await query(
    `INSERT INTO guacamole_entity (name, type) VALUES ($1, 'USER_GROUP') RETURNING entity_id`,
    [identifier],
    { isWrite: true }
  );
  const entityId = rows[0].entity_id;

  const ug = await query(
    `INSERT INTO guacamole_user_group (entity_id) VALUES ($1) RETURNING user_group_id`,
    [entityId],
    { isWrite: true }
  );
  return { entityId, userGroupId: ug.rows[0].user_group_id, identifier };
};

export const makeGuacConnection = async (overrides = {}) => {
  const name = overrides.name || markerId('conn');
  const protocol = overrides.protocol || 'ssh';
  const { rows } = await query(
    `INSERT INTO guacamole_connection (connection_name, protocol) VALUES ($1, $2) RETURNING connection_id`,
    [name, protocol],
    { isWrite: true }
  );
  return { connectionId: rows[0].connection_id, name };
};

export const makeGuacConnectionGroup = async (overrides = {}) => {
  const name = overrides.name || markerId('cg');
  const type = overrides.type || 'ORGANIZATIONAL';
  const { rows } = await query(
    `INSERT INTO guacamole_connection_group (connection_group_name, type) VALUES ($1, $2) RETURNING connection_group_id`,
    [name, type],
    { isWrite: true }
  );
  return { connectionGroupId: rows[0].connection_group_id, name };
};

// Creates a tenant-maps bundle: a user + user-group + connection + connection-group
// each mapped to the same tenant UUID.
export const makeTenantBundle = async ({ tenantId, isRoot = false } = {}) => {
  const tid = tenantId || makeTenantUuid();

  const user = await makeGuacUserEntity();
  const ug = await makeGuacUserGroupEntity();
  const conn = await makeGuacConnection();
  const cg = await makeGuacConnectionGroup();

  await query(
    `INSERT INTO tbpam_tenant_user_map (tenant_id, entity_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [tid, user.entityId],
    { isWrite: true }
  );
  await query(
    `INSERT INTO tbpam_tenant_user_group_map (tenant_id, user_group_id, is_tenant_root) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [tid, ug.userGroupId, isRoot],
    { isWrite: true }
  );
  await query(
    `INSERT INTO tbpam_tenant_connection_map (tenant_id, connection_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [tid, conn.connectionId],
    { isWrite: true }
  );
  await query(
    `INSERT INTO tbpam_tenant_connection_group_map (tenant_id, connection_group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [tid, cg.connectionGroupId],
    { isWrite: true }
  );

  return { tenantId: tid, user, userGroup: ug, connection: conn, connectionGroup: cg };
};

export { makeTenantUuid, markerId };
