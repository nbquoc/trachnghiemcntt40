export type SubjectId =
  | 'cntt40'
  | 'inf201'
  | 'inf201_outline'
  | 'inf201_midterm'
  | 'inf201_midterm_2'
  | 'inf201_midterm_3'
  | 'inf201_midterm_4'
  | 'cntt40_final'
  | 'cntt40_final_2'
  | 'cntt40_final_3'
  | 'cntt40_final_4'
  | 'cntt40_final_5'
  | 'cntt40_final_6'
  | 'inf201_final'
  | 'inf201_final_2'
  | 'inf201_final_3'
  | 'inf201_final_4';

export interface QuizQuestion {
  id: number;
  lesson: string;
  groupCode: string; // Used for concise filter tabs & accuracy charts
  question: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface GroupMeta {
  code: string;
  title: string;
  shortTitle: string;
  count: number;
}

export interface SubjectMeta {
  id: SubjectId;
  code: string;
  name: string;
  shortName: string;
  description: string;
  durationSeconds: number;
  lessonSummary: string;
  questions: QuizQuestion[];
  groups: GroupMeta[];
}

export interface UserProfile {
  ownerId: string;
  email: string;
  fullName: string;
  studentCode: string;
  photoURL?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizSubmission {
  id: string;
  userId: string;
  subjectId: SubjectId;
  attemptNumber: number;
  email: string;
  fullName: string;
  studentCode: string;
  answers: number[];
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score10: number;
  accuracyPercent: number;
  durationSeconds: number;
  autoSubmitted: boolean;
  createdAtMs: number;
}

export interface SubjectSetting {
  subjectId: SubjectId;
  defaultMaxAttempts: number;
  allowUnlimited: boolean;
  isOpen: boolean;
  updatedBy?: string;
  updatedAtMs?: number;
}

export interface AttemptOverride {
  id: string; // `${userId}_${subjectId}`
  userId: string;
  subjectId: SubjectId;
  email?: string;
  fullName?: string;
  studentCode?: string;
  extraAttempts: number;
  unlockedUnlimited: boolean;
  updatedBy?: string;
  updatedAtMs?: number;
}

export interface StudentAttemptQuota {
  used: number;
  defaultMax: number;
  extraGranted: number;
  effectiveMax: number;
  remaining: number;
  isUnlimited: boolean;
  canStart: boolean;
}

export type AppView = 'home' | 'quiz' | 'result' | 'history' | 'admin';

export interface LessonStat {
  lesson: string;
  title: string;
  correct: number;
  total: number;
  accuracy: number;
}
