import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { getApiData } from '../../../utils/api_new'
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'
import { PrivilegedUserStatsCards } from './PrivilegedUserStatsCards'
import { PrivilegedUserList } from './PrivilegedUserList'
import { PrivilegedUserDetail } from './PrivilegedUserDetail'
import {
  PAGE_SIZE,
  countLiveSessions,
  countOpenAnomalies,
} from './privilegedUserUtils'

const PrivilegedUsers = () => {
  const [stats, setStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(true)

  const [users, setUsers] = useState([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [totalRecords, setTotalRecords] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [selectedId, setSelectedId] = useState(null)
  const [userDetail, setUserDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  const [anomalyCounts, setAnomalyCounts] = useState({})
  const [liveCounts, setLiveCounts] = useState({})

  const debounceRef = useRef(null)
  const pageCountsAbortRef = useRef(0)

  const applyCountsFromDetail = useCallback((id, detail) => {
    if (id == null || !detail) return
    setAnomalyCounts((prev) => ({
      ...prev,
      [id]: countOpenAnomalies(detail.anomalies),
    }))
    setLiveCounts((prev) => ({
      ...prev,
      [id]: countLiveSessions(detail.sessions),
    }))
  }, [])

  const fetchStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      const res = await getApiData(PAM_BACKEND_API.SECURITY_USER_STATS)
      setStats(res?.data ?? null)
    } catch (err) {
      console.error('Privileged user stats error:', err)
      setStats(null)
    } finally {
      setStatsLoading(false)
    }
  }, [])

  // Load anomaly/live counts for the ~10 users currently shown in the table
  const fetchCountsForListedUsers = useCallback(async (list) => {
    if (!Array.isArray(list) || list.length === 0) return

    const fromList = {}
    const liveFromList = {}
    const missingIds = []

    list.forEach((u) => {
      if (u?.id == null) return
      if (u.open_anomalies != null || u.live_sessions != null) {
        fromList[u.id] = Number(u.open_anomalies) || 0
        liveFromList[u.id] = Number(u.live_sessions) || 0
      } else {
        missingIds.push(u.id)
      }
    })

    if (Object.keys(fromList).length > 0) {
      setAnomalyCounts((prev) => ({ ...prev, ...fromList }))
      setLiveCounts((prev) => ({ ...prev, ...liveFromList }))
    }

    if (missingIds.length === 0) return

    const requestId = ++pageCountsAbortRef.current
    const results = await Promise.allSettled(
      missingIds.map((id) => getApiData(PAM_BACKEND_API.SECURITY_USER_BY_ID(id)))
    )
    if (requestId !== pageCountsAbortRef.current) return

    const nextAnomalyCounts = {}
    const nextLiveCounts = {}
    results.forEach((result, index) => {
      const id = missingIds[index]
      if (result.status !== 'fulfilled') return
      const detail = result.value?.data
      if (!detail) return
      nextAnomalyCounts[id] = countOpenAnomalies(detail.anomalies)
      nextLiveCounts[id] = countLiveSessions(detail.sessions)
    })
    setAnomalyCounts((prev) => ({ ...prev, ...nextAnomalyCounts }))
    setLiveCounts((prev) => ({ ...prev, ...nextLiveCounts }))
  }, [])

  const fetchUsers = useCallback(async () => {
    setListLoading(true)
    setListError('')
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      })
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim())
      }
      const res = await getApiData(
        `${PAM_BACKEND_API.SECURITY_USERS_LIST}?${params.toString()}`
      )
      const list = Array.isArray(res?.data) ? res.data : []
      const pagination = res?.pagination || {}

      setUsers(list)
      setTotalRecords(pagination.totalRecords ?? list.length)
      setTotalPages(pagination.totalPages ?? 1)

      // Badge counts for the current page — show as soon as users are listed
      fetchCountsForListedUsers(list)

      setSelectedId((prev) => {
        if (list.length === 0) return null
        const stillExists = list.some((u) => u.id === prev)
        if (stillExists && prev != null) return prev
        return list[0].id
      })
    } catch (err) {
      console.error('Privileged users list error:', err)
      setUsers([])
      setTotalRecords(0)
      setTotalPages(0)
      setSelectedId(null)
      setUserDetail(null)
      setListError(
        err?.response?.data?.message || 'Failed to load privileged users. Please try again later.'
      )
    } finally {
      setListLoading(false)
    }
  }, [page, searchQuery, reloadKey, fetchCountsForListedUsers])

  const fetchUserDetail = useCallback(async (id) => {
    if (!id) {
      setUserDetail(null)
      return
    }
    setDetailLoading(true)
    setDetailError('')
    try {
      const res = await getApiData(PAM_BACKEND_API.SECURITY_USER_BY_ID(id))
      const detail = res?.data ?? null
      setUserDetail(detail)
      applyCountsFromDetail(id, detail)
    } catch (err) {
      console.error('Privileged user detail error:', err)
      setUserDetail(null)
      setDetailError(
        err?.response?.data?.message || 'Failed to load user details. Please try again later.'
      )
    } finally {
      setDetailLoading(false)
    }
  }, [applyCountsFromDetail])

  useEffect(() => {
    fetchStats()
  }, [fetchStats, reloadKey])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  useEffect(() => {
    if (selectedId != null) {
      fetchUserDetail(selectedId)
    } else {
      setUserDetail(null)
      setDetailError('')
    }
  }, [selectedId, fetchUserDetail, reloadKey])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setPage(0)
      setSearchQuery(searchInput)
    }, 350)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [searchInput])

  const refresh = () => setReloadKey((k) => k + 1)

  const handleSelect = (user) => {
    if (!user?.id) return
    setSelectedId(user.id)
  }

  const handlePageChange = (nextPage) => setPage(nextPage)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Privileged Users
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Monitor privileged accounts, server access, sessions, and anomalies
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="btn btn-secondary inline-flex items-center gap-2 self-start"
          disabled={statsLoading || listLoading}
        >
          <RefreshCw
            className={`h-4 w-4 ${statsLoading || listLoading ? 'animate-spin' : ''}`}
          />
          Refresh
        </button>
      </div>

      <PrivilegedUserStatsCards stats={stats} loading={statsLoading} />

      <div className="flex flex-col lg:flex-row gap-4 lg:items-stretch lg:h-[calc(100vh-280px)] lg:min-h-[520px]">
        <div className="w-1/2 lg:w-[340px] lg:shrink-0 h-[420px] lg:h-full">
          <PrivilegedUserList
            users={users}
            loading={listLoading}
            error={listError}
            selectedId={selectedId}
            onSelect={handleSelect}
            searchQuery={searchInput}
            onSearchChange={setSearchInput}
            totalRecords={totalRecords}
            page={page}
            totalPages={totalPages}
            onPageChange={handlePageChange}
            anomalyCounts={anomalyCounts}
            liveCounts={liveCounts}
          />
        </div>
        <div className="w-1/2 lg:flex-1 min-h-[420px] lg:h-full lg:min-h-0">
          <PrivilegedUserDetail
            user={userDetail}
            loading={detailLoading}
            error={detailError}
          />
        </div>
      </div>
    </div>
  )
}

export default PrivilegedUsers
