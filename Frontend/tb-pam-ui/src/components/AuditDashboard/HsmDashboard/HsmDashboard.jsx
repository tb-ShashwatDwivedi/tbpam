import { useEffect, useState } from 'react'
import { Loader, api, getBackendAPI } from '@tb/cybersio-platform-shared'
import HsmCards from './HsmCards'
import HsmActivitiesCard from './HsmActivitiesCard'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'
 
const formatLabel = (key) =>
    key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase())
 
const mapBreakdown = (obj = {}) =>
    Object.fromEntries(
        Object.entries(obj).map(([key, value]) => [formatLabel(key), value])
    )
 
const defaultMetrics = {
    total_managed_credentials: 0,
    total_managed_credentials_by_mount: {},
    rotation_today: 0,
    rotation_today_breakdown: {},
    escrow_entries: 0,
    escrow_entries_by_mount: {},
    break_glass_credentials: 0,
    break_glass_events_today: 0,
    break_glass_ready: false,
    break_glass_by_mount: {},
}
 
const getApiErrorMessage = (error, fallback) => {
    const msg = error?.response?.data?.message ?? error?.message
    if (typeof msg === 'string') return msg
    if (msg?.errors?.length) return msg.errors.join(', ')
    return fallback
}
 
const buildAuthHeaders = () => {
    const token = localStorage.getItem('access_token')
    return {
        'Content-Type': 'application/json',
        ...(token ? { access_token: token } : {}),
    }
}
 
const fetchHsmMetricsFromParts = async (baseUrl) => {
    const headers = buildAuthHeaders()
    const [managed, rotation, escrow, breakGlass] = await Promise.all([
        api.get(`${baseUrl}${PAM_BACKEND_API.HSM_TOTAL_MANAGED_CREDENTIALS}`, { headers }),
        api.get(`${baseUrl}${PAM_BACKEND_API.HSM_ROTATION_TODAY}`, { headers }),
        api.get(`${baseUrl}${PAM_BACKEND_API.HSM_ESCROW_ENTRIES}`, { headers }),
        api.get(`${baseUrl}${PAM_BACKEND_API.HSM_BREAK_GLASS_READINESS}`, { headers }),
    ])
 
    const managedData = managed.data?.data
    const rotationData = rotation.data?.data
    const escrowData = escrow.data?.data
    const breakGlassData = breakGlass.data?.data
 
    return {
        total_managed_credentials: managedData?.total_managed_credentials ?? 0,
        total_managed_credentials_by_mount: managedData?.by_mount ?? {},
        rotation_today: rotationData?.rotation_today ?? 0,
        rotation_today_breakdown: {
            successful: rotationData?.successful ?? 0,
            failed: rotationData?.failed ?? 0,
        },
        escrow_entries: escrowData?.escrow_entries ?? 0,
        escrow_entries_by_mount: escrowData?.by_entry ?? escrowData?.by_mount ?? {},
        break_glass_credentials: breakGlassData?.break_glass_credentials ?? 0,
        break_glass_events_today: breakGlassData?.break_glass_events_today ?? 0,
        break_glass_ready: breakGlassData?.ready ?? false,
        break_glass_by_mount: breakGlassData?.by_slot ?? breakGlassData?.by_mount ?? {},
    }
}
 
const fetchHsmMetrics = async () => {
    const backendUrl = await getBackendAPI()
    if (!backendUrl) {
        throw new Error('Backend URL is not configured')
    }
 
    const baseUrl = `${backendUrl.replace(/\/$/, '')}`
    const headers = buildAuthHeaders()
 
    try {
        const response = await api.get(
            `${baseUrl}${PAM_BACKEND_API.HSM_DASHBOARD_METRICS}`,
            { headers }
        )
 
        if (response.data?.success && response.data?.data) {
            return response.data.data
        }
 
        throw new Error(
            getApiErrorMessage(
                { response: { data: response.data } },
                'Failed to fetch HSM dashboard metrics'
            )
        )
    } catch (error) {
        const errorText = getApiErrorMessage(error, '')
        const isVaultRouteConflict =
            error?.response?.status === 404 ||
            errorText.includes('metadata/') ||
            errorText.includes('route entry not found')
 
        if (!isVaultRouteConflict) {
            throw error
        }
 
        return fetchHsmMetricsFromParts(baseUrl)
    }
}
 
