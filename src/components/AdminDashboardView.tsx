import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Unlock,
  Users,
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
import {
  DEFAULT_MAX_ATTEMPTS,
  FINAL_CNTT40_SUBJECT_IDS,
  FINAL_INF201_SUBJECT_IDS,
  getSubjectMeta,
  MIDTERM_INF201_SUBJECT_IDS,
  SUBJECTS,
} from '../data/questions';
import { ADMIN_EMAIL } from '../lib/firebase';
import {
  computeAttemptQuota,
  exportSubmissionsToCsv,
  FIELD_LIMITS,
  formatDateTimeVietnamese,
  formatScore,
  formatTimer,
} from '../lib/validation';
import {
  AttemptOverride,
  QuizSubmission,
  SubjectId,
  SubjectSetting,
} from '../types/quiz';

type AdminTab = 'stats' | 'attempts';
type StatusFilter = 'all' | 'pass' | 'fail';
type SortOption = 'newest' | 'scoreDesc' | 'scoreAsc' | 'fastest';

interface AdminDashboardViewProps {
  submissions: QuizSubmission[];
  subjectSettings: Record<SubjectId, SubjectSetting>;
  attemptOverrides: AttemptOverride[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onViewSubmission: (submission: QuizSubmission) => void;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
  onSaveSubjectSetting: (
    subjectId: SubjectId,
    defaultMaxAttempts: number,
    allowUnlimited: boolean,
    isOpen?: boolean
  ) => Promise<void>;
  onToggleExamOpen: (subjectId: SubjectId, isOpen: boolean) => Promise<void>;
  onBulkToggleFinalExams: (group: 'cntt40' | 'inf201_midterm' | 'inf201', isOpen: boolean) => Promise<void>;
  onUpdateAttemptOverride: (
    target: {
      userId: string;
      subjectId: SubjectId;
      email: string;
      fullName: string;
      studentCode: string;
    },
    extraAttempts: number,
    unlockedUnlimited: boolean
  ) => Promise<void>;
}

export function AdminDashboardView({
  submissions,
  subjectSettings,
  attemptOverrides,
  loading,
  error,
  onRefresh,
  onViewSubmission,
  onDeleteSubmission,
  onSaveSubjectSetting,
  onToggleExamOpen,
  onBulkToggleFinalExams,
  onUpdateAttemptOverride,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('stats');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [confirmDelete, setConfirmDelete] = useState<QuizSubmission | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Local draft controls for per-subject default limits & lock state
  const buildDraftSettings = () => {
    const next = {} as Record<
      SubjectId,
      { defaultMaxAttempts: number; allowUnlimited: boolean; isOpen: boolean }
    >;
    for (const s of SUBJECTS) {
      next[s.id] = {
        defaultMaxAttempts: subjectSettings[s.id]?.defaultMaxAttempts ?? DEFAULT_MAX_ATTEMPTS,
        allowUnlimited: Boolean(subjectSettings[s.id]?.allowUnlimited),
        isOpen: Boolean(subjectSettings[s.id]?.isOpen),
      };
    }
    return next;
  };
  const [draftSettings, setDraftSettings] = useState<
    Record<SubjectId, { defaultMaxAttempts: number; allowUnlimited: boolean; isOpen: boolean }>
  >(buildDraftSettings);
  const [syncedSettingsKey, setSyncedSettingsKey] = useState('');
  const nextSettingsKey = SUBJECTS.map(
    (s) =>
      `${subjectSettings[s.id]?.defaultMaxAttempts}-${subjectSettings[s.id]?.allowUnlimited}-${subjectSettings[s.id]?.isOpen}`
  ).join('|');
  if (nextSettingsKey !== syncedSettingsKey) {
    setSyncedSettingsKey(nextSettingsKey);
    setDraftSettings(buildDraftSettings());
  }

  const [busyToggleId, setBusyToggleId] = useState<
    SubjectId | 'bulk_cntt40' | 'bulk_inf201_midterm' | 'bulk_inf201' | null
  >(null);

  const [savingSubject, setSavingSubject] = useState<SubjectId | null>(null);
  const [busyOverrideKey, setBusyOverrideKey] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const overrideMap = useMemo(() => {
    const map = new Map<string, AttemptOverride>();
    attemptOverrides.forEach((o) => map.set(`${o.userId}_${o.subjectId}`, o));
    return map;
  }, [attemptOverrides]);

  // Per-subject overview metrics
  const perSubjectOverview = useMemo(() => {
    return SUBJECTS.map((subj) => {
      const list = submissions.filter((s) => s.subjectId === subj.id);
      const count = list.length;
      const uniqueEmails = new Set(list.map((s) => s.email.toLowerCase())).size;
      const avgScore =
        count > 0
          ? Math.round((list.reduce((acc, s) => acc + s.score10, 0) / count) * 100) / 100
          : 0;
      const avgAccuracy =
        count > 0
          ? Math.round((list.reduce((acc, s) => acc + s.accuracyPercent, 0) / count) * 10) / 10
          : 0;
      const passRate =
        count > 0
          ? Math.round((list.filter((s) => s.score10 >= 5).length / count) * 1000) / 10
          : 0;
      return {
        subject: subj,
        total: count,
        uniqueStudents: uniqueEmails,
        avgScore,
        avgAccuracy,
        passRate,
      };
    });
  }, [submissions]);

  const subjectScopedSubmissions = useMemo(
    () =>
      subjectFilter === 'all'
        ? submissions
        : submissions.filter((s) => s.subjectId === subjectFilter),
    [subjectFilter, submissions]
  );

  const stats = useMemo(() => {
    const list = subjectScopedSubmissions;
    const count = list.length;
    const uniqueEmails = new Set(list.map((s) => s.email.toLowerCase()));
    const sumScore = list.reduce((acc, s) => acc + s.score10, 0);
    const sumAcc = list.reduce((acc, s) => acc + s.accuracyPercent, 0);
    const passCount = list.filter((s) => s.score10 >= 5).length;

    const bands = [0, 0, 0, 0, 0];
    list.forEach((s) => {
      if (s.score10 < 4) bands[0] += 1;
      else if (s.score10 < 5) bands[1] += 1;
      else if (s.score10 < 7) bands[2] += 1;
      else if (s.score10 < 8.5) bands[3] += 1;
      else bands[4] += 1;
    });

    const activeSubject = subjectFilter === 'all' ? null : getSubjectMeta(subjectFilter);
    const topicAverages = activeSubject
      ? activeSubject.groups.map((group) => {
          const qIndexes = activeSubject.questions
            .filter((q) => q.groupCode === group.code)
            .map((q) => ({ idx: q.id - 1, ans: q.answer }));
          let correctTotal = 0;
          const possibleTotal = qIndexes.length * count;
          list.forEach((sub) => {
            qIndexes.forEach((qi) => {
              if (sub.answers[qi.idx] === qi.ans) correctTotal += 1;
            });
          });
          const accuracy =
            possibleTotal > 0 ? Math.round((correctTotal / possibleTotal) * 1000) / 10 : 0;
          return {
            label: group.code,
            title: group.shortTitle,
            accuracy,
          };
        })
      : perSubjectOverview.map((p) => ({
          label: p.subject.code,
          title: p.subject.shortName,
          accuracy: p.avgAccuracy,
        }));

    return {
      total: count,
      uniqueStudents: uniqueEmails.size,
      avgScore: count > 0 ? Math.round((sumScore / count) * 100) / 100 : 0,
      avgAccuracy: count > 0 ? Math.round((sumAcc / count) * 10) / 10 : 0,
      passRate: count > 0 ? Math.round((passCount / count) * 1000) / 10 : 0,
      scoreBands: [
        { range: '0 - 3.9', count: bands[0], fill: '#B91C1C' },
        { range: '4.0 - 4.9', count: bands[1], fill: '#D97706' },
        { range: '5.0 - 6.9', count: bands[2], fill: '#0284C7' },
        { range: '7.0 - 8.4', count: bands[3], fill: '#0F4C81' },
        { range: '8.5 - 10', count: bands[4], fill: '#047857' },
      ],
      topicAverages,
    };
  }, [perSubjectOverview, subjectFilter, subjectScopedSubmissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = subjectScopedSubmissions.filter((s) => {
      if (statusFilter === 'pass' && s.score10 < 5) return false;
      if (statusFilter === 'fail' && s.score10 >= 5) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'scoreDesc') return b.score10 - a.score10 || a.durationSeconds - b.durationSeconds;
      if (sortBy === 'scoreAsc') return a.score10 - b.score10;
      if (sortBy === 'fastest') return a.durationSeconds - b.durationSeconds;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [subjectScopedSubmissions, searchQuery, statusFilter, sortBy]);

  // Student summary rows grouped by (userId, subjectId) for Attempt Management tab
  const studentQuotaRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        userId: string;
        subjectId: SubjectId;
        fullName: string;
        studentCode: string;
        email: string;
        used: number;
        bestScore: number;
        lastSubmittedMs: number;
      }
    >();

    submissions.forEach((s) => {
      const key = `${s.userId}_${s.subjectId}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          userId: s.userId,
          subjectId: s.subjectId,
          fullName: s.fullName,
          studentCode: s.studentCode,
          email: s.email,
          used: 1,
          bestScore: s.score10,
          lastSubmittedMs: s.createdAtMs,
        });
      } else {
        existing.used += 1;
        if (s.score10 > existing.bestScore) existing.bestScore = s.score10;
        if (s.createdAtMs >= existing.lastSubmittedMs) {
          existing.lastSubmittedMs = s.createdAtMs;
          existing.fullName = s.fullName;
          existing.studentCode = s.studentCode;
        }
      }
    });

    // Also include overrides that have no submissions yet
    attemptOverrides.forEach((o) => {
      const key = `${o.userId}_${o.subjectId}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          userId: o.userId,
          subjectId: o.subjectId,
          fullName: o.fullName || 'Sinh viên',
          studentCode: o.studentCode || '—',
          email: o.email || '',
          used: 0,
          bestScore: 0,
          lastSubmittedMs: o.updatedAtMs || 0,
        });
      }
    });

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((row) => {
        if (subjectFilter !== 'all' && row.subjectId !== subjectFilter) return false;
        if (!q) return true;
        return (
          row.fullName.toLowerCase().includes(q) ||
          row.studentCode.toLowerCase().includes(q) ||
          row.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.used - a.used || b.lastSubmittedMs - a.lastSubmittedMs);
  }, [attemptOverrides, searchQuery, subjectFilter, submissions]);

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await onDeleteSubmission(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveSetting = async (subjectId: SubjectId) => {
    const draft = draftSettings[subjectId];
    setSavingSubject(subjectId);
    setActionNotice(null);
    try {
      await onSaveSubjectSetting(
        subjectId,
        draft.defaultMaxAttempts,
        draft.allowUnlimited,
        draft.isOpen
      );
      const subj = getSubjectMeta(subjectId);
      setActionNotice(
        `Đã lưu cài đặt ${subj.shortName}: ${draft.isOpen ? 'Đang mở' : 'Đang khóa'} · ${
          draft.allowUnlimited ? 'Không giới hạn lượt' : `Tối đa ${draft.defaultMaxAttempts} lần`
        }.`
      );
    } finally {
      setSavingSubject(null);
    }
  };

  const handleQuickToggle = async (subjectId: SubjectId, nextOpen: boolean) => {
    setBusyToggleId(subjectId);
    setActionNotice(null);
    try {
      await onToggleExamOpen(subjectId, nextOpen);
      const subj = getSubjectMeta(subjectId);
      setActionNotice(
        nextOpen
          ? `Đã MỞ ${subj.shortName} — sinh viên có thể vào thi ngay.`
          : `Đã KHÓA ${subj.shortName} — sinh viên không thể vào thi hoặc xem đáp án.`
      );
    } finally {
      setBusyToggleId(null);
    }
  };

  const handleBulkToggle = async (group: 'cntt40' | 'inf201_midterm' | 'inf201', nextOpen: boolean) => {
    setBusyToggleId(
      group === 'cntt40'
        ? 'bulk_cntt40'
        : group === 'inf201_midterm'
          ? 'bulk_inf201_midterm'
          : 'bulk_inf201'
    );
    setActionNotice(null);
    const label =
      group === 'cntt40'
        ? 'CNTT 4.0'
        : group === 'inf201_midterm'
          ? 'Giữa kỳ I INF201'
          : 'Cuối kỳ I INF201';
    const count =
      group === 'cntt40' ? FINAL_CNTT40_SUBJECT_IDS.length : 4;
    try {
      await onBulkToggleFinalExams(group, nextOpen);
      setActionNotice(
        nextOpen
          ? `Đã MỞ toàn bộ ${count} mã đề thi ${label} — sinh viên có thể vào thi ngay.`
          : `Đã KHÓA toàn bộ ${count} mã đề thi ${label} — chặn truy cập và ẩn đáp án để chống lộ đề.`
      );
    } finally {
      setBusyToggleId(null);
    }
  };

  const handleOverrideChange = async (
    row: {
      key: string;
      userId: string;
      subjectId: SubjectId;
      email: string;
      fullName: string;
      studentCode: string;
    },
    extraAttempts: number,
    unlockedUnlimited: boolean,
    label: string
  ) => {
    const clamped = Math.min(FIELD_LIMITS.maxExtraAttempts, Math.max(0, extraAttempts));
    setBusyOverrideKey(row.key);
    setActionNotice(null);
    try {
      await onUpdateAttemptOverride(
        {
          userId: row.userId,
          subjectId: row.subjectId,
          email: row.email,
          fullName: row.fullName,
          studentCode: row.studentCode,
        },
        clamped,
        unlockedUnlimited
      );
      setActionNotice(
        `Đã cập nhật lượt làm cho ${row.fullName} (${getSubjectMeta(row.subjectId).code}): ${label}.`
      );
    } finally {
      setBusyOverrideKey(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Quản trị viên · {ADMIN_EMAIL}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Trang quản trị môn CNTT 4.0 & Tin học 10
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          {activeTab === 'stats' && (
            <button
              type="button"
              disabled={filteredSubmissions.length === 0}
              onClick={() =>
                exportSubmissionsToCsv(
                  filteredSubmissions,
                  subjectFilter === 'all' ? 'tat-ca-mon' : subjectFilter
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3A63] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Xuất file CSV ({filteredSubmissions.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Prominent Exam Room Open/Lock Control Panel */}
      {(() => {
        const groups: Array<{
          key: 'cntt40' | 'inf201_midterm' | 'inf201';
          title: string;
          subtitle: string;
          ids: SubjectId[];
        }> = [
          {
            key: 'inf201_midterm',
            title: 'Đề thi giữa kỳ I · Tin học INF201',
            subtitle: '20 câu · 30 phút · 0,5đ/câu (7 cụm)',
            ids: MIDTERM_INF201_SUBJECT_IDS,
          },
          {
            key: 'inf201',
            title: 'Đề thi cuối kỳ I · Tin học INF201',
            subtitle: '40 câu · 60 phút · theo ma trận cấu trúc',
            ids: FINAL_INF201_SUBJECT_IDS,
          },
          {
            key: 'cntt40',
            title: 'Đề thi kết thúc môn · CNTT 4.0',
            subtitle: '10 câu · 5 phút',
            ids: FINAL_CNTT40_SUBJECT_IDS,
          },
        ];

        return (
          <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-6 space-y-5">
            {groups.map((grp, groupIdx) => {
              const items = SUBJECTS.filter((s) => grp.ids.includes(s.id));
              const openCount = items.filter((s) => subjectSettings[s.id]?.isOpen).length;
              const bulkKey =
                grp.key === 'cntt40'
                  ? 'bulk_cntt40'
                  : grp.key === 'inf201_midterm'
                    ? 'bulk_inf201_midterm'
                    : 'bulk_inf201';
              return (
                <div
                  key={grp.key}
                  className={groupIdx > 0 ? 'pt-5 border-t border-slate-100' : ''}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900">
                        {grp.title}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {grp.subtitle} ·{' '}
                        {openCount === 0
                          ? `Đang khóa cả ${items.length} mã đề`
                          : `Đang mở ${openCount}/${items.length} mã đề`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyToggleId !== null || openCount === items.length}
                        onClick={() => void handleBulkToggle(grp.key, true)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-45 transition-colors cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Mở cả {items.length} đề</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyToggleId !== null || openCount === 0}
                        onClick={() => void handleBulkToggle(grp.key, false)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-45 transition-colors cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Khóa cả {items.length} đề</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      items.length > 4 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                    } gap-3`}
                  >
                    {items.map((subj, idx) => {
                      const isOpen = Boolean(subjectSettings[subj.id]?.isOpen);
                      const isBusy = busyToggleId === subj.id || busyToggleId === bulkKey;
                      return (
                        <div
                          key={subj.id}
                          className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                            isOpen
                              ? 'bg-emerald-50/60 border-emerald-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-bold text-slate-900">
                              Mã đề 0{idx + 1}
                            </p>
                            <p
                              className={`text-xs font-semibold mt-0.5 inline-flex items-center gap-1 ${
                                isOpen ? 'text-emerald-800' : 'text-slate-600'
                              }`}
                            >
                              {isOpen ? (
                                <>
                                  <Unlock className="w-3 h-3 shrink-0" />
                                  <span>Đang mở thi</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span>Đang khóa</span>
                                </>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickToggle(subj.id, !isOpen)}
                            className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer ${
                              isOpen
                                ? 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-100'
                                : 'bg-[#0F4C81] text-white hover:bg-[#0B3A63]'
                            }`}
                          >
                            {isBusy ? 'Đang lưu...' : isOpen ? 'Khóa đề' : 'Mở đề'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })()}

      {/* Primary View Switcher & Subject Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'stats'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Thống kê & Kết quả
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('attempts')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'attempts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Quản lý số lần làm</span>
          </button>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subjectFilter === 'all'
                ? 'bg-[#0F4C81] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả môn
          </button>
          {SUBJECTS.map((subj) => (
            <button
              key={subj.id}
              type="button"
              onClick={() => setSubjectFilter(subj.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subjectFilter === subj.id
                  ? 'bg-[#0F4C81] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subj.shortName}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
        >
          {error}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="mb-6 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm"
        >
          {actionNotice}
        </div>
      )}

      {activeTab === 'stats' ? (
        <>
          {/* Side-by-Side Per-Subject Comparison Strip when viewing all subjects */}
          {subjectFilter === 'all' && (
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              {perSubjectOverview.map((item) => (
                <button
                  key={item.subject.id}
                  type="button"
                  onClick={() => setSubjectFilter(item.subject.id)}
                  className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0F4C81]/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#0F4C81] inline-flex items-center gap-1.5">
                        <span>{item.subject.code}</span>
                        {!subjectSettings[item.subject.id]?.isOpen && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-sans font-semibold text-slate-500">
                            <Lock className="w-3 h-3" />
                            Khóa
                          </span>
                        )}
                      </p>
                      <h2 className="text-base font-bold text-slate-900 mt-0.5">
                        {item.subject.name}
                      </h2>
                    </div>
                    <span className="text-xs font-semibold text-[#0F4C81] whitespace-nowrap">
                      Xem chi tiết →
                    </span>
                  </div>
                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                    <div>
                      <p className="text-[11px] text-slate-500">Lượt nộp</p>
                      <p className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {item.total}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Sinh viên</p>
                      <p className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {item.uniqueStudents}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Điểm TB</p>
                      <p className="font-mono text-base font-bold text-[#0F4C81] tabular-nums mt-0.5">
                        {item.avgScore.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Tỷ lệ đạt</p>
                      <p className="font-mono text-base font-bold text-emerald-700 tabular-nums mt-0.5">
                        {item.passRate.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </section>
          )}

          {/* KPI Summary Strip for Current Filter */}
          <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 mb-6">
            <div className="p-5">
              <p className="text-xs text-slate-500">
                Tổng lượt nộp ({subjectFilter === 'all' ? `${SUBJECTS.length} đề` : getSubjectMeta(subjectFilter).code})
              </p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {stats.total}
              </p>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {stats.uniqueStudents} sinh viên
              </p>
            </div>
            <div className="p-5 border-l border-slate-200 lg:border-l-0">
              <p className="text-xs text-slate-500">Điểm trung bình</p>
              <p className="font-mono text-2xl font-bold text-[#0F4C81] tabular-nums mt-1">
                {stats.avgScore.toFixed(2)}
                <span className="text-sm font-medium text-slate-400">/10</span>
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">Tỷ lệ đúng trung bình</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {stats.avgAccuracy.toFixed(1)}%
              </p>
            </div>
            <div className="p-5 border-l border-slate-200 lg:border-l-0">
              <p className="text-xs text-slate-500">Tỷ lệ đạt (từ 5.0 điểm)</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {stats.passRate.toFixed(1)}%
              </p>
            </div>
          </section>

          {/* Analytics Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-slate-900 mb-1">
                Phổ điểm {subjectFilter === 'all' ? 'toàn hệ thống' : getSubjectMeta(subjectFilter).shortName}
              </h2>
              <p className="text-xs text-slate-500 mb-4">Số lượt nộp bài theo từng mức điểm</p>
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.scoreBands} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="range"
                      tick={{ fontSize: 12, fill: '#475569' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F1F5F9' }}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                      formatter={(v) => [`${v} lượt nộp`, 'Số lượng']}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                      {stats.scoreBands.map((band) => (
                        <Cell key={band.range} fill={band.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-slate-900 mb-1">
                {subjectFilter === 'all'
                  ? 'So sánh tỷ lệ đúng trung bình theo môn'
                  : `Tỷ lệ đúng theo bài/chủ đề (${getSubjectMeta(subjectFilter).code})`}
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                {subjectFilter === 'all'
                  ? 'Chọn từng môn phía trên để xem chi tiết từng bài học'
                  : 'Nhận diện nội dung sinh viên còn yếu'}
              </p>
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.topicAverages}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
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
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                      formatter={(v, _n, item) => {
                        const p = item?.payload as { title: string };
                        return [`${v}%`, p.title];
                      }}
                    />
                    <Bar dataKey="accuracy" fill="#0F4C81" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Filter & Search Toolbar + Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo Họ tên, MSSV hoặc email..."
                  className="w-full h-10 pl-9 pr-3 text-base sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {([
                    { key: 'all', label: 'Tất cả' },
                    { key: 'pass', label: 'Đạt' },
                    { key: 'fail', label: 'Chưa đạt' },
                  ] as const).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setStatusFilter(item.key)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        statusFilter === item.key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sắp xếp kết quả"
                  className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="scoreDesc">Điểm cao nhất</option>
                  <option value="scoreAsc">Điểm thấp nhất</option>
                  <option value="fastest">Làm nhanh nhất</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : filteredSubmissions.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                  <Users className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {subjectScopedSubmissions.length === 0
                    ? 'Chưa có sinh viên nào nộp bài cho môn này'
                    : 'Không tìm thấy kết quả phù hợp với bộ lọc'}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredSubmissions.map((sub) => {
                    const subj = getSubjectMeta(sub.subjectId);
                    return (
                      <div key={sub.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 break-words">
                              {sub.fullName}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 break-all">
                              <span className="font-mono font-semibold text-slate-700">{sub.studentCode}</span>
                              {' · '}
                              {subj.shortName} (#{sub.attemptNumber})
                            </p>
                          </div>
                          <p
                            className={`font-mono text-xl font-bold tabular-nums shrink-0 ${
                              sub.score10 >= 5 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {formatScore(sub.score10)}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatDateTimeVietnamese(sub.createdAtMs)} · {formatTimer(sub.durationSeconds)} ·{' '}
                          <span className="text-emerald-700 font-semibold">{sub.correctCount}</span>/
                          <span className="text-red-700 font-semibold">{sub.wrongCount}</span>
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onViewSubmission(sub)}
                            className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem bài</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(sub)}
                            className="min-h-[38px] px-3 py-1.5 inline-flex items-center justify-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                            aria-label={`Xóa bản ghi của ${sub.fullName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="py-3 px-4">STT</th>
                        <th className="py-3 px-4">Môn học</th>
                        <th className="py-3 px-4">Lượt</th>
                        <th className="py-3 px-4">Họ và tên</th>
                        <th className="py-3 px-4">MSSV</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Thời gian nộp</th>
                        <th className="py-3 px-4 text-right">Thời lượng</th>
                        <th className="py-3 px-4 text-right">Đúng / Sai</th>
                        <th className="py-3 px-4 text-right">Điểm</th>
                        <th className="py-3 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSubmissions.map((sub, idx) => {
                        const subj = getSubjectMeta(sub.subjectId);
                        return (
                          <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                              {subj.shortName}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              #{sub.attemptNumber}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                              {sub.fullName}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                              {sub.studentCode}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                              {sub.email}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateTimeVietnamese(sub.createdAtMs)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {formatTimer(sub.durationSeconds)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                              <span className="text-emerald-700 font-semibold">{sub.correctCount}</span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-red-700 font-semibold">{sub.wrongCount}</span>
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${
                                sub.score10 >= 5 ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {formatScore(sub.score10)}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onViewSubmission(sub)}
                                  className="p-1.5 rounded-md text-[#0F4C81] hover:bg-[#0F4C81]/10 transition-colors cursor-pointer"
                                  title="Xem chi tiết bài làm"
                                  aria-label={`Xem chi tiết bài làm của ${sub.fullName}`}
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(sub)}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                                  title="Xóa bản ghi"
                                  aria-label={`Xóa bản ghi của ${sub.fullName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      ) : (
        /* Tab 2: Attempt Limit Controls */
        <div className="space-y-6">
          {/* Global Per-Subject Default Settings */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SUBJECTS.map((subj) => {
              const draft = draftSettings[subj.id];
              const isSaving = savingSubject === subj.id;
              return (
                <div
                  key={subj.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#0F4C81]">{subj.code}</p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">{subj.name}</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Cài đặt số lần làm bài áp dụng chung cho toàn bộ sinh viên.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-3 border-y border-slate-100">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Số lần tối đa mặc định</p>
                      <p className="text-xs text-slate-500">Mặc định hệ thống là 3 lần</p>
                    </div>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={draft.allowUnlimited || draft.defaultMaxAttempts <= FIELD_LIMITS.minDefaultAttempts}
                        onClick={() =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            [subj.id]: {
                              ...prev[subj.id],
                              defaultMaxAttempts: Math.max(
                                FIELD_LIMITS.minDefaultAttempts,
                                prev[subj.id].defaultMaxAttempts - 1
                              ),
                            },
                          }))
                        }
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        aria-label="Giảm số lần tối đa"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {draft.allowUnlimited ? '∞' : draft.defaultMaxAttempts}
                      </span>
                      <button
                        type="button"
                        disabled={draft.allowUnlimited || draft.defaultMaxAttempts >= FIELD_LIMITS.maxDefaultAttempts}
                        onClick={() =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            [subj.id]: {
                              ...prev[subj.id],
                              defaultMaxAttempts: Math.min(
                                FIELD_LIMITS.maxDefaultAttempts,
                                prev[subj.id].defaultMaxAttempts + 1
                              ),
                            },
                          }))
                        }
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        aria-label="Tăng số lần tối đa"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 cursor-pointer pb-3 border-b border-slate-100">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Cho phép sinh viên vào làm bài
                      </p>
                      <p className="text-xs text-slate-500">
                        {draft.isOpen
                          ? 'Đang mở cho sinh viên làm bài'
                          : 'Đang khóa để chống lộ đề'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.isOpen}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          [subj.id]: {
                            ...prev[subj.id],
                            isOpen: e.target.checked,
                          },
                        }))
                      }
                      className="w-5 h-5 accent-emerald-700 rounded cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Mở không giới hạn toàn môn
                      </p>
                      <p className="text-xs text-slate-500">
                        Cho phép sinh viên làm lại liên tục để ôn tập
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.allowUnlimited}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          [subj.id]: {
                            ...prev[subj.id],
                            allowUnlimited: e.target.checked,
                          },
                        }))
                      }
                      className="w-5 h-5 accent-[#0F4C81] rounded cursor-pointer"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveSetting(subj.id)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F4C81] text-white text-sm font-semibold rounded-lg hover:bg-[#0B3A63] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? 'Đang lưu...' : `Lưu cài đặt ${subj.shortName}`}</span>
                  </button>
                </div>
              );
            })}
          </section>

          {/* Per-Student Attempt Unlock Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Mở thêm lượt làm cho từng sinh viên
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cấp thêm +1, +3 lượt hoặc bật không giới hạn riêng cho sinh viên đã hết lượt.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm sinh viên, MSSV, email..."
                  className="w-full h-10 pl-9 pr-3 text-base sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                />
              </div>
            </div>

            {studentQuotaRows.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-600">
                Chưa có sinh viên nào làm bài trong môn đã chọn.
              </div>
            ) : (
              <>
                {/* Mobile Card List for Attempt Management */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {studentQuotaRows.map((row) => {
                    const override = overrideMap.get(row.key);
                    const setting = subjectSettings[row.subjectId];
                    const quota = computeAttemptQuota(row.used, setting, override);
                    const isBusy = busyOverrideKey === row.key;
                    const currentExtra = override?.extraAttempts ?? 0;
                    const currentUnlimited = Boolean(override?.unlockedUnlimited);
                    const subj = getSubjectMeta(row.subjectId);

                    return (
                      <div key={row.key} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 break-words">{row.fullName}</p>
                            <p className="text-xs text-slate-500 mt-0.5 break-all">
                              <span className="font-mono font-semibold text-slate-700">{row.studentCode}</span>
                              {' · '}
                              {subj.shortName}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p
                              className={`font-mono text-sm font-bold ${
                                !quota.canStart
                                  ? 'text-red-700'
                                  : quota.isUnlimited
                                    ? 'text-emerald-700'
                                    : 'text-slate-900'
                              }`}
                            >
                              {quota.used} / {quota.isUnlimited ? '∞' : quota.effectiveMax}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Điểm cao: {row.used > 0 ? formatScore(row.bestScore) : '—'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy || currentExtra >= FIELD_LIMITS.maxExtraAttempts}
                            onClick={() =>
                              void handleOverrideChange(
                                row,
                                currentExtra + 1,
                                currentUnlimited,
                                `+${currentExtra + 1} lượt thêm`
                              )
                            }
                            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-md hover:bg-[#0F4C81]/15 disabled:opacity-40 cursor-pointer"
                          >
                            +1 lượt
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || currentExtra >= FIELD_LIMITS.maxExtraAttempts}
                            onClick={() =>
                              void handleOverrideChange(
                                row,
                                currentExtra + 3,
                                currentUnlimited,
                                `+${Math.min(FIELD_LIMITS.maxExtraAttempts, currentExtra + 3)} lượt thêm`
                              )
                            }
                            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-md hover:bg-[#0F4C81]/15 disabled:opacity-40 cursor-pointer"
                          >
                            +3 lượt
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleOverrideChange(
                                row,
                                currentExtra,
                                !currentUnlimited,
                                !currentUnlimited ? 'mở không giới hạn' : 'tắt không giới hạn'
                              )
                            }
                            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors disabled:opacity-40 cursor-pointer ${
                              currentUnlimited
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            {currentUnlimited ? 'Đang mở ∞' : 'Mở ∞'}
                          </button>
                          {(currentExtra > 0 || currentUnlimited) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleOverrideChange(row, 0, false, 'đặt lại mặc định')
                              }
                              className="min-h-[38px] px-2.5 py-1.5 rounded-md text-slate-500 border border-slate-200 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1 text-xs"
                              aria-label={`Đặt lại giới hạn của ${row.fullName}`}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Đặt lại</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Sinh viên</th>
                        <th className="py-3 px-4">MSSV</th>
                        <th className="py-3 px-4">Môn học</th>
                        <th className="py-3 px-4 text-right">Đã làm / Giới hạn</th>
                        <th className="py-3 px-4 text-right">Điểm cao nhất</th>
                        <th className="py-3 px-4 text-right">Cấp thêm lượt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studentQuotaRows.map((row) => {
                        const override = overrideMap.get(row.key);
                        const setting = subjectSettings[row.subjectId];
                        const quota = computeAttemptQuota(row.used, setting, override);
                        const isBusy = busyOverrideKey === row.key;
                        const currentExtra = override?.extraAttempts ?? 0;
                        const currentUnlimited = Boolean(override?.unlockedUnlimited);
                        const subj = getSubjectMeta(row.subjectId);

                        return (
                          <tr key={row.key} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-900 whitespace-nowrap">
                                {row.fullName}
                              </p>
                              <p className="text-xs text-slate-500 whitespace-nowrap">{row.email}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                              {row.studentCode}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                              {subj.shortName}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                              <span
                                className={
                                  !quota.canStart
                                    ? 'text-red-700 font-bold'
                                    : quota.isUnlimited
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-slate-900 font-semibold'
                                }
                              >
                                {quota.used} / {quota.isUnlimited ? '∞' : quota.effectiveMax}
                              </span>
                              {currentExtra > 0 && !quota.isUnlimited && (
                                <span className="text-slate-400 ml-1">(+{currentExtra})</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#0F4C81]">
                              {row.used > 0 ? formatScore(row.bestScore) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy || currentExtra >= FIELD_LIMITS.maxExtraAttempts}
                                  onClick={() =>
                                    void handleOverrideChange(
                                      row,
                                      currentExtra + 1,
                                      currentUnlimited,
                                      `+${currentExtra + 1} lượt thêm`
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-md hover:bg-[#0F4C81]/15 disabled:opacity-40 cursor-pointer"
                                >
                                  +1 lượt
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy || currentExtra >= FIELD_LIMITS.maxExtraAttempts}
                                  onClick={() =>
                                    void handleOverrideChange(
                                      row,
                                      currentExtra + 3,
                                      currentUnlimited,
                                      `+${Math.min(FIELD_LIMITS.maxExtraAttempts, currentExtra + 3)} lượt thêm`
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-md hover:bg-[#0F4C81]/15 disabled:opacity-40 cursor-pointer"
                                >
                                  +3 lượt
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleOverrideChange(
                                      row,
                                      currentExtra,
                                      !currentUnlimited,
                                      !currentUnlimited ? 'mở không giới hạn' : 'tắt không giới hạn'
                                    )
                                  }
                                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors disabled:opacity-40 cursor-pointer ${
                                    currentUnlimited
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {currentUnlimited ? 'Đang mở ∞' : 'Mở ∞'}
                                </button>
                                {(currentExtra > 0 || currentUnlimited) && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleOverrideChange(row, 0, false, 'đặt lại mặc định')
                                    }
                                    className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                                    title="Đặt lại về giới hạn mặc định"
                                    aria-label={`Đặt lại giới hạn của ${row.fullName}`}
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-2">Xóa kết quả bài làm?</h2>
            <p className="text-sm text-slate-600 mb-5">
              Bạn chắc chắn muốn xóa bản ghi môn{' '}
              <strong>{getSubjectMeta(confirmDelete.subjectId).shortName}</strong> của sinh viên{' '}
              <strong className="text-slate-900">{confirmDelete.fullName}</strong> (
              <span className="font-mono">{confirmDelete.studentCode}</span>, điểm{' '}
              <strong className="font-mono">{formatScore(confirmDelete.score10)}/10</strong>)?
              Thao tác này không thể hoàn tác.
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
