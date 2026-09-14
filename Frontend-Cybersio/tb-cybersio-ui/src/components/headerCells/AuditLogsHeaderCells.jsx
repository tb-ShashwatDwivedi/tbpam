const formatIP = (ip) => {
    if (!ip) return null;
    return ip.startsWith('::ffff:') ? ip.replace('::ffff:', '') : ip;
  };

export const auditLogsHeaderCells = (onIdClick) => [
    // {
    //     key: 'id',
    //     header: '',
    //     width: 60,
    //     renderCell: (params) => {
    //         const id = params.row?.id;
    //         return (
    //             <div
    //                 className="flex items-center justify-center cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
    //                 title={`View details for ID: ${id || 'N/A'}`}
    //                 onClick={(e) => {
    //                     e.stopPropagation();
    //                     if (onIdClick) onIdClick(params.row);
    //                 }}
    //             >
    //                 <ExternalLink className="w-4 h-4" />
    //             </div>
    //         );
    //     },
    // },
    {
        header: 'Timestamp',
        key: 'created_at',
        width: 160,
        renderCell: ({ row }) => new Date(row?.created_at).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
          }) ?? '-',
    },
    {
        header: 'Username',
        key: 'username',
        width: 120,
        renderCell: ({ row }) => row?.username ?? '-',
    },
    {
        header: 'Service',
        key: 'service_name',
        width: 110,
        renderCell: ({ row }) => row?.service_name ?? '-',
    },
    {
        header: 'Device IP',
        key: 'ip_address',
        width: 140,
        renderCell: ({ row }) => formatIP(row?.ip_address) ?? '-',
    },
    // {
    //     header: 'Accessed From',
    //     key: 'user_agent',
    //     width: 250,
    //     renderCell: ({ row }) => row?.user_agent ?? '-',
    // },
    {
        header: 'Summary',
        key: 'summary',
        width: 280,
        renderCell: ({ row }) => {
            // Prefer backend-provided summary so exports/downloads include it; fallback to client-side for old API
            const summary = row?.summary 
                
            return (
                <span className={`inline-block px-2 py-1 rounded text-sm `} title={summary}>
                    {summary}
                </span>
            );
        },
    },
];
