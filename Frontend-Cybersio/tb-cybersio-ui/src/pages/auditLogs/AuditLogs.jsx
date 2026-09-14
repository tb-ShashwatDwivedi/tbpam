import React, { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import Header from '../../components/header/Header'
import { Table, SearchInput } from '@tb/cybersio-platform-shared'
import { API } from '../../components/api/main'
import { auditLogsHeaderCells } from '../../components/headerCells/AuditLogsHeaderCells'
import { handleDownload } from '../../components/helpers/handleDownload'

function AuditLogs() {
    const [searchQuery, setSearchQuery] = useState('')
    const [inputValue, setInputValue] = useState('')
    const [refreshTrigger, setRefreshTrigger] = useState(0)

    const handleIdClick = (row) => {
        console.log('Audit log details', row)
    }

    const handleSearch = (term) => {
        setSearchQuery(term || '')
        setInputValue(term || '')
    }

    const handleRefresh = () => {
        setRefreshTrigger((prev) => prev + 1)
    }

    return (
        <div className='space-y-4'>
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <Header
                    heading="CyberSIO Audit Logs"
                    description="View and analyze audit logs to monitor user activities, track changes, and ensure compliance with security policies."
                />
                <button
                    type="button"
                    onClick={handleRefresh}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
                    aria-label="Refresh audit logs"
                >
                    <RefreshCw className="w-4 h-4" />
                    Refresh
                </button>
            </div>
            <div className="max-w-md">
                <SearchInput
                    value={inputValue}
                    onChange={setInputValue}
                    onSearch={handleSearch}
                    placeholder="Search audit logs..."
                    dynamicButton={false}
                    searchHistory="auditLogsRecentSearches"
                />
            </div>
            <Table
                apiEndpoint={API.AUDIT_LOGS}
                columns={auditLogsHeaderCells(handleIdClick)}
                searchQuery={searchQuery}
                refreshTrigger={refreshTrigger}
                pagination
                max={50}
                showColumnSelector={false}
                showExportButton={true}
                onExport={() => handleDownload(searchQuery)}
            />
        </div>
    )
}

export default AuditLogs