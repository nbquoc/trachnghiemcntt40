import { FormEvent, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Unlock,
} from 'lucide-react';
import {
  ALL_FINAL_SUBJECT_IDS,
  FINAL_CNTT40_SUBJECT_IDS,
  FINAL_INF201_SUBJECT_IDS,
  MIDTERM_INF201_SUBJECT_IDS,
  SUBJECTS,
} from '../data/questions';
import {
  AuthErrorDetail,
  buildAndroidChromeIntentUrl,
  getBrowserEnvironment,
} from '../lib/firebase';
import { FIELD_LIMITS, validateStudentProfile } from '../lib/validation';
import {
  StudentAttemptQuota,
  SubjectId,
  SubjectMeta,
  SubjectSetting,
  UserProfile,
} from '../types/quiz';

const HERO_IMAGE_PATH = '/src/assets/images/hero_cntt40_study_1797642400548.jpg';

type CatalogMode = 'exams' | 'practice';
type ExamGroupFilter = 'all' | 'inf201_midterm' | 'inf201_final' | 'cntt40_final';

interface HomeViewProps {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  selectedSubjectId: SubjectId;
  onSelectSubject: (subjectId: SubjectId) => void;
  quotasBySubject: Record<SubjectId, StudentAttemptQuota>;
  subjectSettings: Record<SubjectId, SubjectSetting>;
  draftCountBySubject: Record<SubjectId, number>;
  authLoading: boolean;
  signingIn: boolean;
  authError: AuthErrorDetail | null;
  profileError: string | null;
  savingProfile: boolean;
  onSignIn: () => void;
  onSignInRedirect: () => void;
  onStartQuiz: (
    fullName: string,
    studentCode: string,
    subjectId: SubjectId,
    resumeDraft: boolean
  ) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenHistory: () => void;
}

