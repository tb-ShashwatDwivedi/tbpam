import React from 'react';
import { Table } from '@tb/cybersio-platform-shared';
import Header from '../../components/header/Header';
import { exportAuditLogHeaderCells } from '../../components/headerCells/ReportsHeaderCells';
import { EXPORT_AUDIT_LOGS } from './data/reportsData';

export default function ExportAuditLog() {
  return (
    <div className="space-y-5">
      <Header
        heading="Export Audit Log"
        description="Access trail for report downloads, exports, and schedule changes."
      />
      <Table
        data={EXPORT_AUDIT_LOGS}
        columns={exportAuditLogHeaderCells()}
        pagination
        max={50}
        total={EXPORT_AUDIT_LOGS.length}
        showColumnSelector={false}
        showTotal
        totalLabel="Total Entries"
        emptyMessage="No audit log entries."
      />
    </div>
  );
}
