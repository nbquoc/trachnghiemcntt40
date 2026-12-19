import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const ADMIN_EMAIL = 'quocnb3@fpt.edu.vn';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
auth.languageCode = 'vi';

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface AuthErrorDetail {
  code: string;
  message: string;
  showOpenInNewTab: boolean;
}

let persistenceReady = false;
async function ensureAuthPersistence(): Promise<void> {
  if (persistenceReady) return;
  const candidates = [
    browserLocalPersistence,
    browserSessionPersistence,
    inMemoryPersistence,
  ];
  for (const persistence of candidates) {
    try {
      await setPersistence(auth, persistence);
      persistenceReady = true;
      return;
    } catch {
      // Try next persistence backend (important for restricted iframe/incognito storage)
    }
  }
}

export function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getReadableAuthError(err: unknown): AuthErrorDetail {
  const rawObj = (typeof err === 'object' && err !== null ? err : {}) as {
    code?: unknown;
    message?: unknown;
  };
  const code = typeof rawObj.code === 'string' ? rawObj.code : 'auth/unknown';
  const rawMsg = typeof rawObj.message === 'string' ? rawObj.message : String(err);
  const inIframe = isRunningInIframe();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Trình duyệt đang chặn cửa sổ bật lên (popup) đăng nhập Google. Hãy cho phép popup trên trình duyệt hoặc mở trang trong tab mới để đăng nhập.',
        showOpenInNewTab: true,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất. Vui lòng bấm đăng nhập lại (hoặc mở trang trong tab mới nếu popup tự đóng).',
        showOpenInNewTab: inIframe,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'Yêu cầu đăng nhập trước đó đã bị hủy do bấm liên tiếp. Vui lòng chờ một giây và thử lại.',
        showOpenInNewTab: false,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Tên miền "${hostname}" chưa được cấp phép trong Firebase Authentication (Authorized domains). Hãy thêm tên miền này trong Firebase Console hoặc mở đúng đường dẫn ứng dụng.`,
        showOpenInNewTab: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Phương thức đăng nhập Google chưa được bật trong Firebase Console (Authentication → Sign-in method → Google).',
        showOpenInNewTab: false,
      };
    case 'auth/web-storage-unsupported':
    case 'auth/storage-unavailable':
      return {
        code,
        message:
          'Trình duyệt hoặc khung xem trước đang chặn bộ nhớ lưu trữ phiên đăng nhập (cookie/storage bên thứ ba). Hãy mở trang trong tab mới để đăng nhập.',
        showOpenInNewTab: true,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Không thể kết nối máy chủ đăng nhập Google. Vui lòng kiểm tra kết nối mạng, tắt trình chặn quảng cáo hoặc thử mở trang trong tab mới.',
        showOpenInNewTab: inIframe,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'Email này đã được đăng ký bằng phương thức đăng nhập khác. Vui lòng dùng đúng phương thức trước đó.',
        showOpenInNewTab: false,
      };
    case 'auth/user-disabled':
      return {
        code,
        message: 'Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.',
        showOpenInNewTab: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: inIframe
          ? 'Trình duyệt đang hạn chế xác thực Google trong khung xem trước (iframe). Vui lòng mở trang trong tab mới để đăng nhập Gmail.'
          : `Lỗi nội bộ khi đăng nhập Google (${rawMsg}). Vui lòng thử lại.`,
        showOpenInNewTab: inIframe,
      };
    default:
      return {
        code,
        message: `Đăng nhập Google không thành công (${code}). ${
          inIframe
            ? 'Hãy thử mở trang trong tab mới rồi đăng nhập lại.'
            : 'Vui lòng kiểm tra kết nối và thử lại.'
        }`,
        showOpenInNewTab: inIframe,
      };
  }
}

export async function signInWithGoogle(): Promise<User> {
  await ensureAuthPersistence();
  const credential = await signInWithPopup(
    auth,
    googleProvider,
    browserPopupRedirectResolver
  );
  return credential.user;
}

export function isAdminUser(email?: string | null, emailVerified?: boolean | null): boolean {
  return Boolean(
    email &&
      emailVerified === true &&
      email.trim().toLowerCase() === ADMIN_EMAIL
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
