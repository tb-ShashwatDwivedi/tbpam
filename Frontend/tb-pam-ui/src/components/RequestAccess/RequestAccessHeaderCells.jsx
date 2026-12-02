import { Send, Server } from 'lucide-react';
import {
  statusLabel,
  statusBadgeClass,
  getBlockingRequestStatus,
  getRequestDisplayStatus,
} from '../../utils/requestAccessUtils';

export const RequestAccessHeaderCells = (requestByAssetId, onRequestAccess) => [
  {
    key: 'application',
    header: 'APPLICATION',
    renderCell: ({ row: assetRow }) => {
      if (!assetRow) return '—';
      const initials = (assetRow.name || 'A').slice(0, 2).toUpperCase();
      return (
        <div className="flex items-center gap-3 py-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-600 text-xs font-bold text-white">
            {initials}
          </div>
          <div>
            <p className="font-semibold text-gray-900 dark:text-white">{assetRow.name}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {assetRow.protocol?.toUpperCase() || 'SSH'} connection · ID {assetRow.identifier}
            </p>
          </div>
        </div>
      );
    },
  },
  {
    key: 'protocol',
    header: 'PROTOCOL',
    renderCell: ({ row: assetRow }) => (
      <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
        <Server className="h-4 w-4 text-gray-400" />
        {assetRow?.protocol?.toUpperCase() || '—'}
      </div>
    ),
  },
  {
    key: 'accessStatus',
    header: 'ACCESS STATUS',
    renderCell: ({ row: assetRow }) => {
      const req = requestByAssetId[String(assetRow?.identifier)];
      const displayStatus = getRequestDisplayStatus(req);
      return (
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusBadgeClass(displayStatus)}`}
          title={
            displayStatus === 'revoked'
              ? 'The asset permission was removed from your account — request access again.'
              : undefined
          }
        >
          {statusLabel(displayStatus)}
        </span>
      );
    },
  },
  {
    key: 'action',
    header: 'ACTION',
    renderCell: ({ row: assetRow }) => {
      if (!assetRow) return null;
      const req = requestByAssetId[String(assetRow?.identifier)];
      const accessStatus = getBlockingRequestStatus(req);
      const canRequest = !accessStatus;
      const requestLabel =
        accessStatus === 'approved'
          ? 'Already have access'
          : accessStatus === 'pending' || accessStatus === 'hold'
            ? 'Request pending'
            : 'Request Access';
      return (
        <button
          type="button"
          disabled={!canRequest}
          title={
            req?.effective_status === 'revoked'
              ? 'The asset permission was removed from your account — request access again.'
              : undefined
          }
          onClick={(e) => {
            e.stopPropagation();
            onRequestAccess({
              identifier: assetRow.identifier,
              name: assetRow.name,
              protocol: assetRow.protocol,
            });
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${canRequest
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-gray-200 text-gray-500 cursor-not-allowed dark:bg-gray-800 dark:text-gray-500'
            }`}
        >
          <Send className="h-4 w-4" />
          {requestLabel}
        </button>
      );
    },
  },
];
