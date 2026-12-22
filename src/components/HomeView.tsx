import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  ALL_FINAL_SUBJECT_IDS,
  FINAL_CNTT40_SUBJECT_IDS,
  FINAL_INF201_SUBJECT_IDS,
  SUBJECTS,
} from '../data/questions';
import {
  AuthErrorDetail,
  buildAndroidChromeIntentUrl,
  getBrowserEnvironment,
} from '../lib/firebase';
import { FIELD_LIMITS, validateStudentProfile } from '../lib/validation';
import { StudentAttemptQuota, SubjectId, SubjectSetting, UserProfile } from '../types/quiz';

const HERO_IMAGE_PATH = '/src/assets/images/hero_cntt40_study_1797642400548.jpg';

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
  const selectedQuota = quotasBySubject[selectedSubject.id];
  const selectedIsOpen = Boolean(subjectSettings[selectedSubject.id]?.isOpen);
  const selectedExamLockedForUser = Boolean(user && !isAdmin && !selectedIsOpen);
  const selectedDraftCount = draftCountBySubject[selectedSubject.id] ?? -1;
  const hasDraft = selectedDraftCount >= 0;

  // Sync controlled values once when profile finishes loading
  const [lastSyncedUid, setLastSyncedUid] = useState<string | null>(null);
  const profileKey = user ? `${user.uid}:${profile?.studentCode || ''}` : null;
  if (user && profileKey !== lastSyncedUid && (profile || user.displayName)) {
    setLastSyncedUid(profileKey);
    setFullName(profile?.fullName || user.displayName || '');
    setStudentCode(profile?.studentCode || '');
  }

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

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-14 sm:pb-20">
      {/* 2-Column Balanced Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-2.5 sm:mb-3">
              Hệ thống kiểm tra trực tuyến · 8 mã đề thi & 3 ngân hàng ôn tập
            </p>
            <h1 className="font-display text-[26px] sm:text-4xl lg:text-[40px] font-extrabold tracking-tight text-slate-900 leading-[1.18] [text-wrap:balance] mb-3 sm:mb-4">
              Kiểm tra trắc nghiệm CNTT 4.0 & Tin học INF201
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600 max-w-xl mb-5 sm:mb-6">
              Chọn đề thi kết thúc môn (mặc định khóa tới giờ thi) hoặc ngân hàng đề cương ôn tập 240 câu bên dưới. Hệ thống chấm điểm ngay khi nộp kèm giải thích chi tiết từng câu.
            </p>

            {/* Subject & Exam Code Selector */}
            {(() => {
              const cnttFinals = SUBJECTS.filter((s) => FINAL_CNTT40_SUBJECT_IDS.includes(s.id));
              const infFinals = SUBJECTS.filter((s) => FINAL_INF201_SUBJECT_IDS.includes(s.id));
              const practiceSubjects = SUBJECTS.filter(
                (s) => !ALL_FINAL_SUBJECT_IDS.includes(s.id)
              );

              const renderExamCodeGroup = (
                title: string,
                subtitle: string,
                items: typeof SUBJECTS,
                groupIds: SubjectId[]
              ) => {
                const isAnySelected = groupIds.includes(selectedSubjectId);
                return (
                  <div
                    className={`p-3.5 sm:p-4 rounded-xl border transition-colors ${
                      isAnySelected
                        ? 'bg-white border-[#0F4C81]/50 ring-1 ring-[#0F4C81]/15'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                      <p className="text-sm font-bold text-slate-900">{title}</p>
                      <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                        {subtitle}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {items.map((subj, idx) => {
                        const active = subj.id === selectedSubjectId;
                        const quota = quotasBySubject[subj.id];
                        const isExamOpen = Boolean(subjectSettings[subj.id]?.isOpen);
                        const isExamLocked = !isExamOpen;
                        const isQuotaLocked = user && !quota.canStart;
                        return (
                          <button
                            key={subj.id}
                            type="button"
                            onClick={() => {
                              onSelectSubject(subj.id);
                              setFormError(null);
                            }}
                            className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? isExamLocked
                                  ? 'bg-slate-800 border-slate-800 text-white'
                                  : 'bg-[#0F4C81] border-[#0F4C81] text-white'
                                : isExamLocked
                                  ? 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                                  : 'bg-emerald-50/50 border-emerald-200 text-slate-900 hover:border-emerald-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-xs font-bold tabular-nums">
                                Đề 0{idx + 1}
                              </span>
                              {isExamLocked ? (
                                <Lock
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    active ? 'text-amber-300' : 'text-slate-400'
                                  }`}
                                />
                              ) : active ? (
                                <Check className="w-3.5 h-3.5 stroke-[3] shrink-0" />
                              ) : isQuotaLocked ? (
                                <Lock className="w-3 h-3 text-amber-700 shrink-0" />
                              ) : null}
                            </div>
                            <p
                              className={`text-[11px] mt-0.5 tabular-nums ${
                                active
                                  ? 'text-white/85'
                                  : isExamLocked
                                    ? 'text-slate-500 font-medium'
                                    : isQuotaLocked
                                      ? 'text-amber-800 font-medium'
                                      : 'text-emerald-700 font-medium'
                              }`}
                            >
                              {isExamLocked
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
                );
              };

              return (
                <div className="space-y-3 mb-6">
                  {renderExamCodeGroup(
                    'Đề thi cuối kỳ I · Tin học INF201',
                    '40 câu · 60 phút · 4 mã đề',
                    infFinals,
                    FINAL_INF201_SUBJECT_IDS
                  )}

                  {renderExamCodeGroup(
                    'Đề thi kết thúc môn CNTT 4.0',
                    '10 câu · 5 phút · 4 mã đề',
                    cnttFinals,
                    FINAL_CNTT40_SUBJECT_IDS
                  )}

                  {/* Practice & Outline Banks */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {practiceSubjects.map((subj) => {
                      const active = subj.id === selectedSubjectId;
                      const quota = quotasBySubject[subj.id];
                      const isExamLocked = !subjectSettings[subj.id]?.isOpen;
                      const isLocked = isExamLocked || (user && !quota.canStart);
                      const durationMin = Math.round(subj.durationSeconds / 60);
                      const isOutline = subj.id === 'inf201_outline';
                      return (
                        <button
                          key={subj.id}
                          type="button"
                          onClick={() => {
                            onSelectSubject(subj.id);
                            setFormError(null);
                          }}
                          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                            isOutline ? 'sm:col-span-2' : ''
                          } ${
                            active
                              ? 'bg-[#0F4C81]/6 border-[#0F4C81] ring-1 ring-[#0F4C81]/30'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-mono text-xs font-semibold text-[#0F4C81]">
                              {subj.code}
                            </span>
                            {isExamLocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            ) : active ? (
                              <span className="w-5 h-5 rounded-full bg-[#0F4C81] text-white flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            ) : isLocked ? (
                              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            ) : null}
                          </div>
                          <p className="text-sm font-bold text-slate-900">{subj.name}</p>
                          <p className="text-xs text-slate-500 mt-1 tabular-nums">
                            {subj.questions.length} câu · {durationMin} phút · {subj.lessonSummary}
                          </p>
                          {user && (
                            <p
                              className={`text-xs font-medium mt-2 tabular-nums ${
                                isExamLocked
                                  ? 'text-slate-600'
                                  : isLocked
                                    ? 'text-amber-800'
                                    : quota.isUnlimited
                                      ? 'text-emerald-700'
                                      : 'text-slate-600'
                              }`}
                            >
                              {isExamLocked
                                ? 'Đang khóa'
                                : quota.isUnlimited
                                  ? `Đã làm ${quota.used} lượt · Không giới hạn`
                                  : isLocked
                                    ? `Đã hết lượt (${quota.used}/${quota.effectiveMax})`
                                    : `Lượt làm: ${quota.used}/${quota.effectiveMax} (còn ${quota.remaining})`}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Auth / Registration Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
            {authLoading ? (
              <div className="space-y-3 py-2" aria-busy="true">
                <div className="h-5 w-48 bg-slate-100 rounded animate-pulse" />
                <div className="h-11 w-full bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : !user ? (
              <div>
                <h2 className="text-base font-bold text-slate-900 mb-1.5">
                  Đăng nhập để bắt đầu làm bài
                </h2>
                <p className="text-sm text-slate-600 mb-4 sm:mb-5">
                  Sử dụng tài khoản Google (Gmail) để xác thực danh tính và lưu kết quả tự động.
                </p>

                {browserEnv.isInAppBrowser && (
                  <div
                    role="status"
                    className="mb-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <p className="leading-relaxed">
                        Bạn đang mở trang trong <strong>{browserEnv.inAppName}</strong>, nên Google có thể hiện màn hình trắng khi đăng nhập. Hãy mở bằng trình duyệt{' '}
                        <strong>{browserEnv.isIOS ? 'Safari' : 'Chrome'}</strong> để đăng nhập ổn định.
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
                        <span>{copiedUrl ? 'Đã sao chép đường dẫn!' : 'Sao chép đường dẫn'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {authError && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm space-y-2.5"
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
                        <span>Mở trang trong tab mới để đăng nhập</span>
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
                      <span>Đăng nhập chuyển hướng (nếu popup bị trắng trang)</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => handleSubmit(e, false)} noValidate className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Đã đăng nhập với</p>
                    <p className="text-sm font-semibold text-slate-900 break-all sm:truncate">{user.email}</p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Trang quản trị</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      className="w-full h-11 px-3.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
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
                      className="w-full h-11 px-3.5 text-base sm:text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                {selectedExamLockedForUser ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-sm"
                  >
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-slate-600" />
                    <span>
                      <strong>{selectedSubject.shortName}</strong> hiện đang được giảng viên <strong>khóa</strong> để bảo mật đề thi. Khi đến giờ thi, giảng viên sẽ mở để bạn vào làm bài (trang sẽ tự cập nhật).
                    </span>
                  </div>
                ) : !selectedIsOpen && isAdmin ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm"
                  >
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>
                      Mã đề này đang <strong>khóa với sinh viên</strong>. Bạn đang đăng nhập với quyền quản trị nên có thể xem trước hoặc vào Trang quản trị để mở đề.
                    </span>
                  </div>
                ) : !selectedQuota.canStart && !hasDraft ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm"
                  >
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>
                      Bạn đã dùng hết <strong>{selectedQuota.used}/{selectedQuota.effectiveMax}</strong> lượt làm môn{' '}
                      <strong>{selectedSubject.shortName}</strong>. Vui lòng liên hệ giảng viên để được mở thêm lượt làm bài.
                    </span>
                  </div>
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

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  {selectedExamLockedForUser ? (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-200 text-slate-600 text-sm font-semibold rounded-lg cursor-not-allowed"
                    >
                      <Lock className="w-4 h-4" />
                      <span>Đề thi đang khóa — chờ giảng viên mở</span>
                    </button>
                  ) : hasDraft ? (
                    <>
                      <button
                        type="button"
                        disabled={savingProfile}
                        onClick={(e) => handleSubmit(e as unknown as FormEvent, true)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <span>
                          Tiếp tục {selectedSubject.code} ({selectedDraftCount}/{selectedSubject.questions.length})
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile || !selectedQuota.canStart}
                        className="min-h-[44px] px-4 py-2.5 bg-white text-slate-700 border border-slate-300 text-sm font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Làm bài mới
                      </button>
                    </>
                  ) : !selectedQuota.canStart ? (
                    <button
                      type="button"
                      onClick={onOpenHistory}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors cursor-pointer"
                    >
                      <span>Xem lại kết quả các lượt đã nộp</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <span>
                        {savingProfile
                          ? 'Đang lưu thông tin...'
                          : `Bắt đầu ${selectedSubject.shortName} (Lượt ${selectedQuota.used + 1}${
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

        {/* Right Hero Visual */}
        <div className="lg:col-span-6">
          <div className="h-full min-h-[200px] sm:min-h-[280px] lg:min-h-[460px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Không gian học tập hiện đại với máy tính xách tay và tài liệu môn CNTT"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F4C81] via-[#1E3A5F] to-slate-900 flex flex-col items-center justify-center p-10 text-center text-white">
                <p className="font-display text-3xl font-bold mb-2">CNTT 4.0 & INF201</p>
                <p className="text-sm text-slate-200 max-w-xs">
                  Ngân hàng 100 câu hỏi trắc nghiệm cho hai môn học cơ sở ngành.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Academic Specification Strip */}
      <section className="mt-10 grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5 sm:p-6">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {String(selectedSubject.questions.length).padStart(2, '0')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Câu hỏi ({selectedSubject.code})
          </p>
        </div>
        <div className="p-5 sm:p-6 border-l border-slate-200 lg:border-l-0">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {String(SUBJECTS.length).padStart(2, '0')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            8 mã đề thi & 3 bộ ôn tập
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {String(Math.round(selectedSubject.durationSeconds / 60)).padStart(2, '0')}:00
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Thời gian làm bài ({selectedSubject.code})
          </p>
        </div>
        <div className="p-5 sm:p-6 border-l border-slate-200 lg:border-l-0">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {selectedQuota.isUnlimited ? '∞' : `0${selectedQuota.effectiveMax}`.slice(-2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Số lượt làm tối đa ({selectedSubject.code})
          </p>
        </div>
      </section>

      {/* Selected Subject Curriculum Overview */}
      <section className="mt-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Cấu trúc nội dung: {selectedSubject.name} ({selectedSubject.code})
          </h2>
          <p className="text-xs text-slate-500">
            {selectedSubject.lessonSummary} · {selectedSubject.questions.length} câu trắc nghiệm kèm giải thích
          </p>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-2 ${
            selectedSubject.groups.length === 8 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          {selectedSubject.groups.map((group, idx) => {
            const cols = selectedSubject.groups.length === 8 ? 4 : 3;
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
                } ${idx % 2 === 0 ? 'md:border-r' : 'md:border-r-0'}`}
              >
                <p className="text-xs font-mono font-medium text-slate-500 tabular-nums mb-1.5">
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
