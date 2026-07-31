import { Loader, Search, Zap } from 'lucide-react'
import {
  formatRole,
  formatStatusLabel,
  getInitials,
  userStatusBadgeClass,
} from './privilegedUserUtils'

const UserListItem = ({ user, selected, onSelect, openAnomalyCount, liveCount }) => {
  const isActive = String(user?.status || '').toLowerCase() === 'active'
  const initials = getInitials(user?.display_name, user?.username)

  return (
    <button
      type="button"
      onClick={() => onSelect(user)}
      className={`w-full text-left px-3 py-3 border-b border-gray-100 dark:border-slate-800 transition-colors ${
        selected
          ? 'bg-blue-50 dark:bg-blue-950/30 border-l-2 border-l-blue-600'
          : 'border-l-2 border-l-transparent hover:bg-gray-50 dark:hover:bg-slate-800/60'
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
            {initials}
          </div>
          {openAnomalyCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
              {openAnomalyCount}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
            {user?.display_name || user?.username || '—'}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
            {user?.username || '—'}
            {user?.role ? ` · ${formatRole(user.role)}` : ''}
          </p>
        </div>

        <div className="shrink-0 text-right space-y-0.5">
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium ${userStatusBadgeClass(user?.status)}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isActive ? 'bg-green-500' : 'bg-amber-500'
              }`}
            />
            {formatStatusLabel(user?.status)}
          </span>
          {liveCount > 0 && (
            <p className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
              <Zap size={11} />
              {liveCount} live
            </p>
          )}
        </div>
      </div>
    </button>
  )
}

export const PrivilegedUserList = ({
  users,
  loading,
  error,
  selectedId,
  onSelect,
  searchQuery,
  onSearchChange,
  totalRecords,
  page,
  totalPages,
  onPageChange,
  anomalyCounts = {},
  liveCounts = {},
}) => (
  <div className="flex flex-col h-full rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
    <div className="p-4 border-b border-gray-100 dark:border-slate-800">
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          Privileged Accounts
        </h2>
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {totalRecords ?? users.length} account{(totalRecords ?? users.length) === 1 ? '' : 's'}
        </span>
      </div>
      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search..."
          className="w-full rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30"
        />
      </div>
    </div>

    <div className="flex-1 overflow-y-auto min-h-0">
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      ) : error ? (
        <div className="px-4 py-8 text-center text-sm text-red-500">{error}</div>
      ) : users.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-gray-400 dark:text-gray-500">
          No privileged users found
        </div>
      ) : (
        users.map((user) => (
          <UserListItem
            key={user.id}
            user={user}
            selected={selectedId === user.id}
            onSelect={onSelect}
            openAnomalyCount={
              (anomalyCounts[user.id] ?? Number(user.open_anomalies)) || 0
            }
            liveCount={(liveCounts[user.id] ?? Number(user.live_sessions)) || 0}
          />
        ))
      )}
    </div>

    {totalPages > 1 && (
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-800 text-xs text-gray-500 dark:text-gray-400">
        <button
          type="button"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
          className="px-2 py-1 rounded border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Prev
        </button>
        <span>
          Page {page + 1} of {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages - 1}
          onClick={() => onPageChange(page + 1)}
          className="px-2 py-1 rounded border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    )}
  </div>
)
