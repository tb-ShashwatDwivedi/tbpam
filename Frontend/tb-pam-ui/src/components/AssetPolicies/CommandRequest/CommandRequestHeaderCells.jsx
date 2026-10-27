import { Send, Server } from 'lucide-react';

export const CommandRequestHeaderCells = (onRequestAccess) => [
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
    key: 'identifier',
    header: 'Identifier',
    renderCell: ({ row: assetRow }) => {
      return <span>{assetRow?.identifier}</span>;
    },
  },
  {
    key: 'action',
    header: 'ACTION',
    renderCell: ({ row: assetRow }) => {
      if (!assetRow) return null;
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRequestAccess({
              identifier: assetRow.identifier,
              name: assetRow.name,
              protocol: assetRow.protocol,
            });
          }}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors bg-blue-600 text-white hover:bg-blue-700"
        >
          <Send className="h-4 w-4" />
          Request command
        </button>
      );
    },
  },
];
