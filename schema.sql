--
-- PostgreSQL database dump
--

\restrict n5hd5NwcCHMmfIxartJzzEGZVjoKQr1pdy1blQpBpQgakbbnG26S6bh5qp3c9PT

-- Dumped from database version 18.1 (Ubuntu 18.1-1.pgdg24.04+2)
-- Dumped by pg_dump version 18.1 (Ubuntu 18.1-1.pgdg24.04+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: guacamole_connection_group_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.guacamole_connection_group_type AS ENUM (
    'ORGANIZATIONAL',
    'BALANCING'
);


ALTER TYPE public.guacamole_connection_group_type OWNER TO postgres;

--
-- Name: guacamole_entity_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.guacamole_entity_type AS ENUM (
    'USER',
    'USER_GROUP'
);


ALTER TYPE public.guacamole_entity_type OWNER TO postgres;

--
-- Name: guacamole_object_permission_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.guacamole_object_permission_type AS ENUM (
    'READ',
    'UPDATE',
    'DELETE',
    'ADMINISTER'
);


ALTER TYPE public.guacamole_object_permission_type OWNER TO postgres;

--
-- Name: guacamole_proxy_encryption_method; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.guacamole_proxy_encryption_method AS ENUM (
    'NONE',
    'SSL'
);


ALTER TYPE public.guacamole_proxy_encryption_method OWNER TO postgres;

--
-- Name: guacamole_system_permission_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.guacamole_system_permission_type AS ENUM (
    'CREATE_CONNECTION',
    'CREATE_CONNECTION_GROUP',
    'CREATE_SHARING_PROFILE',
    'CREATE_USER',
    'CREATE_USER_GROUP',
    'AUDIT',
    'ADMINISTER'
);


ALTER TYPE public.guacamole_system_permission_type OWNER TO postgres;

--
-- Name: migrate_existing_connections_to_auth_modes(); Type: FUNCTION; Schema: public; Owner: tbpam
--

CREATE FUNCTION public.migrate_existing_connections_to_auth_modes() RETURNS TABLE(connection_id integer, connection_name character varying, detected_mode character varying)
    LANGUAGE plpgsql
    AS $_$
BEGIN
    RETURN QUERY
    WITH connection_analysis AS (
        SELECT 
            c.connection_id,
            c.connection_name,
            MAX(CASE WHEN cp.parameter_name = 'username' THEN cp.parameter_value END) as username,
            MAX(CASE WHEN cp.parameter_name = 'password' THEN cp.parameter_value END) as password,
            (CASE
                -- Detect vault mode (has tbpam tokens)
                WHEN MAX(CASE WHEN cp.parameter_name = 'username' THEN cp.parameter_value END) LIKE '%${tbpam_username}%'
                  OR MAX(CASE WHEN cp.parameter_name = 'password' THEN cp.parameter_value END) LIKE '%${tbpam_password}%'
                THEN 'vault'
                
                -- Detect domain mode (has GUAC_USERNAME or @ symbol)
                WHEN MAX(CASE WHEN cp.parameter_name = 'username' THEN cp.parameter_value END) LIKE '%${GUAC_USERNAME}%'
                  OR MAX(CASE WHEN cp.parameter_name = 'username' THEN cp.parameter_value END) LIKE '%@%'
                THEN 'domain'
                
                -- Otherwise direct mode
                ELSE 'direct'
            END)::VARCHAR as detected_auth_mode
        FROM guacamole_connection c
        LEFT JOIN guacamole_connection_parameter cp ON c.connection_id = cp.connection_id
        WHERE c.protocol = 'ssh'
        GROUP BY c.connection_id, c.connection_name
    )
    SELECT 
        ca.connection_id,
        ca.connection_name,
        ca.detected_auth_mode
    FROM connection_analysis ca
    WHERE NOT EXISTS (
        SELECT 1 FROM guacamole_connection_attribute gca
        WHERE gca.connection_id = ca.connection_id
        AND gca.attribute_name = 'auth-mode'
    );
END;
$_$;


ALTER FUNCTION public.migrate_existing_connections_to_auth_modes() OWNER TO tbpam;

--
-- Name: set_connection_auth_mode(integer, character varying, character varying); Type: FUNCTION; Schema: public; Owner: tbpam
--

CREATE FUNCTION public.set_connection_auth_mode(p_connection_id integer, p_auth_mode character varying, p_domain_suffix character varying DEFAULT NULL::character varying) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- Validate auth mode
    IF p_auth_mode NOT IN ('vault', 'domain', 'direct') THEN
        RAISE EXCEPTION 'Invalid auth_mode: %. Must be vault, domain, or direct', p_auth_mode;
    END IF;
    
    -- Insert or update auth-mode attribute
    INSERT INTO guacamole_connection_attribute (connection_id, attribute_name, attribute_value)
    VALUES (p_connection_id, 'auth-mode', p_auth_mode)
    ON CONFLICT (connection_id, attribute_name) 
    DO UPDATE SET attribute_value = EXCLUDED.attribute_value;
    
    -- If domain mode and domain suffix provided, set it
    IF p_auth_mode = 'domain' AND p_domain_suffix IS NOT NULL THEN
        INSERT INTO guacamole_connection_attribute (connection_id, attribute_name, attribute_value)
        VALUES (p_connection_id, 'domain-suffix', p_domain_suffix)
        ON CONFLICT (connection_id, attribute_name) 
        DO UPDATE SET attribute_value = EXCLUDED.attribute_value;
    END IF;
    
    RAISE NOTICE 'Set auth-mode to % for connection %', p_auth_mode, p_connection_id;
END;
$$;


ALTER FUNCTION public.set_connection_auth_mode(p_connection_id integer, p_auth_mode character varying, p_domain_suffix character varying) OWNER TO tbpam;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: account_discovery; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.account_discovery (
    id integer NOT NULL,
    asset_hostname character varying(255),
    asset_ip character varying(45) NOT NULL,
    username character varying(255) NOT NULL,
    last_login text,
    last_login_ip character varying(45),
    last_login_time timestamp with time zone,
    passwd_change_date integer,
    passwd_expiry integer,
    user_groups text,
    sudoers text,
    authorized_keys text,
    discovered_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    discovery_run_id character varying(100),
    tenant_id uuid
);


ALTER TABLE public.account_discovery OWNER TO tbpam;

--
-- Name: account_discovery_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.account_discovery_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.account_discovery_id_seq OWNER TO tbpam;

--
-- Name: account_discovery_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.account_discovery_id_seq OWNED BY public.account_discovery.id;


--
-- Name: acl_policy; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.acl_policy (
    id integer NOT NULL,
    policy_name character varying(255) NOT NULL,
    description text,
    protocol character varying(50),
    priority integer DEFAULT 1,
    default_action character varying(10) DEFAULT 'deny'::character varying,
    status boolean DEFAULT true,
    stop_evaluation_on_match boolean DEFAULT false,
    custom_deny_message text,
    users jsonb DEFAULT '[]'::jsonb,
    devices jsonb DEFAULT '[]'::jsonb,
    command_groups jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    connection_ips jsonb DEFAULT '[]'::jsonb,
    blocked_message text,
    tenant_id uuid,
    CONSTRAINT acl_policy_default_action_check CHECK (((default_action)::text = ANY ((ARRAY['allow'::character varying, 'deny'::character varying])::text[])))
);


ALTER TABLE public.acl_policy OWNER TO tbpam;

--
-- Name: acl_policy_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.acl_policy_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.acl_policy_id_seq OWNER TO tbpam;

--
-- Name: acl_policy_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.acl_policy_id_seq OWNED BY public.acl_policy.id;


--
-- Name: asset_request_workflow_logs; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.asset_request_workflow_logs (
    id integer NOT NULL,
    request_id integer NOT NULL,
    previous_status character varying(20),
    new_status character varying(20) NOT NULL,
    action character varying(50) NOT NULL,
    acted_by_username character varying(255) NOT NULL,
    acted_by_role character varying(255),
    comments text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT asset_request_workflow_logs_new_status_check CHECK (((new_status)::text = ANY ((ARRAY['hold'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


ALTER TABLE public.asset_request_workflow_logs OWNER TO tbpam;

--
-- Name: asset_request_workflow_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.asset_request_workflow_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.asset_request_workflow_logs_id_seq OWNER TO tbpam;

--
-- Name: asset_request_workflow_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.asset_request_workflow_logs_id_seq OWNED BY public.asset_request_workflow_logs.id;


--
-- Name: asset_requests; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.asset_requests (
    id integer NOT NULL,
    asset_id character varying(50) NOT NULL,
    asset_name character varying(255) NOT NULL,
    description text NOT NULL,
    username character varying(255),
    role character varying(255),
    type character varying(20) DEFAULT 'Asset'::character varying NOT NULL,
    command text,
    start_date timestamp with time zone NOT NULL,
    end_date timestamp with time zone NOT NULL,
    priority character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT asset_requests_priority_check CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'medium'::character varying, 'high'::character varying])::text[]))),
    CONSTRAINT asset_requests_status_check CHECK (((status)::text = ANY ((ARRAY['hold'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[]))),
    CONSTRAINT asset_requests_type_check CHECK (((type)::text = ANY ((ARRAY['Asset'::character varying, 'Command'::character varying])::text[])))
);


ALTER TABLE public.asset_requests OWNER TO tbpam;

--
-- Name: asset_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.asset_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.asset_requests_id_seq OWNER TO tbpam;

--
-- Name: asset_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.asset_requests_id_seq OWNED BY public.asset_requests.id;


--
-- Name: command_groups; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.command_groups (
    id integer NOT NULL,
    group_name character varying(255) NOT NULL,
    group_description character varying(255),
    status boolean DEFAULT true,
    command_list jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid
);


ALTER TABLE public.command_groups OWNER TO tbpam;

--
-- Name: command_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.command_groups_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.command_groups_id_seq OWNER TO tbpam;

--
-- Name: command_groups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.command_groups_id_seq OWNED BY public.command_groups.id;


--
-- Name: command_logs; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.command_logs (
    id integer NOT NULL,
    "timestamp" timestamp with time zone NOT NULL,
    asset_ip character varying(45) NOT NULL,
    connection_session_id character varying(255) NOT NULL,
    session_id character varying(500) NOT NULL,
    username character varying(255) NOT NULL,
    execution_path character varying(1000) DEFAULT 'unknown'::character varying,
    asset_username character varying(50) DEFAULT 'unknown'::character varying,
    command text NOT NULL,
    type character varying(20) NOT NULL,
    command_status character varying(50) DEFAULT 'executed'::character varying,
    exit_code integer,
    output text,
    error_message text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid,
    CONSTRAINT command_logs_type_check CHECK (((type)::text = ANY ((ARRAY['normal'::character varying, 'dangerous'::character varying, 'restricted'::character varying])::text[])))
);


ALTER TABLE public.command_logs OWNER TO tbpam;

--
-- Name: command_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.command_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.command_logs_id_seq OWNER TO tbpam;

--
-- Name: command_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.command_logs_id_seq OWNED BY public.command_logs.id;


--
-- Name: guacamole_connection; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection (
    connection_id integer NOT NULL,
    connection_name character varying(128) NOT NULL,
    parent_id integer,
    protocol character varying(32) NOT NULL,
    max_connections integer,
    max_connections_per_user integer,
    connection_weight integer,
    failover_only boolean DEFAULT false NOT NULL,
    proxy_port integer,
    proxy_hostname character varying(512),
    proxy_encryption_method public.guacamole_proxy_encryption_method
);


ALTER TABLE public.guacamole_connection OWNER TO postgres;

--
-- Name: guacamole_connection_attribute; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_attribute (
    connection_id integer NOT NULL,
    attribute_name character varying(128) NOT NULL,
    attribute_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_connection_attribute OWNER TO postgres;

--
-- Name: guacamole_connection_connection_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_connection_connection_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_connection_connection_id_seq OWNER TO postgres;

--
-- Name: guacamole_connection_connection_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_connection_connection_id_seq OWNED BY public.guacamole_connection.connection_id;


--
-- Name: guacamole_connection_group; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_group (
    connection_group_id integer NOT NULL,
    parent_id integer,
    connection_group_name character varying(128) NOT NULL,
    type public.guacamole_connection_group_type DEFAULT 'ORGANIZATIONAL'::public.guacamole_connection_group_type NOT NULL,
    max_connections integer,
    max_connections_per_user integer,
    enable_session_affinity boolean DEFAULT false NOT NULL
);


ALTER TABLE public.guacamole_connection_group OWNER TO postgres;

--
-- Name: guacamole_connection_group_attribute; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_group_attribute (
    connection_group_id integer CONSTRAINT guacamole_connection_group_attribu_connection_group_id_not_null NOT NULL,
    attribute_name character varying(128) NOT NULL,
    attribute_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_connection_group_attribute OWNER TO postgres;

--
-- Name: guacamole_connection_group_connection_group_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_connection_group_connection_group_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_connection_group_connection_group_id_seq OWNER TO postgres;

--
-- Name: guacamole_connection_group_connection_group_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_connection_group_connection_group_id_seq OWNED BY public.guacamole_connection_group.connection_group_id;


--
-- Name: guacamole_connection_group_permission; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_group_permission (
    entity_id integer NOT NULL,
    connection_group_id integer CONSTRAINT guacamole_connection_group_permiss_connection_group_id_not_null NOT NULL,
    permission public.guacamole_object_permission_type NOT NULL
);


ALTER TABLE public.guacamole_connection_group_permission OWNER TO postgres;

--
-- Name: guacamole_connection_history; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_history (
    history_id integer NOT NULL,
    user_id integer,
    username character varying(128) NOT NULL,
    remote_host character varying(256) DEFAULT NULL::character varying,
    connection_id integer,
    connection_name character varying(128) NOT NULL,
    sharing_profile_id integer,
    sharing_profile_name character varying(128) DEFAULT NULL::character varying,
    start_date timestamp with time zone NOT NULL,
    end_date timestamp with time zone
);


ALTER TABLE public.guacamole_connection_history OWNER TO postgres;

--
-- Name: guacamole_connection_history_history_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_connection_history_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_connection_history_history_id_seq OWNER TO postgres;

--
-- Name: guacamole_connection_history_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_connection_history_history_id_seq OWNED BY public.guacamole_connection_history.history_id;


--
-- Name: guacamole_connection_parameter; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_parameter (
    connection_id integer NOT NULL,
    parameter_name character varying(128) NOT NULL,
    parameter_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_connection_parameter OWNER TO postgres;

--
-- Name: guacamole_connection_permission; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_connection_permission (
    entity_id integer NOT NULL,
    connection_id integer NOT NULL,
    permission public.guacamole_object_permission_type NOT NULL
);


ALTER TABLE public.guacamole_connection_permission OWNER TO postgres;

--
-- Name: guacamole_entity; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_entity (
    entity_id integer NOT NULL,
    name character varying(128) NOT NULL,
    type public.guacamole_entity_type NOT NULL
);


ALTER TABLE public.guacamole_entity OWNER TO postgres;

--
-- Name: guacamole_entity_entity_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_entity_entity_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_entity_entity_id_seq OWNER TO postgres;

--
-- Name: guacamole_entity_entity_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_entity_entity_id_seq OWNED BY public.guacamole_entity.entity_id;


--
-- Name: guacamole_sftp_file_log; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.guacamole_sftp_file_log (
    log_id integer NOT NULL,
    username character varying(128) NOT NULL,
    remote_host character varying(256) DEFAULT NULL::character varying,
    connection_name character varying(128) DEFAULT NULL::character varying,
    transfer_type character varying(10) NOT NULL,
    filename text NOT NULL,
    status character varying(20) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    logged_at timestamp with time zone DEFAULT now() NOT NULL,
    file_size_bytes bigint DEFAULT 0 NOT NULL,
    CONSTRAINT guacamole_sftp_file_log_status_check CHECK (((status)::text = ANY ((ARRAY['STARTED'::character varying, 'COMPLETED'::character varying, 'FAILED'::character varying])::text[]))),
    CONSTRAINT guacamole_sftp_file_log_transfer_type_check CHECK (((transfer_type)::text = ANY ((ARRAY['UPLOAD'::character varying, 'DOWNLOAD'::character varying])::text[])))
);


ALTER TABLE public.guacamole_sftp_file_log OWNER TO tbpam;

--
-- Name: guacamole_sftp_file_log_log_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.guacamole_sftp_file_log_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_sftp_file_log_log_id_seq OWNER TO tbpam;

--
-- Name: guacamole_sftp_file_log_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.guacamole_sftp_file_log_log_id_seq OWNED BY public.guacamole_sftp_file_log.log_id;


--
-- Name: guacamole_sharing_profile; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_sharing_profile (
    sharing_profile_id integer NOT NULL,
    sharing_profile_name character varying(128) NOT NULL,
    primary_connection_id integer NOT NULL
);


ALTER TABLE public.guacamole_sharing_profile OWNER TO postgres;

--
-- Name: guacamole_sharing_profile_attribute; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_sharing_profile_attribute (
    sharing_profile_id integer NOT NULL,
    attribute_name character varying(128) NOT NULL,
    attribute_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_sharing_profile_attribute OWNER TO postgres;

--
-- Name: guacamole_sharing_profile_parameter; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_sharing_profile_parameter (
    sharing_profile_id integer NOT NULL,
    parameter_name character varying(128) NOT NULL,
    parameter_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_sharing_profile_parameter OWNER TO postgres;

--
-- Name: guacamole_sharing_profile_permission; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_sharing_profile_permission (
    entity_id integer NOT NULL,
    sharing_profile_id integer CONSTRAINT guacamole_sharing_profile_permissio_sharing_profile_id_not_null NOT NULL,
    permission public.guacamole_object_permission_type NOT NULL
);


ALTER TABLE public.guacamole_sharing_profile_permission OWNER TO postgres;

--
-- Name: guacamole_sharing_profile_sharing_profile_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_sharing_profile_sharing_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_sharing_profile_sharing_profile_id_seq OWNER TO postgres;

--
-- Name: guacamole_sharing_profile_sharing_profile_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_sharing_profile_sharing_profile_id_seq OWNED BY public.guacamole_sharing_profile.sharing_profile_id;


--
-- Name: guacamole_system_permission; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_system_permission (
    entity_id integer NOT NULL,
    permission public.guacamole_system_permission_type NOT NULL
);


ALTER TABLE public.guacamole_system_permission OWNER TO postgres;

--
-- Name: guacamole_user; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user (
    user_id integer NOT NULL,
    entity_id integer NOT NULL,
    password_hash bytea NOT NULL,
    password_salt bytea,
    password_date timestamp with time zone NOT NULL,
    disabled boolean DEFAULT false NOT NULL,
    expired boolean DEFAULT false NOT NULL,
    access_window_start time without time zone,
    access_window_end time without time zone,
    valid_from date,
    valid_until date,
    timezone character varying(64),
    full_name character varying(256),
    email_address character varying(256),
    organization character varying(256),
    organizational_role character varying(256)
);


ALTER TABLE public.guacamole_user OWNER TO postgres;

--
-- Name: guacamole_user_attribute; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_attribute (
    user_id integer NOT NULL,
    attribute_name character varying(128) NOT NULL,
    attribute_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_user_attribute OWNER TO postgres;

--
-- Name: guacamole_user_group; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_group (
    user_group_id integer NOT NULL,
    entity_id integer NOT NULL,
    disabled boolean DEFAULT false NOT NULL
);


ALTER TABLE public.guacamole_user_group OWNER TO postgres;

--
-- Name: guacamole_user_group_attribute; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_group_attribute (
    user_group_id integer NOT NULL,
    attribute_name character varying(128) NOT NULL,
    attribute_value character varying(4096) NOT NULL
);


ALTER TABLE public.guacamole_user_group_attribute OWNER TO postgres;

--
-- Name: guacamole_user_group_member; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_group_member (
    user_group_id integer NOT NULL,
    member_entity_id integer NOT NULL
);


ALTER TABLE public.guacamole_user_group_member OWNER TO postgres;

--
-- Name: guacamole_user_group_permission; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_group_permission (
    entity_id integer NOT NULL,
    affected_user_group_id integer NOT NULL,
    permission public.guacamole_object_permission_type NOT NULL
);


ALTER TABLE public.guacamole_user_group_permission OWNER TO postgres;

--
-- Name: guacamole_user_group_user_group_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_user_group_user_group_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_user_group_user_group_id_seq OWNER TO postgres;

--
-- Name: guacamole_user_group_user_group_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_user_group_user_group_id_seq OWNED BY public.guacamole_user_group.user_group_id;


--
-- Name: guacamole_user_history; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_history (
    history_id integer NOT NULL,
    user_id integer,
    username character varying(128) NOT NULL,
    remote_host character varying(256) DEFAULT NULL::character varying,
    start_date timestamp with time zone NOT NULL,
    end_date timestamp with time zone
);


ALTER TABLE public.guacamole_user_history OWNER TO postgres;

--
-- Name: guacamole_user_history_history_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_user_history_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_user_history_history_id_seq OWNER TO postgres;

--
-- Name: guacamole_user_history_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_user_history_history_id_seq OWNED BY public.guacamole_user_history.history_id;


--
-- Name: guacamole_user_password_history; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_password_history (
    password_history_id integer NOT NULL,
    user_id integer NOT NULL,
    password_hash bytea NOT NULL,
    password_salt bytea,
    password_date timestamp with time zone NOT NULL
);


ALTER TABLE public.guacamole_user_password_history OWNER TO postgres;

--
-- Name: guacamole_user_password_history_password_history_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_user_password_history_password_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_user_password_history_password_history_id_seq OWNER TO postgres;

--
-- Name: guacamole_user_password_history_password_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_user_password_history_password_history_id_seq OWNED BY public.guacamole_user_password_history.password_history_id;


--
-- Name: guacamole_user_permission; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.guacamole_user_permission (
    entity_id integer NOT NULL,
    affected_user_id integer NOT NULL,
    permission public.guacamole_object_permission_type NOT NULL
);


ALTER TABLE public.guacamole_user_permission OWNER TO postgres;

--
-- Name: guacamole_user_user_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.guacamole_user_user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.guacamole_user_user_id_seq OWNER TO postgres;

--
-- Name: guacamole_user_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.guacamole_user_user_id_seq OWNED BY public.guacamole_user.user_id;


--
-- Name: ip_reputation; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.ip_reputation (
    id integer NOT NULL,
    ip inet NOT NULL,
    reputation character varying(20) NOT NULL,
    score integer NOT NULL,
    source character varying(100) NOT NULL,
    last_seen timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    location jsonb,
    CONSTRAINT ip_reputation_reputation_check CHECK (((reputation)::text = ANY ((ARRAY['clean'::character varying, 'suspicious'::character varying, 'malicious'::character varying])::text[]))),
    CONSTRAINT ip_reputation_score_check CHECK (((score >= 0) AND (score <= 100)))
);


ALTER TABLE public.ip_reputation OWNER TO tbpam;

--
-- Name: ip_reputation_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.ip_reputation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ip_reputation_id_seq OWNER TO tbpam;

--
-- Name: ip_reputation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.ip_reputation_id_seq OWNED BY public.ip_reputation.id;


--
-- Name: itsm_permission_schedules; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.itsm_permission_schedules (
    id integer NOT NULL,
    ticket_id integer NOT NULL,
    username character varying(255) NOT NULL,
    connection_id character varying(50) NOT NULL,
    asset_name character varying(255) NOT NULL,
    grant_at timestamp with time zone NOT NULL,
    revoke_at timestamp with time zone NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    grant_executed boolean DEFAULT false,
    revoke_executed boolean DEFAULT false,
    error_message text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid,
    CONSTRAINT itsm_permission_schedules_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'granted'::character varying, 'revoked'::character varying, 'failed'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.itsm_permission_schedules OWNER TO tbpam;

--
-- Name: itsm_permission_schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.itsm_permission_schedules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.itsm_permission_schedules_id_seq OWNER TO tbpam;

--
-- Name: itsm_permission_schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.itsm_permission_schedules_id_seq OWNED BY public.itsm_permission_schedules.id;


--
-- Name: itsm_ticket_details; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.itsm_ticket_details (
    id integer NOT NULL,
    username character varying(255) NOT NULL,
    asset_name character varying(255) NOT NULL,
    asset_ip character varying(45) NOT NULL,
    start_time timestamp with time zone NOT NULL,
    end_time timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid
);


ALTER TABLE public.itsm_ticket_details OWNER TO tbpam;

--
-- Name: itsm_ticket_details_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.itsm_ticket_details_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.itsm_ticket_details_id_seq OWNER TO tbpam;

--
-- Name: itsm_ticket_details_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.itsm_ticket_details_id_seq OWNED BY public.itsm_ticket_details.id;


--
-- Name: live_monitoring_keys; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.live_monitoring_keys (
    id integer NOT NULL,
    session_id character varying(255) NOT NULL,
    monitoring_key text NOT NULL,
    sharing_profile_id character varying(255),
    sharing_profile_name character varying(255),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp with time zone DEFAULT (CURRENT_TIMESTAMP + '24:00:00'::interval),
    is_active boolean DEFAULT true,
    tenant_id uuid
);


ALTER TABLE public.live_monitoring_keys OWNER TO tbpam;

--
-- Name: live_monitoring_keys_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.live_monitoring_keys_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.live_monitoring_keys_id_seq OWNER TO tbpam;

--
-- Name: live_monitoring_keys_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.live_monitoring_keys_id_seq OWNED BY public.live_monitoring_keys.id;


--
-- Name: log_sync_state; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.log_sync_state (
    id integer NOT NULL,
    log_file character varying(255) NOT NULL,
    last_line_offset bigint DEFAULT 0 NOT NULL,
    last_synced_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.log_sync_state OWNER TO tbpam;

--
-- Name: log_sync_state_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.log_sync_state_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.log_sync_state_id_seq OWNER TO tbpam;

--
-- Name: log_sync_state_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.log_sync_state_id_seq OWNED BY public.log_sync_state.id;


--
-- Name: login_logs; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.login_logs (
    id integer NOT NULL,
    session_id character varying(255),
    username character varying(255) NOT NULL,
    login_time timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    logout_time timestamp with time zone,
    status character varying(50),
    private_ip character varying(255),
    public_ip character varying(255),
    location character varying(255),
    tenant_id uuid
);


ALTER TABLE public.login_logs OWNER TO tbpam;

--
-- Name: login_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.login_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.login_logs_id_seq OWNER TO tbpam;

--
-- Name: login_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.login_logs_id_seq OWNED BY public.login_logs.id;


--
-- Name: notification_events; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.notification_events (
    id integer NOT NULL,
    event_type character varying(100) NOT NULL,
    message text NOT NULL,
    context jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid
);


ALTER TABLE public.notification_events OWNER TO tbpam;

--
-- Name: notification_events_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.notification_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notification_events_id_seq OWNER TO tbpam;

--
-- Name: notification_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.notification_events_id_seq OWNED BY public.notification_events.id;


--
-- Name: notification_rules; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.notification_rules (
    id integer NOT NULL,
    rule_name character varying(255) NOT NULL,
    event_type character varying(100) NOT NULL,
    channels jsonb DEFAULT '["email"]'::jsonb NOT NULL,
    recipients jsonb DEFAULT '{}'::jsonb NOT NULL,
    filters jsonb DEFAULT '{}'::jsonb,
    enabled boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid
);


ALTER TABLE public.notification_rules OWNER TO tbpam;

--
-- Name: notification_rules_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.notification_rules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notification_rules_id_seq OWNER TO tbpam;

--
-- Name: notification_rules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.notification_rules_id_seq OWNED BY public.notification_rules.id;


--
-- Name: notification_settings; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.notification_settings (
    id integer NOT NULL,
    provider_type character varying(20) NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tenant_id uuid
);


ALTER TABLE public.notification_settings OWNER TO tbpam;

--
-- Name: notification_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.notification_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notification_settings_id_seq OWNER TO tbpam;

--
-- Name: notification_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.notification_settings_id_seq OWNED BY public.notification_settings.id;


--
-- Name: report_history; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.report_history (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    type character varying(100) NOT NULL,
    format character varying(20) DEFAULT 'PDF'::character varying NOT NULL,
    trigger character varying(20) DEFAULT 'On-demand'::character varying NOT NULL,
    status character varying(20) DEFAULT 'completed'::character varying NOT NULL,
    sent_to text,
    data_source character varying(100),
    date_range character varying(50),
    row_count integer DEFAULT 0 NOT NULL,
    generated_by character varying(100),
    schedule_id integer,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    tenant_id uuid
);


ALTER TABLE public.report_history OWNER TO tbpam;

--
-- Name: report_history_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.report_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.report_history_id_seq OWNER TO tbpam;

--
-- Name: report_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.report_history_id_seq OWNED BY public.report_history.id;


--
-- Name: report_schedules; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.report_schedules (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    type character varying(100) NOT NULL,
    format character varying(20) DEFAULT 'PDF'::character varying NOT NULL,
    frequency character varying(20) NOT NULL,
    run_time character varying(10) DEFAULT '08:00'::character varying NOT NULL,
    day_of_week character varying(20),
    day_of_month character varying(5),
    recipients jsonb DEFAULT '[]'::jsonb NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    next_run timestamp without time zone,
    created_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    data_source character varying(100),
    date_range character varying(50),
    tenant_id uuid
);


ALTER TABLE public.report_schedules OWNER TO tbpam;

--
-- Name: report_schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.report_schedules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.report_schedules_id_seq OWNER TO tbpam;

--
-- Name: report_schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.report_schedules_id_seq OWNED BY public.report_schedules.id;


--
-- Name: script_access_assets; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.script_access_assets (
    id integer NOT NULL,
    script_id integer,
    asset_id integer NOT NULL
);


ALTER TABLE public.script_access_assets OWNER TO tbpam;

--
-- Name: script_access_assets_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.script_access_assets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.script_access_assets_id_seq OWNER TO tbpam;

--
-- Name: script_access_assets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.script_access_assets_id_seq OWNED BY public.script_access_assets.id;


--
-- Name: script_execution; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.script_execution (
    id integer NOT NULL,
    execution_group_id uuid NOT NULL,
    script_id integer,
    initiated_by character varying(255) NOT NULL,
    asset_id integer NOT NULL,
    status character varying(50) NOT NULL,
    output text,
    duration integer,
    executed_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.script_execution OWNER TO tbpam;

--
-- Name: script_execution_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.script_execution_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.script_execution_id_seq OWNER TO tbpam;

--
-- Name: script_execution_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.script_execution_id_seq OWNED BY public.script_execution.id;


--
-- Name: script_manager; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.script_manager (
    id integer NOT NULL,
    username character varying(255) NOT NULL,
    script_name character varying(255) NOT NULL,
    type character varying(100) NOT NULL,
    tags text[],
    description text,
    script_content text,
    created_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.script_manager OWNER TO tbpam;

--
-- Name: script_manager_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.script_manager_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.script_manager_id_seq OWNER TO tbpam;

--
-- Name: script_manager_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.script_manager_id_seq OWNED BY public.script_manager.id;


--
-- Name: sync_state; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.sync_state (
    key character varying(100) NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.sync_state OWNER TO tbpam;

--
-- Name: syslog_configuration; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.syslog_configuration (
    id integer NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    tenant_id uuid
);


ALTER TABLE public.syslog_configuration OWNER TO tbpam;

--
-- Name: syslog_configuration_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.syslog_configuration_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.syslog_configuration_id_seq OWNER TO tbpam;

--
-- Name: syslog_configuration_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.syslog_configuration_id_seq OWNED BY public.syslog_configuration.id;


--
-- Name: tbpam_backfill_progress; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tbpam_backfill_progress (
    step_name text NOT NULL,
    completed_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    details jsonb DEFAULT '{}'::jsonb
);


ALTER TABLE public.tbpam_backfill_progress OWNER TO tbpam;

--
-- Name: tbpam_tenant_connection_group_map; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tbpam_tenant_connection_group_map (
    id integer NOT NULL,
    tenant_id uuid NOT NULL,
    connection_group_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.tbpam_tenant_connection_group_map OWNER TO tbpam;

--
-- Name: tbpam_tenant_connection_group_map_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.tbpam_tenant_connection_group_map_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tbpam_tenant_connection_group_map_id_seq OWNER TO tbpam;

--
-- Name: tbpam_tenant_connection_group_map_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.tbpam_tenant_connection_group_map_id_seq OWNED BY public.tbpam_tenant_connection_group_map.id;


--
-- Name: tbpam_tenant_connection_map; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tbpam_tenant_connection_map (
    id integer NOT NULL,
    tenant_id uuid NOT NULL,
    connection_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.tbpam_tenant_connection_map OWNER TO tbpam;

--
-- Name: tbpam_tenant_connection_map_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.tbpam_tenant_connection_map_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tbpam_tenant_connection_map_id_seq OWNER TO tbpam;

--
-- Name: tbpam_tenant_connection_map_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.tbpam_tenant_connection_map_id_seq OWNED BY public.tbpam_tenant_connection_map.id;


--
-- Name: tbpam_tenant_user_group_map; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tbpam_tenant_user_group_map (
    id integer NOT NULL,
    tenant_id uuid NOT NULL,
    user_group_id integer NOT NULL,
    is_tenant_root boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.tbpam_tenant_user_group_map OWNER TO tbpam;

--
-- Name: tbpam_tenant_user_group_map_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.tbpam_tenant_user_group_map_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tbpam_tenant_user_group_map_id_seq OWNER TO tbpam;

--
-- Name: tbpam_tenant_user_group_map_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.tbpam_tenant_user_group_map_id_seq OWNED BY public.tbpam_tenant_user_group_map.id;


--
-- Name: tbpam_tenant_user_map; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tbpam_tenant_user_map (
    id integer NOT NULL,
    tenant_id uuid NOT NULL,
    entity_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.tbpam_tenant_user_map OWNER TO tbpam;

--
-- Name: tbpam_tenant_user_map_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.tbpam_tenant_user_map_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tbpam_tenant_user_map_id_seq OWNER TO tbpam;

--
-- Name: tbpam_tenant_user_map_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.tbpam_tenant_user_map_id_seq OWNED BY public.tbpam_tenant_user_map.id;


--
-- Name: tenant_audit_log; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tenant_audit_log (
    id integer NOT NULL,
    tenant_id uuid,
    target_tenant_id uuid,
    actor character varying(255) NOT NULL,
    actor_role character varying(50) DEFAULT 'user'::character varying NOT NULL,
    is_super_admin boolean DEFAULT false NOT NULL,
    action character varying(100) NOT NULL,
    resource text,
    enforcement_result character varying(20) NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT tenant_audit_log_enforcement_result_check CHECK (((enforcement_result)::text = ANY ((ARRAY['allowed'::character varying, 'denied'::character varying, 'shadow'::character varying])::text[])))
);


ALTER TABLE public.tenant_audit_log OWNER TO tbpam;

--
-- Name: tenant_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.tenant_audit_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tenant_audit_log_id_seq OWNER TO tbpam;

--
-- Name: tenant_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.tenant_audit_log_id_seq OWNED BY public.tenant_audit_log.id;


--
-- Name: tenant_guac_users; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tenant_guac_users (
    id integer NOT NULL,
    tenant_id uuid NOT NULL,
    guac_username character varying(255) NOT NULL
);


ALTER TABLE public.tenant_guac_users OWNER TO tbpam;

--
-- Name: tenant_guac_users_id_seq; Type: SEQUENCE; Schema: public; Owner: tbpam
--

CREATE SEQUENCE public.tenant_guac_users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tenant_guac_users_id_seq OWNER TO tbpam;

--
-- Name: tenant_guac_users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: tbpam
--

ALTER SEQUENCE public.tenant_guac_users_id_seq OWNED BY public.tenant_guac_users.id;


--
-- Name: tenants; Type: TABLE; Schema: public; Owner: tbpam
--

CREATE TABLE public.tenants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code character varying(64) NOT NULL,
    name character varying(255) NOT NULL,
    domain character varying(255),
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT tenants_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'suspended'::character varying])::text[])))
);


ALTER TABLE public.tenants OWNER TO tbpam;

--
-- Name: account_discovery id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.account_discovery ALTER COLUMN id SET DEFAULT nextval('public.account_discovery_id_seq'::regclass);


--
-- Name: acl_policy id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.acl_policy ALTER COLUMN id SET DEFAULT nextval('public.acl_policy_id_seq'::regclass);


--
-- Name: asset_request_workflow_logs id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.asset_request_workflow_logs ALTER COLUMN id SET DEFAULT nextval('public.asset_request_workflow_logs_id_seq'::regclass);


--
-- Name: asset_requests id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.asset_requests ALTER COLUMN id SET DEFAULT nextval('public.asset_requests_id_seq'::regclass);


--
-- Name: command_groups id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.command_groups ALTER COLUMN id SET DEFAULT nextval('public.command_groups_id_seq'::regclass);


--
-- Name: command_logs id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.command_logs ALTER COLUMN id SET DEFAULT nextval('public.command_logs_id_seq'::regclass);


--
-- Name: guacamole_connection connection_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection ALTER COLUMN connection_id SET DEFAULT nextval('public.guacamole_connection_connection_id_seq'::regclass);


--
-- Name: guacamole_connection_group connection_group_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group ALTER COLUMN connection_group_id SET DEFAULT nextval('public.guacamole_connection_group_connection_group_id_seq'::regclass);


--
-- Name: guacamole_connection_history history_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_history ALTER COLUMN history_id SET DEFAULT nextval('public.guacamole_connection_history_history_id_seq'::regclass);


--
-- Name: guacamole_entity entity_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_entity ALTER COLUMN entity_id SET DEFAULT nextval('public.guacamole_entity_entity_id_seq'::regclass);


--
-- Name: guacamole_sftp_file_log log_id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.guacamole_sftp_file_log ALTER COLUMN log_id SET DEFAULT nextval('public.guacamole_sftp_file_log_log_id_seq'::regclass);


--
-- Name: guacamole_sharing_profile sharing_profile_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile ALTER COLUMN sharing_profile_id SET DEFAULT nextval('public.guacamole_sharing_profile_sharing_profile_id_seq'::regclass);


--
-- Name: guacamole_user user_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user ALTER COLUMN user_id SET DEFAULT nextval('public.guacamole_user_user_id_seq'::regclass);


--
-- Name: guacamole_user_group user_group_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group ALTER COLUMN user_group_id SET DEFAULT nextval('public.guacamole_user_group_user_group_id_seq'::regclass);


--
-- Name: guacamole_user_history history_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_history ALTER COLUMN history_id SET DEFAULT nextval('public.guacamole_user_history_history_id_seq'::regclass);


--
-- Name: guacamole_user_password_history password_history_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_password_history ALTER COLUMN password_history_id SET DEFAULT nextval('public.guacamole_user_password_history_password_history_id_seq'::regclass);


--
-- Name: ip_reputation id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.ip_reputation ALTER COLUMN id SET DEFAULT nextval('public.ip_reputation_id_seq'::regclass);


--
-- Name: itsm_permission_schedules id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.itsm_permission_schedules ALTER COLUMN id SET DEFAULT nextval('public.itsm_permission_schedules_id_seq'::regclass);


--
-- Name: itsm_ticket_details id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.itsm_ticket_details ALTER COLUMN id SET DEFAULT nextval('public.itsm_ticket_details_id_seq'::regclass);


--
-- Name: live_monitoring_keys id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.live_monitoring_keys ALTER COLUMN id SET DEFAULT nextval('public.live_monitoring_keys_id_seq'::regclass);


--
-- Name: log_sync_state id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.log_sync_state ALTER COLUMN id SET DEFAULT nextval('public.log_sync_state_id_seq'::regclass);


--
-- Name: login_logs id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.login_logs ALTER COLUMN id SET DEFAULT nextval('public.login_logs_id_seq'::regclass);


--
-- Name: notification_events id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.notification_events ALTER COLUMN id SET DEFAULT nextval('public.notification_events_id_seq'::regclass);


--
-- Name: notification_rules id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.notification_rules ALTER COLUMN id SET DEFAULT nextval('public.notification_rules_id_seq'::regclass);


--
-- Name: notification_settings id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.notification_settings ALTER COLUMN id SET DEFAULT nextval('public.notification_settings_id_seq'::regclass);


--
-- Name: report_history id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.report_history ALTER COLUMN id SET DEFAULT nextval('public.report_history_id_seq'::regclass);


--
-- Name: report_schedules id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.report_schedules ALTER COLUMN id SET DEFAULT nextval('public.report_schedules_id_seq'::regclass);


--
-- Name: script_access_assets id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_access_assets ALTER COLUMN id SET DEFAULT nextval('public.script_access_assets_id_seq'::regclass);


--
-- Name: script_execution id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_execution ALTER COLUMN id SET DEFAULT nextval('public.script_execution_id_seq'::regclass);


--
-- Name: script_manager id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_manager ALTER COLUMN id SET DEFAULT nextval('public.script_manager_id_seq'::regclass);


--
-- Name: syslog_configuration id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.syslog_configuration ALTER COLUMN id SET DEFAULT nextval('public.syslog_configuration_id_seq'::regclass);


--
-- Name: tbpam_tenant_connection_group_map id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_group_map ALTER COLUMN id SET DEFAULT nextval('public.tbpam_tenant_connection_group_map_id_seq'::regclass);


--
-- Name: tbpam_tenant_connection_map id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_map ALTER COLUMN id SET DEFAULT nextval('public.tbpam_tenant_connection_map_id_seq'::regclass);


--
-- Name: tbpam_tenant_user_group_map id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_group_map ALTER COLUMN id SET DEFAULT nextval('public.tbpam_tenant_user_group_map_id_seq'::regclass);


--
-- Name: tbpam_tenant_user_map id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_map ALTER COLUMN id SET DEFAULT nextval('public.tbpam_tenant_user_map_id_seq'::regclass);


--
-- Name: tenant_audit_log id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenant_audit_log ALTER COLUMN id SET DEFAULT nextval('public.tenant_audit_log_id_seq'::regclass);


--
-- Name: tenant_guac_users id; Type: DEFAULT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenant_guac_users ALTER COLUMN id SET DEFAULT nextval('public.tenant_guac_users_id_seq'::regclass);


--
-- Name: account_discovery account_discovery_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.account_discovery
    ADD CONSTRAINT account_discovery_pkey PRIMARY KEY (id);


--
-- Name: acl_policy acl_policy_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.acl_policy
    ADD CONSTRAINT acl_policy_pkey PRIMARY KEY (id);


--
-- Name: acl_policy acl_policy_policy_name_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.acl_policy
    ADD CONSTRAINT acl_policy_policy_name_key UNIQUE (policy_name);


--
-- Name: asset_request_workflow_logs asset_request_workflow_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.asset_request_workflow_logs
    ADD CONSTRAINT asset_request_workflow_logs_pkey PRIMARY KEY (id);


--
-- Name: asset_requests asset_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.asset_requests
    ADD CONSTRAINT asset_requests_pkey PRIMARY KEY (id);


--
-- Name: command_groups command_groups_group_name_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.command_groups
    ADD CONSTRAINT command_groups_group_name_key UNIQUE (group_name);


--
-- Name: command_groups command_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.command_groups
    ADD CONSTRAINT command_groups_pkey PRIMARY KEY (id);


--
-- Name: command_logs command_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.command_logs
    ADD CONSTRAINT command_logs_pkey PRIMARY KEY (id);


--
-- Name: guacamole_connection_group connection_group_name_parent; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group
    ADD CONSTRAINT connection_group_name_parent UNIQUE (connection_group_name, parent_id);


--
-- Name: guacamole_connection connection_name_parent; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection
    ADD CONSTRAINT connection_name_parent UNIQUE (connection_name, parent_id);


--
-- Name: guacamole_connection_attribute guacamole_connection_attribute_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_attribute
    ADD CONSTRAINT guacamole_connection_attribute_pkey PRIMARY KEY (connection_id, attribute_name);


--
-- Name: guacamole_connection_group_attribute guacamole_connection_group_attribute_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group_attribute
    ADD CONSTRAINT guacamole_connection_group_attribute_pkey PRIMARY KEY (connection_group_id, attribute_name);


--
-- Name: guacamole_connection_group_permission guacamole_connection_group_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group_permission
    ADD CONSTRAINT guacamole_connection_group_permission_pkey PRIMARY KEY (entity_id, connection_group_id, permission);


--
-- Name: guacamole_connection_group guacamole_connection_group_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group
    ADD CONSTRAINT guacamole_connection_group_pkey PRIMARY KEY (connection_group_id);


--
-- Name: guacamole_connection_history guacamole_connection_history_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_history
    ADD CONSTRAINT guacamole_connection_history_pkey PRIMARY KEY (history_id);


--
-- Name: guacamole_connection_parameter guacamole_connection_parameter_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_parameter
    ADD CONSTRAINT guacamole_connection_parameter_pkey PRIMARY KEY (connection_id, parameter_name);


--
-- Name: guacamole_connection_permission guacamole_connection_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_permission
    ADD CONSTRAINT guacamole_connection_permission_pkey PRIMARY KEY (entity_id, connection_id, permission);


--
-- Name: guacamole_connection guacamole_connection_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection
    ADD CONSTRAINT guacamole_connection_pkey PRIMARY KEY (connection_id);


--
-- Name: guacamole_entity guacamole_entity_name_scope; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_entity
    ADD CONSTRAINT guacamole_entity_name_scope UNIQUE (type, name);


--
-- Name: guacamole_entity guacamole_entity_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_entity
    ADD CONSTRAINT guacamole_entity_pkey PRIMARY KEY (entity_id);


--
-- Name: guacamole_sftp_file_log guacamole_sftp_file_log_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.guacamole_sftp_file_log
    ADD CONSTRAINT guacamole_sftp_file_log_pkey PRIMARY KEY (log_id);


--
-- Name: guacamole_sharing_profile_attribute guacamole_sharing_profile_attribute_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_attribute
    ADD CONSTRAINT guacamole_sharing_profile_attribute_pkey PRIMARY KEY (sharing_profile_id, attribute_name);


--
-- Name: guacamole_sharing_profile_parameter guacamole_sharing_profile_parameter_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_parameter
    ADD CONSTRAINT guacamole_sharing_profile_parameter_pkey PRIMARY KEY (sharing_profile_id, parameter_name);


--
-- Name: guacamole_sharing_profile_permission guacamole_sharing_profile_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_permission
    ADD CONSTRAINT guacamole_sharing_profile_permission_pkey PRIMARY KEY (entity_id, sharing_profile_id, permission);


--
-- Name: guacamole_sharing_profile guacamole_sharing_profile_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile
    ADD CONSTRAINT guacamole_sharing_profile_pkey PRIMARY KEY (sharing_profile_id);


--
-- Name: guacamole_system_permission guacamole_system_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_system_permission
    ADD CONSTRAINT guacamole_system_permission_pkey PRIMARY KEY (entity_id, permission);


--
-- Name: guacamole_user_attribute guacamole_user_attribute_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_attribute
    ADD CONSTRAINT guacamole_user_attribute_pkey PRIMARY KEY (user_id, attribute_name);


--
-- Name: guacamole_user_group_attribute guacamole_user_group_attribute_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_attribute
    ADD CONSTRAINT guacamole_user_group_attribute_pkey PRIMARY KEY (user_group_id, attribute_name);


--
-- Name: guacamole_user_group_member guacamole_user_group_member_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_member
    ADD CONSTRAINT guacamole_user_group_member_pkey PRIMARY KEY (user_group_id, member_entity_id);


--
-- Name: guacamole_user_group_permission guacamole_user_group_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_permission
    ADD CONSTRAINT guacamole_user_group_permission_pkey PRIMARY KEY (entity_id, affected_user_group_id, permission);


--
-- Name: guacamole_user_group guacamole_user_group_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group
    ADD CONSTRAINT guacamole_user_group_pkey PRIMARY KEY (user_group_id);


--
-- Name: guacamole_user_group guacamole_user_group_single_entity; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group
    ADD CONSTRAINT guacamole_user_group_single_entity UNIQUE (entity_id);


--
-- Name: guacamole_user_history guacamole_user_history_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_history
    ADD CONSTRAINT guacamole_user_history_pkey PRIMARY KEY (history_id);


--
-- Name: guacamole_user_password_history guacamole_user_password_history_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_password_history
    ADD CONSTRAINT guacamole_user_password_history_pkey PRIMARY KEY (password_history_id);


--
-- Name: guacamole_user_permission guacamole_user_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_permission
    ADD CONSTRAINT guacamole_user_permission_pkey PRIMARY KEY (entity_id, affected_user_id, permission);


--
-- Name: guacamole_user guacamole_user_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user
    ADD CONSTRAINT guacamole_user_pkey PRIMARY KEY (user_id);


--
-- Name: guacamole_user guacamole_user_single_entity; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user
    ADD CONSTRAINT guacamole_user_single_entity UNIQUE (entity_id);


--
-- Name: ip_reputation ip_reputation_ip_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.ip_reputation
    ADD CONSTRAINT ip_reputation_ip_key UNIQUE (ip);


--
-- Name: ip_reputation ip_reputation_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.ip_reputation
    ADD CONSTRAINT ip_reputation_pkey PRIMARY KEY (id);


--
-- Name: itsm_permission_schedules itsm_permission_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.itsm_permission_schedules
    ADD CONSTRAINT itsm_permission_schedules_pkey PRIMARY KEY (id);


--
-- Name: itsm_ticket_details itsm_ticket_details_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.itsm_ticket_details
    ADD CONSTRAINT itsm_ticket_details_pkey PRIMARY KEY (id);


--
-- Name: live_monitoring_keys live_monitoring_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.live_monitoring_keys
    ADD CONSTRAINT live_monitoring_keys_pkey PRIMARY KEY (id);


--
-- Name: log_sync_state log_sync_state_log_file_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.log_sync_state
    ADD CONSTRAINT log_sync_state_log_file_key UNIQUE (log_file);


--
-- Name: log_sync_state log_sync_state_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.log_sync_state
    ADD CONSTRAINT log_sync_state_pkey PRIMARY KEY (id);


--
-- Name: login_logs login_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.login_logs
    ADD CONSTRAINT login_logs_pkey PRIMARY KEY (id);


--
-- Name: notification_events notification_events_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.notification_events
    ADD CONSTRAINT notification_events_pkey PRIMARY KEY (id);


--
-- Name: notification_rules notification_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.notification_rules
    ADD CONSTRAINT notification_rules_pkey PRIMARY KEY (id);


--
-- Name: notification_settings notification_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.notification_settings
    ADD CONSTRAINT notification_settings_pkey PRIMARY KEY (id);


--
-- Name: report_history report_history_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.report_history
    ADD CONSTRAINT report_history_pkey PRIMARY KEY (id);


--
-- Name: report_schedules report_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.report_schedules
    ADD CONSTRAINT report_schedules_pkey PRIMARY KEY (id);


--
-- Name: script_access_assets script_access_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_access_assets
    ADD CONSTRAINT script_access_assets_pkey PRIMARY KEY (id);


--
-- Name: script_execution script_execution_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_execution
    ADD CONSTRAINT script_execution_pkey PRIMARY KEY (id);


--
-- Name: script_manager script_manager_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_manager
    ADD CONSTRAINT script_manager_pkey PRIMARY KEY (id);


--
-- Name: guacamole_sharing_profile sharing_profile_name_primary; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile
    ADD CONSTRAINT sharing_profile_name_primary UNIQUE (sharing_profile_name, primary_connection_id);


--
-- Name: sync_state sync_state_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.sync_state
    ADD CONSTRAINT sync_state_pkey PRIMARY KEY (key);


--
-- Name: syslog_configuration syslog_configuration_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.syslog_configuration
    ADD CONSTRAINT syslog_configuration_pkey PRIMARY KEY (id);


--
-- Name: tbpam_backfill_progress tbpam_backfill_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_backfill_progress
    ADD CONSTRAINT tbpam_backfill_progress_pkey PRIMARY KEY (step_name);


--
-- Name: tbpam_tenant_connection_group_map tbpam_tenant_connection_group_map_connection_group_id_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_group_map
    ADD CONSTRAINT tbpam_tenant_connection_group_map_connection_group_id_key UNIQUE (connection_group_id);


--
-- Name: tbpam_tenant_connection_group_map tbpam_tenant_connection_group_map_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_group_map
    ADD CONSTRAINT tbpam_tenant_connection_group_map_pkey PRIMARY KEY (id);


--
-- Name: tbpam_tenant_connection_map tbpam_tenant_connection_map_connection_id_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_map
    ADD CONSTRAINT tbpam_tenant_connection_map_connection_id_key UNIQUE (connection_id);


--
-- Name: tbpam_tenant_connection_map tbpam_tenant_connection_map_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_map
    ADD CONSTRAINT tbpam_tenant_connection_map_pkey PRIMARY KEY (id);


--
-- Name: tbpam_tenant_user_group_map tbpam_tenant_user_group_map_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_group_map
    ADD CONSTRAINT tbpam_tenant_user_group_map_pkey PRIMARY KEY (id);


--
-- Name: tbpam_tenant_user_group_map tbpam_tenant_user_group_map_user_group_id_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_group_map
    ADD CONSTRAINT tbpam_tenant_user_group_map_user_group_id_key UNIQUE (user_group_id);


--
-- Name: tbpam_tenant_user_map tbpam_tenant_user_map_entity_id_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_map
    ADD CONSTRAINT tbpam_tenant_user_map_entity_id_key UNIQUE (entity_id);


--
-- Name: tbpam_tenant_user_map tbpam_tenant_user_map_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_map
    ADD CONSTRAINT tbpam_tenant_user_map_pkey PRIMARY KEY (id);


--
-- Name: tenant_audit_log tenant_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenant_audit_log
    ADD CONSTRAINT tenant_audit_log_pkey PRIMARY KEY (id);


--
-- Name: tenant_guac_users tenant_guac_users_guac_username_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenant_guac_users
    ADD CONSTRAINT tenant_guac_users_guac_username_key UNIQUE (guac_username);


--
-- Name: tenant_guac_users tenant_guac_users_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenant_guac_users
    ADD CONSTRAINT tenant_guac_users_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_code_key; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_code_key UNIQUE (code);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: command_logs unique_timestamp_connection_type; Type: CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.command_logs
    ADD CONSTRAINT unique_timestamp_connection_type UNIQUE ("timestamp", connection_session_id, type);


--
-- Name: account_discovery_legacy_asset_user_uidx; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX account_discovery_legacy_asset_user_uidx ON public.account_discovery USING btree (asset_ip, username) WHERE (tenant_id IS NULL);


--
-- Name: account_discovery_tenant_asset_user_uidx; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX account_discovery_tenant_asset_user_uidx ON public.account_discovery USING btree (tenant_id, asset_ip, username);


--
-- Name: guacamole_connection_attribute_connection_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_attribute_connection_id ON public.guacamole_connection_attribute USING btree (connection_id);


--
-- Name: guacamole_connection_group_attribute_connection_group_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_group_attribute_connection_group_id ON public.guacamole_connection_group_attribute USING btree (connection_group_id);


--
-- Name: guacamole_connection_group_parent_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_group_parent_id ON public.guacamole_connection_group USING btree (parent_id);


--
-- Name: guacamole_connection_group_permission_connection_group_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_group_permission_connection_group_id ON public.guacamole_connection_group_permission USING btree (connection_group_id);


--
-- Name: guacamole_connection_group_permission_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_group_permission_entity_id ON public.guacamole_connection_group_permission USING btree (entity_id);


--
-- Name: guacamole_connection_history_connection_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_history_connection_id ON public.guacamole_connection_history USING btree (connection_id);


--
-- Name: guacamole_connection_history_connection_id_start_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_history_connection_id_start_date ON public.guacamole_connection_history USING btree (connection_id, start_date);


--
-- Name: guacamole_connection_history_end_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_history_end_date ON public.guacamole_connection_history USING btree (end_date);


--
-- Name: guacamole_connection_history_sharing_profile_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_history_sharing_profile_id ON public.guacamole_connection_history USING btree (sharing_profile_id);


--
-- Name: guacamole_connection_history_start_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_history_start_date ON public.guacamole_connection_history USING btree (start_date);


--
-- Name: guacamole_connection_history_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_history_user_id ON public.guacamole_connection_history USING btree (user_id);


--
-- Name: guacamole_connection_parameter_connection_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_parameter_connection_id ON public.guacamole_connection_parameter USING btree (connection_id);


--
-- Name: guacamole_connection_parent_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_parent_id ON public.guacamole_connection USING btree (parent_id);


--
-- Name: guacamole_connection_permission_connection_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_permission_connection_id ON public.guacamole_connection_permission USING btree (connection_id);


--
-- Name: guacamole_connection_permission_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_connection_permission_entity_id ON public.guacamole_connection_permission USING btree (entity_id);


--
-- Name: guacamole_sharing_profile_attribute_sharing_profile_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_sharing_profile_attribute_sharing_profile_id ON public.guacamole_sharing_profile_attribute USING btree (sharing_profile_id);


--
-- Name: guacamole_sharing_profile_parameter_sharing_profile_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_sharing_profile_parameter_sharing_profile_id ON public.guacamole_sharing_profile_parameter USING btree (sharing_profile_id);


--
-- Name: guacamole_sharing_profile_permission_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_sharing_profile_permission_entity_id ON public.guacamole_sharing_profile_permission USING btree (entity_id);


--
-- Name: guacamole_sharing_profile_permission_sharing_profile_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_sharing_profile_permission_sharing_profile_id ON public.guacamole_sharing_profile_permission USING btree (sharing_profile_id);


--
-- Name: guacamole_sharing_profile_primary_connection_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_sharing_profile_primary_connection_id ON public.guacamole_sharing_profile USING btree (primary_connection_id);


--
-- Name: guacamole_system_permission_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_system_permission_entity_id ON public.guacamole_system_permission USING btree (entity_id);


--
-- Name: guacamole_user_attribute_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_attribute_user_id ON public.guacamole_user_attribute USING btree (user_id);


--
-- Name: guacamole_user_group_attribute_user_group_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_group_attribute_user_group_id ON public.guacamole_user_group_attribute USING btree (user_group_id);


--
-- Name: guacamole_user_group_permission_affected_user_group_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_group_permission_affected_user_group_id ON public.guacamole_user_group_permission USING btree (affected_user_group_id);


--
-- Name: guacamole_user_group_permission_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_group_permission_entity_id ON public.guacamole_user_group_permission USING btree (entity_id);


--
-- Name: guacamole_user_history_end_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_history_end_date ON public.guacamole_user_history USING btree (end_date);


--
-- Name: guacamole_user_history_start_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_history_start_date ON public.guacamole_user_history USING btree (start_date);


--
-- Name: guacamole_user_history_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_history_user_id ON public.guacamole_user_history USING btree (user_id);


--
-- Name: guacamole_user_history_user_id_start_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_history_user_id_start_date ON public.guacamole_user_history USING btree (user_id, start_date);


--
-- Name: guacamole_user_password_history_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_password_history_user_id ON public.guacamole_user_password_history USING btree (user_id);


--
-- Name: guacamole_user_permission_affected_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_permission_affected_user_id ON public.guacamole_user_permission USING btree (affected_user_id);


--
-- Name: guacamole_user_permission_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX guacamole_user_permission_entity_id ON public.guacamole_user_permission USING btree (entity_id);


--
-- Name: idx_account_discovery_asset_ip; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_account_discovery_asset_ip ON public.account_discovery USING btree (asset_ip);


--
-- Name: idx_account_discovery_discovery_run_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_account_discovery_discovery_run_id ON public.account_discovery USING btree (discovery_run_id);


--
-- Name: idx_account_discovery_username; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_account_discovery_username ON public.account_discovery USING btree (username);


--
-- Name: idx_acl_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_acl_tenant ON public.acl_policy USING btree (tenant_id);


--
-- Name: idx_asset_request_workflow_logs_created_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_request_workflow_logs_created_at ON public.asset_request_workflow_logs USING btree (created_at DESC);


--
-- Name: idx_asset_request_workflow_logs_request_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_request_workflow_logs_request_id ON public.asset_request_workflow_logs USING btree (request_id);


--
-- Name: idx_asset_requests_asset_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_requests_asset_id ON public.asset_requests USING btree (asset_id);


--
-- Name: idx_asset_requests_created_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_requests_created_at ON public.asset_requests USING btree (created_at DESC);


--
-- Name: idx_asset_requests_status; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_requests_status ON public.asset_requests USING btree (status);


--
-- Name: idx_asset_requests_type; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_requests_type ON public.asset_requests USING btree (type);


--
-- Name: idx_asset_requests_username; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_asset_requests_username ON public.asset_requests USING btree (username);


--
-- Name: idx_cg_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_cg_tenant ON public.command_groups USING btree (tenant_id);


--
-- Name: idx_cl_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_cl_tenant ON public.command_logs USING btree (tenant_id);


--
-- Name: idx_cl_tenant_timestamp; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_cl_tenant_timestamp ON public.command_logs USING btree (tenant_id, "timestamp" DESC);


--
-- Name: idx_command_logs_asset_ip; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_asset_ip ON public.command_logs USING btree (asset_ip);


--
-- Name: idx_command_logs_connection_session_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_connection_session_id ON public.command_logs USING btree (connection_session_id);


--
-- Name: idx_command_logs_timestamp; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_timestamp ON public.command_logs USING btree ("timestamp" DESC);


--
-- Name: idx_command_logs_type; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_type ON public.command_logs USING btree (type);


--
-- Name: idx_command_logs_type_timestamp; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_type_timestamp ON public.command_logs USING btree (type, "timestamp" DESC);


--
-- Name: idx_command_logs_username; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_username ON public.command_logs USING btree (username);


--
-- Name: idx_command_logs_username_timestamp; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_command_logs_username_timestamp ON public.command_logs USING btree (username, "timestamp" DESC);


--
-- Name: idx_exec_asset_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_exec_asset_id ON public.script_execution USING btree (asset_id);


--
-- Name: idx_exec_group_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_exec_group_id ON public.script_execution USING btree (execution_group_id);


--
-- Name: idx_exec_script_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_exec_script_id ON public.script_execution USING btree (script_id);


--
-- Name: idx_exec_status; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_exec_status ON public.script_execution USING btree (status);


--
-- Name: idx_exec_time; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_exec_time ON public.script_execution USING btree (executed_at);


--
-- Name: idx_exec_user; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_exec_user ON public.script_execution USING btree (initiated_by);


--
-- Name: idx_ips_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_ips_tenant ON public.itsm_permission_schedules USING btree (tenant_id);


--
-- Name: idx_itd_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itd_tenant ON public.itsm_ticket_details USING btree (tenant_id);


--
-- Name: idx_itsm_schedules_grant_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_schedules_grant_at ON public.itsm_permission_schedules USING btree (grant_at);


--
-- Name: idx_itsm_schedules_revoke_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_schedules_revoke_at ON public.itsm_permission_schedules USING btree (revoke_at);


--
-- Name: idx_itsm_schedules_status; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_schedules_status ON public.itsm_permission_schedules USING btree (status);


--
-- Name: idx_itsm_schedules_ticket_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_schedules_ticket_id ON public.itsm_permission_schedules USING btree (ticket_id);


--
-- Name: idx_itsm_ticket_details_asset_ip; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_ticket_details_asset_ip ON public.itsm_ticket_details USING btree (asset_ip);


--
-- Name: idx_itsm_ticket_details_start_time; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_ticket_details_start_time ON public.itsm_ticket_details USING btree (start_time DESC);


--
-- Name: idx_itsm_ticket_details_username; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_itsm_ticket_details_username ON public.itsm_ticket_details USING btree (username);


--
-- Name: idx_live_monitoring_keys_expires_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_live_monitoring_keys_expires_at ON public.live_monitoring_keys USING btree (expires_at);


--
-- Name: idx_live_monitoring_keys_session_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_live_monitoring_keys_session_id ON public.live_monitoring_keys USING btree (session_id);


--
-- Name: idx_lmk_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_lmk_tenant ON public.live_monitoring_keys USING btree (tenant_id);


--
-- Name: idx_login_logs_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_login_logs_tenant ON public.login_logs USING btree (tenant_id);


--
-- Name: idx_ne_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_ne_tenant ON public.notification_events USING btree (tenant_id);


--
-- Name: idx_notification_events_created_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_notification_events_created_at ON public.notification_events USING btree (created_at DESC);


--
-- Name: idx_notification_events_event_type; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_notification_events_event_type ON public.notification_events USING btree (event_type);


--
-- Name: idx_nr_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_nr_tenant ON public.notification_rules USING btree (tenant_id);


--
-- Name: idx_report_history_created_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_report_history_created_at ON public.report_history USING btree (created_at DESC);


--
-- Name: idx_report_history_schedule_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_report_history_schedule_id ON public.report_history USING btree (schedule_id);


--
-- Name: idx_report_schedules_status_next_run; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_report_schedules_status_next_run ON public.report_schedules USING btree (status, next_run);


--
-- Name: idx_rh_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_rh_tenant ON public.report_history USING btree (tenant_id);


--
-- Name: idx_rs_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_rs_tenant ON public.report_schedules USING btree (tenant_id);


--
-- Name: idx_saa_asset_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_saa_asset_id ON public.script_access_assets USING btree (asset_id);


--
-- Name: idx_saa_script_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_saa_script_id ON public.script_access_assets USING btree (script_id);


--
-- Name: idx_sc_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_sc_tenant ON public.syslog_configuration USING btree (tenant_id);


--
-- Name: idx_script_created_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_script_created_at ON public.script_manager USING btree (created_at);


--
-- Name: idx_script_execution_executed_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_script_execution_executed_at ON public.script_execution USING btree (executed_at DESC);


--
-- Name: idx_script_name; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_script_name ON public.script_manager USING btree (script_name);


--
-- Name: idx_script_tags; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_script_tags ON public.script_manager USING gin (tags);


--
-- Name: idx_script_type; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_script_type ON public.script_manager USING btree (type);


--
-- Name: idx_se_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_se_tenant ON public.script_execution USING btree (tenant_id);


--
-- Name: idx_sftp_file_log_created_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_sftp_file_log_created_at ON public.guacamole_sftp_file_log USING btree (created_at DESC);


--
-- Name: idx_sftp_file_log_remote_host; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_sftp_file_log_remote_host ON public.guacamole_sftp_file_log USING btree (remote_host);


--
-- Name: idx_sftp_file_log_status; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_sftp_file_log_status ON public.guacamole_sftp_file_log USING btree (status);


--
-- Name: idx_sftp_file_log_transfer_type; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_sftp_file_log_transfer_type ON public.guacamole_sftp_file_log USING btree (transfer_type);


--
-- Name: idx_sftp_file_log_username; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_sftp_file_log_username ON public.guacamole_sftp_file_log USING btree (username);


--
-- Name: idx_tenant_audit_actor; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_tenant_audit_actor ON public.tenant_audit_log USING btree (actor);


--
-- Name: idx_tenant_audit_enforcement; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_tenant_audit_enforcement ON public.tenant_audit_log USING btree (enforcement_result);


--
-- Name: idx_tenant_audit_super_admin; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_tenant_audit_super_admin ON public.tenant_audit_log USING btree (is_super_admin) WHERE (is_super_admin = true);


--
-- Name: idx_tenant_audit_tenant_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_tenant_audit_tenant_id ON public.tenant_audit_log USING btree (tenant_id, created_at DESC);


--
-- Name: idx_tenant_guac_users_tenant_id; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_tenant_guac_users_tenant_id ON public.tenant_guac_users USING btree (tenant_id);


--
-- Name: idx_ttcgm_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_ttcgm_tenant ON public.tbpam_tenant_connection_group_map USING btree (tenant_id);


--
-- Name: idx_ttcm_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_ttcm_tenant ON public.tbpam_tenant_connection_map USING btree (tenant_id);


--
-- Name: idx_ttugm_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_ttugm_tenant ON public.tbpam_tenant_user_group_map USING btree (tenant_id);


--
-- Name: idx_ttum_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX idx_ttum_tenant ON public.tbpam_tenant_user_map USING btree (tenant_id);


--
-- Name: notification_settings_legacy_provider_uidx; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX notification_settings_legacy_provider_uidx ON public.notification_settings USING btree (provider_type) WHERE (tenant_id IS NULL);


--
-- Name: notification_settings_tenant_provider_uidx; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX notification_settings_tenant_provider_uidx ON public.notification_settings USING btree (tenant_id, provider_type) WHERE (tenant_id IS NOT NULL);


--
-- Name: script_manager_legacy_name_uidx; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX script_manager_legacy_name_uidx ON public.script_manager USING btree (script_name) WHERE (tenant_id IS NULL);


--
-- Name: script_manager_tenant_name_uidx; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX script_manager_tenant_name_uidx ON public.script_manager USING btree (tenant_id, script_name);


--
-- Name: sftp_log_connection_name; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX sftp_log_connection_name ON public.guacamole_sftp_file_log USING btree (connection_name);


--
-- Name: sftp_log_logged_at; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX sftp_log_logged_at ON public.guacamole_sftp_file_log USING btree (created_at);


--
-- Name: sftp_log_transfer_type; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX sftp_log_transfer_type ON public.guacamole_sftp_file_log USING btree (transfer_type);


--
-- Name: sftp_log_username; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE INDEX sftp_log_username ON public.guacamole_sftp_file_log USING btree (username);


--
-- Name: uq_ttugm_root_per_tenant; Type: INDEX; Schema: public; Owner: tbpam
--

CREATE UNIQUE INDEX uq_ttugm_root_per_tenant ON public.tbpam_tenant_user_group_map USING btree (tenant_id) WHERE (is_tenant_root = true);


--
-- Name: asset_request_workflow_logs asset_request_workflow_logs_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.asset_request_workflow_logs
    ADD CONSTRAINT asset_request_workflow_logs_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.asset_requests(id) ON DELETE CASCADE;


--
-- Name: script_access_assets fk_asset_connection; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_access_assets
    ADD CONSTRAINT fk_asset_connection FOREIGN KEY (asset_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_attribute guacamole_connection_attribute_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_attribute
    ADD CONSTRAINT guacamole_connection_attribute_ibfk_1 FOREIGN KEY (connection_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_group_attribute guacamole_connection_group_attribute_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group_attribute
    ADD CONSTRAINT guacamole_connection_group_attribute_ibfk_1 FOREIGN KEY (connection_group_id) REFERENCES public.guacamole_connection_group(connection_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_group guacamole_connection_group_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group
    ADD CONSTRAINT guacamole_connection_group_ibfk_1 FOREIGN KEY (parent_id) REFERENCES public.guacamole_connection_group(connection_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_group_permission guacamole_connection_group_permission_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group_permission
    ADD CONSTRAINT guacamole_connection_group_permission_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_group_permission guacamole_connection_group_permission_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_group_permission
    ADD CONSTRAINT guacamole_connection_group_permission_ibfk_1 FOREIGN KEY (connection_group_id) REFERENCES public.guacamole_connection_group(connection_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_history guacamole_connection_history_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_history
    ADD CONSTRAINT guacamole_connection_history_ibfk_1 FOREIGN KEY (user_id) REFERENCES public.guacamole_user(user_id) ON DELETE SET NULL;


--
-- Name: guacamole_connection_history guacamole_connection_history_ibfk_2; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_history
    ADD CONSTRAINT guacamole_connection_history_ibfk_2 FOREIGN KEY (connection_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE SET NULL;


--
-- Name: guacamole_connection_history guacamole_connection_history_ibfk_3; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_history
    ADD CONSTRAINT guacamole_connection_history_ibfk_3 FOREIGN KEY (sharing_profile_id) REFERENCES public.guacamole_sharing_profile(sharing_profile_id) ON DELETE SET NULL;


--
-- Name: guacamole_connection guacamole_connection_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection
    ADD CONSTRAINT guacamole_connection_ibfk_1 FOREIGN KEY (parent_id) REFERENCES public.guacamole_connection_group(connection_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_parameter guacamole_connection_parameter_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_parameter
    ADD CONSTRAINT guacamole_connection_parameter_ibfk_1 FOREIGN KEY (connection_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_permission guacamole_connection_permission_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_permission
    ADD CONSTRAINT guacamole_connection_permission_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_connection_permission guacamole_connection_permission_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_connection_permission
    ADD CONSTRAINT guacamole_connection_permission_ibfk_1 FOREIGN KEY (connection_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE CASCADE;


--
-- Name: guacamole_sharing_profile_attribute guacamole_sharing_profile_attribute_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_attribute
    ADD CONSTRAINT guacamole_sharing_profile_attribute_ibfk_1 FOREIGN KEY (sharing_profile_id) REFERENCES public.guacamole_sharing_profile(sharing_profile_id) ON DELETE CASCADE;


--
-- Name: guacamole_sharing_profile guacamole_sharing_profile_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile
    ADD CONSTRAINT guacamole_sharing_profile_ibfk_1 FOREIGN KEY (primary_connection_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE CASCADE;


--
-- Name: guacamole_sharing_profile_parameter guacamole_sharing_profile_parameter_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_parameter
    ADD CONSTRAINT guacamole_sharing_profile_parameter_ibfk_1 FOREIGN KEY (sharing_profile_id) REFERENCES public.guacamole_sharing_profile(sharing_profile_id) ON DELETE CASCADE;


--
-- Name: guacamole_sharing_profile_permission guacamole_sharing_profile_permission_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_permission
    ADD CONSTRAINT guacamole_sharing_profile_permission_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_sharing_profile_permission guacamole_sharing_profile_permission_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_sharing_profile_permission
    ADD CONSTRAINT guacamole_sharing_profile_permission_ibfk_1 FOREIGN KEY (sharing_profile_id) REFERENCES public.guacamole_sharing_profile(sharing_profile_id) ON DELETE CASCADE;


--
-- Name: guacamole_system_permission guacamole_system_permission_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_system_permission
    ADD CONSTRAINT guacamole_system_permission_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_attribute guacamole_user_attribute_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_attribute
    ADD CONSTRAINT guacamole_user_attribute_ibfk_1 FOREIGN KEY (user_id) REFERENCES public.guacamole_user(user_id) ON DELETE CASCADE;


--
-- Name: guacamole_user guacamole_user_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user
    ADD CONSTRAINT guacamole_user_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_group_attribute guacamole_user_group_attribute_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_attribute
    ADD CONSTRAINT guacamole_user_group_attribute_ibfk_1 FOREIGN KEY (user_group_id) REFERENCES public.guacamole_user_group(user_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_group guacamole_user_group_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group
    ADD CONSTRAINT guacamole_user_group_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_group_member guacamole_user_group_member_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_member
    ADD CONSTRAINT guacamole_user_group_member_entity FOREIGN KEY (member_entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_group_member guacamole_user_group_member_parent; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_member
    ADD CONSTRAINT guacamole_user_group_member_parent FOREIGN KEY (user_group_id) REFERENCES public.guacamole_user_group(user_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_group_permission guacamole_user_group_permission_affected_user_group; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_permission
    ADD CONSTRAINT guacamole_user_group_permission_affected_user_group FOREIGN KEY (affected_user_group_id) REFERENCES public.guacamole_user_group(user_group_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_group_permission guacamole_user_group_permission_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_group_permission
    ADD CONSTRAINT guacamole_user_group_permission_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_history guacamole_user_history_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_history
    ADD CONSTRAINT guacamole_user_history_ibfk_1 FOREIGN KEY (user_id) REFERENCES public.guacamole_user(user_id) ON DELETE SET NULL;


--
-- Name: guacamole_user_password_history guacamole_user_password_history_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_password_history
    ADD CONSTRAINT guacamole_user_password_history_ibfk_1 FOREIGN KEY (user_id) REFERENCES public.guacamole_user(user_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_permission guacamole_user_permission_entity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_permission
    ADD CONSTRAINT guacamole_user_permission_entity FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: guacamole_user_permission guacamole_user_permission_ibfk_1; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.guacamole_user_permission
    ADD CONSTRAINT guacamole_user_permission_ibfk_1 FOREIGN KEY (affected_user_id) REFERENCES public.guacamole_user(user_id) ON DELETE CASCADE;


--
-- Name: itsm_permission_schedules itsm_permission_schedules_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.itsm_permission_schedules
    ADD CONSTRAINT itsm_permission_schedules_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.itsm_ticket_details(id) ON DELETE CASCADE;


--
-- Name: report_history report_history_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.report_history
    ADD CONSTRAINT report_history_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES public.report_schedules(id) ON DELETE SET NULL;


--
-- Name: script_access_assets script_access_assets_script_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_access_assets
    ADD CONSTRAINT script_access_assets_script_id_fkey FOREIGN KEY (script_id) REFERENCES public.script_manager(id) ON DELETE CASCADE;


--
-- Name: script_execution script_execution_script_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.script_execution
    ADD CONSTRAINT script_execution_script_id_fkey FOREIGN KEY (script_id) REFERENCES public.script_manager(id) ON DELETE SET NULL;


--
-- Name: tbpam_tenant_connection_group_map tbpam_tenant_connection_group_map_connection_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_group_map
    ADD CONSTRAINT tbpam_tenant_connection_group_map_connection_group_id_fkey FOREIGN KEY (connection_group_id) REFERENCES public.guacamole_connection_group(connection_group_id) ON DELETE CASCADE;


--
-- Name: tbpam_tenant_connection_map tbpam_tenant_connection_map_connection_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_connection_map
    ADD CONSTRAINT tbpam_tenant_connection_map_connection_id_fkey FOREIGN KEY (connection_id) REFERENCES public.guacamole_connection(connection_id) ON DELETE CASCADE;


--
-- Name: tbpam_tenant_user_group_map tbpam_tenant_user_group_map_user_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_group_map
    ADD CONSTRAINT tbpam_tenant_user_group_map_user_group_id_fkey FOREIGN KEY (user_group_id) REFERENCES public.guacamole_user_group(user_group_id) ON DELETE CASCADE;


--
-- Name: tbpam_tenant_user_map tbpam_tenant_user_map_entity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tbpam_tenant_user_map
    ADD CONSTRAINT tbpam_tenant_user_map_entity_id_fkey FOREIGN KEY (entity_id) REFERENCES public.guacamole_entity(entity_id) ON DELETE CASCADE;


--
-- Name: tenant_guac_users tenant_guac_users_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tbpam
--

ALTER TABLE ONLY public.tenant_guac_users
    ADD CONSTRAINT tenant_guac_users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: TABLE guacamole_connection; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection TO tbpam;


--
-- Name: TABLE guacamole_connection_attribute; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_attribute TO tbpam;


--
-- Name: SEQUENCE guacamole_connection_connection_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_connection_connection_id_seq TO tbpam;


--
-- Name: TABLE guacamole_connection_group; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_group TO tbpam;


--
-- Name: TABLE guacamole_connection_group_attribute; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_group_attribute TO tbpam;


--
-- Name: SEQUENCE guacamole_connection_group_connection_group_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_connection_group_connection_group_id_seq TO tbpam;


--
-- Name: TABLE guacamole_connection_group_permission; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_group_permission TO tbpam;


--
-- Name: TABLE guacamole_connection_history; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_history TO tbpam;


--
-- Name: SEQUENCE guacamole_connection_history_history_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_connection_history_history_id_seq TO tbpam;


--
-- Name: TABLE guacamole_connection_parameter; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_parameter TO tbpam;


--
-- Name: TABLE guacamole_connection_permission; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_connection_permission TO tbpam;


--
-- Name: TABLE guacamole_entity; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_entity TO tbpam;


--
-- Name: SEQUENCE guacamole_entity_entity_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_entity_entity_id_seq TO tbpam;


--
-- Name: TABLE guacamole_sharing_profile; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_sharing_profile TO tbpam;


--
-- Name: TABLE guacamole_sharing_profile_attribute; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_sharing_profile_attribute TO tbpam;


--
-- Name: TABLE guacamole_sharing_profile_parameter; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_sharing_profile_parameter TO tbpam;


--
-- Name: TABLE guacamole_sharing_profile_permission; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_sharing_profile_permission TO tbpam;


--
-- Name: SEQUENCE guacamole_sharing_profile_sharing_profile_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_sharing_profile_sharing_profile_id_seq TO tbpam;


--
-- Name: TABLE guacamole_system_permission; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_system_permission TO tbpam;


--
-- Name: TABLE guacamole_user; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user TO tbpam;


--
-- Name: TABLE guacamole_user_attribute; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_attribute TO tbpam;


--
-- Name: TABLE guacamole_user_group; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_group TO tbpam;


--
-- Name: TABLE guacamole_user_group_attribute; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_group_attribute TO tbpam;


--
-- Name: TABLE guacamole_user_group_member; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_group_member TO tbpam;


--
-- Name: TABLE guacamole_user_group_permission; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_group_permission TO tbpam;


--
-- Name: SEQUENCE guacamole_user_group_user_group_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_user_group_user_group_id_seq TO tbpam;


--
-- Name: TABLE guacamole_user_history; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_history TO tbpam;


--
-- Name: SEQUENCE guacamole_user_history_history_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_user_history_history_id_seq TO tbpam;


--
-- Name: TABLE guacamole_user_password_history; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_password_history TO tbpam;


--
-- Name: SEQUENCE guacamole_user_password_history_password_history_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_user_password_history_password_history_id_seq TO tbpam;


--
-- Name: TABLE guacamole_user_permission; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.guacamole_user_permission TO tbpam;


--
-- Name: SEQUENCE guacamole_user_user_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.guacamole_user_user_id_seq TO tbpam;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO tbpam;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLES TO tbpam;


--
-- PostgreSQL database dump complete
--

\unrestrict n5hd5NwcCHMmfIxartJzzEGZVjoKQr1pdy1blQpBpQgakbbnG26S6bh5qp3c9PT

