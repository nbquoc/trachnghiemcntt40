import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { Navbar } from './components/Navbar';
import { QuizView } from './components/QuizView';
import { ResultView } from './components/ResultView';
import {
  DEFAULT_MAX_ATTEMPTS,
  getSubjectMeta,
  parseSubjectId,
  QUIZ_DURATION_SECONDS,
} from './data/questions';
import {
  auth,
  AuthErrorDetail,
  consumeGoogleRedirectResult,
  db,
  getReadableAuthError,
  handleFirestoreError,
  isAdminUser,
  OperationType,
  signInWithGoogle,
  signInWithGoogleRedirect,
  testConnection,
} from './lib/firebase';
import {
  computeAttemptQuota,
  FIELD_LIMITS,
  gradeQuiz,
  normalizeAnswersList,
} from './lib/validation';
import {
  AppView,
  AttemptOverride,
  QuizSubmission,
  StudentAttemptQuota,
  SubjectId,
  SubjectSetting,
  UserProfile,
} from './types/quiz';

interface LocalQuizDraft {
  subjectId: SubjectId;
  attemptNumber: number;
  answers: number[];
  startedAtMs: number;
  endsAtMs: number;
  fullName: string;
  studentCode: string;
}

const DEFAULT_SETTINGS: Record<SubjectId, SubjectSetting> = {
  cntt40: { subjectId: 'cntt40', defaultMaxAttempts: DEFAULT_MAX_ATTEMPTS, allowUnlimited: false },
  cntt40_final: {
    subjectId: 'cntt40_final',
    defaultMaxAttempts: DEFAULT_MAX_ATTEMPTS,
    allowUnlimited: false,
  },
  inf201: { subjectId: 'inf201', defaultMaxAttempts: DEFAULT_MAX_ATTEMPTS, allowUnlimited: false },
};

const getDraftKey = (uid: string, subjectId: SubjectId) => `quiz_draft_${uid}_${subjectId}`;

