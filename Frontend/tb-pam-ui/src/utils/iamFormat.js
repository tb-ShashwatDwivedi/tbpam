
/**
 * Field helpers for the CyberSIO IAM resources (permissions / roles / profiles).
 *
 * The IAM API returns slightly different shapes per resource (embedded product
 * object vs. flat product columns, camelCase vs. snake_case timestamps), so the
 * UI reads every field through these defensive accessors.
 */
export const PAM_PRODUCT_CODE = 'tbpam';
const IAM_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** CyberSIO product_id — not the string product code (`tbpam`). */
export const isIamProductUuid = (value) => IAM_UUID_RE.test(String(value || '').trim());
export const asArray = (value) => (Array.isArray(value) ? value : []);
export const findPamProduct = (products = []) =>
    products.find((product) => String(product?.code || '').toLowerCase() === PAM_PRODUCT_CODE) ?? null;
export const pamProductUuid = (products = []) => {
    const id = findPamProduct(products)?.id ?? '';
    return isIamProductUuid(id) ? id : '';
};
/** Query params for IAM list APIs — productCode always; productId only when UUID. */
export const pamIamListQuery = (products, extra = {}) => {
    const base = { product: PAM_PRODUCT_CODE, productCode: PAM_PRODUCT_CODE, ...extra };
    const productId = pamProductUuid(products);
    return productId ? { ...base, productId } : base;
};
/** Product descriptor: `{ id, name, code }` — works for embedded and flat rows. */
export const getProduct = (row) => {
    if (!row) return { id: '', name: '', code: '' };
    const embedded = row.product ?? row.Product ?? null;
    const id = embedded?.id ?? embedded?.productId ?? row.productId ?? row.product_id ?? '';
    const name = embedded?.name ?? embedded?.productName ?? row.productName ?? row.product_name ?? '';
    const code = embedded?.code ?? embedded?.productCode ?? row.productCode ?? row.product_code ?? '';
    return { id: id ?? '', name: name ?? '', code: code ?? '' };
};
/** "CyberSIO (cybersio)" — the label used in the role / profile forms. */
export const getProductLabel = (product) => {
    if (!product) return '';
    const name = String(product.name || '').trim();
    const code = String(product.code || '').trim();
    if (name && code && name.toLowerCase() === code.toLowerCase()) return name;
    if (name && code) return `${name} (${code})`;
    return name || code || '';
};
export const getCreatedAt = (row) =>
    row?.createdAt ?? row?.created_at ?? row?.createdOn ?? row?.created ?? null;
export const getUpdatedAt = (row) =>
    row?.updatedAt ?? row?.updated_at ?? row?.updatedOn ?? row?.updated ?? null;
/** dd/mm/yyyy, hh:mm:ss — matches the platform date format. */
export const formatDateTime = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    const datePart = date.toLocaleDateString('en-GB', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });
    const timePart = date.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    });
    return `${datePart}, ${timePart}`;
};
export const getStatus = (row) => row?.status ?? row?.state ?? 'active';
export const isActive = (row) => String(getStatus(row)).toLowerCase() === 'active';
/** System roles are platform provided; everything else is a custom role. */
export const getRoleType = (row) => {
    const type = row?.type ?? row?.roleType ?? row?.origin;
    if (type) return String(type).toLowerCase() === 'system' ? 'System' : 'Custom';
    return row?.isSystem === true || row?.is_system === true ? 'System' : 'Custom';
};
export const getTenantLabel = (row) => {
    const tenant = row?.tenant ?? row?.tenantName ?? row?.tenant_name ?? row?.tenantId ?? row?.tenant_id;
    if (tenant && typeof tenant === 'object') return tenant.name ?? tenant.code ?? '-';
    return tenant || 'Platform';
};
export const getDescription = (row) => row?.description ?? '';
/** "cybersio.ai_soc.read" */
export const getPermissionCode = (permission) => {
    if (!permission) return '';
    const description = String(permission.description ?? '').trim();
    const product = permission.productCode ?? permission.product_code ?? getProduct(permission).code ?? '';
    const resource = permission.resourceCode ?? permission.resource_code ?? '';
    const action = permission.actionCode ?? permission.action_code ?? '';
    const derived = [product, resource, action].filter(Boolean).join('.');
    let key =
        permission.permission_key ??
        permission.permissionKey ??
        permission.code ??
        (description || derived);
    if (
        key === 'tbpam.administer.administer' ||
        key === 'tbpam.administer.administrator' ||
        description === 'tbpam.administer' ||
        description === 'tbpam.administer.administer' ||
        description === 'tbpam.administer.administrator' ||
        (String(product).toLowerCase() === 'tbpam' &&
            String(resource).toLowerCase() === 'administer')
    ) {
        return 'tbpam.administer';
    }
    return String(key || derived);
};
export const getResourceName = (permission) =>
    permission?.resourceName ?? permission?.resource_name ?? permission?.resourceCode ?? permission?.resource_code ?? '';
