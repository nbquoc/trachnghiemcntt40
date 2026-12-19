import { Eye, FileText, RefreshCw } from 'lucide-react';
import {
  formatDateTimeVietnamese,
  formatDurationVietnamese,
  formatScore,
} from '../lib/validation';
import { QuizSubmission } from '../types/quiz';

interface HistoryViewProps {
  submissions: QuizSubmission[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectSubmission: (submission: QuizSubmission) => void;
  onGoHome: () => void;
}

export function HistoryView({
  submissions,
  loading,
  error,
  onRefresh,
  onSelectSubmission,
  onGoHome,
}: HistoryViewProps) {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Lịch sử bài làm của bạn
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Xem lại điểm số và giải thích chi tiết các lần kiểm tra đã nộp.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
        >
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : submissions.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 mb-1.5">
              Chưa có bài kiểm tra nào được nộp
            </h2>
            <p className="text-sm text-slate-600 mb-5">
              Hãy hoàn thành bài kiểm tra 50 câu CNTT 4.0 để lưu kết quả và xem phân tích chi tiết.
            </p>
            <button
              type="button"
              onClick={onGoHome}
              className="px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] transition-colors cursor-pointer"
            >
              Về trang chủ làm bài
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Lần nộp</th>
                  <th className="py-3 px-4">Thời gian nộp</th>
                  <th className="py-3 px-4">Thời lượng làm</th>
                  <th className="py-3 px-4 text-right">Đúng / Sai</th>
                  <th className="py-3 px-4 text-right">Tỷ lệ đúng</th>
                  <th className="py-3 px-4 text-right">Điểm (/10)</th>
                  <th className="py-3 px-4 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub, idx) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      #{submissions.length - idx}
                    </td>
                    <td className="py-3 px-4 text-slate-900 whitespace-nowrap tabular-nums">
                      {formatDateTimeVietnamese(sub.createdAtMs)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDurationVietnamese(sub.durationSeconds)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="text-emerald-700 font-semibold">{sub.correctCount}</span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className="text-red-700 font-semibold">{sub.wrongCount}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {sub.accuracyPercent.toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#0F4C81]">
                      {formatScore(sub.score10)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectSubmission(sub)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-md hover:bg-[#0F4C81]/15 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem đáp án</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
