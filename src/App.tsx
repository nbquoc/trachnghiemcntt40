import { useCallback, useEffect, useRef, useState } from 'react';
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
import { questionsData, QUIZ_DURATION_SECONDS } from './data/questions';
import {
  auth,
  AuthErrorDetail,
  db,
  getReadableAuthError,
  handleFirestoreError,
  isAdminUser,
  OperationType,
  signInWithGoogle,
  testConnection,
} from './lib/firebase';
import { FIELD_LIMITS, gradeQuiz, normalizeAnswersList } from './lib/validation';
import { AppView, QuizSubmission, UserProfile } from './types/quiz';

interface LocalQuizDraft {
  answers: number[];
  startedAtMs: number;
  endsAtMs: number;
  fullName: string;
  studentCode: string;
}

const getDraftKey = (uid: string) => `cntt40_draft_${uid}`;

function readDraft(uid: string): LocalQuizDraft | null {
  try {
    const raw = window.localStorage.getItem(getDraftKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalQuizDraft;
    if (!Array.isArray(parsed.answers) || typeof parsed.endsAtMs !== 'number') {
      return null;
    }
    if (parsed.endsAtMs <= Date.now()) {
      window.localStorage.removeItem(getDraftKey(uid));
      return null;
    }
    return {
      ...parsed,
      answers: normalizeAnswersList(parsed.answers),
    };
  } catch {
    return null;
  }
}

function writeDraft(uid: string, draft: LocalQuizDraft): void {
  try {
    window.localStorage.setItem(getDraftKey(uid), JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

function clearDraft(uid: string): void {
  try {
    window.localStorage.removeItem(getDraftKey(uid));
  } catch {
    // ignore
  }
}

function parseSubmissionDoc(id: string, data: Record<string, unknown>): QuizSubmission {
  const rawCreatedAt = data.createdAt;
  let createdAtMs = Date.now();
  if (rawCreatedAt instanceof Timestamp) {
    createdAtMs = rawCreatedAt.toMillis();
  } else if (typeof rawCreatedAt === 'number') {
    createdAtMs = rawCreatedAt;
  }

  return {
    id,
    userId: String(data.userId ?? ''),
    email: String(data.email ?? ''),
    fullName: String(data.fullName ?? ''),
    studentCode: String(data.studentCode ?? ''),
    answers: Array.isArray(data.answers)
      ? normalizeAnswersList(data.answers.map((v) => Number(v)))
      : new Array<number>(questionsData.length).fill(-1),
    totalQuestions: Number(data.totalQuestions ?? questionsData.length),
    correctCount: Number(data.correctCount ?? 0),
    wrongCount: Number(data.wrongCount ?? 0),
    unansweredCount: Number(data.unansweredCount ?? 0),
    score10: Number(data.score10 ?? 0),
    accuracyPercent: Number(data.accuracyPercent ?? 0),
    durationSeconds: Number(data.durationSeconds ?? 0),
    autoSubmitted: Boolean(data.autoSubmitted),
    createdAtMs,
  };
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
  const [activeStudent, setActiveStudent] = useState({ fullName: '', studentCode: '' });
  const [answers, setAnswers] = useState<number[]>(() =>
    new Array<number>(questionsData.length).fill(-1)
  );
  const [quizStartedAtMs, setQuizStartedAtMs] = useState<number | null>(null);
  const [quizEndsAtMs, setQuizEndsAtMs] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(QUIZ_DURATION_SECONDS);
  const [submitting, setSubmitting] = useState(false);

  const [savedDraft, setSavedDraft] = useState<LocalQuizDraft | null>(null);
  const [resultSubmission, setResultSubmission] = useState<QuizSubmission | null>(null);
  const [resultBackView, setResultBackView] = useState<AppView>('home');
  const [saveWarning, setSaveWarning] = useState<string | null>(null);

  const [historyList, setHistoryList] = useState<QuizSubmission[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [adminList, setAdminList] = useState<QuizSubmission[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const autoSubmitGuardRef = useRef(false);
  const isAdmin = isAdminUser(user?.email, user?.emailVerified);
  const isQuizActive = quizEndsAtMs !== null && quizStartedAtMs !== null;

  // Startup connectivity probe
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        setProfile(null);
        setSavedDraft(null);
        setHistoryList([]);
        setAdminList([]);
        setQuizEndsAtMs(null);
        setQuizStartedAtMs(null);
        setResultSubmission(null);
        setView('home');
        setAuthReady(true);
        return;
      }

      const draft = readDraft(nextUser.uid);
      setSavedDraft(draft);

      const userPath = 'users';
      try {
        const snap = await getDoc(doc(db, userPath, nextUser.uid));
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
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setHistoryLoading(true);
    setHistoryError(null);
    const path = 'submissions';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => parseSubmissionDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      setHistoryList(rows);
    } catch (err) {
      setHistoryError('Không thể tải lịch sử bài làm. Vui lòng thử lại sau.');
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setHistoryLoading(false);
    }
  }, [user]);

  const loadAdminSubmissions = useCallback(async () => {
    if (!user || !isAdmin) return;
    setAdminLoading(true);
    setAdminError(null);
    const path = 'submissions';
    try {
      const q = query(collection(db, path), limit(300));
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => parseSubmissionDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      setAdminList(rows);
    } catch (err) {
      setAdminError('Không thể tải danh sách kết quả sinh viên. Vui lòng kiểm tra quyền quản trị.');
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setAdminLoading(false);
    }
  }, [user, isAdmin]);

  const handleSignIn = async () => {
    if (signInGuardRef.current) return;
    signInGuardRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setProfileError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      setAuthError(getReadableAuthError(err));
    } finally {
      signInGuardRef.current = false;
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleStartQuiz = async (fullName: string, studentCode: string, resumeDraft: boolean) => {
    if (!user || !user.email) return;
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
    setActiveStudent({ fullName, studentCode });

    if (resumeDraft && savedDraft) {
      setAnswers(savedDraft.answers);
      setQuizStartedAtMs(savedDraft.startedAtMs);
      setQuizEndsAtMs(savedDraft.endsAtMs);
      setRemainingSeconds(Math.max(0, Math.floor((savedDraft.endsAtMs - Date.now()) / 1000)));
    } else {
      const now = Date.now();
      const endsAt = now + QUIZ_DURATION_SECONDS * 1000;
      const freshAnswers = new Array<number>(questionsData.length).fill(-1);
      setAnswers(freshAnswers);
      setQuizStartedAtMs(now);
      setQuizEndsAtMs(endsAt);
      setRemainingSeconds(QUIZ_DURATION_SECONDS);
      const nextDraft: LocalQuizDraft = {
        answers: freshAnswers,
        startedAtMs: now,
        endsAtMs: endsAt,
        fullName,
        studentCode,
      };
      setSavedDraft(nextDraft);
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
          answers: next,
          startedAtMs: quizStartedAtMs,
          endsAtMs: quizEndsAtMs,
          fullName: activeStudent.fullName,
          studentCode: activeStudent.studentCode,
        };
        setSavedDraft(draft);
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

      const graded = gradeQuiz(answers);
      const now = Date.now();
      const elapsedSeconds = quizStartedAtMs
        ? Math.min(QUIZ_DURATION_SECONDS, Math.max(0, Math.round((now - quizStartedAtMs) / 1000)))
        : 0;

      const submissionId = makeDocId('sub');
      const finalFullName = (activeStudent.fullName || profile?.fullName || user.displayName || 'Sinh viên')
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
      } catch (err) {
        setSaveWarning(
          'Không thể lưu kết quả lên cơ sở dữ liệu đám mây do lỗi quyền truy cập hoặc kết nối. Điểm của bạn vẫn được hiển thị để xem lại.'
        );
        console.error('Failed to persist submission:', err);
      } finally {
        clearDraft(user.uid);
        setSavedDraft(null);
        setQuizEndsAtMs(null);
        setQuizStartedAtMs(null);
        setResultSubmission(localResult);
        setResultBackView('home');
        setView('result');
        setSubmitting(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeStudent, answers, profile, quizStartedAtMs, submitting, user]
  );

  // Countdown timer ticker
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
    if (nextView === 'history' && user) {
      void loadHistory();
    } else if (nextView === 'admin' && isAdmin) {
      void loadAdminSubmissions();
    }
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    if (!isAdmin) return;
    const path = 'submissions';
    try {
      await deleteDoc(doc(db, path, submissionId));
      setAdminList((prev) => prev.filter((item) => item.id !== submissionId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${path}/${submissionId}`);
    }
  };

  const draftAnsweredCount = savedDraft
    ? savedDraft.answers.filter((a) => a >= 0 && a <= 3).length
    : 0;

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
            hasDraft={Boolean(savedDraft)}
            draftAnsweredCount={draftAnsweredCount}
            authLoading={!authReady}
            signingIn={signingIn}
            authError={authError}
            profileError={profileError}
            savingProfile={savingProfile}
            onSignIn={handleSignIn}
            onStartQuiz={handleStartQuiz}
            onOpenAdmin={() => handleNavigate('admin')}
          />
        )}

        {view === 'quiz' && isQuizActive && (
          <QuizView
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
              resultBackView !== 'admin'
                ? () => {
                    setSaveWarning(null);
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
            loading={historyLoading}
            error={historyError}
            onRefresh={() => void loadHistory()}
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
            loading={adminLoading}
            error={adminError}
            onRefresh={() => void loadAdminSubmissions()}
            onViewSubmission={(sub) => {
              setSaveWarning(null);
              setResultSubmission(sub);
              setResultBackView('admin');
              setView('result');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDeleteSubmission={handleDeleteSubmission}
          />
        )}
      </div>

      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>CNTT 4.0 · Hệ thống kiểm tra trắc nghiệm trực tuyến 50 câu</p>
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
