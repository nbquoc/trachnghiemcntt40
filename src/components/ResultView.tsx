import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CircleSlash,
  Info,
  Lock,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getSubjectMeta } from '../data/questions';
import {
  computeLessonStats,
  formatDateTimeVietnamese,
  formatDurationVietnamese,
  formatScore,
} from '../lib/validation';
import { QuizSubmission } from '../types/quiz';

type ReviewFilter = 'all' | 'wrong' | 'correct';

interface ResultViewProps {
  submission: QuizSubmission;
  backLabel?: string;
  saveWarning?: string | null;
  canRetake?: boolean;
  hideAnswerKey?: boolean;
  remainingAttemptsLabel?: string;
  onBack: () => void;
  onRetake?: () => void;
}

export function ResultView({
  submission,
  backLabel = 'Về trang chủ',
  saveWarning,
  canRetake = true,
  hideAnswerKey = false,
  remainingAttemptsLabel,
  onBack,
  onRetake,
}: ResultViewProps) {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const subject = getSubjectMeta(submission.subjectId);

  const lessonStats = useMemo(
    () => computeLessonStats(submission.answers, subject.id),
    [submission.answers, subject.id]
  );

  const isPass = submission.score10 >= 5;

  const filteredQuestions = useMemo(() => {
    return subject.questions.filter((q) => {
      const chosen = submission.answers[q.id - 1];
      const isCorrect = chosen === q.answer;
      if (filter === 'correct') return isCorrect;
      if (filter === 'wrong') return !isCorrect;
      return true;
    });
  }, [filter, subject.questions, submission.answers]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-20">
      {/* Top Action Row */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>In kết quả</span>
          </button>
          {onRetake && canRetake && (
            <button
              type="button"
              onClick={onRetake}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3A63] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                Làm lại {subject.shortName}
                {remainingAttemptsLabel ? ` (${remainingAttemptsLabel})` : ''}
              </span>
            </button>
          )}
        </div>
      </div>

      {saveWarning && (
        <div
          role="alert"
          className="no-print mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm"
        >
          {saveWarning}
        </div>
      )}

      {/* Score Summary Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-8 mb-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-5 sm:pb-6 border-b border-slate-100">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 mb-1.5">
              {subject.name} ({subject.code}) · Lượt {submission.attemptNumber} ·{' '}
              {formatDateTimeVietnamese(submission.createdAtMs)}
              {submission.autoSubmitted ? ' · Tự động nộp khi hết giờ' : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 break-words">
              {submission.fullName}
            </h1>
            <p className="text-sm text-slate-600 mt-1 break-all sm:break-normal">
              MSSV:{' '}
              <span className="font-mono font-semibold text-slate-900">
                {submission.studentCode}
              </span>
              <span className="mx-2 text-slate-300" aria-hidden="true">
                ·
              </span>
              {submission.email}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-4 sm:gap-5">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Tổng điểm</p>
              <p className="font-mono text-4xl sm:text-5xl font-bold text-[#0F4C81] tabular-nums leading-none">
                {formatScore(submission.score10)}
                <span className="text-xl text-slate-400 font-medium">/10</span>
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                isPass
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {isPass ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{isPass ? 'Đạt yêu cầu' : 'Cần ôn tập'}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 pt-6">
          <div>
            <p className="text-xs text-slate-500">Số câu đúng</p>
            <p className="font-mono text-xl font-bold text-emerald-700 tabular-nums mt-1">
              {submission.correctCount}/{submission.totalQuestions}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Số câu sai</p>
            <p className="font-mono text-xl font-bold text-red-700 tabular-nums mt-1">
              {submission.wrongCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Chưa trả lời</p>
            <p className="font-mono text-xl font-bold text-slate-700 tabular-nums mt-1">
              {submission.unansweredCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Tỷ lệ chính xác</p>
            <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-1">
              {submission.accuracyPercent.toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Thời gian làm bài</p>
            <p className="text-sm font-semibold text-slate-900 mt-2 tabular-nums">
              {formatDurationVietnamese(submission.durationSeconds)}
            </p>
          </div>
        </div>
      </section>

      {/* Topic Accuracy Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
            Mức độ nắm kiến thức môn {subject.shortName}
          </h2>
          <p className="text-xs text-slate-500">
            Tỷ lệ trả lời đúng (%) theo {subject.lessonSummary}
          </p>
        </div>
        <div className="h-[210px] sm:h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={lessonStats} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="lesson"
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9' }}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
                formatter={(value, _name, item) => {
                  const payload = item?.payload as { correct: number; total: number; title: string };
                  return [`${value}% (${payload.correct}/${payload.total} câu đúng)`, payload.title];
                }}
              />
              <Bar dataKey="accuracy" radius={[6, 6, 0, 0]} maxBarSize={44}>
                {lessonStats.map((entry) => (
                  <Cell
                    key={entry.lesson}
                    fill={
                      entry.accuracy >= 80
                        ? '#047857'
                        : entry.accuracy >= 50
                          ? '#0F4C81'
                          : '#B91C1C'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Review Filter Bar */}
      <section>
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
            Chi tiết đáp án và giải thích
          </h2>
          {!hideAnswerKey && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({submission.totalQuestions})
            </button>
            <button
              type="button"
              onClick={() => setFilter('wrong')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                filter === 'wrong'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sai / Bỏ trống ({submission.wrongCount + submission.unansweredCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('correct')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                filter === 'correct'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Câu đúng ({submission.correctCount})
            </button>
          </div>
          )}
        </div>

        {hideAnswerKey ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto mb-3">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">
              Đề thi đang tạm khóa để bảo mật
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Điểm số và thống kê theo bài của bạn đã được ghi nhận ở phía trên. Chi tiết câu hỏi và giải thích đáp án sẽ hiển thị khi giảng viên mở lại đề.
            </p>
          </div>
        ) : filteredQuestions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            Không có câu hỏi nào thuộc nhóm lọc này.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredQuestions.map((q) => {
              const chosen = submission.answers[q.id - 1];
              const isCorrect = chosen === q.answer;
              const isUnanswered = chosen < 0 || chosen > 3;

              return (
                <article
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 break-inside-avoid"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-medium text-slate-500 tabular-nums">
                      Câu {q.id} · {q.lesson}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        isCorrect
                          ? 'text-emerald-700'
                          : isUnanswered
                            ? 'text-slate-600'
                            : 'text-red-700'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Trả lời đúng</span>
                        </>
                      ) : isUnanswered ? (
                        <>
                          <CircleSlash className="w-4 h-4 shrink-0" />
                          <span>Chưa chọn đáp án</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>Trả lời sai</span>
                        </>
                      )}
                    </span>
                  </div>

                  <h3 className="text-[15px] sm:text-base font-semibold text-slate-900 leading-relaxed mb-4">
                    {q.question}
                  </h3>

                  <div className="space-y-2 mb-4">
                    {q.options.map((opt, optIdx) => {
                      const isRightOpt = optIdx === q.answer;
                      const isUserWrongOpt = chosen === optIdx && !isRightOpt;

                      let rowClass = 'bg-white border-slate-200 text-slate-700';
                      let tag: string | null = null;
                      let icon = null;

                      if (isRightOpt) {
                        rowClass = 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium';
                        tag = chosen === optIdx ? 'Đáp án đúng · Bạn chọn' : 'Đáp án đúng';
                        icon = <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />;
                      } else if (isUserWrongOpt) {
                        rowClass = 'bg-red-50 border-red-300 text-red-950 font-medium';
                        tag = 'Bạn chọn (Sai)';
                        icon = <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />;
                      }

                      return (
                        <div
                          key={optIdx}
                          className={`px-4 py-3 rounded-lg border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${rowClass}`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            {icon}
                            <span className="min-w-0 break-words">{opt}</span>
                          </div>
                          {tag && (
                            <span
                              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                                isRightOpt ? 'text-emerald-800' : 'text-red-800'
                              }`}
                            >
                              {tag}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-lg bg-[#F6F8FB] border border-slate-200 p-4 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-[#0F4C81] shrink-0 mt-0.5" />
                    <div className="text-sm text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-900">Giải thích đáp án: </span>
                      {q.explanation}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
