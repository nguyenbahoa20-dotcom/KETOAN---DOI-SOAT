import React from 'react';
import {
  FileSpreadsheet,
  Sparkles,
  Download,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

interface NavbarProps {
  onOpenAiAnalysis: () => void;
  onExportExcel: () => void;
  onReset: () => void;
  hasData: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAiAnalysis,
  onExportExcel,
  onReset,
  hasData,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 text-slate-800 sticky top-0 z-40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 min-h-14 py-2">
          {/* Logo & Title */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-md bg-emerald-700 flex items-center justify-center text-white shadow-sm">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold text-slate-900 tracking-tight">
                  Đối Soát Kế Toán
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <ShieldCheck className="w-3 h-3 mr-1 text-emerald-700" /> Standard Excel
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Hệ thống kiểm tra & đối chiếu chứng từ thuế, sổ cái, hóa đơn
              </p>
            </div>
          </div>

          {/* Quick Preset Selector & Actions */}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2" aria-label="Thao tác báo cáo">
            {/* AI Advisor Button */}
            <button
              id="ai-tax-advisor-btn"
              onClick={onOpenAiAnalysis}
              disabled={!hasData}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition shadow-sm ${
                hasData
                  ? 'bg-purple-700 hover:bg-purple-800 text-white'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-200" />
              <span>Tư Vấn Thuế AI</span>
            </button>

            {/* Export Excel Report Button */}
            <button
              id="export-excel-btn"
              onClick={onExportExcel}
              disabled={!hasData}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition shadow-sm ${
                hasData
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Báo Cáo Excel</span>
            </button>

            {/* Reset Button */}
            {hasData && (
              <button
                id="reset-diff-btn"
                onClick={onReset}
                className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-300 transition"
                title="Làm mới đối soát"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

