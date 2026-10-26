import { useCallback, useEffect, useMemo, useState } from 'react';
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared';
import { RefreshCw } from 'lucide-react';
import { getApiData } from '../../../utils/api_new';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import { buildRequestMapByAssetId, VAULT_SSH_WORKBENCH_PARAMS } from '../../../utils/requestAccessUtils';
import { CommandRequestHeaderCells } from './CommandRequestHeaderCells';
import CommandRequestModal from './CommandRequestModal';

const CommandRequest = () => {
    const [requestByAssetId, setRequestByAssetId] = useState({});
    const [searchQuery, setSearchQuery] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedAsset, setSelectedAsset] = useState(null);
    const [statsLoading, setStatsLoading] = useState(false);

    const fetchSupportingData = useCallback(async () => {
        setStatsLoading(true);
        try {
            const mineRes = await getApiData(PAM_BACKEND_API.WORKBENCH_ASSETS(0, 10, '', '', ''));
            const requests = Array.isArray(mineRes?.data) ? mineRes.data : [];  
            setRequestByAssetId(buildRequestMapByAssetId(requests));
        } catch (err) {
            console.error('Command request supporting data error:', err);
            setRequestByAssetId({});
        } finally {
            setStatsLoading(false);
        } 
    }, [reloadKey]);

    useEffect(() => {
        fetchSupportingData();
    }, [fetchSupportingData]);

    const tableExtraParams = useMemo(() => VAULT_SSH_WORKBENCH_PARAMS, []);

    const columns = useMemo(
        () =>
            CommandRequestHeaderCells(requestByAssetId, (asset) => {
                setSelectedAsset(asset);
                setModalOpen(true);
            }),
        [requestByAssetId]
    );

    return (
        <>
            <div className="flex flex-col lg:flex-row lg:items-start justify-between mb-6 gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-700 dark:text-white mb-1">Request Access</h1>
                    <p className="text-lg text-gray-500 dark:text-gray-400">
                        Browse assets and submit access requests for command approval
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

            {/* <AssetStatsCards stats={assetStats} statusFilter={statusFilter} onFilterChange={setStatusFilter} /> */}

            <div className="mb-4 max-w-md">
                <DebouncedSearchBox
                    setSearchQuery={setSearchQuery}
                    placeholder="Search assets by name, ID, or protocol..."
                />
            </div>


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


            <CommandRequestModal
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

export default CommandRequest;
