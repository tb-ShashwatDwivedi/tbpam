import React from 'react';
import { Table } from '@tb/cybersio-platform-shared';
import Pagination from './Pagination';
import TableFetchError from './TableFetchError';

/**
 * Server-driven table wrapper for the CyberSIO IAM screens.
 *
 * The platform `Table` renders the rows (same component every other page in the
 * app uses); this wrapper owns the pieces the IAM endpoints need:
 *   - server side paging (page / limit against the API)
 *   - loading + fetch error states
 *   - the shared `Pagination` control
 */
export default function IamTable({
    columns,
    rows = [],
    loading = false,
    error = null,
    pagination = null,
    emptyMessage = 'No records found',
    className = '',
}) {
    if (error) {
        return <TableFetchError error={error} />;
    }

    return (
        <div className={className}>
            {loading ? (
                <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white/40 dark:bg-gray-950/40">
                    <div className="flex flex-col items-center justify-center gap-3 py-16">
                        <span className="h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                        <span className="text-sm text-gray-500 dark:text-gray-400">Loading…</span>
                    </div>
                </div>
            ) : (
                <>
                    {rows.length === 0 ? (
                        <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white/40 dark:bg-gray-950/40">
                            <div className="flex flex-col items-center justify-center gap-2 py-16">
                                <span className="text-lg">📄</span>
                                <span className="text-sm text-gray-500 dark:text-gray-400">{emptyMessage}</span>
                            </div>
                        </div>
                    ) : (
                        <Table
                            data={rows}
                            columns={columns}
                            pagination={false}
                            showColumnSelector={false}
                            max={rows.length || 1}
                        />
                    )}

                    {pagination && (
                        <Pagination
                            currentPage={pagination.currentPage}
                            totalPages={pagination.totalPages}
                            totalItems={pagination.totalItems}
                            pageSize={pagination.pageSize}
                            onPageChange={pagination.onPageChange}
                            onPageSizeChange={pagination.onPageSizeChange}
                        />
                    )}
                </>
            )}
        </div>
    );
}
