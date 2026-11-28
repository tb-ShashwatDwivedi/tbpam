import React, { useMemo, useState } from 'react';
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared';
import SelectField from '../Common/SelectField';
import { PermissionHeaderCells } from './PermissionHeaderCells';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { PAM_PRODUCT_CODE } from '../../utils/iamFormat';

const STATUS_OPTIONS = [
    { value: '', label: 'All status' },
    { value: 'active', label: 'Active' },
    { value: 'disabled', label: 'Disabled' },
];

/**
 * Read-only view of the tbPAM permission catalog.
 *
 * The catalog is owned by the identity service and seeded into the tb-pam
 * backend on every restart, so permissions cannot be created or edited here.
 */
const Permissions = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [status, setStatus] = useState('');
    const [reload, setReload] = useState(false);

    const tableExtraParams = useMemo(
        () => ({
            product: PAM_PRODUCT_CODE,
            status: status || 'all',
        }),
        [status],
    );

    return (
        <>
            <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="w-full lg:w-1/3">
                    <h1 className="mb-1 text-3xl font-bold text-gray-700 dark:text-white">
                        Permissions
                    </h1>
                    <p className="text-lg text-gray-500 dark:text-gray-400">
                        tbPAM permission catalog
                    </p>
                </div>

                <div className="flex w-full flex-row items-start justify-end gap-2 lg:w-2/3">
                    <div className="w-64">
                        <DebouncedSearchBox
                            setSearchQuery={setSearchQuery}
                            placeholder="Search permissions..."
                        />
                    </div>

                    <div className="w-44">
                        <SelectField
                            options={STATUS_OPTIONS}
                            value={status}
                            onChange={(event) => {
                                setStatus(event.target.value);
                                setReload((prev) => !prev);
                            }}
                        />
                    </div>
                </div>
            </div>

            <Table
                apiEndpoint={PAM_BACKEND_API.PERMISSIONS}
                extraParams={tableExtraParams}
                showColumnSelector={false}
                max={10}
                columns={PermissionHeaderCells}
                pagination
                searchQuery={searchQuery}
                refreshTrigger={reload}
                emptyMessage="No tbPAM permissions found"
            />
        </>
    );
};

export default Permissions;