export function HomeView({
  user,
  profile,
  isAdmin,
  selectedSubjectId,
  onSelectSubject,
  quotasBySubject,
  subjectSettings,
  draftCountBySubject,
  authLoading,
  signingIn,
  authError,
  profileError,
  savingProfile,
  onSignIn,
  onSignInRedirect,
  onStartQuiz,
  onOpenAdmin,
  onOpenHistory,
}: HomeViewProps) {
  const [fullName, setFullName] = useState(profile?.fullName || user?.displayName || '');
  const [studentCode, setStudentCode] = useState(profile?.studentCode || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const initialMode: CatalogMode = ALL_FINAL_SUBJECT_IDS.includes(selectedSubjectId)
    ? 'exams'
    : 'practice';
  const [catalogMode, setCatalogMode] = useState<CatalogMode>(initialMode);
  const [examGroupFilter, setExamGroupFilter] = useState<ExamGroupFilter>('all');

  const startPanelRef = useRef<HTMLDivElement>(null);
  const catalogRef = useRef<HTMLElement>(null);

  const browserEnv = getBrowserEnvironment();
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const showRedirectOption = browserEnv.isMobile && !browserEnv.isIframe;

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = currentUrl;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2500);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const selectedSubject = SUBJECTS.find((s) => s.id === selectedSubjectId) || SUBJECTS[0];
  const selectedDurationMin = Math.round(selectedSubject.durationSeconds / 60);
  const selectedQuota = quotasBySubject[selectedSubject.id];
  const selectedIsOpen = Boolean(subjectSettings[selectedSubject.id]?.isOpen);
  const selectedExamLockedForUser = Boolean(user && !isAdmin && !selectedIsOpen);
  const selectedDraftCount = draftCountBySubject[selectedSubject.id] ?? -1;
  const hasDraft = selectedDraftCount >= 0;

  const infMidterms = SUBJECTS.filter((s) => MIDTERM_INF201_SUBJECT_IDS.includes(s.id));
  const infFinals = SUBJECTS.filter((s) => FINAL_INF201_SUBJECT_IDS.includes(s.id));
  const cnttFinals = SUBJECTS.filter((s) => FINAL_CNTT40_SUBJECT_IDS.includes(s.id));
  const practiceSubjects = SUBJECTS.filter((s) => !ALL_FINAL_SUBJECT_IDS.includes(s.id));

  const openExamCount = ALL_FINAL_SUBJECT_IDS.filter(
    (id) => subjectSettings[id]?.isOpen
  ).length;

  // Sync controlled values once when profile finishes loading
  const [lastSyncedUid, setLastSyncedUid] = useState<string | null>(null);
  const profileKey = user ? `${user.uid}:${profile?.studentCode || ''}` : null;
  if (user && profileKey !== lastSyncedUid && (profile || user.displayName)) {
    setLastSyncedUid(profileKey);
    setFullName(profile?.fullName || user.displayName || '');
    setStudentCode(profile?.studentCode || '');
  }

  const handleChooseSubject = (subjectId: SubjectId, scrollToStart = false) => {
    onSelectSubject(subjectId);
    setFormError(null);
    if (scrollToStart && startPanelRef.current) {
      startPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSubmit = async (e: FormEvent, resumeDraft: boolean) => {
    e.preventDefault();
    setFormError(null);
    if (selectedExamLockedForUser) {
      setFormError(
        `Đề ${selectedSubject.shortName} hiện đang khóa để bảo mật. Vui lòng chờ giảng viên mở đề khi đến giờ thi.`
      );
      return;
    }
    if (!resumeDraft && !selectedQuota.canStart) {
      setFormError(
        `Bạn đã dùng hết ${selectedQuota.used}/${selectedQuota.effectiveMax} lượt làm bài môn ${selectedSubject.shortName}. Vui lòng liên hệ giảng viên để được mở thêm lượt.`
      );
      return;
    }
    const check = validateStudentProfile(fullName, studentCode);
    if (!check.valid) {
      setFormError(check.error || 'Thông tin không hợp lệ.');
      return;
    }
    await onStartQuiz(check.fullName, check.studentCode, selectedSubject.id, resumeDraft);
  };

  const examGroups: Array<{
    key: Exclude<ExamGroupFilter, 'all'>;
    title: string;
    specs: string;
    items: SubjectMeta[];
  }> = [
    {
      key: 'inf201_midterm',
      title: 'Giữa kỳ I · Tin học INF201',
      specs: '20 câu · 30 phút · 0,5đ/câu',
      items: infMidterms,
    },
    {
      key: 'inf201_final',
      title: 'Cuối kỳ I · Tin học INF201',
      specs: '40 câu · 60 phút · 0,25đ/câu',
      items: infFinals,
    },
    {
      key: 'cntt40_final',
      title: 'Kết thúc môn · CNTT 4.0',
      specs: '10 câu · 5 phút · 1,0đ/câu',
      items: cnttFinals,
    },
  ];

  const visibleExamGroups =
    examGroupFilter === 'all'
      ? examGroups
      : examGroups.filter((g) => g.key === examGroupFilter);

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-20 space-y-12 sm:space-y-16">
      {/* 1. Clean, Airy Hero Split: Orientation + Single Start Panel | Balanced Visual */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-500">
              Cổng kiểm tra & ôn tập trực tuyến · CNTT 4.0 & INF201
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-[1.18] [text-wrap:balance]">
              Làm bài trực tuyến, chấm điểm và xem giải thích ngay
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600 max-w-xl">
              Chọn đúng mã đề hoặc bộ đề cương ở danh sách phía dưới, nhập thông tin sinh viên và bắt đầu.
            </p>
          </div>

          {/* Single Action Panel — Auth or Start Selected Exam */}
          <div
            ref={startPanelRef}
            id="bat-dau"
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
          >
            {/* Quiet Selected Exam Header Row */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Đang chọn</p>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5 leading-snug">
                  {selectedSubject.name}
                </h2>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {selectedSubject.questions.length} câu
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {selectedDurationMin} phút
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {selectedSubject.lessonSummary}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    selectedIsOpen ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {selectedIsOpen ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 shrink-0" />
                      <span>Đang mở</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Đang khóa</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <span>Đổi đề</span>
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {authLoading ? (
              <div className="space-y-3 py-1" aria-busy="true">
                <div className="h-4 w-44 bg-slate-100 rounded animate-pulse" />
                <div className="h-12 w-full bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : !user ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  Đăng nhập bằng tài khoản Google (Gmail) để vào làm bài và lưu lịch sử điểm tự động.
                </p>

                {browserEnv.isInAppBrowser && (
                  <div
                    role="status"
                    className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <p className="leading-relaxed">
                        Bạn đang mở trang trong <strong>{browserEnv.inAppName}</strong>, nên Google có thể hiện màn hình trắng khi đăng nhập. Hãy mở bằng{' '}
                        <strong>{browserEnv.isIOS ? 'Safari' : 'Chrome'}</strong>.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {browserEnv.isAndroid && currentUrl && (
                        <a
                          href={buildAndroidChromeIntentUrl(currentUrl)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3A63] transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Mở bằng Chrome</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-md hover:bg-amber-100/60 transition-colors cursor-pointer"
                      >
                        {copiedUrl ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedUrl ? 'Đã sao chép!' : 'Sao chép đường dẫn'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {authError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                      <div className="space-y-1 min-w-0">
                        <p className="leading-relaxed break-words">{authError.message}</p>
                        <p className="font-mono text-[11px] text-red-700">
                          Mã lỗi: {authError.code}
                        </p>
                      </div>
                    </div>
                    {authError.showOpenInNewTab && currentUrl && (
                      <a
                        href={currentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-100/60 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở trong tab mới</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={onSignIn}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 px-5 py-3 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-70 transition-colors cursor-pointer"
                  >
                    {signingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                        <span>Đang mở đăng nhập Google...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#FFFFFF"
                            d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.45z"
                          />
                          <path
                            fill="#E2E8F0"
                            d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.79-5.72-4.2H2.87v2.64A10.2 10.2 0 0 0 12 22z"
                          />
                          <path
                            fill="#CBD5E1"
                            d="M6.28 13.74a6.12 6.12 0 0 1 0-3.9V7.2H2.87a10.2 10.2 0 0 0 0 9.18l3.41-2.64z"
                          />
                          <path
                            fill="#F8FAFC"
                            d="M12 5.64c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.58 14.75 1.6 12 1.6A10.2 10.2 0 0 0 2.87 7.2l3.41 2.64c.81-2.41 3.06-4.2 5.72-4.2z"
                          />
                        </svg>
                        <span>Đăng nhập bằng Google</span>
                      </>
                    )}
                  </button>

                  {(showRedirectOption || authError?.suggestRedirect) && (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={onSignInRedirect}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-[#0F4C81] border border-[#0F4C81]/30 text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0F4C81]/6 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>Đăng nhập chuyển hướng (dự phòng cho điện thoại)</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => handleSubmit(e, false)} noValidate className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="break-all sm:truncate">
                    Tài khoản: <strong className="text-slate-900">{user.email}</strong>
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex items-center gap-1 font-semibold text-[#0F4C81] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Mở trang quản trị</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="fullName"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Họ và tên sinh viên
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      maxLength={FIELD_LIMITS.fullNameMax}
                      placeholder="Ví dụ: Nguyễn Văn An"
                      className="w-full h-11 px-3.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="studentCode"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Mã sinh viên (MSSV)
                    </label>
                    <input
                      id="studentCode"
                      type="text"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                      maxLength={FIELD_LIMITS.studentCodeMax}
                      placeholder="Ví dụ: SE180123"
                      className="w-full h-11 px-3.5 text-base sm:text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                {selectedExamLockedForUser ? (
                  <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 rounded-lg px-3.5 py-2.5 flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
                    <span>
                      Mã đề này đang <strong>khóa</strong> tới giờ thi. Trang sẽ tự mở ngay khi giảng viên bật đề.
                    </span>
                  </p>
                ) : !selectedIsOpen && isAdmin ? (
                  <p className="text-xs sm:text-sm text-amber-900 bg-amber-50 rounded-lg px-3.5 py-2.5 flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>
                      Đề đang khóa với sinh viên — bạn có thể xem trước bằng quyền quản trị.
                    </span>
                  </p>
                ) : !selectedQuota.canStart && !hasDraft ? (
                  <p className="text-xs sm:text-sm text-amber-900 bg-amber-50 rounded-lg px-3.5 py-2.5 flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>
                      Bạn đã dùng hết <strong>{selectedQuota.used}/{selectedQuota.effectiveMax}</strong> lượt cho đề này.
                    </span>
                  </p>
                ) : null}

                {(formError || profileError) && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError || profileError}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  {selectedExamLockedForUser ? (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-200 text-slate-600 text-sm font-semibold rounded-lg cursor-not-allowed"
                    >
                      <Lock className="w-4 h-4" />
                      <span>Chờ giảng viên mở đề</span>
                    </button>
                  ) : hasDraft ? (
                    <>
                      <button
                        type="button"
                        disabled={savingProfile}
                        onClick={(e) => handleSubmit(e as unknown as FormEvent, true)}
                        className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <span>
                          Tiếp tục làm bài ({selectedDraftCount}/{selectedSubject.questions.length})
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile || !selectedQuota.canStart}
                        className="min-h-[46px] px-4 py-2.5 bg-white text-slate-700 border border-slate-300 text-sm font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Làm lại mới
                      </button>
                    </>
                  ) : !selectedQuota.canStart ? (
                    <button
                      type="button"
                      onClick={onOpenHistory}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <span>Xem lại lịch sử bài đã nộp</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <span>
                        {savingProfile
                          ? 'Đang chuẩn bị bài...'
                          : `Bắt đầu làm bài (Lượt ${selectedQuota.used + 1}${
                              selectedQuota.isUnlimited ? '' : `/${selectedQuota.effectiveMax}`
                            })`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Hero Visual — Proportioned & Calm */}
        <div className="lg:col-span-5 hidden sm:block">
          <div className="aspect-[4/3] lg:aspect-[4/4.2] max-h-[460px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Không gian học tập hiện đại với máy tính xách tay và tài liệu CNTT"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F4C81] via-[#1E3A5F] to-slate-900 flex flex-col items-center justify-center p-10 text-center text-white">
                <p className="font-display text-2xl font-bold mb-2">CNTT 4.0 & INF201</p>
                <p className="text-sm text-slate-200 max-w-xs">
                  Hệ thống kiểm tra và ôn tập trắc nghiệm trực tuyến.
                </p>
              </div>
            )}
          </div>
          {/* Quiet inline summary below photo instead of crowded boxed stat tiles */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums px-1">
            <span>
              <strong className="text-slate-800">{ALL_FINAL_SUBJECT_IDS.length}</strong> mã đề thi
              <span aria-hidden="true" className="mx-1.5">·</span>
              <strong className="text-slate-800">{openExamCount}</strong> đang mở
            </span>
            <span>
              <strong className="text-slate-800">{practiceSubjects.length}</strong> bộ ôn tập & đề cương
            </span>
          </div>
        </div>
      </section>

      {/* 2. Clean Tabbed Exam & Practice Catalog — Zero Nested Boxes */}
      <section ref={catalogRef} id="danh-sach-de" className="scroll-mt-20 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Danh sách đề thi & ôn tập
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Chọn một mục để chuyển sang khu vực làm bài phía trên.
            </p>
          </div>

          {/* Primary 2-Way Segmented Switch */}
          <div
            role="tablist"
            aria-label="Phân loại đề"
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={catalogMode === 'exams'}
              onClick={() => setCatalogMode('exams')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catalogMode === 'exams'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>Đề thi ({ALL_FINAL_SUBJECT_IDS.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={catalogMode === 'practice'}
              onClick={() => setCatalogMode('practice')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catalogMode === 'practice'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Ôn tập ({practiceSubjects.length})</span>
            </button>
          </div>
        </div>

        {catalogMode === 'exams' ? (
          <div className="space-y-6">
            {/* Simple secondary subject filter */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {([
                { key: 'all', label: 'Tất cả' },
                { key: 'inf201_midterm', label: 'Giữa kỳ I INF201' },
                { key: 'inf201_final', label: 'Cuối kỳ I INF201' },
                { key: 'cntt40_final', label: 'CNTT 4.0' },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setExamGroupFilter(tab.key)}
                  className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    examGroupFilter === tab.key
                      ? 'bg-[#0F4C81] border-[#0F4C81] text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Flat Editorial Rows — No Cards Inside Cards */}
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {visibleExamGroups.map((group) => (
                <div
                  key={group.key}
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 lg:w-72 shrink-0">
                    <h3 className="text-base font-bold text-slate-900">{group.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">{group.specs}</p>
                  </div>

                  <div
                    className={`grid grid-cols-2 ${
                      group.items.length > 4 ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
                    } gap-2.5 flex-1 lg:max-w-xl`}
                  >
                    {group.items.map((subj, idx) => {
                      const active = subj.id === selectedSubjectId;
                      const isOpen = Boolean(subjectSettings[subj.id]?.isOpen);
                      const quota = quotasBySubject[subj.id];
                      return (
                        <button
                          key={subj.id}
                          type="button"
                          onClick={() => handleChooseSubject(subj.id, true)}
                          className={`min-h-[56px] px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? isOpen
                                ? 'bg-[#0F4C81] border-[#0F4C81] text-white'
                                : 'bg-slate-800 border-slate-800 text-white'
                              : isOpen
                                ? 'bg-emerald-50/40 border-emerald-200 text-slate-900 hover:border-emerald-400'
                                : 'bg-slate-50/80 border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-xs font-bold whitespace-nowrap">
                              Mã 0{idx + 1}
                            </span>
                            {active ? (
                              <Check className="w-3.5 h-3.5 stroke-[2.75] shrink-0" />
                            ) : isOpen ? (
                              <Unlock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                          </div>
                          <p
                            className={`text-[11px] mt-1 tabular-nums whitespace-nowrap ${
                              active
                                ? 'text-white/85'
                                : isOpen
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-slate-500'
                            }`}
                          >
                            {!isOpen
                              ? 'Đang khóa'
                              : user
                                ? quota.isUnlimited
                                  ? `Mở · ${quota.used}/∞`
                                  : `Mở · ${quota.used}/${quota.effectiveMax}`
                                : 'Đang mở'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Clean 3-Column Practice Bank Grid */
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {practiceSubjects.map((subj) => {
              const active = subj.id === selectedSubjectId;
              const durationMin = Math.round(subj.durationSeconds / 60);
              const quota = quotasBySubject[subj.id];
              const isOpen = Boolean(subjectSettings[subj.id]?.isOpen);
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => handleChooseSubject(subj.id, true)}
                  className={`flex flex-col justify-between text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F4C81]/5 border-[#0F4C81] ring-1 ring-[#0F4C81]/20'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-mono text-xs font-semibold text-[#0F4C81]">
                        {subj.code}
                      </span>
                      {active ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81]">
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                          Đang chọn
                        </span>
                      ) : !isOpen ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : null}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {subj.name}
                    </h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {subj.description}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {subj.questions.length} câu · {durationMin} phút
                    </span>
                    {user && (
                      <span className="font-medium text-slate-700">
                        {!isOpen
                          ? 'Khóa'
                          : quota.isUnlimited
                            ? `${quota.used}/∞ lượt`
                            : `${quota.used}/${quota.effectiveMax} lượt`}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Quiet Selected Exam Structure Breakdown */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
            Cấu trúc nội dung · {selectedSubject.shortName}
          </h2>
          <p className="text-xs text-slate-500 tabular-nums">
            {selectedSubject.lessonSummary}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {selectedSubject.questions.length} câu
            <span aria-hidden="true" className="mx-1.5">·</span>
            {selectedDurationMin} phút
          </p>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            selectedSubject.groups.length >= 7 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          {selectedSubject.groups.map((group, idx) => {
            const cols = selectedSubject.groups.length >= 7 ? 4 : 3;
            const totalRows = Math.ceil(selectedSubject.groups.length / cols);
            const row = Math.floor(idx / cols);
            const isLastRow = row === totalRows - 1;
            const isLastCol = idx % cols === cols - 1;
            const isVeryLast = idx === selectedSubject.groups.length - 1;
            return (
              <div
                key={group.code}
                className={`p-4 sm:p-5 border-slate-200 ${
                  !isVeryLast ? 'border-b' : ''
                } ${isLastRow ? 'lg:border-b-0' : 'lg:border-b'} ${
                  !isLastCol ? 'lg:border-r' : 'lg:border-r-0'
                } ${idx % 2 === 0 ? 'sm:border-r' : 'sm:border-r-0'}`}
              >
                <p className="text-xs font-mono font-medium text-slate-500 tabular-nums mb-1">
                  {group.code} · {group.count} câu
                </p>
                <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                  {group.title}
                </h3>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