export const getResourceCode = (permission) =>
    permission?.resourceCode ?? permission?.resource_code ?? '';
export const getActionCode = (permission) =>
    permission?.actionCode ?? permission?.action_code ?? '';
export const isPermissionEnabled = (permission) => {
    const enabled = permission?.isEnabled ?? permission?.is_enabled ?? permission?.enabled;
    if (enabled === undefined) return isActive(permission);
    return enabled === true || enabled === 'true';
};
/** Permission ids assigned to a role — accepts ids or embedded permission objects. */
export const getPermissionIds = (row) =>
    asArray(row?.permissionIds ?? row?.permissions).map((permission) =>
        typeof permission === 'string' ? permission : permission?.id
    ).filter(Boolean);
/** Permission objects embedded on a role (when the API returns them expanded). */
export const getEmbeddedPermissions = (row) =>
    asArray(row?.permissions).filter((permission) => permission && typeof permission === 'object');
/** "createdAt" -> "Created At", "is_system" -> "Is System" */
export const humanizeKey = (key) =>
    String(key ?? '')
        .replace(/[_-]+/g, ' ')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
const formatExtraValue = (value) => {
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return String(value);
};
/**
 * Every scalar field of a record the modal does not already render.
 *
 * The list endpoints return a trimmed row; the by-id endpoint returns the full
 * record. Anything extra it carries (type, origin, owner, …) is rendered here
 * so the view modal really shows "all data" without hardcoding every field.
 */
export const getExtraFields = (record, handled = []) => {
    if (!record || typeof record !== 'object') return [];
    const handledKeys = new Set(handled.map((key) => String(key).toLowerCase()));
    return Object.entries(record)
        .filter(([key, value]) => {
            if (handledKeys.has(key.toLowerCase())) return false;
            if (value === null || value === undefined || value === '') return false;
            /* Arrays / nested objects are rendered in their own sections. */
            return typeof value !== 'object';
        })
        .map(([key, value]) => ({
            key,
            label: humanizeKey(key),
            value: formatExtraValue(value),
        }));
};
/** Role ids assigned to a profile. */
export const getRoleIds = (row) =>
    asArray(row?.roleIds ?? row?.roles).map((role) =>
        typeof role === 'string' ? role : role?.id
    ).filter(Boolean);
/** User ids assigned to a profile. */
export const getUserIds = (row) =>
    asArray(row?.userIds ?? row?.users).map((user) =>
        typeof user === 'string' ? user : user?.id
    ).filter(Boolean);
/** Roles embedded on a profile row (when the API returns them expanded). */
export const getEmbeddedRoles = (row) =>
    asArray(row?.roles).filter((role) => role && typeof role === 'object');
/** Users embedded on a profile row (when the API returns them expanded). */
export const getEmbeddedUsers = (row) =>
    asArray(row?.users).filter((user) => user && typeof user === 'object');
export const getUserUsername = (user) =>
    user?.username
    ?? user?.userName
    ?? user?.user_name
    ?? user?.preferredUsername
    ?? user?.preferred_username
    ?? user?.displayName
    ?? user?.display_name
    ?? user?.name
    ?? '-';
export const getUserDisplayName = (user) =>
    user?.displayName
    ?? user?.display_name
    ?? user?.fullName
    ?? user?.full_name
    ?? user?.attributes?.['guac-full-name']
    ?? user?.fullname
    ?? user?.username
    ?? user?.name
    ?? '-';
export const getUserEmail = (user) =>
    user?.email
    ?? user?.emailAddress
    ?? user?.attributes?.['guac-email-address']
    ?? '';
export const initialsOf = (name) =>
    String(name ?? '?')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || '?';
