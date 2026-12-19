import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, ArrowRight, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { lessonsMeta } from '../data/questions';
import { AuthErrorDetail } from '../lib/firebase';
import { FIELD_LIMITS, validateStudentProfile } from '../lib/validation';
import { UserProfile } from '../types/quiz';

const HERO_IMAGE_PATH = '/src/assets/images/hero_cntt40_study_1797642400548.jpg';

interface HomeViewProps {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  hasDraft: boolean;
  draftAnsweredCount: number;
  authLoading: boolean;
  signingIn: boolean;
  authError: AuthErrorDetail | null;
  profileError: string | null;
  savingProfile: boolean;
  onSignIn: () => void;
  onStartQuiz: (fullName: string, studentCode: string, resumeDraft: boolean) => Promise<void>;
  onOpenAdmin: () => void;
}

export function HomeView({
  user,
  profile,
  isAdmin,
  hasDraft,
  draftAnsweredCount,
  authLoading,
  signingIn,
  authError,
  profileError,
  savingProfile,
  onSignIn,
  onStartQuiz,
  onOpenAdmin,
}: HomeViewProps) {
  const [fullName, setFullName] = useState(profile?.fullName || user?.displayName || '');
  const [studentCode, setStudentCode] = useState(profile?.studentCode || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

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
    const check = validateStudentProfile(fullName, studentCode);
    if (!check.valid) {
      setFormError(check.error || 'Thông tin không hợp lệ.');
      return;
    }
    await onStartQuiz(check.fullName, check.studentCode, resumeDraft);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-20">
      {/* 2-Column Balanced Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-3">
              Học phần cơ sở · 8 bài học · 50 câu trắc nghiệm
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-slate-900 leading-[1.15] [text-wrap:balance] mb-4">
              Kiểm tra trắc nghiệm môn CNTT 4.0
            </h1>
            <p className="text-[15px] leading-relaxed text-slate-600 max-w-xl mb-8">
              Hoàn thành 50 câu hỏi trong 45 phút bao quát từ CMCN 4.0, phần cứng, điện toán đám mây đến AI và an toàn thông tin. Hệ thống chấm điểm ngay khi nộp bài kèm giải thích chi tiết từng câu.
            </p>
          </div>

          {/* Auth / Registration Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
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
                <p className="text-sm text-slate-600 mb-5">
                  Sử dụng tài khoản Google (Gmail) để xác thực danh tính và lưu kết quả tự động.
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                      <div className="space-y-1 min-w-0">
                        <p className="leading-relaxed">{authError.message}</p>
                        <p className="font-mono text-[11px] text-red-700">
                          Mã lỗi: {authError.code}
                        </p>
                      </div>
                    </div>
                    {authError.showOpenInNewTab && (
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-100/60 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở trang trong tab mới để đăng nhập</span>
                      </a>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={onSignIn}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-3 px-5 py-3 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-70 transition-colors cursor-pointer"
                >
                  {signingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                      <span>Đang mở cửa sổ đăng nhập Google...</span>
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
              </div>
            ) : (
              <form onSubmit={(e) => handleSubmit(e, false)} noValidate className="space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Đã đăng nhập với</p>
                    <p className="text-sm font-semibold text-slate-900 truncate">{user.email}</p>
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
                      className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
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
                      className="w-full h-11 px-3.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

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
                  {hasDraft ? (
                    <>
                      <button
                        type="button"
                        disabled={savingProfile}
                        onClick={(e) => handleSubmit(e as unknown as FormEvent, true)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <span>Tiếp tục bài dở ({draftAnsweredCount}/50)</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="min-h-[44px] px-4 py-2.5 bg-white text-slate-700 border border-slate-300 text-sm font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Làm bài mới
                      </button>
                    </>
                  ) : (
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <span>{savingProfile ? 'Đang lưu thông tin...' : 'Bắt đầu làm bài (45 phút)'}</span>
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
          <div className="h-full min-h-[280px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Không gian học tập môn CNTT 4.0 hiện đại với máy tính xách tay và tài liệu"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F4C81] via-[#1E3A5F] to-slate-900 flex flex-col items-center justify-center p-10 text-center text-white">
                <p className="font-display text-3xl font-bold mb-2">CNTT 4.0</p>
                <p className="text-sm text-slate-200 max-w-xs">
                  Ngân hàng 50 câu hỏi trắc nghiệm bao quát 8 chuyên đề nền tảng kỷ nguyên số.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Academic Specification Strip */}
      <section className="mt-10 grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5 sm:p-6">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">50</p>
          <p className="text-xs text-slate-500 mt-1">Câu hỏi trắc nghiệm 4 lựa chọn</p>
        </div>
        <div className="p-5 sm:p-6 border-l border-slate-200 lg:border-l-0">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">08</p>
          <p className="text-xs text-slate-500 mt-1">Bài học từ nền tảng đến AI</p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">45:00</p>
          <p className="text-xs text-slate-500 mt-1">Thời gian làm bài đếm ngược</p>
        </div>
        <div className="p-5 sm:p-6 border-l border-slate-200 lg:border-l-0">
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">10.0</p>
          <p className="text-xs text-slate-500 mt-1">Thang điểm kèm giải thích đáp án</p>
        </div>
      </section>

      {/* 8-Lesson Curriculum Overview */}
      <section className="mt-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Cấu trúc nội dung 8 bài học
          </h2>
          <p className="text-xs text-slate-500">
            Độ khó: Dễ đến Trung bình · Có giải thích chi tiết sau khi nộp
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {lessonsMeta.map((lesson, idx) => (
            <div
              key={lesson.code}
              className={`p-5 border-slate-200 ${
                idx < 4 ? 'border-b' : 'border-b lg:border-b-0'
              } ${idx % 4 !== 3 ? 'lg:border-r' : ''} ${
                idx % 2 === 0 ? 'md:border-r lg:border-r' : 'md:border-r-0'
              }`}
            >
              <p className="text-xs font-mono font-medium text-slate-500 tabular-nums mb-1.5">
                {lesson.code} · {lesson.count} câu
              </p>
              <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                {lesson.title}
              </h3>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
