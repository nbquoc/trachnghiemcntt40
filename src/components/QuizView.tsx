import { useMemo, useState } from 'react';
import { Check, Clock, Grid3X3, Send, X } from 'lucide-react';
import { lessonsMeta, questionsData } from '../data/questions';
import { formatTimer } from '../lib/validation';

interface QuizViewProps {
  studentName: string;
  studentCode: string;
  answers: number[];
  remainingSeconds: number;
  submitting: boolean;
  onSelectAnswer: (questionIndex: number, optionIndex: number) => void;
  onRequestSubmit: () => void;
}

export function QuizView({
  studentName,
  studentCode,
  answers,
  remainingSeconds,
  submitting,
  onSelectAnswer,
  onRequestSubmit,
}: QuizViewProps) {
  const [selectedLesson, setSelectedLesson] = useState<string>('ALL');
  const [showConfirm, setShowConfirm] = useState(false);
  const [showMobilePalette, setShowMobilePalette] = useState(false);

  const answeredCount = useMemo(
    () => answers.filter((a) => a >= 0 && a <= 3).length,
    [answers]
  );
  const unansweredCount = questionsData.length - answeredCount;
  const progressPercent = Math.round((answeredCount / questionsData.length) * 100);

  const visibleQuestions = useMemo(
    () =>
      selectedLesson === 'ALL'
        ? questionsData
        : questionsData.filter((q) => q.lesson === selectedLesson),
    [selectedLesson]
  );

  const isLowTime = remainingSeconds <= 300 && remainingSeconds > 60;
  const isCriticalTime = remainingSeconds <= 60;

  const timerStyle = isCriticalTime
    ? 'text-red-700 bg-red-50 border-red-200'
    : isLowTime
      ? 'text-amber-800 bg-amber-50 border-amber-200'
      : 'text-slate-900 bg-slate-50 border-slate-200';

  const jumpToQuestion = (questionId: number) => {
    setSelectedLesson('ALL');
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
      {/* Compact Sticky Exam Bar (keeps total sticky height <= 15% on mobile) */}
      <div className="sticky top-14 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {studentName}
              <span className="hidden sm:inline font-mono text-xs font-medium text-slate-500 ml-2">
                {studentCode}
              </span>
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              Đã làm {answeredCount}/{questionsData.length} câu ({progressPercent}%)
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${timerStyle}`}
              aria-live="polite"
              aria-label="Thời gian còn lại"
            >
              <Clock className="w-4 h-4 shrink-0" />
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
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F4C81] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Nộp bài</span>
            </button>
          </div>
        </div>
        {/* Thin Progress Track */}
        <div className="h-[2px] w-full bg-slate-100">
          <div
            className="h-full bg-[#0F4C81] transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {/* Lesson Filter Segmented Controls */}
        <div className="mb-6 flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedLesson('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedLesson === 'ALL'
                ? 'bg-[#0F4C81] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả (50)
          </button>
          {lessonsMeta.map((lesson) => {
            const lessonDone = questionsData.filter(
              (q) => q.lesson === lesson.code && answers[q.id - 1] >= 0
            ).length;
            return (
              <button
                key={lesson.code}
                type="button"
                onClick={() => setSelectedLesson(lesson.code)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  selectedLesson === lesson.code
                    ? 'bg-[#0F4C81] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {lesson.code} ({lessonDone}/{lesson.count})
              </button>
            );
          })}
        </div>

        {/* Main 2-Zone Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question List */}
          <div className="lg:col-span-9 space-y-4">
            {visibleQuestions.map((q) => {
              const qIdx = q.id - 1;
              const chosen = answers[qIdx];
              const isAnswered = chosen >= 0 && chosen <= 3;

              return (
                <article
                  key={q.id}
                  id={`question-${q.id}`}
                  className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 scroll-mt-32"
                >
                  <div className="flex items-center justify-between gap-3 mb-2.5">
                    <p className="text-xs font-medium text-slate-500 tabular-nums">
                      Câu {q.id} · {q.lesson}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        isAnswered ? 'text-[#0F4C81]' : 'text-slate-400'
                      }`}
                    >
                      {isAnswered ? 'Đã chọn' : 'Chưa trả lời'}
                    </p>
                  </div>

                  <h3 className="text-[15px] sm:text-base font-semibold text-slate-900 leading-relaxed mb-4">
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
                          className={`w-full min-h-[44px] text-left px-4 py-3 rounded-lg border text-sm leading-relaxed transition-colors flex items-start gap-3 cursor-pointer ${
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
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}

            {/* Bottom Submit CTA */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Hoàn thành bài kiểm tra?</p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Bạn đã trả lời {answeredCount}/{questionsData.length} câu hỏi.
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

          {/* Right Sticky Question Navigator Palette (Desktop) */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-32 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900">Bảng câu hỏi</h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {answeredCount}/50
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2 mb-5">
              {questionsData.map((q) => {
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
            className="w-full bg-white rounded-t-2xl p-5 max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">
                Bảng câu hỏi ({answeredCount}/50)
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
              {questionsData.map((q) => {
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
              Xác nhận nộp bài kiểm tra?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-5 tabular-nums">
              Bạn đã trả lời <strong className="text-slate-900">{answeredCount}/50</strong> câu hỏi
              {unansweredCount > 0 ? (
                <>
                  {' '}
                  và còn <strong className="text-amber-700">{unansweredCount} câu chưa chọn đáp án</strong>.
                </>
              ) : (
                '. Tất cả 50 câu hỏi đã được hoàn thành.'
              )}{' '}
              Thời gian còn lại: <strong className="font-mono">{formatTimer(remainingSeconds)}</strong>.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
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
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 cursor-pointer"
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
