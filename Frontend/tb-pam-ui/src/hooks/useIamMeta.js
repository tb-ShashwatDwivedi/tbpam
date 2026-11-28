import { useCallback, useEffect, useState } from 'react';
import { PAM_BACKEND_API } from '../constants/pam_backend_api';
import { iamGet, unwrapData } from '../utils/iamApi';

const toList = (payload) => {
    const source = unwrapData(payload) ?? {};
    if (Array.isArray(source)) return source;
    if (Array.isArray(source?.data)) return source.data;
    if (Array.isArray(source?.items)) return source.items;
    return [];
};

export const normalizeProducts = (payload) =>
    toList(payload)
        .map((product) => ({
            id: product?.id ?? product?.productId ?? '',
            name:
                product?.name ??
                product?.productName ??
                product?.displayName ??
                product?.code ??
                product?.productCode ??
                '',
            code: product?.code ?? product?.productCode ?? product?.key ?? '',
        }))
        .filter((product) => product.code);

export const normalizeActions = (payload) =>
    toList(payload)
        .map((action) => {
            if (typeof action === 'string') return { value: action, label: action };
            const value = action?.code ?? action?.actionCode ?? action?.value ?? '';
            return { value, label: action?.name ?? action?.description ?? value };
        })
        .filter((action) => action.value);

let productsCache = null;
let actionsCache = null;

/** Products + actions metadata used by the permission / role / profile forms. */
export default function useIamMeta() {
    const [products, setProducts] = useState(productsCache ?? []);
    const [actions, setActions] = useState(actionsCache ?? []);
    const [loading, setLoading] = useState(!productsCache || !actionsCache);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [productsResponse, actionsResponse] = await Promise.all([
                iamGet(PAM_BACKEND_API.IAM_PERMISSION_META_PRODUCTS),
                iamGet(PAM_BACKEND_API.IAM_PERMISSION_META_ACTIONS),
            ]);

            const normalizedProducts = normalizeProducts(productsResponse);
            const normalizedActions = normalizeActions(actionsResponse);

            productsCache = normalizedProducts;
            actionsCache = normalizedActions;

            setProducts(normalizedProducts);
            setActions(normalizedActions);
        } catch (err) {
            const fallbackProducts = [{ code: 'tbpam', name: 'tbPAM' }];
            const fallbackActions = ['read', 'create', 'update', 'delete'].map((code) => ({
                value: code,
                label: code,
            }));
            productsCache = fallbackProducts;
            actionsCache = fallbackActions;
            setProducts(fallbackProducts);
            setActions(fallbackActions);
            setError(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (productsCache && actionsCache) {
            setProducts(productsCache);
            setActions(actionsCache);
            setLoading(false);
            return;
        }
        load();
    }, [load]);

    return { products, actions, loading, error, reload: load };
}
