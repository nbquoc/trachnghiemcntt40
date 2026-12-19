export interface QuizQuestion {
  id: number;
  lesson: string;
  question: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface LessonMeta {
  code: string;
  title: string;
  shortTitle: string;
  count: number;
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

export type AppView = 'home' | 'quiz' | 'result' | 'history' | 'admin';

export interface LessonStat {
  lesson: string;
  title: string;
  correct: number;
  total: number;
  accuracy: number;
}
