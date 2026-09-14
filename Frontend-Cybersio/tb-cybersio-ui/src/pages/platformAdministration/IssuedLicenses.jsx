import React from 'react'
import { Table, useFetchData } from '@tb/cybersio-platform-shared'
import { API } from '../../components/api/main'
import { licenseHeaderCells } from '../../components/headerCells/LicenseHeaderCells'
import { mapLicenseRowToProductForm } from './ProductLicenseView'

function IssuedLicenses({
  refresh,
  setIsEditLicenseModalOpen,
  setSelectedLicense,
  setProductLicenseIds = () => {},
  onViewLicense,
  onActivateLicense,
  onDeactivateLicense,
}) {
  const { data, loading, error } = useFetchData(API.GET_ALL_LICENSES, [refresh])
  const licenses = React.useMemo(
    () => (Array.isArray(data?.licenses) ? data.licenses : []),
    [data]
  )

  React.useEffect(() => {
    setProductLicenseIds(licenses.map((license) => license.product_id))
  }, [licenses, setProductLicenseIds])

  const handleEditLicense = (row) => {
    setIsEditLicenseModalOpen(true)
    setSelectedLicense(mapLicenseRowToProductForm(row))
  }

  return (
    <div>
      {error ? (
        <div className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</div>
      ) : null}
      <Table
        data={licenses}
        columns={licenseHeaderCells(onViewLicense, handleEditLicense, onActivateLicense, onDeactivateLicense)}
        pagination
        max={50}
        total={licenses.length}
        dataLoading={loading}
        showColumnSelector={false}
        showTotal
        totalLabel="Total Licenses"
        emptyMessage="No licenses found."
      />
    </div>
  )
}

export default IssuedLicenses
