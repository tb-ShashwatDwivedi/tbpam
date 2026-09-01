--
-- PostgreSQL database dump
--

-- Dumped from database version 17.5 (Ubuntu 17.5-1.pgdg22.04+1)
-- Dumped by pg_dump version 17.5 (Ubuntu 17.5-1.pgdg22.04+1)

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
-- Name: public; Type: SCHEMA; Schema: -; Owner: postgres
--

-- *not* creating schema, since initdb creates it


ALTER SCHEMA public OWNER TO postgres;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: api_keys; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.api_keys (
    api_key_id uuid DEFAULT gen_random_uuid() NOT NULL,
    service_account_id uuid,
    key_hash text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp without time zone,
    last_used_at timestamp without time zone,
    is_active boolean DEFAULT true
);


ALTER TABLE public.api_keys OWNER TO admin;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.audit_logs (
    id integer NOT NULL,
    user_id uuid,
    action character varying(100) NOT NULL,
    details jsonb,
    ip_address character varying(100),
    user_agent text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.audit_logs OWNER TO admin;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_logs_id_seq OWNER TO admin;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: cybersio_assets; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.cybersio_assets (
    asset_id uuid DEFAULT gen_random_uuid() NOT NULL,
    asset_name text NOT NULL,
    user_name text NOT NULL,
    ip_address inet NOT NULL,
    mac_address text,
    asset_type text,
    password text NOT NULL,
    operating_system text,
    protocol text,
    last_seen_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.cybersio_assets OWNER TO admin;

--
-- Name: cybersio_audit_logs; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.cybersio_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    username text,
    product_id text,
    service_name text,
    method text,
    endpoint text,
    status_code integer,
    ip_address text,
    user_agent text,
    response_time_ms integer,
    metadata jsonb,
    summary text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.cybersio_audit_logs OWNER TO admin;

--
-- Name: iam_realm_settings; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.iam_realm_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    realm_name character varying(255) NOT NULL,
    label character varying(255) NOT NULL,
    client_id character varying(255) NOT NULL,
    client_secret character varying(512) NOT NULL,
    redirect_uri character varying(1024) NOT NULL,
    is_active boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.iam_realm_settings OWNER TO admin;

--
-- Name: ldap_sync_audit; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.ldap_sync_audit (
    audit_id uuid DEFAULT gen_random_uuid() NOT NULL,
    sync_type character varying(32) NOT NULL,
    ldap_provider_id character varying(64),
    triggered_by character varying(100) DEFAULT 'api'::character varying,
    status character varying(32) DEFAULT 'running'::character varying NOT NULL,
    records_processed integer DEFAULT 0,
    records_created integer DEFAULT 0,
    records_updated integer DEFAULT 0,
    records_deactivated integer DEFAULT 0,
    error_message text,
    started_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    completed_at timestamp without time zone
);


ALTER TABLE public.ldap_sync_audit OWNER TO admin;

--
-- Name: license_audit_log; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.license_audit_log (
    audit_id uuid DEFAULT gen_random_uuid() NOT NULL,
    license_id integer,
    product_id integer,
    action character varying(64) NOT NULL,
    performed_by uuid,
    username text,
    details jsonb DEFAULT '{}'::jsonb,
    ip_address text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.license_audit_log OWNER TO admin;

--
-- Name: password_policy; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.password_policy (
    id integer NOT NULL,
    expire_days integer DEFAULT 365,
    min_length integer DEFAULT 8,
    max_length integer DEFAULT 64,
    min_uppercase integer DEFAULT 1,
    min_lowercase integer DEFAULT 1,
    min_digits integer DEFAULT 1,
    min_special integer DEFAULT 1,
    not_recently_used integer DEFAULT 3,
    not_recent_days integer DEFAULT 30,
    not_email boolean DEFAULT true,
    not_username boolean DEFAULT true,
    contains_username boolean DEFAULT false,
    max_auth_age integer DEFAULT 300,
    hashing_algorithm character varying(20) DEFAULT 'argon2'::character varying
);


ALTER TABLE public.password_policy OWNER TO admin;

--
-- Name: password_policy_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.password_policy_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.password_policy_id_seq OWNER TO admin;

--
-- Name: password_policy_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.password_policy_id_seq OWNED BY public.password_policy.id;


--
-- Name: platform_license; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.platform_license (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    license_key character varying(150) NOT NULL,
    start_date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    max_admins integer NOT NULL,
    current_admins integer DEFAULT 0,
    max_users integer NOT NULL,
    max_assets integer NOT NULL,
    current_users integer DEFAULT 0 NOT NULL,
    current_assets integer DEFAULT 0 NOT NULL,
    grace_days integer DEFAULT 7,
    grace_end_date timestamp without time zone GENERATED ALWAYS AS ((end_date + make_interval(days => grace_days))) STORED,
    metadata jsonb DEFAULT '{}'::jsonb,
    end_date timestamp without time zone NOT NULL,
    status character varying(20) DEFAULT 'issued'::character varying,
    renewal_count integer DEFAULT 0,
    revoked_reason text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    enforcement_mode character varying(20) DEFAULT 'hard'::character varying,
    CONSTRAINT platform_license_status_check CHECK (((status)::text = ANY ((ARRAY['issued'::character varying, 'active'::character varying, 'validated'::character varying, 'expired'::character varying, 'revoked'::character varying])::text[])))
);


ALTER TABLE public.platform_license OWNER TO admin;

--
-- Name: product_licenses; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.product_licenses (
    license_id integer NOT NULL,
    product_id integer NOT NULL,
    license_key character varying(150) NOT NULL,
    domain_name text,
    eps_value integer DEFAULT 0,
    storage_value numeric(12,2) DEFAULT 0,
    enforcement_mode character varying(20) DEFAULT 'hard'::character varying,
    start_date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    end_date timestamp without time zone NOT NULL,
    grace_days integer DEFAULT 7,
    grace_end_date timestamp without time zone GENERATED ALWAYS AS ((end_date + make_interval(days => grace_days))) STORED,
    status character varying(20) DEFAULT 'issued'::character varying,
    metadata jsonb DEFAULT '{}'::jsonb,
    renewal_count integer DEFAULT 0,
    revoked_reason text,
    warning_sent boolean DEFAULT false,
    expiry_notified boolean DEFAULT false,
    closure_notified boolean DEFAULT false,
    last_grace_email_sent date,
    support_start_date timestamp without time zone,
    support_end_date timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    max_assets integer DEFAULT 0 NOT NULL,
    current_assets integer DEFAULT 0 NOT NULL,
    CONSTRAINT product_licenses_enforcement_mode_check CHECK (((enforcement_mode)::text = ANY ((ARRAY['hard'::character varying, 'soft'::character varying])::text[]))),
    CONSTRAINT product_licenses_status_check CHECK (((status)::text = ANY ((ARRAY['issued'::character varying, 'active'::character varying, 'inactive'::character varying, 'validated'::character varying, 'expired'::character varying, 'revoked'::character varying])::text[])))
);


ALTER TABLE public.product_licenses OWNER TO admin;

--
-- Name: product_licenses_license_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.product_licenses_license_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_licenses_license_id_seq OWNER TO admin;

--
-- Name: product_licenses_license_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.product_licenses_license_id_seq OWNED BY public.product_licenses.license_id;


--
-- Name: products; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.products (
    product_id integer NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    supports_user_limits boolean DEFAULT true,
    supports_asset_limits boolean DEFAULT true,
    current_users integer DEFAULT 0,
    current_assets integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.products OWNER TO admin;

--
-- Name: profile; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.profile (
    profile_id integer NOT NULL,
    profile_name character varying(255) NOT NULL,
    profile_description text,
    product_name character varying(255) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.profile OWNER TO admin;

--
-- Name: profile_profile_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.profile_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.profile_profile_id_seq OWNER TO admin;

--
-- Name: profile_profile_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.profile_profile_id_seq OWNED BY public.profile.profile_id;


--
-- Name: profile_user_mapping; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.profile_user_mapping (
    user_id uuid NOT NULL,
    profile_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.profile_user_mapping OWNER TO admin;

--
-- Name: profile_user_mapping_profile_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.profile_user_mapping_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.profile_user_mapping_profile_id_seq OWNER TO admin;

--
-- Name: profile_user_mapping_profile_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.profile_user_mapping_profile_id_seq OWNED BY public.profile_user_mapping.profile_id;


--
-- Name: role_group_mappings; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.role_group_mappings (
    id integer NOT NULL,
    group_id integer NOT NULL,
    role_id integer NOT NULL
);


ALTER TABLE public.role_group_mappings OWNER TO admin;

--
-- Name: role_group_mappings_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.role_group_mappings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.role_group_mappings_id_seq OWNER TO admin;

--
-- Name: role_group_mappings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.role_group_mappings_id_seq OWNED BY public.role_group_mappings.id;


--
-- Name: role_groups; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.role_groups (
    group_id integer NOT NULL,
    group_name character varying(100) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    ldap_dn character varying(512),
    ldap_provider_id character varying(64)
);


ALTER TABLE public.role_groups OWNER TO admin;

--
-- Name: role_groups_group_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.role_groups_group_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.role_groups_group_id_seq OWNER TO admin;

--
-- Name: role_groups_group_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.role_groups_group_id_seq OWNED BY public.role_groups.group_id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.roles (
    role_id integer NOT NULL,
    role_name character varying(50) NOT NULL
);


ALTER TABLE public.roles OWNER TO admin;

--
-- Name: roles_role_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.roles_role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_role_id_seq OWNER TO admin;

--
-- Name: roles_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.roles_role_id_seq OWNED BY public.roles.role_id;


--
-- Name: security_settings; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.security_settings (
    id integer NOT NULL,
    setting_name character varying(100) NOT NULL,
    setting_value text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.security_settings OWNER TO admin;

--
-- Name: security_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.security_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.security_settings_id_seq OWNER TO admin;

--
-- Name: security_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.security_settings_id_seq OWNED BY public.security_settings.id;


--
-- Name: service_accounts; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.service_accounts (
    service_account_id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by uuid
);


ALTER TABLE public.service_accounts OWNER TO admin;

--
-- Name: sso_user_roles; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.sso_user_roles (
    sso_user_id uuid NOT NULL,
    role_id integer NOT NULL,
    username character varying(255)
);


ALTER TABLE public.sso_user_roles OWNER TO admin;

--
-- Name: sso_user_sessions; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.sso_user_sessions (
    session_id uuid DEFAULT gen_random_uuid() NOT NULL,
    sso_user_id uuid NOT NULL,
    jwt_id uuid NOT NULL,
    device_info text,
    ip_address text,
    refresh_token text,
    is_active boolean DEFAULT true,
    revoked boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    last_seen timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp without time zone
);


ALTER TABLE public.sso_user_sessions OWNER TO admin;

--
-- Name: sso_users; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.sso_users (
    sso_user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    keycloak_id character varying(255) NOT NULL,
    realm character varying(255) NOT NULL,
    user_name character varying(50) NOT NULL,
    user_email character varying(100) NOT NULL,
    user_contact character varying(20),
    user_active_status boolean DEFAULT true,
    first_name character varying(100),
    last_name character varying(100),
    is_deleted boolean DEFAULT false,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.sso_users OWNER TO admin;

--
-- Name: third_party_urls; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.third_party_urls (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    url text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.third_party_urls OWNER TO admin;

--
-- Name: third_party_urls_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.third_party_urls_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.third_party_urls_id_seq OWNER TO admin;

--
-- Name: third_party_urls_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.third_party_urls_id_seq OWNED BY public.third_party_urls.id;


--
-- Name: translations; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.translations (
    id integer NOT NULL,
    language_code character varying(10) NOT NULL,
    key character varying(100) NOT NULL,
    value text NOT NULL
);


ALTER TABLE public.translations OWNER TO admin;

--
-- Name: translations_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.translations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.translations_id_seq OWNER TO admin;

--
-- Name: translations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.translations_id_seq OWNED BY public.translations.id;


--
-- Name: user_credentials; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_credentials (
    cred_id text NOT NULL,
    user_id uuid NOT NULL,
    public_key text NOT NULL,
    counter bigint DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_credentials OWNER TO admin;

--
-- Name: user_password_history; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_password_history (
    id integer NOT NULL,
    user_id uuid,
    password_hash text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_password_history OWNER TO admin;

--
-- Name: user_password_history_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.user_password_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_password_history_id_seq OWNER TO admin;

--
-- Name: user_password_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.user_password_history_id_seq OWNED BY public.user_password_history.id;


--
-- Name: user_role_groups; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_role_groups (
    id integer NOT NULL,
    user_id uuid NOT NULL,
    group_id integer NOT NULL
);


ALTER TABLE public.user_role_groups OWNER TO admin;

--
-- Name: user_role_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.user_role_groups_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_role_groups_id_seq OWNER TO admin;

--
-- Name: user_role_groups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.user_role_groups_id_seq OWNED BY public.user_role_groups.id;


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role_id integer NOT NULL
);


ALTER TABLE public.user_roles OWNER TO admin;

--
-- Name: user_sessions; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_sessions (
    session_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    jwt_id uuid NOT NULL,
    device_info text,
    ip_address text,
    refresh_token text,
    is_active boolean DEFAULT true,
    revoked boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    last_seen timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp without time zone
);


ALTER TABLE public.user_sessions OWNER TO admin;

--
-- Name: users; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.users (
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_name character varying(50) NOT NULL,
    user_email character varying(100) NOT NULL,
    user_contact character varying(20),
    user_active_status boolean DEFAULT false,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    first_name character varying(100),
    last_name character varying(100),
    is_deleted boolean DEFAULT false,
    password character varying(255),
    realm character varying(255) DEFAULT 'local'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    admin_id uuid,
    ldap_dn character varying(512),
    ldap_provider_id character varying(64),
    department character varying(255),
    designation character varying(255),
    totp_enabled boolean DEFAULT false NOT NULL,
    totp_secret_encrypted text,
    totp_verified_at timestamp without time zone,
    totp_last_used_at timestamp without time zone,
    totp_last_used_step bigint,
    totp_enrolled_by uuid
);


ALTER TABLE public.users OWNER TO admin;

--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Name: password_policy id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.password_policy ALTER COLUMN id SET DEFAULT nextval('public.password_policy_id_seq'::regclass);


--
-- Name: product_licenses license_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses ALTER COLUMN license_id SET DEFAULT nextval('public.product_licenses_license_id_seq'::regclass);


--
-- Name: profile profile_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile ALTER COLUMN profile_id SET DEFAULT nextval('public.profile_profile_id_seq'::regclass);


--
-- Name: profile_user_mapping profile_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping ALTER COLUMN profile_id SET DEFAULT nextval('public.profile_user_mapping_profile_id_seq'::regclass);


--
-- Name: role_group_mappings id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings ALTER COLUMN id SET DEFAULT nextval('public.role_group_mappings_id_seq'::regclass);


--
-- Name: role_groups group_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_groups ALTER COLUMN group_id SET DEFAULT nextval('public.role_groups_group_id_seq'::regclass);


--
-- Name: roles role_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.roles ALTER COLUMN role_id SET DEFAULT nextval('public.roles_role_id_seq'::regclass);


--
-- Name: security_settings id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.security_settings ALTER COLUMN id SET DEFAULT nextval('public.security_settings_id_seq'::regclass);


--
-- Name: third_party_urls id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.third_party_urls ALTER COLUMN id SET DEFAULT nextval('public.third_party_urls_id_seq'::regclass);


--
-- Name: translations id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.translations ALTER COLUMN id SET DEFAULT nextval('public.translations_id_seq'::regclass);


--
-- Name: user_password_history id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_password_history ALTER COLUMN id SET DEFAULT nextval('public.user_password_history_id_seq'::regclass);


--
-- Name: user_role_groups id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups ALTER COLUMN id SET DEFAULT nextval('public.user_role_groups_id_seq'::regclass);


--
-- Name: api_keys api_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_pkey PRIMARY KEY (api_key_id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: cybersio_assets cybersio_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.cybersio_assets
    ADD CONSTRAINT cybersio_assets_pkey PRIMARY KEY (asset_id);


--
-- Name: cybersio_audit_logs cybersio_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.cybersio_audit_logs
    ADD CONSTRAINT cybersio_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: iam_realm_settings iam_realm_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.iam_realm_settings
    ADD CONSTRAINT iam_realm_settings_pkey PRIMARY KEY (id);


--
-- Name: iam_realm_settings iam_realm_settings_realm_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.iam_realm_settings
    ADD CONSTRAINT iam_realm_settings_realm_name_key UNIQUE (realm_name);


--
-- Name: ldap_sync_audit ldap_sync_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.ldap_sync_audit
    ADD CONSTRAINT ldap_sync_audit_pkey PRIMARY KEY (audit_id);


--
-- Name: license_audit_log license_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.license_audit_log
    ADD CONSTRAINT license_audit_log_pkey PRIMARY KEY (audit_id);


--
-- Name: password_policy password_policy_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.password_policy
    ADD CONSTRAINT password_policy_pkey PRIMARY KEY (id);


--
-- Name: platform_license platform_license_license_key_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.platform_license
    ADD CONSTRAINT platform_license_license_key_key UNIQUE (license_key);


--
-- Name: platform_license platform_license_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.platform_license
    ADD CONSTRAINT platform_license_pkey PRIMARY KEY (id);


--
-- Name: product_licenses product_licenses_license_key_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses
    ADD CONSTRAINT product_licenses_license_key_key UNIQUE (license_key);


--
-- Name: product_licenses product_licenses_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses
    ADD CONSTRAINT product_licenses_pkey PRIMARY KEY (license_id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (product_id);


--
-- Name: profile profile_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile
    ADD CONSTRAINT profile_pkey PRIMARY KEY (profile_id);


--
-- Name: profile profile_profile_name_product_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile
    ADD CONSTRAINT profile_profile_name_product_name_key UNIQUE (profile_name, product_name);


--
-- Name: profile_user_mapping profile_user_mapping_user_id_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping
    ADD CONSTRAINT profile_user_mapping_user_id_profile_id_key UNIQUE (user_id, profile_id);


--
-- Name: role_group_mappings role_group_mappings_group_id_role_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_group_id_role_id_key UNIQUE (group_id, role_id);


--
-- Name: role_group_mappings role_group_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_pkey PRIMARY KEY (id);


--
-- Name: role_groups role_groups_group_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_groups
    ADD CONSTRAINT role_groups_group_name_key UNIQUE (group_name);


--
-- Name: role_groups role_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_groups
    ADD CONSTRAINT role_groups_pkey PRIMARY KEY (group_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (role_id);


--
-- Name: roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: security_settings security_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.security_settings
    ADD CONSTRAINT security_settings_pkey PRIMARY KEY (id);


--
-- Name: security_settings security_settings_setting_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.security_settings
    ADD CONSTRAINT security_settings_setting_name_key UNIQUE (setting_name);


--
-- Name: service_accounts service_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.service_accounts
    ADD CONSTRAINT service_accounts_pkey PRIMARY KEY (service_account_id);


--
-- Name: sso_user_roles sso_user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_roles
    ADD CONSTRAINT sso_user_roles_pkey PRIMARY KEY (sso_user_id, role_id);


--
-- Name: sso_user_sessions sso_user_sessions_jwt_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_sessions
    ADD CONSTRAINT sso_user_sessions_jwt_id_key UNIQUE (jwt_id);


--
-- Name: sso_user_sessions sso_user_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_sessions
    ADD CONSTRAINT sso_user_sessions_pkey PRIMARY KEY (session_id);


--
-- Name: sso_users sso_users_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_users
    ADD CONSTRAINT sso_users_pkey PRIMARY KEY (sso_user_id);


--
-- Name: sso_users sso_users_realm_keycloak_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_users
    ADD CONSTRAINT sso_users_realm_keycloak_id_key UNIQUE (realm, keycloak_id);


--
-- Name: third_party_urls third_party_urls_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.third_party_urls
    ADD CONSTRAINT third_party_urls_name_key UNIQUE (name);


--
-- Name: third_party_urls third_party_urls_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.third_party_urls
    ADD CONSTRAINT third_party_urls_pkey PRIMARY KEY (id);


--
-- Name: translations translations_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.translations
    ADD CONSTRAINT translations_pkey PRIMARY KEY (id);


--
-- Name: user_credentials user_credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_pkey PRIMARY KEY (cred_id);


--
-- Name: user_password_history user_password_history_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_password_history
    ADD CONSTRAINT user_password_history_pkey PRIMARY KEY (id);


--
-- Name: user_role_groups user_role_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_pkey PRIMARY KEY (id);


--
-- Name: user_role_groups user_role_groups_user_id_group_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_user_id_group_id_key UNIQUE (user_id, group_id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: user_sessions user_sessions_jwt_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_jwt_id_key UNIQUE (jwt_id);


--
-- Name: user_sessions user_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_pkey PRIMARY KEY (session_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: users users_user_email_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_user_email_key UNIQUE (user_email);


--
-- Name: idx_iam_realm_settings_active_sort; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_iam_realm_settings_active_sort ON public.iam_realm_settings USING btree (is_active, sort_order, realm_name);


--
-- Name: idx_license_audit_log_created_at; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_license_audit_log_created_at ON public.license_audit_log USING btree (created_at DESC);


--
-- Name: idx_license_audit_log_license_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_license_audit_log_license_id ON public.license_audit_log USING btree (license_id);


--
-- Name: idx_role_groups_ldap_provider_name; Type: INDEX; Schema: public; Owner: admin
--

CREATE UNIQUE INDEX idx_role_groups_ldap_provider_name ON public.role_groups USING btree (ldap_provider_id, group_name) WHERE (ldap_provider_id IS NOT NULL);


--
-- Name: idx_sso_user_sessions_jwt_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_sso_user_sessions_jwt_id ON public.sso_user_sessions USING btree (jwt_id);


--
-- Name: idx_sso_user_sessions_sso_user_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_sso_user_sessions_sso_user_id ON public.sso_user_sessions USING btree (sso_user_id);


--
-- Name: idx_sso_users_realm_email; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_sso_users_realm_email ON public.sso_users USING btree (realm, user_email);


--
-- Name: idx_user_sessions_active; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_user_sessions_active ON public.user_sessions USING btree (user_id, is_active, revoked);


--
-- Name: idx_user_sessions_jwt_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_user_sessions_jwt_id ON public.user_sessions USING btree (jwt_id);


--
-- Name: idx_user_sessions_user_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_user_sessions_user_id ON public.user_sessions USING btree (user_id);


--
-- Name: idx_users_ldap_dn; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_users_ldap_dn ON public.users USING btree (ldap_dn) WHERE (ldap_dn IS NOT NULL);


--
-- Name: idx_users_ldap_provider_dn; Type: INDEX; Schema: public; Owner: admin
--

CREATE UNIQUE INDEX idx_users_ldap_provider_dn ON public.users USING btree (ldap_provider_id, ldap_dn) WHERE ((ldap_provider_id IS NOT NULL) AND (ldap_dn IS NOT NULL));


--
-- Name: idx_users_totp_enabled; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_users_totp_enabled ON public.users USING btree (totp_enabled);


--
-- Name: api_keys api_keys_service_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_service_account_id_fkey FOREIGN KEY (service_account_id) REFERENCES public.service_accounts(service_account_id) ON DELETE CASCADE;


--
-- Name: license_audit_log license_audit_log_license_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.license_audit_log
    ADD CONSTRAINT license_audit_log_license_id_fkey FOREIGN KEY (license_id) REFERENCES public.product_licenses(license_id) ON DELETE SET NULL;


--
-- Name: license_audit_log license_audit_log_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.license_audit_log
    ADD CONSTRAINT license_audit_log_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE SET NULL;


--
-- Name: product_licenses product_licenses_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses
    ADD CONSTRAINT product_licenses_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE RESTRICT;


--
-- Name: profile_user_mapping profile_user_mapping_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping
    ADD CONSTRAINT profile_user_mapping_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profile(profile_id) ON DELETE CASCADE;


--
-- Name: profile_user_mapping profile_user_mapping_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping
    ADD CONSTRAINT profile_user_mapping_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: role_group_mappings role_group_mappings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.role_groups(group_id) ON DELETE CASCADE;


--
-- Name: role_group_mappings role_group_mappings_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: service_accounts service_accounts_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.service_accounts
    ADD CONSTRAINT service_accounts_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id);


--
-- Name: sso_user_roles sso_user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_roles
    ADD CONSTRAINT sso_user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: sso_user_roles sso_user_roles_sso_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_roles
    ADD CONSTRAINT sso_user_roles_sso_user_id_fkey FOREIGN KEY (sso_user_id) REFERENCES public.sso_users(sso_user_id) ON DELETE CASCADE;


--
-- Name: sso_user_sessions sso_user_sessions_sso_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_sessions
    ADD CONSTRAINT sso_user_sessions_sso_user_id_fkey FOREIGN KEY (sso_user_id) REFERENCES public.sso_users(sso_user_id) ON DELETE CASCADE;


--
-- Name: user_credentials user_credentials_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_password_history user_password_history_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_password_history
    ADD CONSTRAINT user_password_history_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_role_groups user_role_groups_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.role_groups(group_id) ON DELETE CASCADE;


--
-- Name: user_role_groups user_role_groups_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_sessions user_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: users users_totp_enrolled_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_totp_enrolled_by_fkey FOREIGN KEY (totp_enrolled_by) REFERENCES public.users(user_id);


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: postgres
--

REVOKE USAGE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO PUBLIC;


--
-- PostgreSQL database dump complete
--






--
-- PostgreSQL database dump
--

-- Dumped from database version 17.5 (Ubuntu 17.5-1.pgdg22.04+1)
-- Dumped by pg_dump version 17.5 (Ubuntu 17.5-1.pgdg22.04+1)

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
-- Name: public; Type: SCHEMA; Schema: -; Owner: postgres
--

-- *not* creating schema, since initdb creates it


ALTER SCHEMA public OWNER TO postgres;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: api_keys; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.api_keys (
    api_key_id uuid DEFAULT gen_random_uuid() NOT NULL,
    service_account_id uuid,
    key_hash text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp without time zone,
    last_used_at timestamp without time zone,
    is_active boolean DEFAULT true
);


ALTER TABLE public.api_keys OWNER TO admin;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.audit_logs (
    id integer NOT NULL,
    user_id uuid,
    action character varying(100) NOT NULL,
    details jsonb,
    ip_address character varying(100),
    user_agent text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.audit_logs OWNER TO admin;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_logs_id_seq OWNER TO admin;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: cybersio_assets; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.cybersio_assets (
    asset_id uuid DEFAULT gen_random_uuid() NOT NULL,
    asset_name text NOT NULL,
    user_name text NOT NULL,
    ip_address inet NOT NULL,
    mac_address text,
    asset_type text,
    password text NOT NULL,
    operating_system text,
    protocol text,
    last_seen_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.cybersio_assets OWNER TO admin;

--
-- Name: cybersio_audit_logs; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.cybersio_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    username text,
    product_id text,
    service_name text,
    method text,
    endpoint text,
    status_code integer,
    ip_address text,
    user_agent text,
    response_time_ms integer,
    metadata jsonb,
    summary text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.cybersio_audit_logs OWNER TO admin;

--
-- Name: iam_realm_settings; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.iam_realm_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    realm_name character varying(255) NOT NULL,
    label character varying(255) NOT NULL,
    client_id character varying(255) NOT NULL,
    client_secret character varying(512) NOT NULL,
    redirect_uri character varying(1024) NOT NULL,
    is_active boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.iam_realm_settings OWNER TO admin;

--
-- Name: ldap_sync_audit; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.ldap_sync_audit (
    audit_id uuid DEFAULT gen_random_uuid() NOT NULL,
    sync_type character varying(32) NOT NULL,
    ldap_provider_id character varying(64),
    triggered_by character varying(100) DEFAULT 'api'::character varying,
    status character varying(32) DEFAULT 'running'::character varying NOT NULL,
    records_processed integer DEFAULT 0,
    records_created integer DEFAULT 0,
    records_updated integer DEFAULT 0,
    records_deactivated integer DEFAULT 0,
    error_message text,
    started_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    completed_at timestamp without time zone
);


ALTER TABLE public.ldap_sync_audit OWNER TO admin;

--
-- Name: license_audit_log; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.license_audit_log (
    audit_id uuid DEFAULT gen_random_uuid() NOT NULL,
    license_id integer,
    product_id integer,
    action character varying(64) NOT NULL,
    performed_by uuid,
    username text,
    details jsonb DEFAULT '{}'::jsonb,
    ip_address text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.license_audit_log OWNER TO admin;

--
-- Name: password_policy; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.password_policy (
    id integer NOT NULL,
    expire_days integer DEFAULT 365,
    min_length integer DEFAULT 8,
    max_length integer DEFAULT 64,
    min_uppercase integer DEFAULT 1,
    min_lowercase integer DEFAULT 1,
    min_digits integer DEFAULT 1,
    min_special integer DEFAULT 1,
    not_recently_used integer DEFAULT 3,
    not_recent_days integer DEFAULT 30,
    not_email boolean DEFAULT true,
    not_username boolean DEFAULT true,
    contains_username boolean DEFAULT false,
    max_auth_age integer DEFAULT 300,
    hashing_algorithm character varying(20) DEFAULT 'argon2'::character varying
);


ALTER TABLE public.password_policy OWNER TO admin;

--
-- Name: password_policy_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.password_policy_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.password_policy_id_seq OWNER TO admin;

--
-- Name: password_policy_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.password_policy_id_seq OWNED BY public.password_policy.id;


--
-- Name: platform_license; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.platform_license (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    license_key character varying(150) NOT NULL,
    start_date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    max_admins integer NOT NULL,
    current_admins integer DEFAULT 0,
    max_users integer NOT NULL,
    max_assets integer NOT NULL,
    current_users integer DEFAULT 0 NOT NULL,
    current_assets integer DEFAULT 0 NOT NULL,
    grace_days integer DEFAULT 7,
    grace_end_date timestamp without time zone GENERATED ALWAYS AS ((end_date + make_interval(days => grace_days))) STORED,
    metadata jsonb DEFAULT '{}'::jsonb,
    end_date timestamp without time zone NOT NULL,
    status character varying(20) DEFAULT 'issued'::character varying,
    renewal_count integer DEFAULT 0,
    revoked_reason text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    enforcement_mode character varying(20) DEFAULT 'hard'::character varying,
    CONSTRAINT platform_license_status_check CHECK (((status)::text = ANY ((ARRAY['issued'::character varying, 'active'::character varying, 'validated'::character varying, 'expired'::character varying, 'revoked'::character varying])::text[])))
);


ALTER TABLE public.platform_license OWNER TO admin;

--
-- Name: product_licenses; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.product_licenses (
    license_id integer NOT NULL,
    product_id integer NOT NULL,
    license_key character varying(150) NOT NULL,
    domain_name text,
    eps_value integer DEFAULT 0,
    storage_value numeric(12,2) DEFAULT 0,
    enforcement_mode character varying(20) DEFAULT 'hard'::character varying,
    start_date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    end_date timestamp without time zone NOT NULL,
    grace_days integer DEFAULT 7,
    grace_end_date timestamp without time zone GENERATED ALWAYS AS ((end_date + make_interval(days => grace_days))) STORED,
    status character varying(20) DEFAULT 'issued'::character varying,
    metadata jsonb DEFAULT '{}'::jsonb,
    renewal_count integer DEFAULT 0,
    revoked_reason text,
    warning_sent boolean DEFAULT false,
    expiry_notified boolean DEFAULT false,
    closure_notified boolean DEFAULT false,
    last_grace_email_sent date,
    support_start_date timestamp without time zone,
    support_end_date timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    max_assets integer DEFAULT 0 NOT NULL,
    current_assets integer DEFAULT 0 NOT NULL,
    CONSTRAINT product_licenses_enforcement_mode_check CHECK (((enforcement_mode)::text = ANY ((ARRAY['hard'::character varying, 'soft'::character varying])::text[]))),
    CONSTRAINT product_licenses_status_check CHECK (((status)::text = ANY ((ARRAY['issued'::character varying, 'active'::character varying, 'inactive'::character varying, 'validated'::character varying, 'expired'::character varying, 'revoked'::character varying])::text[])))
);


ALTER TABLE public.product_licenses OWNER TO admin;

--
-- Name: product_licenses_license_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.product_licenses_license_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_licenses_license_id_seq OWNER TO admin;

--
-- Name: product_licenses_license_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.product_licenses_license_id_seq OWNED BY public.product_licenses.license_id;


--
-- Name: products; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.products (
    product_id integer NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    supports_user_limits boolean DEFAULT true,
    supports_asset_limits boolean DEFAULT true,
    current_users integer DEFAULT 0,
    current_assets integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.products OWNER TO admin;

--
-- Name: profile; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.profile (
    profile_id integer NOT NULL,
    profile_name character varying(255) NOT NULL,
    profile_description text,
    product_name character varying(255) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.profile OWNER TO admin;

--
-- Name: profile_profile_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.profile_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.profile_profile_id_seq OWNER TO admin;

--
-- Name: profile_profile_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.profile_profile_id_seq OWNED BY public.profile.profile_id;


--
-- Name: profile_user_mapping; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.profile_user_mapping (
    user_id uuid NOT NULL,
    profile_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.profile_user_mapping OWNER TO admin;

--
-- Name: profile_user_mapping_profile_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.profile_user_mapping_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.profile_user_mapping_profile_id_seq OWNER TO admin;

--
-- Name: profile_user_mapping_profile_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.profile_user_mapping_profile_id_seq OWNED BY public.profile_user_mapping.profile_id;


--
-- Name: role_group_mappings; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.role_group_mappings (
    id integer NOT NULL,
    group_id integer NOT NULL,
    role_id integer NOT NULL
);


ALTER TABLE public.role_group_mappings OWNER TO admin;

--
-- Name: role_group_mappings_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.role_group_mappings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.role_group_mappings_id_seq OWNER TO admin;

--
-- Name: role_group_mappings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.role_group_mappings_id_seq OWNED BY public.role_group_mappings.id;


--
-- Name: role_groups; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.role_groups (
    group_id integer NOT NULL,
    group_name character varying(100) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    ldap_dn character varying(512),
    ldap_provider_id character varying(64)
);


ALTER TABLE public.role_groups OWNER TO admin;

--
-- Name: role_groups_group_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.role_groups_group_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.role_groups_group_id_seq OWNER TO admin;

--
-- Name: role_groups_group_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.role_groups_group_id_seq OWNED BY public.role_groups.group_id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.roles (
    role_id integer NOT NULL,
    role_name character varying(50) NOT NULL
);


ALTER TABLE public.roles OWNER TO admin;

--
-- Name: roles_role_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.roles_role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_role_id_seq OWNER TO admin;

--
-- Name: roles_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.roles_role_id_seq OWNED BY public.roles.role_id;


--
-- Name: security_settings; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.security_settings (
    id integer NOT NULL,
    setting_name character varying(100) NOT NULL,
    setting_value text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.security_settings OWNER TO admin;

--
-- Name: security_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.security_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.security_settings_id_seq OWNER TO admin;

--
-- Name: security_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.security_settings_id_seq OWNED BY public.security_settings.id;


--
-- Name: service_accounts; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.service_accounts (
    service_account_id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by uuid
);


ALTER TABLE public.service_accounts OWNER TO admin;

--
-- Name: sso_user_roles; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.sso_user_roles (
    sso_user_id uuid NOT NULL,
    role_id integer NOT NULL,
    username character varying(255)
);


ALTER TABLE public.sso_user_roles OWNER TO admin;

--
-- Name: sso_user_sessions; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.sso_user_sessions (
    session_id uuid DEFAULT gen_random_uuid() NOT NULL,
    sso_user_id uuid NOT NULL,
    jwt_id uuid NOT NULL,
    device_info text,
    ip_address text,
    refresh_token text,
    is_active boolean DEFAULT true,
    revoked boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    last_seen timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp without time zone
);


ALTER TABLE public.sso_user_sessions OWNER TO admin;

--
-- Name: sso_users; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.sso_users (
    sso_user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    keycloak_id character varying(255) NOT NULL,
    realm character varying(255) NOT NULL,
    user_name character varying(50) NOT NULL,
    user_email character varying(100) NOT NULL,
    user_contact character varying(20),
    user_active_status boolean DEFAULT true,
    first_name character varying(100),
    last_name character varying(100),
    is_deleted boolean DEFAULT false,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.sso_users OWNER TO admin;

--
-- Name: third_party_urls; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.third_party_urls (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    url text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.third_party_urls OWNER TO admin;

--
-- Name: third_party_urls_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.third_party_urls_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.third_party_urls_id_seq OWNER TO admin;

--
-- Name: third_party_urls_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.third_party_urls_id_seq OWNED BY public.third_party_urls.id;


--
-- Name: translations; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.translations (
    id integer NOT NULL,
    language_code character varying(10) NOT NULL,
    key character varying(100) NOT NULL,
    value text NOT NULL
);


ALTER TABLE public.translations OWNER TO admin;

--
-- Name: translations_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.translations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.translations_id_seq OWNER TO admin;

--
-- Name: translations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.translations_id_seq OWNED BY public.translations.id;


--
-- Name: user_credentials; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_credentials (
    cred_id text NOT NULL,
    user_id uuid NOT NULL,
    public_key text NOT NULL,
    counter bigint DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_credentials OWNER TO admin;

--
-- Name: user_password_history; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_password_history (
    id integer NOT NULL,
    user_id uuid,
    password_hash text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_password_history OWNER TO admin;

--
-- Name: user_password_history_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.user_password_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_password_history_id_seq OWNER TO admin;

--
-- Name: user_password_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.user_password_history_id_seq OWNED BY public.user_password_history.id;


--
-- Name: user_role_groups; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_role_groups (
    id integer NOT NULL,
    user_id uuid NOT NULL,
    group_id integer NOT NULL
);


ALTER TABLE public.user_role_groups OWNER TO admin;

--
-- Name: user_role_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

CREATE SEQUENCE public.user_role_groups_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_role_groups_id_seq OWNER TO admin;

--
-- Name: user_role_groups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: admin
--

ALTER SEQUENCE public.user_role_groups_id_seq OWNED BY public.user_role_groups.id;


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role_id integer NOT NULL
);


ALTER TABLE public.user_roles OWNER TO admin;

--
-- Name: user_sessions; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.user_sessions (
    session_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    jwt_id uuid NOT NULL,
    device_info text,
    ip_address text,
    refresh_token text,
    is_active boolean DEFAULT true,
    revoked boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    last_seen timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp without time zone
);


ALTER TABLE public.user_sessions OWNER TO admin;

--
-- Name: users; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.users (
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_name character varying(50) NOT NULL,
    user_email character varying(100) NOT NULL,
    user_contact character varying(20),
    user_active_status boolean DEFAULT false,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    first_name character varying(100),
    last_name character varying(100),
    is_deleted boolean DEFAULT false,
    password character varying(255),
    realm character varying(255) DEFAULT 'local'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    admin_id uuid,
    ldap_dn character varying(512),
    ldap_provider_id character varying(64),
    department character varying(255),
    designation character varying(255),
    totp_enabled boolean DEFAULT false NOT NULL,
    totp_secret_encrypted text,
    totp_verified_at timestamp without time zone,
    totp_last_used_at timestamp without time zone,
    totp_last_used_step bigint,
    totp_enrolled_by uuid
);


ALTER TABLE public.users OWNER TO admin;

--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Name: password_policy id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.password_policy ALTER COLUMN id SET DEFAULT nextval('public.password_policy_id_seq'::regclass);


--
-- Name: product_licenses license_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses ALTER COLUMN license_id SET DEFAULT nextval('public.product_licenses_license_id_seq'::regclass);


--
-- Name: profile profile_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile ALTER COLUMN profile_id SET DEFAULT nextval('public.profile_profile_id_seq'::regclass);


--
-- Name: profile_user_mapping profile_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping ALTER COLUMN profile_id SET DEFAULT nextval('public.profile_user_mapping_profile_id_seq'::regclass);


--
-- Name: role_group_mappings id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings ALTER COLUMN id SET DEFAULT nextval('public.role_group_mappings_id_seq'::regclass);


--
-- Name: role_groups group_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_groups ALTER COLUMN group_id SET DEFAULT nextval('public.role_groups_group_id_seq'::regclass);


--
-- Name: roles role_id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.roles ALTER COLUMN role_id SET DEFAULT nextval('public.roles_role_id_seq'::regclass);


--
-- Name: security_settings id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.security_settings ALTER COLUMN id SET DEFAULT nextval('public.security_settings_id_seq'::regclass);


--
-- Name: third_party_urls id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.third_party_urls ALTER COLUMN id SET DEFAULT nextval('public.third_party_urls_id_seq'::regclass);


--
-- Name: translations id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.translations ALTER COLUMN id SET DEFAULT nextval('public.translations_id_seq'::regclass);


--
-- Name: user_password_history id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_password_history ALTER COLUMN id SET DEFAULT nextval('public.user_password_history_id_seq'::regclass);


--
-- Name: user_role_groups id; Type: DEFAULT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups ALTER COLUMN id SET DEFAULT nextval('public.user_role_groups_id_seq'::regclass);


--
-- Name: api_keys api_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_pkey PRIMARY KEY (api_key_id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: cybersio_assets cybersio_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.cybersio_assets
    ADD CONSTRAINT cybersio_assets_pkey PRIMARY KEY (asset_id);


--
-- Name: cybersio_audit_logs cybersio_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.cybersio_audit_logs
    ADD CONSTRAINT cybersio_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: iam_realm_settings iam_realm_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.iam_realm_settings
    ADD CONSTRAINT iam_realm_settings_pkey PRIMARY KEY (id);


--
-- Name: iam_realm_settings iam_realm_settings_realm_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.iam_realm_settings
    ADD CONSTRAINT iam_realm_settings_realm_name_key UNIQUE (realm_name);


--
-- Name: ldap_sync_audit ldap_sync_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.ldap_sync_audit
    ADD CONSTRAINT ldap_sync_audit_pkey PRIMARY KEY (audit_id);


--
-- Name: license_audit_log license_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.license_audit_log
    ADD CONSTRAINT license_audit_log_pkey PRIMARY KEY (audit_id);


--
-- Name: password_policy password_policy_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.password_policy
    ADD CONSTRAINT password_policy_pkey PRIMARY KEY (id);


--
-- Name: platform_license platform_license_license_key_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.platform_license
    ADD CONSTRAINT platform_license_license_key_key UNIQUE (license_key);


--
-- Name: platform_license platform_license_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.platform_license
    ADD CONSTRAINT platform_license_pkey PRIMARY KEY (id);


--
-- Name: product_licenses product_licenses_license_key_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses
    ADD CONSTRAINT product_licenses_license_key_key UNIQUE (license_key);


--
-- Name: product_licenses product_licenses_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses
    ADD CONSTRAINT product_licenses_pkey PRIMARY KEY (license_id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (product_id);


--
-- Name: profile profile_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile
    ADD CONSTRAINT profile_pkey PRIMARY KEY (profile_id);


--
-- Name: profile profile_profile_name_product_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile
    ADD CONSTRAINT profile_profile_name_product_name_key UNIQUE (profile_name, product_name);


--
-- Name: profile_user_mapping profile_user_mapping_user_id_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping
    ADD CONSTRAINT profile_user_mapping_user_id_profile_id_key UNIQUE (user_id, profile_id);


--
-- Name: role_group_mappings role_group_mappings_group_id_role_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_group_id_role_id_key UNIQUE (group_id, role_id);


--
-- Name: role_group_mappings role_group_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_pkey PRIMARY KEY (id);


--
-- Name: role_groups role_groups_group_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_groups
    ADD CONSTRAINT role_groups_group_name_key UNIQUE (group_name);


--
-- Name: role_groups role_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_groups
    ADD CONSTRAINT role_groups_pkey PRIMARY KEY (group_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (role_id);


--
-- Name: roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: security_settings security_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.security_settings
    ADD CONSTRAINT security_settings_pkey PRIMARY KEY (id);


--
-- Name: security_settings security_settings_setting_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.security_settings
    ADD CONSTRAINT security_settings_setting_name_key UNIQUE (setting_name);


--
-- Name: service_accounts service_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.service_accounts
    ADD CONSTRAINT service_accounts_pkey PRIMARY KEY (service_account_id);


--
-- Name: sso_user_roles sso_user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_roles
    ADD CONSTRAINT sso_user_roles_pkey PRIMARY KEY (sso_user_id, role_id);


--
-- Name: sso_user_sessions sso_user_sessions_jwt_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_sessions
    ADD CONSTRAINT sso_user_sessions_jwt_id_key UNIQUE (jwt_id);


--
-- Name: sso_user_sessions sso_user_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_sessions
    ADD CONSTRAINT sso_user_sessions_pkey PRIMARY KEY (session_id);


--
-- Name: sso_users sso_users_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_users
    ADD CONSTRAINT sso_users_pkey PRIMARY KEY (sso_user_id);


--
-- Name: sso_users sso_users_realm_keycloak_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_users
    ADD CONSTRAINT sso_users_realm_keycloak_id_key UNIQUE (realm, keycloak_id);


--
-- Name: third_party_urls third_party_urls_name_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.third_party_urls
    ADD CONSTRAINT third_party_urls_name_key UNIQUE (name);


--
-- Name: third_party_urls third_party_urls_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.third_party_urls
    ADD CONSTRAINT third_party_urls_pkey PRIMARY KEY (id);


--
-- Name: translations translations_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.translations
    ADD CONSTRAINT translations_pkey PRIMARY KEY (id);


--
-- Name: user_credentials user_credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_pkey PRIMARY KEY (cred_id);


--
-- Name: user_password_history user_password_history_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_password_history
    ADD CONSTRAINT user_password_history_pkey PRIMARY KEY (id);


--
-- Name: user_role_groups user_role_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_pkey PRIMARY KEY (id);


--
-- Name: user_role_groups user_role_groups_user_id_group_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_user_id_group_id_key UNIQUE (user_id, group_id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: user_sessions user_sessions_jwt_id_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_jwt_id_key UNIQUE (jwt_id);


--
-- Name: user_sessions user_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_pkey PRIMARY KEY (session_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: users users_user_email_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_user_email_key UNIQUE (user_email);


--
-- Name: idx_iam_realm_settings_active_sort; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_iam_realm_settings_active_sort ON public.iam_realm_settings USING btree (is_active, sort_order, realm_name);


--
-- Name: idx_license_audit_log_created_at; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_license_audit_log_created_at ON public.license_audit_log USING btree (created_at DESC);


--
-- Name: idx_license_audit_log_license_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_license_audit_log_license_id ON public.license_audit_log USING btree (license_id);


--
-- Name: idx_role_groups_ldap_provider_name; Type: INDEX; Schema: public; Owner: admin
--

CREATE UNIQUE INDEX idx_role_groups_ldap_provider_name ON public.role_groups USING btree (ldap_provider_id, group_name) WHERE (ldap_provider_id IS NOT NULL);


--
-- Name: idx_sso_user_sessions_jwt_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_sso_user_sessions_jwt_id ON public.sso_user_sessions USING btree (jwt_id);


--
-- Name: idx_sso_user_sessions_sso_user_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_sso_user_sessions_sso_user_id ON public.sso_user_sessions USING btree (sso_user_id);


--
-- Name: idx_sso_users_realm_email; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_sso_users_realm_email ON public.sso_users USING btree (realm, user_email);


--
-- Name: idx_user_sessions_active; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_user_sessions_active ON public.user_sessions USING btree (user_id, is_active, revoked);


--
-- Name: idx_user_sessions_jwt_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_user_sessions_jwt_id ON public.user_sessions USING btree (jwt_id);


--
-- Name: idx_user_sessions_user_id; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_user_sessions_user_id ON public.user_sessions USING btree (user_id);


--
-- Name: idx_users_ldap_dn; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_users_ldap_dn ON public.users USING btree (ldap_dn) WHERE (ldap_dn IS NOT NULL);


--
-- Name: idx_users_ldap_provider_dn; Type: INDEX; Schema: public; Owner: admin
--

CREATE UNIQUE INDEX idx_users_ldap_provider_dn ON public.users USING btree (ldap_provider_id, ldap_dn) WHERE ((ldap_provider_id IS NOT NULL) AND (ldap_dn IS NOT NULL));


--
-- Name: idx_users_totp_enabled; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_users_totp_enabled ON public.users USING btree (totp_enabled);


--
-- Name: api_keys api_keys_service_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_service_account_id_fkey FOREIGN KEY (service_account_id) REFERENCES public.service_accounts(service_account_id) ON DELETE CASCADE;


--
-- Name: license_audit_log license_audit_log_license_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.license_audit_log
    ADD CONSTRAINT license_audit_log_license_id_fkey FOREIGN KEY (license_id) REFERENCES public.product_licenses(license_id) ON DELETE SET NULL;


--
-- Name: license_audit_log license_audit_log_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.license_audit_log
    ADD CONSTRAINT license_audit_log_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE SET NULL;


--
-- Name: product_licenses product_licenses_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.product_licenses
    ADD CONSTRAINT product_licenses_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE RESTRICT;


--
-- Name: profile_user_mapping profile_user_mapping_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping
    ADD CONSTRAINT profile_user_mapping_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profile(profile_id) ON DELETE CASCADE;


--
-- Name: profile_user_mapping profile_user_mapping_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.profile_user_mapping
    ADD CONSTRAINT profile_user_mapping_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: role_group_mappings role_group_mappings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.role_groups(group_id) ON DELETE CASCADE;


--
-- Name: role_group_mappings role_group_mappings_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.role_group_mappings
    ADD CONSTRAINT role_group_mappings_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: service_accounts service_accounts_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.service_accounts
    ADD CONSTRAINT service_accounts_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id);


--
-- Name: sso_user_roles sso_user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_roles
    ADD CONSTRAINT sso_user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: sso_user_roles sso_user_roles_sso_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_roles
    ADD CONSTRAINT sso_user_roles_sso_user_id_fkey FOREIGN KEY (sso_user_id) REFERENCES public.sso_users(sso_user_id) ON DELETE CASCADE;


--
-- Name: sso_user_sessions sso_user_sessions_sso_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.sso_user_sessions
    ADD CONSTRAINT sso_user_sessions_sso_user_id_fkey FOREIGN KEY (sso_user_id) REFERENCES public.sso_users(sso_user_id) ON DELETE CASCADE;


--
-- Name: user_credentials user_credentials_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_password_history user_password_history_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_password_history
    ADD CONSTRAINT user_password_history_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_role_groups user_role_groups_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.role_groups(group_id) ON DELETE CASCADE;


--
-- Name: user_role_groups user_role_groups_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_role_groups
    ADD CONSTRAINT user_role_groups_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: user_sessions user_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.user_sessions
    ADD CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: users users_totp_enrolled_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_totp_enrolled_by_fkey FOREIGN KEY (totp_enrolled_by) REFERENCES public.users(user_id);


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: postgres
--

REVOKE USAGE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO PUBLIC;


--
-- PostgreSQL database dump complete
--