const fetchHsmEvents = async () => {
    const backendUrl = await getBackendAPI()
    if (!backendUrl) {
        throw new Error('Backend URL is not configured')
    }
    const baseUrl = `${backendUrl.replace(/\/$/, '')}`
    const headers = buildAuthHeaders()
    const response = await api.get(
        `${baseUrl}${PAM_BACKEND_API.NOTIFICATION_HSM_EVENTS}`,
        { headers }
    )
    console.log("this is response of hsm events",response)
    return response.data?.data
}


const HsmDashboard = () => {
    const [metrics, setMetrics] = useState(defaultMetrics)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
 
    useEffect(() => {
        const loadMetrics = async () => {
            try {
                setLoading(true)
                setError(null)
                const data = await fetchHsmMetrics()
                const hsmdata= await fetchHsmEvents()
                setMetrics({ ...defaultMetrics, ...data, ...hsmdata })
            } catch (err) {
                console.error('Error fetching HSM dashboard metrics:', err)
                setError(
                    getApiErrorMessage(
                        err,
                        'Failed to load HSM dashboard metrics. Please try again later.'
                    )
                )
            } finally {
                setLoading(false)
            }
        }
 
        loadMetrics()
    }, [])
 
    if (loading) {
        return <Loader />
    }
 
    if (error) {
        return (
            <div className="text-red-500 text-center py-8">
                {error}
            </div>
        )
    }
 console.log("this is metrics",metrics)
    const breakGlassItems = {
        Credentials: metrics.break_glass_credentials,
        'Events Today': metrics.break_glass_events_today,
        Status: metrics.break_glass_ready ? 'Ready' : 'Not Ready',
        ...mapBreakdown(metrics.break_glass_by_mount),
    }
 
    return (
        <div className="flex flex-col flex-wrap gap-4">
            <div className="flex w-full gap-4">
                <HsmCards
                    title="Total Managed Credentials"
                    value={metrics.total_managed_credentials}
                />
                <HsmCards
                    title="Rotation Today"
                    value={metrics.rotation_today}
                    icon="rotation"
                />
                <HsmCards
                    title="EsCrow Entries in HSM"
                    value={metrics.escrow_entries}
                    icon="shield"
                />
                <HsmCards
                    title="Break-glass Readiness"
                    value={metrics.break_glass_ready ? 'Ready' : 'Not Ready'}
                    icon="danger"
                />
            </div>
            <div className="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-4 w-full">
                <HsmCards
                    title="Total Managed Credentials"
                    // value={metrics.total_managed_credentials}
                    items={mapBreakdown(metrics.total_managed_credentials_by_mount)}
                />
                <HsmCards
                    title="Rotation Today"
                    // value={metrics.rotation_today}
                    items={mapBreakdown(metrics.rotation_today_breakdown)}
                    icon="rotation"
                />
                <HsmCards
                    title="EsCrow Entries in HSM"
                    // value={metrics.escrow_entries}
                    items={mapBreakdown(metrics.escrow_entries_by_mount)}
                    icon="shield"
                />
                <HsmCards
                    title="Break-glass Readiness"
                    // value={metrics.break_glass_ready ? 'Ready' : 'Not Ready'}
                    items={breakGlassItems}
                    icon="danger"
                />
            </div>
            <div className="mt-4 w-full">
                <HsmActivitiesCard events={metrics} />
            </div>
        </div>
    )
}
 
export default HsmDashboard