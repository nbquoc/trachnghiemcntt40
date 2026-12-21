import { useMemo, useState } from 'react';
import { Eye, FileText, RefreshCw } from 'lucide-react';
import { getSubjectMeta, SUBJECTS } from '../data/questions';
import {
  formatDateTimeVietnamese,
  formatDurationVietnamese,
  formatScore,
} from '../lib/validation';
import { QuizSubmission, StudentAttemptQuota, SubjectId } from '../types/quiz';

interface HistoryViewProps {
  submissions: QuizSubmission[];
  quotasBySubject: Record<SubjectId, StudentAttemptQuota>;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectSubmission: (submission: QuizSubmission) => void;
  onGoHome: () => void;
}

export function HistoryView({
  submissions,
  quotasBySubject,
  loading,
  error,
  onRefresh,
  onSelectSubmission,
  onGoHome,
}: HistoryViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');

  const filtered = useMemo(
    () =>
      subjectFilter === 'all'
        ? submissions
        : submissions.filter((s) => s.subjectId === subjectFilter),
    [subjectFilter, submissions]
  );

  const summaryBySubject = useMemo(() => {
    return SUBJECTS.map((subj) => {
      const list = submissions.filter((s) => s.subjectId === subj.id);
      const best = list.length > 0 ? Math.max(...list.map((s) => s.score10)) : null;
      const quota = quotasBySubject[subj.id];
      return {
        subject: subj,
        attemptsCount: list.length,
        bestScore: best,
        quota,
      };
    });
  }, [quotasBySubject, submissions]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Lịch sử bài làm của bạn
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi số lượt làm bài, điểm cao nhất và giải thích đáp án theo từng môn học.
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

      {/* Per-Subject Best Score & Quota Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {summaryBySubject.map(({ subject, bestScore, quota }) => (
          <div
            key={subject.id}
            className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4"
          >
            <div>
              <p className="text-xs font-mono font-medium text-slate-500">{subject.code}</p>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">{subject.shortName}</h2>
              <p
                className={`text-xs font-medium mt-1.5 tabular-nums ${
                  !quota.canStart
                    ? 'text-amber-800'
                    : quota.isUnlimited
                      ? 'text-emerald-700'
                      : 'text-slate-600'
                }`}
              >
                {quota.isUnlimited
                  ? `Đã làm ${quota.used} lượt · Không giới hạn`
                  : `Số lượt: ${quota.used}/${quota.effectiveMax} (${
                      quota.canStart ? `còn ${quota.remaining}` : 'đã hết lượt'
                    })`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Điểm cao nhất</p>
              <p className="font-mono text-2xl font-bold text-[#0F4C81] tabular-nums mt-0.5">
                {bestScore !== null ? formatScore(bestScore) : '—'}
                {bestScore !== null && (
                  <span className="text-xs font-medium text-slate-400">/10</span>
                )}
              </p>
            </div>
          </div>
        ))}
      </section>

      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
        >
          {error}
        </div>
      )}

      {/* Subject Filter Tabs */}
      <div className="mb-4 inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setSubjectFilter('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subjectFilter === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Tất cả môn ({submissions.length})
        </button>
        {SUBJECTS.map((subj) => {
          const count = submissions.filter((s) => s.subjectId === subj.id).length;
          return (
            <button
              key={subj.id}
              type="button"
              onClick={() => setSubjectFilter(subj.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                subjectFilter === subj.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subj.shortName} ({count})
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 mb-1.5">
              Chưa có bài kiểm tra nào trong mục này
            </h2>
            <p className="text-sm text-slate-600 mb-5">
              Hoàn thành bài kiểm tra để lưu kết quả và xem phân tích chi tiết.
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
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((sub) => {
                const subj = getSubjectMeta(sub.subjectId);
                return (
                  <div key={sub.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {subj.shortName}{' '}
                          <span className="font-mono text-xs font-medium text-slate-500">
                            · Lượt {sub.attemptNumber}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {formatDateTimeVietnamese(sub.createdAtMs)}
                        </p>
                      </div>
                      <p className="font-mono text-xl font-bold text-[#0F4C81] tabular-nums shrink-0">
                        {formatScore(sub.score10)}
                        <span className="text-xs font-medium text-slate-400">/10</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-600 tabular-nums">
                      <span>
                        Đúng <strong className="text-emerald-700">{sub.correctCount}</strong> / Sai{' '}
                        <strong className="text-red-700">{sub.wrongCount}</strong> ({sub.accuracyPercent.toFixed(1)}%)
                      </span>
                      <span>{formatDurationVietnamese(sub.durationSeconds)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectSubmission(sub)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem đáp án & giải thích</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Môn học</th>
                    <th className="py-3 px-4">Lượt</th>
                    <th className="py-3 px-4">Thời gian nộp</th>
                    <th className="py-3 px-4">Thời lượng làm</th>
                    <th className="py-3 px-4 text-right">Đúng / Sai</th>
                    <th className="py-3 px-4 text-right">Tỷ lệ đúng</th>
                    <th className="py-3 px-4 text-right">Điểm (/10)</th>
                    <th className="py-3 px-4 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((sub) => {
                    const subj = getSubjectMeta(sub.subjectId);
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold text-slate-900">{subj.shortName}</span>
                          <span className="text-xs font-mono text-slate-500 ml-1.5">{subj.code}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          Lượt {sub.attemptNumber}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
