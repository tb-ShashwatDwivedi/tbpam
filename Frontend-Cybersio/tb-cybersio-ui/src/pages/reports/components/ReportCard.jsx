import React from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';

const FORMAT_STYLES = {
  CSV: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  PDF: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  Excel: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
};

const FORMAT_ICONS = {
  CSV: FileSpreadsheet,
  PDF: FileText,
  Excel: FileSpreadsheet,
};

export default function ReportCard({ report, onSelect }) {
  const formats = report.formats || [];

  return (
    <button
      type="button"
      onClick={() => onSelect?.(report)}
      className="w-full text-left rounded-xl border theme-border-primary theme-bg-primary p-4 hover:theme-bg-tertiary transition-colors"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-cyan-500/15 text-cyan-500 shrink-0">
          <FileText className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold theme-text-primary">{report.title}</h3>
          <p className="text-xs theme-text-secondary mt-1 line-clamp-2">{report.description}</p>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-[11px] theme-text-secondary">
              {report.fields} fields
            </span>
            {formats.length > 0 && (
              <>
                <span className="text-[11px] theme-text-secondary opacity-40">·</span>
                <div className="flex flex-wrap gap-1.5">
                  {formats.map((format) => {
                    const Icon = FORMAT_ICONS[format] || FileText;
                    const style = FORMAT_STYLES[format] || FORMAT_STYLES.CSV;
                    return (
                      <span
                        key={format}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold tracking-wide ${style}`}
                      >
                        <Icon className="h-3 w-3" />
                        {format}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
            {report.pdfColumnLimit != null && (
              <span className="text-[10px] theme-text-secondary opacity-70">
                PDF max {report.pdfColumnLimit} cols
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
