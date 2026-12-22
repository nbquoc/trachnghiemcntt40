import { useMemo, useState } from 'react';
import { Check, Clock, Grid3X3, Send, X } from 'lucide-react';
import { getSubjectMeta } from '../data/questions';
import { formatTimer } from '../lib/validation';
import { SubjectId } from '../types/quiz';

interface QuizViewProps {
  subjectId: SubjectId;
  attemptNumber: number;
  maxAttemptsLabel: string;
  studentName: string;
  studentCode: string;
  answers: number[];
  remainingSeconds: number;
  submitting: boolean;
  onSelectAnswer: (questionIndex: number, optionIndex: number) => void;
  onRequestSubmit: () => void;
}

export function QuizView({
  subjectId,
  attemptNumber,
  maxAttemptsLabel,
  studentName,
  studentCode,
  answers,
  remainingSeconds,
  submitting,
  onSelectAnswer,
  onRequestSubmit,
}: QuizViewProps) {
  const subject = getSubjectMeta(subjectId);
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [showConfirm, setShowConfirm] = useState(false);
  const [showMobilePalette, setShowMobilePalette] = useState(false);

  const answeredCount = useMemo(
    () => answers.filter((a) => a >= 0 && a <= 3).length,
    [answers]
  );
  const unansweredCount = subject.questions.length - answeredCount;
  const progressPercent = Math.round((answeredCount / subject.questions.length) * 100);

  const visibleQuestions = useMemo(
    () =>
      selectedGroup === 'ALL'
        ? subject.questions
        : subject.questions.filter((q) => q.groupCode === selectedGroup),
    [selectedGroup, subject.questions]
  );

  const isLowTime = remainingSeconds <= 300 && remainingSeconds > 60;
  const isCriticalTime = remainingSeconds <= 60;

  const timerStyle = isCriticalTime
    ? 'text-red-700 bg-red-50 border-red-200'
    : isLowTime
      ? 'text-amber-800 bg-amber-50 border-amber-200'
      : 'text-slate-900 bg-slate-50 border-slate-200';

  const jumpToQuestion = (questionId: number) => {
    setSelectedGroup('ALL');
    setShowMobilePalette(false);
    requestAnimationFrame(() => {
      const el = document.getElementById(`question-${questionId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  return (
    <div className="min-h-[calc(100vh-56px)] pb-20">
      {/* Compact Sticky Exam Bar */}
      <div className="sticky top-14 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
              <span className="font-mono text-[11px] sm:text-xs text-[#0F4C81] mr-1 sm:mr-1.5">{subject.code}</span>
              <span aria-hidden="true" className="text-slate-300 mr-1 sm:mr-1.5">·</span>
              {studentName}
              <span className="hidden sm:inline font-mono text-xs font-medium text-slate-500 ml-2">
                {studentCode}
              </span>
            </p>
            <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              Lượt {attemptNumber}/{maxAttemptsLabel} · {answeredCount}/{subject.questions.length} ({progressPercent}%)
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border font-mono text-xs sm:text-sm font-semibold tabular-nums ${timerStyle}`}
              aria-live="polite"
              aria-label="Thời gian còn lại"
            >
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowMobilePalette(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              aria-label="Mở bảng câu hỏi"
            >
              <Grid3X3 className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowConfirm(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-[#0F4C81] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Nộp bài</span>
            </button>
          </div>
        </div>
        <div className="h-[2px] w-full bg-slate-100">
          <div
            className="h-full bg-[#0F4C81] transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {/* Topic Filter Segmented Controls */}
        <div className="mb-6 flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedGroup === 'ALL'
                ? 'bg-[#0F4C81] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả ({subject.questions.length})
          </button>
          {subject.groups.map((group) => {
            const done = subject.questions.filter(
              (q) => q.groupCode === group.code && answers[q.id - 1] >= 0
            ).length;
            return (
              <button
                key={group.code}
                type="button"
                onClick={() => setSelectedGroup(group.code)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  selectedGroup === group.code
                    ? 'bg-[#0F4C81] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                title={group.title}
              >
                {group.code} ({done}/{group.count})
              </button>
            );
          })}
        </div>

        {/* Main 2-Zone Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-9 space-y-4">
            {visibleQuestions.map((q) => {
              const qIdx = q.id - 1;
              const chosen = answers[qIdx];
              const isAnswered = chosen >= 0 && chosen <= 3;

              return (
                <article
                  key={q.id}
                  id={`question-${q.id}`}
                  className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 scroll-mt-32"
                >
                  <div className="flex items-center justify-between gap-3 mb-2.5">
                    <p className="text-xs font-medium text-slate-500 tabular-nums min-w-0">
                      Câu {q.id} · {q.lesson}
                    </p>
                    <p
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        isAnswered ? 'text-[#0F4C81]' : 'text-slate-400'
                      }`}
                    >
                      {isAnswered ? 'Đã chọn' : 'Chưa trả lời'}
                    </p>
                  </div>

                  <h3 className="text-[15px] sm:text-base font-semibold text-slate-900 leading-relaxed mb-4 break-words">
                    {q.question}
                  </h3>

                  <div className="space-y-2.5" role="radiogroup" aria-label={`Câu hỏi ${q.id}`}>
                    {q.options.map((opt, optIdx) => {
                      const selected = chosen === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => onSelectAnswer(qIdx, optIdx)}
                          className={`w-full min-h-[48px] text-left px-3.5 sm:px-4 py-3 rounded-lg border text-sm leading-relaxed transition-colors flex items-start gap-3 cursor-pointer ${
                            selected
                              ? 'bg-[#0F4C81]/8 border-[#0F4C81] text-slate-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                              selected
                                ? 'bg-[#0F4C81] border-[#0F4C81] text-white'
                                : 'bg-white border-slate-300'
                            }`}
                            aria-hidden="true"
                          >
                            {selected && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="min-w-0 break-words">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Hoàn thành bài kiểm tra {subject.shortName}?
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Bạn đã trả lời {answeredCount}/{subject.questions.length} câu hỏi.
                  {unansweredCount > 0 ? ` Còn ${unansweredCount} câu chưa chọn đáp án.` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirm(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Đang nộp bài...' : 'Nộp bài kiểm tra'}</span>
              </button>
            </div>
          </div>

          <aside className="hidden lg:block lg:col-span-3 sticky top-32 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900">Bảng câu hỏi</h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {answeredCount}/{subject.questions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2 mb-5 max-h-[calc(100vh-300px)] overflow-y-auto pr-1">
              {subject.questions.map((q) => {
                const isDone = answers[q.id - 1] >= 0;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => jumpToQuestion(q.id)}
                    className={`h-9 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      isDone
                        ? 'bg-[#0F4C81] text-white hover:bg-[#0B3A63]'
                        : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                    title={`Chuyển tới câu ${q.id}`}
                  >
                    {q.id}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100 mb-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#0F4C81]" aria-hidden="true" />
                Đã làm ({answeredCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-slate-50 border border-slate-300" aria-hidden="true" />
                Chưa ({unansweredCount})
              </span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowConfirm(true)}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Nộp bài</span>
            </button>
          </aside>
        </div>
      </div>

      {/* Mobile Palette Drawer */}
      {showMobilePalette && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-end"
          onClick={() => setShowMobilePalette(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-3" aria-hidden="true" />
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">
                Bảng câu hỏi {subject.code} ({answeredCount}/{subject.questions.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowMobilePalette(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {subject.questions.map((q) => {
                const isDone = answers[q.id - 1] >= 0;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => jumpToQuestion(q.id)}
                    className={`h-10 rounded-lg font-mono text-xs font-semibold tabular-nums ${
                      isDone
                        ? 'bg-[#0F4C81] text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-600'
                    }`}
                  >
                    {q.id}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-dialog-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6">
            <h2 id="submit-dialog-title" className="text-lg font-bold text-slate-900 mb-2">
              Xác nhận nộp bài {subject.shortName}?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-5 tabular-nums">
              Lượt làm thứ <strong className="text-slate-900">{attemptNumber}</strong>. Bạn đã trả lời{' '}
              <strong className="text-slate-900">{answeredCount}/{subject.questions.length}</strong> câu hỏi
              {unansweredCount > 0 ? (
                <>
                  {' '}
                  và còn <strong className="text-amber-700">{unansweredCount} câu chưa chọn đáp án</strong>.
                </>
              ) : (
                `. Tất cả ${subject.questions.length} câu hỏi đã được hoàn thành.`
              )}{' '}
              Thời gian còn lại: <strong className="font-mono">{formatTimer(remainingSeconds)}</strong>.
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Quay lại làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowConfirm(false);
                  onRequestSubmit();
                }}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Đang lưu...' : 'Xác nhận nộp bài'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