function readDraft(uid: string, subjectId: SubjectId): LocalQuizDraft | null {
  try {
    const raw = window.localStorage.getItem(getDraftKey(uid, subjectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalQuizDraft;
    if (!Array.isArray(parsed.answers) || typeof parsed.endsAtMs !== 'number') {
      return null;
    }
    if (parsed.endsAtMs <= Date.now()) {
      window.localStorage.removeItem(getDraftKey(uid, subjectId));
      return null;
    }
    const sid = parseSubjectId(parsed.subjectId);
    const expectedLen = getSubjectMeta(sid).questions.length;
    return {
      ...parsed,
      subjectId: sid,
      attemptNumber: Number(parsed.attemptNumber) >= 1 ? Number(parsed.attemptNumber) : 1,
      answers: normalizeAnswersList(parsed.answers, expectedLen),
    };
  } catch {
    return null;
  }
}

function writeDraft(uid: string, draft: LocalQuizDraft): void {
  try {
    window.localStorage.setItem(getDraftKey(uid, draft.subjectId), JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

function clearDraft(uid: string, subjectId: SubjectId): void {
  try {
    window.localStorage.removeItem(getDraftKey(uid, subjectId));
  } catch {
    // ignore
  }
}

function parseTimestampMs(raw: unknown): number {
  if (raw instanceof Timestamp) return raw.toMillis();
  if (typeof raw === 'number') return raw;
  return Date.now();
}

function parseSubmissionDoc(id: string, data: Record<string, unknown>): QuizSubmission {
  const subjectId = parseSubjectId(data.subjectId);
  const expectedLen = getSubjectMeta(subjectId).questions.length;
  return {
    id,
    userId: String(data.userId ?? ''),
    subjectId,
    attemptNumber: Number(data.attemptNumber) >= 1 ? Number(data.attemptNumber) : 0,
    email: String(data.email ?? ''),
    fullName: String(data.fullName ?? ''),
    studentCode: String(data.studentCode ?? ''),
    answers: Array.isArray(data.answers)
      ? normalizeAnswersList(
          data.answers.map((v) => Number(v)),
          expectedLen
        )
      : new Array<number>(expectedLen).fill(-1),
    totalQuestions: Number(data.totalQuestions ?? expectedLen),
    correctCount: Number(data.correctCount ?? 0),
    wrongCount: Number(data.wrongCount ?? 0),
    unansweredCount: Number(data.unansweredCount ?? 0),
    score10: Number(data.score10 ?? 0),
    accuracyPercent: Number(data.accuracyPercent ?? 0),
    durationSeconds: Number(data.durationSeconds ?? 0),
    autoSubmitted: Boolean(data.autoSubmitted),
    createdAtMs: parseTimestampMs(data.createdAt),
  };
}

// Fill in sequential attempt numbers for legacy docs that didn't store attemptNumber
function hydrateAttemptNumbers(list: QuizSubmission[]): QuizSubmission[] {
  const sortedAsc = [...list].sort((a, b) => a.createdAtMs - b.createdAtMs);
  const counter = new Map<string, number>();
  const numbered = sortedAsc.map((sub) => {
    const key = `${sub.userId}_${sub.subjectId}`;
    const next = (counter.get(key) ?? 0) + 1;
    counter.set(key, next);
    return {
      ...sub,
      attemptNumber: sub.attemptNumber >= 1 ? sub.attemptNumber : next,
    };
  });
  return numbered.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`.slice(0, 120);
}

function QuizApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<AuthErrorDetail | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const signInGuardRef = useRef(false);

  const [view, setView] = useState<AppView>('home');
  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId>('cntt40_final');
  const [activeSubjectId, setActiveSubjectId] = useState<SubjectId>('cntt40_final');
  const [activeAttemptNumber, setActiveAttemptNumber] = useState<number>(1);
  const [activeStudent, setActiveStudent] = useState({ fullName: '', studentCode: '' });
  const [answers, setAnswers] = useState<number[]>(() => new Array<number>(10).fill(-1));
  const [quizStartedAtMs, setQuizStartedAtMs] = useState<number | null>(null);
  const [quizEndsAtMs, setQuizEndsAtMs] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(QUIZ_DURATION_SECONDS);
  const [submitting, setSubmitting] = useState(false);

  const [drafts, setDrafts] = useState<Record<SubjectId, LocalQuizDraft | null>>({
    cntt40: null,
    cntt40_final: null,
    inf201: null,
  });
  const [resultSubmission, setResultSubmission] = useState<QuizSubmission | null>(null);
  const [resultBackView, setResultBackView] = useState<AppView>('home');
  const [saveWarning, setSaveWarning] = useState<string | null>(null);

  const [subjectSettings, setSubjectSettings] =
    useState<Record<SubjectId, SubjectSetting>>(DEFAULT_SETTINGS);
  const [myOverrides, setMyOverrides] = useState<Record<SubjectId, AttemptOverride | null>>({
    cntt40: null,
    cntt40_final: null,
    inf201: null,
  });
  const [allOverrides, setAllOverrides] = useState<AttemptOverride[]>([]);

  const [historyList, setHistoryList] = useState<QuizSubmission[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [adminList, setAdminList] = useState<QuizSubmission[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const autoSubmitGuardRef = useRef(false);
  const isAdmin = isAdminUser(user?.email, user?.emailVerified);
  const isQuizActive = quizEndsAtMs !== null && quizStartedAtMs !== null;

  useEffect(() => {
    void testConnection();
    void consumeGoogleRedirectResult().catch((err) => {
      console.error('Google redirect result failed:', err);
      setAuthError(getReadableAuthError(err));
    });
  }, []);

  const loadSubjectSettings = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const [cnttSnap, cnttFinalSnap, infSnap] = await Promise.all([
        getDoc(doc(db, 'subjectSettings', 'cntt40')),
        getDoc(doc(db, 'subjectSettings', 'cntt40_final')),
        getDoc(doc(db, 'subjectSettings', 'inf201')),
      ]);
      const next: Record<SubjectId, SubjectSetting> = {
        cntt40: { ...DEFAULT_SETTINGS.cntt40 },
        cntt40_final: { ...DEFAULT_SETTINGS.cntt40_final },
        inf201: { ...DEFAULT_SETTINGS.inf201 },
      };
      for (const snap of [cnttSnap, cnttFinalSnap, infSnap]) {
        if (!snap.exists()) continue;
        const data = snap.data();
        const sid =
          snap.id === 'inf201'
            ? 'inf201'
            : snap.id === 'cntt40_final'
              ? 'cntt40_final'
              : snap.id === 'cntt40'
                ? 'cntt40'
                : null;
        if (sid) {
          next[sid] = {
            subjectId: sid,
            defaultMaxAttempts: Math.min(
              FIELD_LIMITS.maxDefaultAttempts,
              Math.max(
                FIELD_LIMITS.minDefaultAttempts,
                Number(data.defaultMaxAttempts) || DEFAULT_MAX_ATTEMPTS
              )
            ),
            allowUnlimited: Boolean(data.allowUnlimited),
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
            updatedAtMs: data.updatedAt ? parseTimestampMs(data.updatedAt) : undefined,
          };
        }
      }
      setSubjectSettings(next);
    } catch (err) {
      console.warn('Unable to load subjectSettings:', err);
    }
  }, []);

  const loadMyOverrides = useCallback(async (uid: string) => {
    try {
      const snap = await getDocs(
        query(collection(db, 'attemptOverrides'), where('userId', '==', uid), limit(10))
      );
      const next: Record<SubjectId, AttemptOverride | null> = {
        cntt40: null,
        cntt40_final: null,
        inf201: null,
      };
      snap.docs.forEach((d) => {
        const data = d.data();
        const sid = parseSubjectId(data.subjectId);
        next[sid] = {
          id: d.id,
          userId: String(data.userId ?? uid),
          subjectId: sid,
          email: typeof data.email === 'string' ? data.email : undefined,
          fullName: typeof data.fullName === 'string' ? data.fullName : undefined,
          studentCode: typeof data.studentCode === 'string' ? data.studentCode : undefined,
          extraAttempts: Math.max(0, Number(data.extraAttempts) || 0),
          unlockedUnlimited: Boolean(data.unlockedUnlimited),
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          updatedAtMs: data.updatedAt ? parseTimestampMs(data.updatedAt) : undefined,
        };
      });
      setMyOverrides(next);
    } catch (err) {
      console.warn('Unable to load attemptOverrides:', err);
    }
  }, []);

  const loadHistory = useCallback(
    async (explicitUid?: string) => {
      const uid = explicitUid ?? user?.uid;
      if (!uid) return;
      setHistoryLoading(true);
      setHistoryError(null);
      const path = 'submissions';
      try {
        const q = query(collection(db, path), where('userId', '==', uid), limit(100));
        const snap = await getDocs(q);
        const rows = hydrateAttemptNumbers(
          snap.docs.map((d) => parseSubmissionDoc(d.id, d.data() as Record<string, unknown>))
        );
        setHistoryList(rows);
      } catch (err) {
        setHistoryError('Không thể tải lịch sử bài làm. Vui lòng thử lại sau.');
        handleFirestoreError(err, OperationType.LIST, path);
      } finally {
        setHistoryLoading(false);
      }
    },
    [user?.uid]
  );

  const loadAdminData = useCallback(async () => {
    if (!user || !isAdmin) return;
    setAdminLoading(true);
    setAdminError(null);
    const path = 'submissions';
    try {
      const [subSnap, ovSnap] = await Promise.all([
        getDocs(query(collection(db, path), limit(500))),
        getDocs(query(collection(db, 'attemptOverrides'), limit(500))),
        loadSubjectSettings(),
      ]);

      const rows = hydrateAttemptNumbers(
        subSnap.docs.map((d) => parseSubmissionDoc(d.id, d.data() as Record<string, unknown>))
      );
      setAdminList(rows);

      const ovRows: AttemptOverride[] = ovSnap.docs.map((d) => {
        const data = d.data();
        const sid = parseSubjectId(data.subjectId);
        return {
          id: d.id,
          userId: String(data.userId ?? ''),
          subjectId: sid,
          email: typeof data.email === 'string' ? data.email : undefined,
          fullName: typeof data.fullName === 'string' ? data.fullName : undefined,
          studentCode: typeof data.studentCode === 'string' ? data.studentCode : undefined,
          extraAttempts: Math.max(0, Number(data.extraAttempts) || 0),
          unlockedUnlimited: Boolean(data.unlockedUnlimited),
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          updatedAtMs: data.updatedAt ? parseTimestampMs(data.updatedAt) : undefined,
        };
      });
      setAllOverrides(ovRows);
    } catch (err) {
      setAdminError('Không thể tải dữ liệu quản trị. Vui lòng kiểm tra quyền quản trị.');
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin, loadSubjectSettings, user]);

  // Auth listener & profile + quota hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      setProfileError(null);
      if (!nextUser) {
        setProfile(null);
        setDrafts({ cntt40: null, cntt40_final: null, inf201: null });
        setHistoryList([]);
        setAdminList([]);
        setAllOverrides([]);
        setMyOverrides({ cntt40: null, cntt40_final: null, inf201: null });
        setSubjectSettings(DEFAULT_SETTINGS);
        setQuizEndsAtMs(null);
        setQuizStartedAtMs(null);
        setResultSubmission(null);
        setView('home');
        setAuthReady(true);
        return;
      }

      setDrafts({
        cntt40: readDraft(nextUser.uid, 'cntt40'),
        cntt40_final: readDraft(nextUser.uid, 'cntt40_final'),
        inf201: readDraft(nextUser.uid, 'inf201'),
      });

      try {
        const snap = await getDoc(doc(db, 'users', nextUser.uid));
        if (snap.exists()) {
          const data = snap.data();
          setProfile({
            ownerId: String(data.ownerId ?? nextUser.uid),
            email: String(data.email ?? nextUser.email ?? ''),
            fullName: String(data.fullName ?? nextUser.displayName ?? ''),
            studentCode: String(data.studentCode ?? ''),
            photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
          });
        } else {
          setProfile(null);
        }
      } catch (err) {
        console.warn('Unable to fetch user profile yet:', err);
        setProfile(null);
      }

      await Promise.all([
        loadSubjectSettings(),
        loadMyOverrides(nextUser.uid),
        loadHistory(nextUser.uid),
      ]);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadHistory, loadMyOverrides, loadSubjectSettings]);

  const quotasBySubject: Record<SubjectId, StudentAttemptQuota> = useMemo(() => {
    const usedCntt40 = historyList.filter((s) => s.subjectId === 'cntt40').length;
    const usedCntt40Final = historyList.filter((s) => s.subjectId === 'cntt40_final').length;
    const usedInf201 = historyList.filter((s) => s.subjectId === 'inf201').length;
    return {
      cntt40: computeAttemptQuota(usedCntt40, subjectSettings.cntt40, myOverrides.cntt40),
      cntt40_final: computeAttemptQuota(
        usedCntt40Final,
        subjectSettings.cntt40_final,
        myOverrides.cntt40_final
      ),
      inf201: computeAttemptQuota(usedInf201, subjectSettings.inf201, myOverrides.inf201),
    };
  }, [historyList, myOverrides, subjectSettings]);

  const draftCountBySubject: Record<SubjectId, number> = {
    cntt40: drafts.cntt40 ? drafts.cntt40.answers.filter((a) => a >= 0 && a <= 3).length : -1,
    cntt40_final: drafts.cntt40_final
      ? drafts.cntt40_final.answers.filter((a) => a >= 0 && a <= 3).length
      : -1,
    inf201: drafts.inf201 ? drafts.inf201.answers.filter((a) => a >= 0 && a <= 3).length : -1,
  };

  const handleSignIn = () => {
    if (signInGuardRef.current) return;
    signInGuardRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setProfileError(null);
    // Call signInWithGoogle() synchronously inside the tap handler to preserve mobile gesture context.
    signInWithGoogle()
      .catch((err) => {
        console.error('Google Sign-In failed:', err);
        setAuthError(getReadableAuthError(err));
      })
      .finally(() => {
        signInGuardRef.current = false;
        setSigningIn(false);
      });
  };

  const handleSignInRedirect = () => {
    if (signInGuardRef.current) return;
    signInGuardRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setProfileError(null);
    signInWithGoogleRedirect().catch((err) => {
      console.error('Google Redirect Sign-In failed:', err);
      setAuthError(getReadableAuthError(err));
      signInGuardRef.current = false;
      setSigningIn(false);
    });
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleStartQuiz = async (
    fullName: string,
    studentCode: string,
    subjectId: SubjectId,
    resumeDraft: boolean
  ) => {
    if (!user || !user.email) return;
    const quota = quotasBySubject[subjectId];
    const subjectDraft = drafts[subjectId];

    if (!resumeDraft && !quota.canStart) {
      setProfileError(
        `Bạn đã dùng hết ${quota.used}/${quota.effectiveMax} lượt làm môn ${getSubjectMeta(subjectId).shortName}.`
      );
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setSaveWarning(null);
    const userPath = 'users';

    try {
      const docRef = doc(db, userPath, user.uid);
      const safeEmail = user.email.slice(0, FIELD_LIMITS.emailMax);
      const safePhoto =
        user.photoURL && user.photoURL.length <= FIELD_LIMITS.photoURLMax
          ? user.photoURL
          : undefined;

      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const updatePayload: Record<string, unknown> = {
          fullName,
          studentCode,
          updatedAt: serverTimestamp(),
        };
        if (safePhoto) updatePayload.photoURL = safePhoto;
        await updateDoc(docRef, updatePayload);
      } else {
        const createPayload: Record<string, unknown> = {
          ownerId: user.uid,
          email: safeEmail,
          fullName,
          studentCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (safePhoto) createPayload.photoURL = safePhoto;
        await setDoc(docRef, createPayload);
      }

      setProfile({
        ownerId: user.uid,
        email: safeEmail,
        fullName,
        studentCode,
        photoURL: safePhoto,
      });
    } catch (err) {
      console.error('Failed to save user profile:', err);
      setProfileError(
        'Không thể lưu thông tin sinh viên lên hệ thống. Vui lòng kiểm tra kết nối và thử lại.'
      );
      setSavingProfile(false);
      return;
    } finally {
      setSavingProfile(false);
    }

    autoSubmitGuardRef.current = false;
    setActiveSubjectId(subjectId);
    setActiveStudent({ fullName, studentCode });

    if (resumeDraft && subjectDraft) {
      setActiveAttemptNumber(subjectDraft.attemptNumber);
      setAnswers(subjectDraft.answers);
      setQuizStartedAtMs(subjectDraft.startedAtMs);
      setQuizEndsAtMs(subjectDraft.endsAtMs);
      setRemainingSeconds(Math.max(0, Math.floor((subjectDraft.endsAtMs - Date.now()) / 1000)));
    } else {
      const subjectMeta = getSubjectMeta(subjectId);
      const now = Date.now();
      const endsAt = now + subjectMeta.durationSeconds * 1000;
      const freshAnswers = new Array<number>(subjectMeta.questions.length).fill(-1);
      const nextAttemptNo = quota.used + 1;
      setActiveAttemptNumber(nextAttemptNo);
      setAnswers(freshAnswers);
      setQuizStartedAtMs(now);
      setQuizEndsAtMs(endsAt);
      setRemainingSeconds(subjectMeta.durationSeconds);
      const nextDraft: LocalQuizDraft = {
        subjectId,
        attemptNumber: nextAttemptNo,
        answers: freshAnswers,
        startedAtMs: now,
        endsAtMs: endsAt,
        fullName,
        studentCode,
      };
      setDrafts((prev) => ({ ...prev, [subjectId]: nextDraft }));
      writeDraft(user.uid, nextDraft);
    }

    setResultSubmission(null);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectAnswer = (questionIndex: number, optionIndex: number) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[questionIndex] = optionIndex;
      if (user && quizStartedAtMs && quizEndsAtMs) {
        const draft: LocalQuizDraft = {
          subjectId: activeSubjectId,
          attemptNumber: activeAttemptNumber,
          answers: next,
          startedAtMs: quizStartedAtMs,
          endsAtMs: quizEndsAtMs,
          fullName: activeStudent.fullName,
          studentCode: activeStudent.studentCode,
        };
        setDrafts((d) => ({ ...d, [activeSubjectId]: draft }));
        writeDraft(user.uid, draft);
      }
      return next;
    });
  };

  const submitQuiz = useCallback(
    async (autoSubmitted: boolean) => {
      if (!user || !user.email || submitting) return;
      setSubmitting(true);
      setSaveWarning(null);

      const graded = gradeQuiz(answers, activeSubjectId);
      const activeDurationMax = getSubjectMeta(activeSubjectId).durationSeconds;
      const now = Date.now();
      const elapsedSeconds = quizStartedAtMs
        ? Math.min(activeDurationMax, Math.max(0, Math.round((now - quizStartedAtMs) / 1000)))
        : 0;

      const submissionId = makeDocId('sub');
      const finalFullName = (
        activeStudent.fullName ||
        profile?.fullName ||
        user.displayName ||
        'Sinh viên'
      )
        .trim()
        .slice(0, FIELD_LIMITS.fullNameMax);
      const finalCode = (activeStudent.studentCode || profile?.studentCode || 'UNKNOWN')
        .trim()
        .toUpperCase()
        .slice(0, FIELD_LIMITS.studentCodeMax);
      const safeEmail = user.email.slice(0, FIELD_LIMITS.emailMax);

      const localResult: QuizSubmission = {
        id: submissionId,
        userId: user.uid,
        subjectId: activeSubjectId,
        attemptNumber: activeAttemptNumber,
        email: safeEmail,
        fullName: finalFullName,
        studentCode: finalCode,
        answers: graded.answers,
        totalQuestions: graded.totalQuestions,
        correctCount: graded.correctCount,
        wrongCount: graded.wrongCount,
        unansweredCount: graded.unansweredCount,
        score10: graded.score10,
        accuracyPercent: graded.accuracyPercent,
        durationSeconds: elapsedSeconds,
        autoSubmitted,
        createdAtMs: now,
      };

      const path = 'submissions';
      try {
        await setDoc(doc(db, path, submissionId), {
          userId: user.uid,
          subjectId: activeSubjectId,
          attemptNumber: activeAttemptNumber,
          email: safeEmail,
          fullName: finalFullName,
          studentCode: finalCode,
          answers: graded.answers,
          totalQuestions: graded.totalQuestions,
          correctCount: graded.correctCount,
          wrongCount: graded.wrongCount,
          unansweredCount: graded.unansweredCount,
          score10: graded.score10,
          accuracyPercent: graded.accuracyPercent,
          durationSeconds: elapsedSeconds,
          autoSubmitted,
          createdAt: serverTimestamp(),
        });
        setHistoryList((prev) => [localResult, ...prev]);
      } catch (err) {
        setSaveWarning(
          'Không thể lưu kết quả lên cơ sở dữ liệu đám mây do lỗi quyền truy cập hoặc kết nối. Điểm của bạn vẫn được hiển thị để xem lại.'
        );
        console.error('Failed to persist submission:', err);
      } finally {
        clearDraft(user.uid, activeSubjectId);
        setDrafts((prev) => ({ ...prev, [activeSubjectId]: null }));
        setQuizEndsAtMs(null);
        setQuizStartedAtMs(null);
        setResultSubmission(localResult);
        setResultBackView('home');
        setView('result');
        setSubmitting(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [
      activeAttemptNumber,
      activeStudent,
      activeSubjectId,
      answers,
      profile,
      quizStartedAtMs,
      submitting,
      user,
    ]
  );

  useEffect(() => {
    if (view !== 'quiz' || !quizEndsAtMs) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((quizEndsAtMs - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0 && !autoSubmitGuardRef.current) {
        autoSubmitGuardRef.current = true;
        void submitQuiz(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [view, quizEndsAtMs, submitQuiz]);

  const handleNavigate = (nextView: AppView) => {
    if (nextView === 'admin' && !isAdmin) return;
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (nextView === 'home' && user) {
      void Promise.all([loadSubjectSettings(), loadMyOverrides(user.uid), loadHistory(user.uid)]);
    } else if (nextView === 'history' && user) {
      void Promise.all([loadSubjectSettings(), loadMyOverrides(user.uid), loadHistory(user.uid)]);
    } else if (nextView === 'admin' && isAdmin) {
      void loadAdminData();
    }
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    if (!isAdmin) return;
    const path = 'submissions';
    try {
      await deleteDoc(doc(db, path, submissionId));
      setAdminList((prev) => prev.filter((item) => item.id !== submissionId));
      setHistoryList((prev) => prev.filter((item) => item.id !== submissionId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${path}/${submissionId}`);
    }
  };

  const handleSaveSubjectSetting = async (
    subjectId: SubjectId,
    defaultMaxAttempts: number,
    allowUnlimited: boolean
  ) => {
    if (!isAdmin || !user?.email) return;
    const path = 'subjectSettings';
    const clamped = Math.min(
      FIELD_LIMITS.maxDefaultAttempts,
      Math.max(FIELD_LIMITS.minDefaultAttempts, Math.round(defaultMaxAttempts))
    );
    try {
      const ref = doc(db, path, subjectId);
      const snap = await getDoc(ref);
      const payload = {
        subjectId,
        defaultMaxAttempts: clamped,
        allowUnlimited,
        updatedBy: user.email.slice(0, FIELD_LIMITS.emailMax),
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, {
          defaultMaxAttempts: clamped,
          allowUnlimited,
          updatedBy: payload.updatedBy,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, payload);
      }
      setSubjectSettings((prev) => ({
        ...prev,
        [subjectId]: {
          subjectId,
          defaultMaxAttempts: clamped,
          allowUnlimited,
          updatedBy: payload.updatedBy,
          updatedAtMs: Date.now(),
        },
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${path}/${subjectId}`);
    }
  };

  const handleUpdateAttemptOverride = async (
    target: {
      userId: string;
      subjectId: SubjectId;
      email: string;
      fullName: string;
      studentCode: string;
    },
    extraAttempts: number,
    unlockedUnlimited: boolean
  ) => {
    if (!isAdmin || !user?.email) return;
    const overrideId = `${target.userId}_${target.subjectId}`.slice(0, 128);
    const path = 'attemptOverrides';
    const clamped = Math.min(FIELD_LIMITS.maxExtraAttempts, Math.max(0, Math.round(extraAttempts)));
    try {
      const ref = doc(db, path, overrideId);
      const snap = await getDoc(ref);
      const updatedBy = user.email.slice(0, FIELD_LIMITS.emailMax);
      const baseFields = {
        email: target.email.slice(0, FIELD_LIMITS.emailMax),
        fullName: target.fullName.slice(0, FIELD_LIMITS.fullNameMax),
        studentCode: target.studentCode.slice(0, FIELD_LIMITS.studentCodeMax),
        extraAttempts: clamped,
        unlockedUnlimited,
        updatedBy,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, baseFields);
      } else {
        await setDoc(ref, {
          userId: target.userId,
          subjectId: target.subjectId,
          ...baseFields,
        });
      }

      const nextOverride: AttemptOverride = {
        id: overrideId,
        userId: target.userId,
        subjectId: target.subjectId,
        email: baseFields.email,
        fullName: baseFields.fullName,
        studentCode: baseFields.studentCode,
        extraAttempts: clamped,
        unlockedUnlimited,
        updatedBy,
        updatedAtMs: Date.now(),
      };

      setAllOverrides((prev) => {
        const exists = prev.some((o) => o.id === overrideId);
        return exists
          ? prev.map((o) => (o.id === overrideId ? nextOverride : o))
          : [nextOverride, ...prev];
      });
      if (target.userId === user.uid) {
        setMyOverrides((prev) => ({ ...prev, [target.subjectId]: nextOverride }));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${path}/${overrideId}`);
    }
  };

  const activeQuota = quotasBySubject[activeSubjectId];
  const resultQuota = resultSubmission ? quotasBySubject[resultSubmission.subjectId] : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB]">
      <Navbar
        currentView={view}
        user={user}
        isAdmin={isAdmin}
        isQuizActive={isQuizActive}
        authLoading={!authReady}
        signingIn={signingIn}
        onNavigate={handleNavigate}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <div className="flex-1">
        {view === 'home' && (
          <HomeView
            user={user}
            profile={profile}
            isAdmin={isAdmin}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={setSelectedSubjectId}
            quotasBySubject={quotasBySubject}
            draftCountBySubject={draftCountBySubject}
            authLoading={!authReady}
            signingIn={signingIn}
            authError={authError}
            profileError={profileError}
            savingProfile={savingProfile}
            onSignIn={handleSignIn}
            onSignInRedirect={handleSignInRedirect}
            onStartQuiz={handleStartQuiz}
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenHistory={() => handleNavigate('history')}
          />
        )}

        {view === 'quiz' && isQuizActive && (
          <QuizView
            subjectId={activeSubjectId}
            attemptNumber={activeAttemptNumber}
            maxAttemptsLabel={activeQuota.isUnlimited ? '∞' : String(activeQuota.effectiveMax)}
            studentName={activeStudent.fullName}
            studentCode={activeStudent.studentCode}
            answers={answers}
            remainingSeconds={remainingSeconds}
            submitting={submitting}
            onSelectAnswer={handleSelectAnswer}
            onRequestSubmit={() => void submitQuiz(false)}
          />
        )}

        {view === 'result' && resultSubmission && (
          <ResultView
            submission={resultSubmission}
            saveWarning={saveWarning}
            canRetake={resultBackView !== 'admin' && Boolean(resultQuota?.canStart)}
            remainingAttemptsLabel={
              resultQuota
                ? resultQuota.isUnlimited
                  ? '∞'
                  : `còn ${resultQuota.remaining} lượt`
                : undefined
            }
            backLabel={
              resultBackView === 'admin'
                ? 'Quay lại trang quản trị'
                : resultBackView === 'history'
                  ? 'Quay lại lịch sử'
                  : 'Về trang chủ'
            }
            onBack={() => {
              setSaveWarning(null);
              handleNavigate(resultBackView);
            }}
            onRetake={
              resultBackView !== 'admin' && resultQuota?.canStart
                ? () => {
                    setSaveWarning(null);
                    setSelectedSubjectId(resultSubmission.subjectId);
                    setView('home');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                : undefined
            }
          />
        )}

        {view === 'history' && user && (
          <HistoryView
            submissions={historyList}
            quotasBySubject={quotasBySubject}
            loading={historyLoading}
            error={historyError}
            onRefresh={() =>
              void Promise.all([
                loadSubjectSettings(),
                loadMyOverrides(user.uid),
                loadHistory(user.uid),
              ])
            }
            onSelectSubmission={(sub) => {
              setSaveWarning(null);
              setResultSubmission(sub);
              setResultBackView('history');
              setView('result');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoHome={() => handleNavigate('home')}
          />
        )}

        {view === 'admin' && isAdmin && (
          <AdminDashboardView
            submissions={adminList}
            subjectSettings={subjectSettings}
            attemptOverrides={allOverrides}
            loading={adminLoading}
            error={adminError}
            onRefresh={() => void loadAdminData()}
            onViewSubmission={(sub) => {
              setSaveWarning(null);
              setResultSubmission(sub);
              setResultBackView('admin');
              setView('result');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDeleteSubmission={handleDeleteSubmission}
            onSaveSubjectSetting={handleSaveSubjectSetting}
            onUpdateAttemptOverride={handleUpdateAttemptOverride}
          />
        )}
      </div>

      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>Hệ thống kiểm tra trắc nghiệm trực tuyến · CNTT 4.0 & Tin học 10 (INF201)</p>
          <p>Lưu trữ kết quả và phân quyền bảo mật qua Firebase</p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QuizApp />
    </ErrorBoundary>
  );
}
