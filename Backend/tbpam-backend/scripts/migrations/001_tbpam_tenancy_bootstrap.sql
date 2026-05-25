-- TBPAM multitenancy bootstrap migration (Plan 2, Task 10).
--
-- Preconditions:
--   * Plan 1 bootstrap has already run on the gateway DB so the 'default'
--     tenant UUID exists there.
--   * Plan 2 sidecar tables + tenant_id columns are in place (done by
--     db.js's createTable on TBPAM boot).
--
-- This script is idempotent (safe to run repeatedly) and additive only — it
-- never deletes data and never truncates tables. The default tenant UUID is
-- passed in as a psql variable:
--
--     psql ... -v default_tenant_id="'aaaaaaaa-...-aaaaaaaaaaaa'" \
--              -f 001_tbpam_tenancy_bootstrap.sql
--
-- Progress is checkpointed into tbpam_backfill_progress so partial runs can
-- resume.

BEGIN;

-- Guard: the caller MUST pass :default_tenant_id.
DO $$
BEGIN
    IF :'default_tenant_id' IS NULL OR :'default_tenant_id' = '' THEN
        RAISE EXCEPTION 'default_tenant_id is required (psql -v default_tenant_id="''...''")';
    END IF;
END $$;

-- 1. Backfill tenant_id on every TBPAM-owned table. WHERE tenant_id IS NULL
--    keeps it idempotent and additive.
DO $body$
DECLARE
    _tid UUID := :'default_tenant_id'::uuid;
    _tables TEXT[] := ARRAY[
        'login_logs', 'live_monitoring_keys', 'command_groups', 'acl_policy',
        'command_logs', 'syslog_configuration', 'notification_settings',
        'notification_rules', 'notification_events', 'itsm_ticket_details',
        'itsm_permission_schedules', 'account_discovery', 'report_schedules',
        'report_history', 'script_manager', 'script_execution'
    ];
    _t TEXT;
BEGIN
    FOREACH _t IN ARRAY _tables LOOP
        EXECUTE format(
            'UPDATE %I SET tenant_id = $1 WHERE tenant_id IS NULL', _t
        ) USING _tid;
    END LOOP;
END
$body$;

INSERT INTO tbpam_backfill_progress (step_name, details)
VALUES (
    'tenant_id_backfill_owned_tables',
    jsonb_build_object('default_tenant_id', :'default_tenant_id')
)
ON CONFLICT (step_name) DO UPDATE
    SET completed_at = CURRENT_TIMESTAMP, details = EXCLUDED.details;

-- 2. Create the default tenant's root user-group if it doesn't exist yet, and
--    map it as is_tenant_root. Mirrors ensureTenantRootGroup() for the
--    bootstrap case.
DO $body$
DECLARE
    _tid UUID := :'default_tenant_id'::uuid;
    _name TEXT := 'tenant::default::root';
    _entity_id INT;
    _ug_id INT;
BEGIN
    IF EXISTS (
        SELECT 1 FROM tbpam_tenant_user_group_map
        WHERE tenant_id = _tid AND is_tenant_root = TRUE
    ) THEN
        RETURN;
    END IF;

    -- Look up the entity and user_group independently so an orphaned entity
    -- (present without a matching user_group row, e.g. from a prior partial
    -- cleanup) doesn't cause a duplicate-key error on INSERT.
    SELECT entity_id INTO _entity_id
      FROM guacamole_entity
     WHERE name = _name AND type = 'USER_GROUP'
     LIMIT 1;

    IF _entity_id IS NULL THEN
        INSERT INTO guacamole_entity (name, type)
        VALUES (_name, 'USER_GROUP')
        RETURNING entity_id INTO _entity_id;
    END IF;

    SELECT user_group_id INTO _ug_id
      FROM guacamole_user_group
     WHERE entity_id = _entity_id
     LIMIT 1;

    IF _ug_id IS NULL THEN
        INSERT INTO guacamole_user_group (entity_id)
        VALUES (_entity_id)
        RETURNING user_group_id INTO _ug_id;
    END IF;

    INSERT INTO tbpam_tenant_user_group_map (tenant_id, user_group_id, is_tenant_root)
    VALUES (_tid, _ug_id, TRUE)
    ON CONFLICT (user_group_id) DO UPDATE
        SET tenant_id = EXCLUDED.tenant_id, is_tenant_root = TRUE;
END
$body$;

INSERT INTO tbpam_backfill_progress (step_name, details)
VALUES ('tenant_root_group_default', jsonb_build_object('default_tenant_id', :'default_tenant_id'))
ON CONFLICT (step_name) DO UPDATE
    SET completed_at = CURRENT_TIMESTAMP, details = EXCLUDED.details;

-- 3. Backfill sidecar maps for every existing Guac entity that hasn't been
--    mapped yet. Everything pre-tenancy belongs to the default tenant.
INSERT INTO tbpam_tenant_user_map (tenant_id, entity_id)
SELECT :'default_tenant_id'::uuid, ge.entity_id
  FROM guacamole_entity ge
  JOIN guacamole_user gu ON gu.entity_id = ge.entity_id
 WHERE ge.type = 'USER'
   AND NOT EXISTS (SELECT 1 FROM tbpam_tenant_user_map m WHERE m.entity_id = ge.entity_id)
ON CONFLICT DO NOTHING;

INSERT INTO tbpam_tenant_user_group_map (tenant_id, user_group_id, is_tenant_root)
SELECT :'default_tenant_id'::uuid, ug.user_group_id, FALSE
  FROM guacamole_user_group ug
 WHERE NOT EXISTS (SELECT 1 FROM tbpam_tenant_user_group_map m WHERE m.user_group_id = ug.user_group_id)
ON CONFLICT DO NOTHING;

INSERT INTO tbpam_tenant_connection_map (tenant_id, connection_id)
SELECT :'default_tenant_id'::uuid, gc.connection_id
  FROM guacamole_connection gc
 WHERE NOT EXISTS (SELECT 1 FROM tbpam_tenant_connection_map m WHERE m.connection_id = gc.connection_id)
ON CONFLICT DO NOTHING;

INSERT INTO tbpam_tenant_connection_group_map (tenant_id, connection_group_id)
SELECT :'default_tenant_id'::uuid, gcg.connection_group_id
  FROM guacamole_connection_group gcg
 WHERE NOT EXISTS (SELECT 1 FROM tbpam_tenant_connection_group_map m WHERE m.connection_group_id = gcg.connection_group_id)
ON CONFLICT DO NOTHING;

INSERT INTO tbpam_backfill_progress (step_name, details)
VALUES ('guac_sidecar_maps_default', jsonb_build_object('default_tenant_id', :'default_tenant_id'))
ON CONFLICT (step_name) DO UPDATE
    SET completed_at = CURRENT_TIMESTAMP, details = EXCLUDED.details;

COMMIT;
