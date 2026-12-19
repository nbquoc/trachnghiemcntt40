import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  RefreshCw,
  Search,
  Trash2,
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
import { lessonsMeta, questionsData } from '../data/questions';
import { ADMIN_EMAIL } from '../lib/firebase';
import {
  exportSubmissionsToCsv,
  formatDateTimeVietnamese,
  formatScore,
  formatTimer,
} from '../lib/validation';
import { QuizSubmission } from '../types/quiz';

type StatusFilter = 'all' | 'pass' | 'fail';
type SortOption = 'newest' | 'scoreDesc' | 'scoreAsc' | 'fastest';

interface AdminDashboardViewProps {
  submissions: QuizSubmission[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onViewSubmission: (submission: QuizSubmission) => void;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
}

export function AdminDashboardView({
  submissions,
  loading,
  error,
  onRefresh,
  onViewSubmission,
  onDeleteSubmission,
}: AdminDashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [confirmDelete, setConfirmDelete] = useState<QuizSubmission | null>(null);
  const [deleting, setDeleting] = useState(false);

  const stats = useMemo(() => {
    const count = submissions.length;
    if (count === 0) {
      return {
        total: 0,
        uniqueStudents: 0,
        avgScore: 0,
        avgAccuracy: 0,
        passRate: 0,
        scoreBands: [
          { range: '0 - 3.9', count: 0, fill: '#B91C1C' },
          { range: '4.0 - 4.9', count: 0, fill: '#D97706' },
          { range: '5.0 - 6.9', count: 0, fill: '#0284C7' },
          { range: '7.0 - 8.4', count: 0, fill: '#0F4C81' },
          { range: '8.5 - 10', count: 0, fill: '#047857' },
        ],
        lessonAverages: lessonsMeta.map((l) => ({
          lesson: l.code,
          title: l.shortTitle,
          accuracy: 0,
        })),
      };
    }

    const uniqueEmails = new Set(submissions.map((s) => s.email.toLowerCase()));
    const sumScore = submissions.reduce((acc, s) => acc + s.score10, 0);
    const sumAcc = submissions.reduce((acc, s) => acc + s.accuracyPercent, 0);
    const passCount = submissions.filter((s) => s.score10 >= 5).length;

    const bands = [0, 0, 0, 0, 0];
    submissions.forEach((s) => {
      if (s.score10 < 4) bands[0] += 1;
      else if (s.score10 < 5) bands[1] += 1;
      else if (s.score10 < 7) bands[2] += 1;
      else if (s.score10 < 8.5) bands[3] += 1;
      else bands[4] += 1;
    });

    const lessonAverages = lessonsMeta.map((lesson) => {
      const qIndexes = questionsData
        .filter((q) => q.lesson === lesson.code)
        .map((q) => ({ idx: q.id - 1, ans: q.answer }));
      let correctTotal = 0;
      const possibleTotal = qIndexes.length * count;
      submissions.forEach((sub) => {
        qIndexes.forEach((qi) => {
          if (sub.answers[qi.idx] === qi.ans) correctTotal += 1;
        });
      });
      const accuracy =
        possibleTotal > 0 ? Math.round((correctTotal / possibleTotal) * 1000) / 10 : 0;
      return {
        lesson: lesson.code,
        title: lesson.shortTitle,
        accuracy,
      };
    });

    return {
      total: count,
      uniqueStudents: uniqueEmails.size,
      avgScore: Math.round((sumScore / count) * 100) / 100,
      avgAccuracy: Math.round((sumAcc / count) * 10) / 10,
      passRate: Math.round((passCount / count) * 1000) / 10,
      scoreBands: [
        { range: '0 - 3.9', count: bands[0], fill: '#B91C1C' },
        { range: '4.0 - 4.9', count: bands[1], fill: '#D97706' },
        { range: '5.0 - 6.9', count: bands[2], fill: '#0284C7' },
        { range: '7.0 - 8.4', count: bands[3], fill: '#0F4C81' },
        { range: '8.5 - 10', count: bands[4], fill: '#047857' },
      ],
      lessonAverages,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = submissions.filter((s) => {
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
  }, [submissions, searchQuery, statusFilter, sortBy]);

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

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Quản trị viên · {ADMIN_EMAIL}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Bảng thống kê kết quả sinh viên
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
          <button
            type="button"
            disabled={filteredSubmissions.length === 0}
            onClick={() => exportSubmissionsToCsv(filteredSubmissions)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3A63] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Xuất file CSV ({filteredSubmissions.length})</span>
          </button>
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

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 mb-6">
        <div className="p-5">
          <p className="text-xs text-slate-500">Tổng lượt nộp bài</p>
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
            Phổ điểm sinh viên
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
            Tỷ lệ đúng trung bình theo bài học
          </h2>
          <p className="text-xs text-slate-500 mb-4">Nhận diện nội dung sinh viên còn yếu</p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.lessonAverages}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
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
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  formatter={(v, _n, item) => {
                    const p = item?.payload as { title: string };
                    return [`${v}%`, p.title];
                  }}
                />
                <Bar dataKey="accuracy" fill="#0F4C81" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo Họ tên, MSSV hoặc email..."
              className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/20"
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

        {/* Data Table */}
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
              {submissions.length === 0
                ? 'Chưa có sinh viên nào nộp bài'
                : 'Không tìm thấy kết quả phù hợp với bộ lọc'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {submissions.length === 0
                ? 'Dữ liệu sẽ tự động hiển thị ngay sau khi sinh viên hoàn thành bài kiểm tra.'
                : 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">STT</th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4">MSSV</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Thời gian nộp</th>
                  <th className="py-3 px-4 text-right">Thời lượng</th>
                  <th className="py-3 px-4 text-right">Đúng / Sai</th>
                  <th className="py-3 px-4 text-right">Tỷ lệ</th>
                  <th className="py-3 px-4 text-right">Điểm</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubmissions.map((sub, idx) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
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
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {sub.accuracyPercent.toFixed(1)}%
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
              Bạn chắc chắn muốn xóa bản ghi của sinh viên{' '}
              <strong className="text-slate-900">{confirmDelete.fullName}</strong> (
              <span className="font-mono">{confirmDelete.studentCode}</span>, điểm{' '}
              <strong className="font-mono">{formatScore(confirmDelete.score10)}/10</strong>)?
              Thao tác này không thể hoàn tác.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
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
