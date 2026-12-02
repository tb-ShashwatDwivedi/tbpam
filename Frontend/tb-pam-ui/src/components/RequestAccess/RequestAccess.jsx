import { useCallback, useEffect, useMemo, useState } from 'react';
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared';
import { RefreshCw, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import {
  buildRequestMapByAssetId,
  getBlockingRequestStatus,
  REQUEST_ACCESS_ASSET_PARAMS,
} from '../../utils/requestAccessUtils';
import { AssetStatsCards } from './RequestStatsCards';
import { RequestAccessHeaderCells } from './RequestAccessHeaderCells';
import RequestAccessModal from './RequestAccessModal';

const RequestAccess = () => {
  const [requestByAssetId, setRequestByAssetId] = useState({});
  const [allAssets, setAllAssets] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [reloadKey, setReloadKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);

  const fetchSupportingData = useCallback(async () => {
    setStatsLoading(true);
    try {
      const [mineRes, assetsRes] = await Promise.all([
        getApiData(PAM_BACKEND_API.ASSET_REQUESTS_MINE(0, 500, '', '', '')),
        getApiData(PAM_BACKEND_API.WORKBENCH_ASSETS(0, 5000, '', REQUEST_ACCESS_ASSET_PARAMS)),
      ]);
      const requests = Array.isArray(mineRes?.data) ? mineRes.data : [];
      setRequestByAssetId(buildRequestMapByAssetId(requests));
      const connections = assetsRes?.data?.childConnections ?? [];
      setAllAssets(connections);
    } catch (err) {
      console.error('Request access supporting data error:', err);
      setRequestByAssetId({});
      setAllAssets([]);
    } finally {
      setStatsLoading(false);
    }
  }, [reloadKey]);

  useEffect(() => {
    fetchSupportingData();
  }, [fetchSupportingData]);

  const assetStats = useMemo(() => {
    const total = allAssets.length;
    let available = 0;
    let pending = 0;
    let approved = 0;
    allAssets.forEach((a) => {
      const req = requestByAssetId[String(a.identifier)];
      const status = getBlockingRequestStatus(req);
      if (!status) available += 1;
      else if (status === 'pending') pending += 1;
      else if (status === 'approved') approved += 1;
    });
    return { total, available, pending, approved };
  }, [allAssets, requestByAssetId]);

  const filteredAssets = useMemo(() => {
    if (statusFilter === 'all') return [];
    return allAssets.filter((a) => {
      const accessStatus = getBlockingRequestStatus(requestByAssetId[String(a.identifier)]);
      if (statusFilter === 'available' && accessStatus) return false;
      if (statusFilter === 'pending' && accessStatus !== 'pending') return false;
      if (statusFilter === 'approved' && accessStatus !== 'approved') return false;
      if (statusFilter === 'rejected' && accessStatus !== 'rejected') return false;
      if (statusFilter === 'hold' && accessStatus !== 'hold') return false;
      return true;
    });
  }, [allAssets, requestByAssetId, statusFilter]);

  const filteredTableRows = useMemo(
    () =>
      filteredAssets.map((a) => ({
        ...a,
        id: a.identifier,
      })),
    [filteredAssets]
  );

  const useServerPagination = statusFilter === 'all';

  const tableExtraParams = useMemo(() => REQUEST_ACCESS_ASSET_PARAMS, []);

  const handleRequestAccess = useCallback(async (asset) => {
    const accessStatus = getBlockingRequestStatus(requestByAssetId[String(asset?.identifier)]);
    if (accessStatus) {
      if (accessStatus === 'approved') {
        toast.error('You already have access to this asset. You cannot submit another request.');
      } else if (accessStatus === 'pending' || accessStatus === 'hold') {
        toast.error('You already have a pending access request for this asset.');
      }
      return;
    }

    try {
      const accessRes = await getApiData(
        PAM_BACKEND_API.ASSET_REQUEST_ACCESS_CHECK(asset.identifier)
      );
      if (accessRes?.data?.allowed) {
        toast.error('You already have access to this asset. You cannot submit another request.');
        return;
      }
    } catch (err) {
      console.error('Request access pre-check error:', err);
      toast.error('Unable to verify access status. Please try again.');
      return;
    }

    setSelectedAsset(asset);
    setModalOpen(true);
  }, [requestByAssetId]);

  const columns = useMemo(
    () =>
      RequestAccessHeaderCells(requestByAssetId, handleRequestAccess),
    [requestByAssetId, handleRequestAccess]
  );

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">Asset Request Access</h1>
          <p className="text-lg text-gray-500 dark:text-gray-400">
            Browse assets and submit access requests for approval
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="btn btn-secondary inline-flex items-center gap-2"
          disabled={statsLoading}
        >
          <RefreshCw className={`h-4 w-4 ${statsLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <AssetStatsCards stats={assetStats} statusFilter={statusFilter} onFilterChange={setStatusFilter} />

      <div className="mb-4 max-w-md">
        <DebouncedSearchBox
          setSearchQuery={setSearchQuery}
          placeholder="Search assets by name, ID, or protocol..."
        />
      </div>

      {useServerPagination ? (
        <Table
          apiEndpoint={PAM_BACKEND_API.WORKBENCH}
          responseDataKey="childConnections"
          pagination={true}
          max={10}
          searchQuery={searchQuery}
          extraParams={tableExtraParams}
          refreshTrigger={reloadKey}
          columns={columns}
          showColumnSelector={false}
          emptyMessage="No assets match your search"
        />
      ) : (
        <Table
          data={filteredTableRows}
          total={filteredTableRows.length}
          pagination={true}
          max={10}
          columns={columns}
          showColumnSelector={false}
          emptyMessage="No assets match the selected filter"
        />
      )}

      <RequestAccessModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedAsset(null);
        }}
        asset={selectedAsset}
        onSuccess={() => setReloadKey((k) => k + 1)}
      />
    </>
  );
};

export default RequestAccess;
