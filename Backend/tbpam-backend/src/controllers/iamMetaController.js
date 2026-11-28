import {
    cybersioV2Request,
    isCybersioPeerConfigured,
    userBearerFromRequest,
} from '../services/cybersioInternalClient.js';

const PAM_PRODUCT_CODE = 'tbpam';

const STANDARD_ACTIONS = [
    { code: 'read', name: 'read', value: 'read' },
    { code: 'create', name: 'create', value: 'create' },
    { code: 'update', name: 'update', value: 'update' },
    { code: 'delete', name: 'delete', value: 'delete' },
];

const IAM_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isIamUuid = (value) => IAM_UUID_RE.test(String(value || '').trim());

const jsonList = (res, items) =>
    res.status(200).json({
        status: 200,
        success: true,
        data: items,
    });

const firstRow = (body) => {
    const root = body?.data ?? body;
    if (Array.isArray(root)) return root[0];
    if (Array.isArray(root?.data)) return root.data[0];
    if (Array.isArray(root?.items)) return root.items[0];
    return null;
};

/** CyberSIO expects product_id UUID — never send product code as productId. */
const resolvePamProductUuid = async (req) => {
    if (!isCybersioPeerConfigured()) return '';
    const userBearer = userBearerFromRequest(req);
    try {
        const response = await cybersioV2Request({
            method: 'GET',
            path: `/v2/api/roles?productCode=${PAM_PRODUCT_CODE}&page=0&limit=1`,
            userBearer,
            includeServiceKey: false,
        });
        const status = response?.status ?? 0;
        if (status < 200 || status >= 300) return '';
        const row = firstRow(response?.data);
        const id = row?.product_id ?? row?.productId ?? row?.product?.id ?? '';
        return isIamUuid(id) ? String(id) : '';
    } catch {
        return '';
    }
};

/** Static form metadata — authenticate() only; product id resolved from IAM when possible. */
export const listIamMetaProducts = [
    async (req, res) => {
        const resolvedId = await resolvePamProductUuid(req);
        const product = {
            code: PAM_PRODUCT_CODE,
            productCode: PAM_PRODUCT_CODE,
            name: 'tbPAM',
            productName: 'tbPAM',
            ...(resolvedId ? { id: resolvedId, productId: resolvedId } : {}),
        };
        return jsonList(res, [product]);
    },
];

export const listIamMetaActions = [(req, res) => jsonList(res, STANDARD_ACTIONS)];