import React, { useState, useEffect, forwardRef, useRef } from 'react';
import { Download } from 'lucide-react';
import Loader from '../fallbacks/Loader';
import ConfirmDialog from '../Common/ConfirmDialog';
import ColumnSelector from './ColumnSelector';
import TablePagination from './TablePagination';
import TableHeader from './TableHeader';
import TableBody from './TableBody';
import ErrorDisplay from '../fallbacks/ErrorDisplay';
import { getBackendAPI } from '../../config/getBackendAPI';
import { api, getRowsData } from '../../tb-shared';
const token = localStorage.getItem('access_token');

// Stable default so extraParams in useEffect deps doesn't trigger refetch on every render
const EMPTY_EXTRA_PARAMS = {};

const Table = forwardRef(({
      data = [],
      columns = [],
      allColumns = null,
      apiEndpoint = null,
      startDate = "",
      endDate = "",
      searchQuery = "",
      filters = [],
      onFiltersChange = null,
      selectedAgent = null,
      pagination = false,
      max = 10,
  className = '',
  emptyMessage = 'No data found',
      emptyIcon: EmptyIcon = null,
      onRowClick = null,
      hover = true,
  emptySubMessage = '',
      refreshTrigger = false,
      onError = null,
      total = 0,
      onTotalChange = null,
      onPageChange = null,
      largeRowSize = false,
      setSearchQuery = null,
      triggerFetch = null,
      dateBasedSearch = false,
      showExportButton = false,
      onExport = null,
      exportButtonText = 'Export',
      exportButtonIcon: ExportIcon = null,
      showColumnSelector = true,
      showTotal = false,
      totalLabel = 'Total Hits',
      totalPosition = 'top', // 'top' or 'bottom'
      pamToken = true, //dont remove this, else add to all pam tables
      setRowsData = () => {},
      enableRowSelection,
    selectedRows=[],
      setSelectedRows,
      extraParams = {},
      dataLoading = false,
      rowIdKey="id",
      returnIdsOnly = true,
      // When true, data is already paginated on the server
  // and should not be sliced again on the client.
  externalPagination = false,
  // When true, send page as 1-based (first page = 1) for backends that use OFFSET = (page - 1) * limit
  pageOneBased = false,
  // When set (e.g. "logs"), use response.data[responseDataKey] as the rows array instead of response.data.data / response.data
  responseDataKey = null,
  ...props
}, ref) => {
    const [apiData, setApiData] = useState([]);
    const [apiLoading, setApiLoading] = useState(false);
    const [apiError, setApiError] = useState(null);
    const [apiFailed, setApiFailed] = useState(false);
    const [apiPagination, setApiPagination] = useState(null);
    const [paginationModel, setPaginationModel] = useState({
      page: 0,
      pageSize: max || 10,
    });
    const [isExporting, setIsExporting] = useState(false);
    const [exportConfirmOpen, setExportConfirmOpen] = useState(false);
    const [columnWidths, setColumnWidths] = useState({});
    const [isResizing, setIsResizing] = useState(false);
    const [resizeStartX, setResizeStartX] = useState(0);
    const [resizeColumn, setResizeColumn] = useState(null);
    const [visibleColumns, setVisibleColumns] = useState(() => {
    return new Set(columns.map(col => col.key));
    });

    useEffect(() => {
    setVisibleColumns(prev => {
        const arr = Array.from(prev);

        // If actions doesn't exist, do nothing
        if (!arr.includes("actions")) return prev;

        // Remove and re-add actions at the end
      const withoutActions = arr.filter(key => key !== "actions");
        return new Set([...withoutActions, "actions"]);
      });
    }, [columns, allColumns]);

    useEffect(() => {
      // Preserve user-selected columns while ensuring default columns remain visible
    setVisibleColumns(prev => {
      const available = ((allColumns && allColumns.length ? allColumns : columns) || []).map(col => col.key);
        const availableSet = new Set(available);

        // Keep previously selected columns that are still available
      const next = new Set([...prev].filter(key => availableSet.has(key)));

        // Always include default columns provided via `columns` prop
      columns.forEach(col => next.add(col.key));

        return next;
      });
    }, [columns, allColumns]);

    const tableData = apiEndpoint ? apiData : data;

    const allAvailableColumns = allColumns || columns;
  const visibleColumnsFromOriginal = columns.filter(col => visibleColumns.has(col.key));

  const additionalVisibleColumns = allColumns ?
    allColumns.filter(col =>
            visibleColumns.has(col.key) &&
      !columns.some(origCol => origCol.key === col.key)
    ) : [];

  const filteredColumns = [...visibleColumnsFromOriginal, ...additionalVisibleColumns];
    // Move actions column to the end of filteredColumns
    const orderedFilteredColumns = React.useMemo(() => {
    const actionsCol = filteredColumns.find(col => col.key === "actions");
    const others = filteredColumns.filter(col => col.key !== "actions");

      return actionsCol ? [...others, actionsCol] : others;
    }, [filteredColumns]);


  const getPaginatedData = () => {
    // If pagination is disabled, handled via apiEndpoint,
    // or managed externally (server-side), return the full data.
    if (!pagination || apiEndpoint || externalPagination) return tableData;

    console.log(paginationModel, paginationModel.pageSize);
    const startIndex = paginationModel.page * paginationModel.pageSize;
    const endIndex = startIndex + paginationModel.pageSize;
    return tableData.slice(startIndex, endIndex);
  };

    const toggleColumnVisibility = (columnKey) => {
    setVisibleColumns(prev => {
        const newSet = new Set(prev);
        if (newSet.has(columnKey)) {
          newSet.delete(columnKey);
        } else {
          newSet.add(columnKey);
        }
        return newSet;
      });
    };

    const toggleAllColumns = (show) => {
      if (show) {
      setVisibleColumns(new Set(allAvailableColumns.map(col => col.key)));
      } else {
      setVisibleColumns(new Set(columns.map(col => col.key)));
      }
    };

  const getTotal = () => {
    if (apiEndpoint && apiPagination) {

      return apiPagination.total || apiPagination.totalRecords;
    }
    if (!apiEndpoint) {

        return total;
      }

      return tableData.length;
    };

    const currentPageData = getPaginatedData();
    const currentTotal = getTotal();

    // Total display component
    const TotalDisplay = () => {
      if (!showTotal) return null;

      return (
        <div className="px-4 py-2 bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {totalLabel}: <span className="font-semibold text-blue-600 dark:text-blue-400">{currentTotal?.toLocaleString()}</span>
            </span>

          </div>
        </div>
      );
    };

    const handleResizeStart = (e, columnKey) => {
      e.preventDefault();
      setIsResizing(true);
      setResizeColumn(columnKey);
      setResizeStartX(e.clientX);
    };

    const handleResizeMove = (e) => {
      if (!isResizing || !resizeColumn) return;
      const deltaX = e.clientX - resizeStartX;
      const currentWidth = columnWidths[resizeColumn] || 150;
      const newWidth = Math.max(50, currentWidth + deltaX);

    setColumnWidths(prev => ({
        ...prev,
      [resizeColumn]: newWidth
      }));

      setResizeStartX(e.clientX);
    };

    const handleResizeEnd = () => {
      setIsResizing(false);
      setResizeColumn(null);
    };

    useEffect(() => {
      if (isResizing) {
      document.addEventListener('mousemove', handleResizeMove);
      document.addEventListener('mouseup', handleResizeEnd);
        return () => {
          document.removeEventListener("mousemove", handleResizeMove);
          document.removeEventListener("mouseup", handleResizeEnd);
        };
      }
    }, [isResizing, resizeColumn, columnWidths, resizeStartX]);

    // Function to fetch data from API using axios
    const fetchApiData = async () => {
      if (!apiEndpoint) return;

      try {

        setApiLoading(true);
        setApiError(null);
        const backendUrl = await getBackendAPI();
        if (!backendUrl) {
        throw new Error('Backend URL is not configured');
        }
        // Build URL with query parameters
        let apiUrl = backendUrl + apiEndpoint;

      // Add pagination parameters if enabled
      const params = new URLSearchParams();
      if (pagination) {
        const pageParam = pageOneBased ? paginationModel.page + 1 : paginationModel.page;
        params.append('page', pageParam);
        params.append('limit', paginationModel.pageSize);
        }
        if (startDate) {
        params.append('date_from', startDate);
        }
        if (endDate) {
        params.append('date_to', endDate);
        }
        if (searchQuery) {
        params.append('search', searchQuery);

        }
        if (selectedAgent) {
        params.append('agentId', selectedAgent);
        }
        if (filters?.length) {
          // Send filters as a JSON array instead of individual parameters
          const filtersJson = JSON.stringify(filters);
        params.append('filters', filtersJson);
        }
        for (const [key, value] of Object.entries(extraParams)) {
          if (value !== undefined && value !== null && value !== "") {
            params.append(key, value);
          }
        }

        // Append query string if we have parameters
        if (params.toString()) {
          apiUrl += `?${params.toString()}`;
        }
        const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      }

      if (pamToken) {
        headers['access_token'] = localStorage.getItem('access_token');
      }

      const response = await api.get(apiUrl, {
        // timeout: 10000,
        headers: headers,
      });
    
      // Handle different response formats (support both response.data.logs and response.data.data.logs)
      let fetchedData = responseDataKey
        ? (response.data?.[responseDataKey] ?? response.data?.data?.[responseDataKey] ?? [])
        : response.data?.data || response.data || [];

      // Convert object to array if needed (handle PAM API response format)
      if (fetchedData && typeof fetchedData === 'object' && !Array.isArray(fetchedData)) {
        fetchedData = Object.entries(fetchedData)
          .filter(([key]) => key !== 'lastActive') // Exclude metadata fields
          .map(([key, value]) => ({
            id: key,
            ...value
          }));
      }

        setApiData(fetchedData);
        setRowsData(fetchedData);


      // Handle pagination data from API (support both response.data.pagination and response.data.data.pagination)
      if (pagination) {
        const paginationData = response.data?.pagination ?? response.data?.data?.pagination;

          if (paginationData) {

            setApiPagination(paginationData);
            if (onTotalChange) {
              onTotalChange(paginationData.total || 0);
            }
          } else {
          console.log('No pagination data found in response');
        }
      }

      } catch (error) {

      setApiError(error.response?.data?.message || error.message || 'API request failed');
        setApiFailed(true);
        if (onError) {
          onError(error);
        }
      } finally {
        setApiFailed(false);
        setApiLoading(false);
      }
    };

  useEffect(() => {
    if (typeof props.page === "number") {
      setPaginationModel(prev => ({
        ...prev,
        page: props.page
      }));
    }
  }, [props.page]);
  

    useEffect(() => {
      if (dateBasedSearch && !startDate && !endDate) {
        return;
      }
      fetchApiData();

  }, [
    paginationModel.page,
    paginationModel.pageSize,
    startDate,
    endDate,
    filters?.length,
    selectedAgent,
    refreshTrigger,
    searchQuery,
    // extraParams, // not needed since api is already being called when the value of params change
  ]);


  // Reset pagination when search, filters, dates, or extraParams change
  const prevParamsRef = useRef({
    searchQuery: '',
    startDate: '',
    endDate: '',
    filtersKey: '',
    extraParamsKey: '',
    apiEndpoint:''
  });

  useEffect(() => {
    const filtersKey = JSON.stringify(filters || []);
    const extraParamsKey = JSON.stringify(extraParams || {});
    const prev = prevParamsRef.current;
    const changed =
      prev.searchQuery !== searchQuery ||
      prev.startDate !== startDate ||
      prev.endDate !== endDate ||
      prev.filtersKey !== filtersKey ||
      prev.extraParamsKey !== extraParamsKey ||
      prev.apiEndpoint !== apiEndpoint

      if (changed && paginationModel.page !== 0) {
      setPaginationModel(prevModel => ({ ...prevModel, page: 0 }));
      }

    prevParamsRef.current = { searchQuery, startDate, endDate, filtersKey, extraParamsKey , apiEndpoint };
  }, [searchQuery, startDate, endDate, filters, extraParams]);


    // Handle pagination change
    const handlePaginationChange = (newPage) => {
      const newModel = { ...paginationModel, page: newPage };
      setPaginationModel(newModel);

    if (onPageChange && typeof onPageChange === 'function') {
        onPageChange(newModel);
      }
    };

    const getRowId = (row) => row[rowIdKey];

    const isSelected = (row, selectedRows) => {
      if (!Array.isArray(selectedRows)) return false;

      const id = getRowId(row);

      return returnIdsOnly
        ? selectedRows.includes(id) // for [1,2,3]
        : selectedRows.some((item) => item.id === id); // for [{id:1}]
    };

    const handleRowSelect = (row, checked) => {
      const rowId = getRowId(row);

      setSelectedRows((prev) => {
        if (checked) {
          const exists = returnIdsOnly
            ? prev.includes(rowId)
            : prev.some((item) => item.id === rowId);

          if (exists) return prev;

          return returnIdsOnly ? [...prev, rowId] : [...prev, row];
        } else {
          return returnIdsOnly
            ? prev.filter((id) => id !== rowId)
            : prev.filter((item) => item.id !== rowId);
        }
      });
    };

    const handleSelectAll = (checked) => {
      setSelectedRows((prev) => {
        if (checked) {
          if (returnIdsOnly) {
            const newIds = currentPageData
              .map((row) => getRowId(row))
              .filter((id) => !prev.includes(id));

            return [...prev, ...newIds];
          } else {
            const newRows = currentPageData.filter(
              (row) => !prev.some((item) => item.id === getRowId(row)),
            );

            return [...prev, ...newRows];
          }
        } else {
          const currentPageIds = currentPageData.map((row) => getRowId(row));

          return returnIdsOnly
            ? prev.filter((id) => !currentPageIds.includes(id))
            : prev.filter((item) => !currentPageIds.includes(item.id));
        }
      });
    };

    const someSelectedOnPage = currentPageData.some((row) =>
      isSelected(row, selectedRows),
    );
    const allSelected =
      currentPageData.length > 0 &&
      currentPageData.every((row) => isSelected(row, selectedRows));

    const isIndeterminate = someSelectedOnPage && !allSelected;

    // Calculate pagination info
  const totalPages = apiEndpoint && pagination && apiPagination ?
    apiPagination.totalPages :
    Math.ceil(currentTotal / paginationModel.pageSize);
 const totalRecords = apiEndpoint
  ? (apiPagination?.total ?? apiPagination?.totalRecords ?? 0)
  : currentTotal;

const startItem =
  totalRecords === 0
    ? 0
    : paginationModel.page * paginationModel.pageSize + 1;

const endItem = Math.min(
  (paginationModel.page + 1) * paginationModel.pageSize,
  totalRecords
);






    if (apiLoading || dataLoading) {
    return (
      <Loader />
    );
    }



  return (
    apiError ? (
      <ErrorDisplay apiError={apiError} loading={apiLoading} />

    ) : (
      <>
        <div className="shadow-sm rounded-lg border border-blue-200 dark:border-blue-800 
             overflow-hidden bg-gradient-to-r from-blue-50 to-indigo-50 
             dark:from-blue-950/40 dark:to-indigo-950/40" {...props}>
          {/* Total Display - Top */}
          {totalPosition === 'top' && <TotalDisplay />}

          {/* Column Selector and Export Button Container */}
          {
            (showColumnSelector || (showExportButton && onExport)) && (
            <div className="flex items-center justify-between px-4 py-2">
              {/* Column Selector - Left side */}
              <div className="flex-1">
                {showColumnSelector && (
                  <ColumnSelector
                    columns={filteredColumns}
                    allColumns={allColumns}
                    visibleColumns={visibleColumns}
                    onToggleColumn={toggleColumnVisibility}
                    onToggleAll={toggleAllColumns}
                  />
                )}
              </div>

              {/* Export Button - Right side */}
              <div>
                {showExportButton && onExport && (
                  <button
                    onClick={() => {
                      if (isExporting) return;
                      const EXPORT_LIMIT_ROWS = 5000000; // 50 Lakh
                      if (currentTotal > EXPORT_LIMIT_ROWS) {
                        setExportConfirmOpen(true);
                        return;
                      }
                      // Proceed directly when under limit
                      (async () => {
                        try {
                          setIsExporting(true);
                          const result = onExport(
                              filteredColumns.map(col => col.key),
                              { total: currentTotal, limit: EXPORT_LIMIT_ROWS }
                          );
                            if (result && typeof result.then === 'function') {
                            await result;
                          }
                        } catch (e) {
                        } finally {
                          setIsExporting(false);
                        }
                      })();
                    }}
                    disabled={isExporting || tableData.length === 0}
                      className={`btn btn-primary ${isExporting ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <Download className="w-4 h-4" />
                      {isExporting ? 'Exporting...' : exportButtonText}
                  </button>
                )}
              </div>
            </div>
            )
          }




          <div
            className="overflow-x-auto table-scrollbar"
            style={{
              scrollbarWidth: 'thin',
              scrollbarColor: 'rgb(156 163 175) transparent'
            }}
          >
            <style>{`
          .table-scrollbar::-webkit-scrollbar {
            height: 6px;
          }
          .table-scrollbar::-webkit-scrollbar-track {
            background: transparent;
          }
          .table-scrollbar::-webkit-scrollbar-thumb {
            background: rgb(156 163 175);
            border-radius: 3px;
          }
          .table-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgb(107 114 128);
          }
          .dark .table-scrollbar::-webkit-scrollbar-thumb {
            background: rgb(75 85 99);
          }
          .dark .table-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgb(107 114 128);
          }
        `}</style>
            <table className="w-full" >
              <TableHeader
                filteredColumns={orderedFilteredColumns}
                columnWidths={columnWidths}
                onResizeStart={handleResizeStart}
                filters={filters}
                onFiltersChange={onFiltersChange}
                enableRowSelection={enableRowSelection}
                allSelected={allSelected}
                isIndeterminate={isIndeterminate}
                onSelectAll={handleSelectAll}
              />
              <TableBody
                currentPageData={currentPageData}
                filteredColumns={orderedFilteredColumns}
                columnWidths={columnWidths}
                hover={hover}
                onRowClick={onRowClick}
                largeRowSize={largeRowSize}
                enableRowSelection={enableRowSelection}
                selectedRows={selectedRows}
                onRowSelect={handleRowSelect}
                getRowId={getRowId}
                isSelected={isSelected}
              />
            </table>
          </div>

          {/* Pagination Component */}
          <TablePagination
            pagination={pagination}
            paginationModel={paginationModel}
            totalPages={totalPages}
            currentTotal={currentTotal}
            startItem={getTotal() === 0 ? 0 : startItem}
            endItem={endItem}
            onPageChange={handlePaginationChange}
          />

          {/* Total Display - Bottom */}
          {totalPosition === 'bottom' && <TotalDisplay />}
        </div>
        <ConfirmDialog
          open={exportConfirmOpen}
          title="Large Export"
          message="The result set is larger than 50 Lakh. You can download up to 50 Lakh at a time. Proceed to download  50 Lakh?"
          onCancel={() => setExportConfirmOpen(false)}
          onConfirm={async () => {
            setExportConfirmOpen(false);
            const EXPORT_LIMIT_ROWS = 5000000; // 50 Lakh
            try {
              setIsExporting(true);
              const result = onExport(
                filteredColumns.map(col => col.key),
                { total: currentTotal, limit: EXPORT_LIMIT_ROWS }
              );
              if (result && typeof result.then === 'function') {
                await result;
              }
            } catch (e) {
            } finally {
              setIsExporting(false);
            }
          }}
          buttonText="Proceed"
        />
      </>
    )

);
});

export default Table;