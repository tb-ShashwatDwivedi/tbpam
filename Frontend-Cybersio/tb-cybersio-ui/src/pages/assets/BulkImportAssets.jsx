import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AgGridProvider, AgGridReact } from 'ag-grid-react'
import { AllCommunityModule, iconSetMaterial, themeQuartz } from 'ag-grid-community'
import {
  api,
  getBackendAPI,
  Modal,
  useSharedTheme,
} from '@tb/cybersio-platform-shared'
import { API } from '../../components/api/main'
import toast from 'react-hot-toast'

const REQUIRED_COLUMNS = ['asset_name', 'user_name', 'ip_address', 'protocol', 'password']
const OPTIONAL_COLUMNS = ['mac_address', 'asset_type', 'operating_system']
const EXPECTED_COLUMNS = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS]

function parseCsv(text) {
  const rows = []
  let current = ''
  let row = []
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (char === ',' && !inQuotes) {
      row.push(current.trim())
      current = ''
      continue
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') i += 1
      row.push(current.trim())
      current = ''
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
      continue
    }

    current += char
  }

  if (current.length || row.length) {
    row.push(current.trim())
    if (row.some((cell) => cell !== '')) rows.push(row)
  }

  return rows
}

function BulkImportAssets({ isOpen, onClose, onImported }) {
  const modules = [AllCommunityModule]
  const gridRef = useRef(null)
  const [fileInputKey, setFileInputKey] = useState(0)
  const { darkMode } = useSharedTheme()
  const [fileName, setFileName] = useState('')
  const [parsedRows, setParsedRows] = useState([])
  const [headers, setHeaders] = useState([])
  const [columnDefs, setColumnDefs] = useState([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      setFileName('')
      setParsedRows([])
      setHeaders([])
      setColumnDefs([])
      setIsUploading(false)
      setIsSubmitting(false)
      setFileInputKey((k) => k + 1)
    }
  }, [isOpen])

  const missingRequiredColumns = useMemo(
    () => REQUIRED_COLUMNS.filter((h) => !headers.includes(h)),
    [headers]
  )

  const invalidRowCount = useMemo(() => {
    if (!parsedRows.length) return 0
    return parsedRows.filter(
      (r) =>
        !String(r.asset_name || '').trim() ||
        !String(r.user_name || '').trim() ||
        !String(r.ip_address || '').trim() ||
        !String(r.protocol || '').trim() ||
        !String(r.password || '').trim()
    ).length
  }, [parsedRows])

  useEffect(() => {
    document.body.dataset.agThemeMode = darkMode ? 'dark' : 'light'
  }, [darkMode])

  useEffect(() => {
    if (headers.length > 0) {
      const cols = headers.map((key) => ({
        field: key,
        editable: true,
        sortable: true,
        filter: key === 'ip_address' || key === 'asset_name' || key === 'user_name',
        resizable: true,
      }))
      setColumnDefs(cols)
    } else {
      setColumnDefs([])
    }
  }, [headers])

  const myTheme = themeQuartz
    .withPart(iconSetMaterial)
    .withParams(
      {
        fontSize: 14,
        spacing: 8,
        backgroundColor: '#eff6fc',
        foregroundColor: '#161515',
        headerBackgroundColor: '#c7eaf5',
        selectedRowBackgroundColor: '#e1f4fa',
      },
      'light'
    )
    .withParams(
      {
        backgroundColor: '#12122e',
        foregroundColor: '#fcfcfc',
        headerBackgroundColor: '#141427',
        selectedRowBackgroundColor: '#161636',
        spacing: 8,
        fontSize: 14,
      },
      'dark'
    )

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setIsUploading(true)

    try {
      const backend = await getBackendAPI()
      const formData = new FormData()
      formData.append('file', file)

      const response = await api.post(
        `${backend.replace(/\/$/, '')}${API.IMPORT_ASSETS}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      )

      const responseData = response?.data?.data ?? response?.data?.result ?? response?.data ?? []
      const rows = Array.isArray(responseData)
        ? responseData
        : Array.isArray(responseData?.rows)
          ? responseData.rows
          : []

      if (!rows.length) {
        setHeaders([])
        setParsedRows([])
        toast.error('No rows returned from import API.')
        return
      }

      const normalizedRows = rows.map((row) => {
        const obj = {}
        Object.keys(row || {}).forEach((k) => {
          obj[String(k || '').trim().toLowerCase()] = row?.[k]
        })
        return obj
      })
      const rawHeaders = Object.keys(normalizedRows[0] || {})

      setHeaders(rawHeaders)
      setParsedRows(normalizedRows)
    } catch (err) {
      // Fallback to local parsing if import API is unavailable.
      try {
        const content = await file.text()
        const matrix = parseCsv(content)
        if (!matrix.length) {
          setHeaders([])
          setParsedRows([])
          toast.error('CSV is empty.')
          return
        }

        const rawHeaders = matrix[0].map((h) => String(h || '').trim().toLowerCase())
        const bodyRows = matrix.slice(1)
        const normalizedRows = bodyRows.map((cells) => {
          const obj = {}
          rawHeaders.forEach((key, idx) => {
            obj[key] = String(cells[idx] ?? '').trim()
          })
          return obj
        })

        setHeaders(rawHeaders)
        setParsedRows(normalizedRows)
        // showErrorToast('Import API failed. Showing locally parsed CSV preview instead.')
      } catch (parseErr) {
        toast.error(
          err?.response?.data?.message || err?.message || 'Failed to upload and parse CSV file.'
        )
        setHeaders([])
        setParsedRows([])
      }
    } finally {
      setIsUploading(false)
      event.target.value = ''
    }
  }

  const handleSubmit = async () => {
    if (isUploading) {
      toast.error('Please wait for CSV upload to complete.')
      return
    }
    if (!parsedRows.length) {
      toast.error('Please upload a CSV file first.')
      return
    }
    if (missingRequiredColumns.length) {
      toast.error(`Missing required columns: ${missingRequiredColumns.join(', ')}`)
      return
    }
    if (invalidRowCount > 0) {
      toast.error(`Found ${invalidRowCount} row(s) missing required values.`)
      return
    }

    try {
      setIsSubmitting(true)
      const backend = await getBackendAPI()
      const baseUrl = `${backend.replace(/\/$/, '')}${API.BULK_IMPORT_ASSETS}`

      const assets = parsedRows.map((row) => ({
        user_name: String(row.user_name || '').trim(),
        asset_name: String(row.asset_name || '').trim(),
        ip_address: String(row.ip_address || '').trim(),
        mac_address: String(row.mac_address || '').trim(),
        asset_type: String(row.asset_type || '').trim().toUpperCase(),
        password: String(row.password || '').trim(),
        operating_system: String(row.operating_system || '').trim().toUpperCase(),
        protocol: String(row.protocol || '').trim().toLowerCase(),
      }))

      const response = await api.post(baseUrl, { assets })
      const msg =
        response?.data?.message ??
        response?.data?.data?.message ??
        `Successfully imported ${assets.length} asset(s).`
      toast.success(msg)
      onImported?.()
      onClose?.()
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Bulk import failed.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Bulk Import Assets (CSV)" size="xl">
      <div className="space-y-4">
        <div className="rounded-md border border-dashed border-gray-300 dark:border-gray-700 p-4">
          <label className="text-sm theme-text-secondary block mb-2">
            Upload CSV (headers expected: {EXPECTED_COLUMNS.join(', ')})
          </label>
          <input
            key={`bulk-import-file-${fileInputKey}`}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileUpload}
            className="block w-full text-sm theme-text-secondary"
            disabled={isUploading}
          />
          {fileName ? <p className="text-xs mt-2 theme-text-secondary">Selected: {fileName}</p> : null}
          {isUploading ? <p className="text-xs mt-1 theme-text-secondary">Uploading and importing...</p> : null}
          {missingRequiredColumns.length ? (
            <p className="text-xs text-red-500 mt-2">
              Missing required columns: {missingRequiredColumns.join(', ')}
            </p>
          ) : null}
          {invalidRowCount > 0 ? (
            <p className="text-xs text-red-500 mt-1">
              {invalidRowCount} row(s) have missing required values.
            </p>
          ) : null}
        </div>

        {parsedRows.length > 0 && (
          <AgGridProvider modules={modules}>
            <div style={{ height: 420 }}>
              <AgGridReact
                ref={gridRef}
                rowData={parsedRows}
                columnDefs={columnDefs}
                defaultColDef={{
                  flex: 1,
                  minWidth: 120,
                }}
                pagination
                paginationPageSize={50}
                theme={myTheme}
              />
            </div>
          </AgGridProvider>
        )}

        {/* {parsedRows.length > 0? (
          <p className="text-xs theme-text-secondary">Showing first {parsedRows} rows out of {parsedRows.length}.</p>
        ) : null} */}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting || isUploading}
            className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || isUploading}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Importing...' : 'Submit'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default BulkImportAssets
