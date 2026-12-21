import { DEFAULT_MAX_ATTEMPTS, getSubjectMeta, QUIZ_DURATION_SECONDS } from '../data/questions';
import {
  AttemptOverride,
  LessonStat,
  QuizSubmission,
  StudentAttemptQuota,
  SubjectId,
  SubjectSetting,
} from '../types/quiz';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 100,
  studentCodeMin: 3,
  studentCodeMax: 30,
  studentCodePattern: /^[a-zA-Z0-9_\-\.]+$/,
  emailMax: 120,
  photoURLMax: 500,
  maxDurationSeconds: QUIZ_DURATION_SECONDS,
  totalQuestions: 50,
  minDefaultAttempts: 1,
  maxDefaultAttempts: 20,
  maxExtraAttempts: 20,
} as const;

export function validateStudentProfile(fullNameRaw: string, studentCodeRaw: string): {
  valid: boolean;
  fullName: string;
  studentCode: string;
  error?: string;
} {
  const fullName = fullNameRaw.trim().slice(0, FIELD_LIMITS.fullNameMax);
  const studentCode = studentCodeRaw.trim().toUpperCase().slice(0, FIELD_LIMITS.studentCodeMax);

  if (fullName.length < FIELD_LIMITS.fullNameMin) {
    return {
      valid: false,
      fullName,
      studentCode,
      error: 'Vui lòng nhập đầy đủ Họ và tên (tối thiểu 2 ký tự).',
    };
  }
  if (studentCode.length < FIELD_LIMITS.studentCodeMin) {
    return {
      valid: false,
      fullName,
      studentCode,
      error: 'Vui lòng nhập Mã sinh viên (tối thiểu 3 ký tự).',
    };
  }
  if (!FIELD_LIMITS.studentCodePattern.test(studentCode)) {
    return {
      valid: false,
      fullName,
      studentCode,
      error: 'Mã sinh viên chỉ được chứa chữ cái không dấu, số, dấu gạch ngang, gạch dưới hoặc dấu chấm.',
    };
  }
  return { valid: true, fullName, studentCode };
}

export function normalizeAnswersList(
  answers: number[],
  expectedLength: number = FIELD_LIMITS.totalQuestions
): number[] {
  const out = new Array<number>(expectedLength).fill(-1);
  for (let i = 0; i < expectedLength; i += 1) {
    const val = answers[i];
    if (Number.isInteger(val) && val >= 0 && val <= 3) {
      out[i] = val;
    }
  }
  return out;
}

export function gradeQuiz(answers: number[], subjectId: SubjectId = 'cntt40') {
  const subject = getSubjectMeta(subjectId);
  const normalized = normalizeAnswersList(answers, subject.questions.length);
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  subject.questions.forEach((q, idx) => {
    const chosen = normalized[idx];
    if (chosen === -1) {
      unansweredCount += 1;
    } else if (chosen === q.answer) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  });

  const totalQuestions = subject.questions.length;
  const score10 = Math.round((correctCount / totalQuestions) * 10 * 100) / 100;
  const accuracyPercent = Math.round((correctCount / totalQuestions) * 1000) / 10;

  return {
    answers: normalized,
    totalQuestions,
    correctCount,
    wrongCount,
    unansweredCount,
    score10,
    accuracyPercent,
  };
}

export function computeLessonStats(
  answers: number[],
  subjectId: SubjectId = 'cntt40'
): LessonStat[] {
  const subject = getSubjectMeta(subjectId);
  return subject.groups.map((group) => {
    const groupQuestions = subject.questions.filter((q) => q.groupCode === group.code);
    let correct = 0;
    groupQuestions.forEach((q) => {
      if (answers[q.id - 1] === q.answer) {
        correct += 1;
      }
    });
    const total = groupQuestions.length;
    const accuracy = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0;
    return {
      lesson: group.code,
      title: group.shortTitle,
      correct,
      total,
      accuracy,
    };
  });
}

export function computeAttemptQuota(
  used: number,
  setting?: SubjectSetting | null,
  override?: AttemptOverride | null
): StudentAttemptQuota {
  const defaultMax = setting?.defaultMaxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const extraGranted = override?.extraAttempts ?? 0;
  const isUnlimited = Boolean(setting?.allowUnlimited || override?.unlockedUnlimited);
  const effectiveMax = defaultMax + extraGranted;
  const remaining = isUnlimited ? Infinity : Math.max(0, effectiveMax - used);
  return {
    used,
    defaultMax,
    extraGranted,
    effectiveMax,
    remaining,
    isUnlimited,
    canStart: isUnlimited || used < effectiveMax,
  };
}

export function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationVietnamese(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins === 0) return `${secs} giây`;
  return `${mins} phút ${String(secs).padStart(2, '0')} giây`;
}

export function formatDateTimeVietnamese(ms: number): string {
  if (!ms) return '—';
  const date = new Date(ms);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatScore(score: number): string {
  return Number.isFinite(score) ? score.toFixed(2).replace(/\.?0+$/, '') || '0' : '0';
}

export function exportSubmissionsToCsv(
  submissions: QuizSubmission[],
  subjectSlug = 'tat-ca'
): void {
  const header = [
    'STT',
    'Môn học',
    'Mã môn',
    'Lần làm',
    'Họ và tên',
    'Mã sinh viên',
    'Email',
    'Thời gian nộp',
    'Thời gian làm bài (giây)',
    'Số câu đúng',
    'Số câu sai',
    'Bỏ trống',
    'Điểm (/10)',
    'Tỷ lệ đúng (%)',
    'Hình thức nộp',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = submissions.map((s, idx) => {
    const subject = getSubjectMeta(s.subjectId);
    return [
      idx + 1,
      subject.name,
      subject.code,
      s.attemptNumber,
      s.fullName,
      s.studentCode,
      s.email,
      formatDateTimeVietnamese(s.createdAtMs),
      s.durationSeconds,
      s.correctCount,
      s.wrongCount,
      s.unansweredCount,
      s.score10.toFixed(2),
      `${s.accuracyPercent.toFixed(1)}%`,
      s.autoSubmitted ? 'Tự động hết giờ' : 'Tự nộp bài',
    ]
      .map(escapeCsv)
      .join(',');
  });

  // Add UTF-8 BOM so Excel renders Vietnamese diacritics accurately
  const csvContent = '\uFEFF' + [header.map(escapeCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `ket-qua-${subjectSlug}-${dateTag}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
