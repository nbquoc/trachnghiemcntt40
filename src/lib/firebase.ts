import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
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

// Configure auth persistence eagerly on startup — NEVER await this inside a click handler,
// because awaiting before signInWithPopup breaks the synchronous tap gesture on mobile browsers.
void (async () => {
  const candidates = [
    browserLocalPersistence,
    browserSessionPersistence,
    inMemoryPersistence,
  ];
  for (const persistence of candidates) {
    try {
      await setPersistence(auth, persistence);
      return;
    } catch {
      // Try next persistence backend (important for restricted iframe/incognito storage)
    }
  }
})();

export interface AuthErrorDetail {
  code: string;
  message: string;
  showOpenInNewTab: boolean;
  suggestRedirect: boolean;
}

export interface BrowserEnvironment {
  isIframe: boolean;
  isMobile: boolean;
  isAndroid: boolean;
  isIOS: boolean;
  isInAppBrowser: boolean;
  inAppName: string | null;
}

export function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getBrowserEnvironment(): BrowserEnvironment {
  if (typeof navigator === 'undefined') {
    return {
      isIframe: false,
      isMobile: false,
      isAndroid: false,
      isIOS: false,
      isInAppBrowser: false,
      inAppName: null,
    };
  }
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isMobile = isAndroid || isIOS || /webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);

  let inAppName: string | null = null;
  if (/Zalo/i.test(ua)) inAppName = 'Zalo';
  else if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) inAppName = 'Facebook / Messenger';
  else if (/Instagram/i.test(ua)) inAppName = 'Instagram';
  else if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) inAppName = 'TikTok';
  else if (/Line\//i.test(ua)) inAppName = 'LINE';
  else if (/Telegram/i.test(ua)) inAppName = 'Telegram';
  else if (/\bwv\b/i.test(ua) && isAndroid) inAppName = 'trình duyệt nội bộ ứng dụng';
  else if (/GSA\//i.test(ua)) inAppName = 'ứng dụng Google';

  return {
    isIframe: isRunningInIframe(),
    isMobile,
    isAndroid,
    isIOS,
    isInAppBrowser: inAppName !== null,
    inAppName,
  };
}

export function buildAndroidChromeIntentUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const scheme = parsed.protocol.replace(':', '') || 'https';
    const pathAndQuery = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    return `intent://${pathAndQuery}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return url;
  }
}

export function getReadableAuthError(err: unknown): AuthErrorDetail {
  const rawObj = (typeof err === 'object' && err !== null ? err : {}) as {
    code?: unknown;
    message?: unknown;
  };
  const code = typeof rawObj.code === 'string' ? rawObj.code : 'auth/unknown';
  const rawMsg = typeof rawObj.message === 'string' ? rawObj.message : String(err);
  const env = getBrowserEnvironment();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const canSuggestRedirect = env.isMobile && !env.isIframe;

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message: canSuggestRedirect
          ? 'Trình duyệt trên điện thoại đang chặn cửa sổ bật lên (popup). Hãy bấm "Đăng nhập chuyển hướng" bên dưới để đăng nhập Google.'
          : 'Trình duyệt đang chặn cửa sổ bật lên (popup) đăng nhập Google. Hãy cho phép popup trên trình duyệt hoặc mở trang trong tab mới để đăng nhập.',
        showOpenInNewTab: !canSuggestRedirect,
        suggestRedirect: canSuggestRedirect,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: canSuggestRedirect
          ? 'Cửa sổ đăng nhập Google đã bị đóng hoặc treo trên điện thoại. Bạn hãy thử nút "Đăng nhập chuyển hướng" bên dưới.'
          : 'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất. Vui lòng bấm đăng nhập lại (hoặc mở trang trong tab mới nếu popup tự đóng).',
        showOpenInNewTab: env.isIframe,
        suggestRedirect: canSuggestRedirect,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'Yêu cầu đăng nhập trước đó đã bị hủy do bấm liên tiếp. Vui lòng chờ một giây và thử lại.',
        showOpenInNewTab: false,
        suggestRedirect: false,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Tên miền "${hostname}" chưa được cấp phép trong Firebase Authentication (Authorized domains). Hãy thêm tên miền này trong Firebase Console hoặc mở đúng đường dẫn ứng dụng.`,
        showOpenInNewTab: false,
        suggestRedirect: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Phương thức đăng nhập Google chưa được bật trong Firebase Console (Authentication → Sign-in method → Google).',
        showOpenInNewTab: false,
        suggestRedirect: false,
      };
    case 'auth/web-storage-unsupported':
    case 'auth/storage-unavailable':
      return {
        code,
        message:
          'Trình duyệt đang chặn bộ nhớ lưu trữ phiên đăng nhập (cookie/storage). Hãy mở trang bằng Chrome hoặc Safari (không dùng chế độ ẩn danh/trình duyệt nội bộ).',
        showOpenInNewTab: true,
        suggestRedirect: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Không thể kết nối máy chủ đăng nhập Google. Vui lòng kiểm tra kết nối mạng, tắt trình chặn quảng cáo hoặc thử mở trang bằng Chrome/Safari.',
        showOpenInNewTab: env.isIframe,
        suggestRedirect: false,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'Email này đã được đăng ký bằng phương thức đăng nhập khác. Vui lòng dùng đúng phương thức trước đó.',
        showOpenInNewTab: false,
        suggestRedirect: false,
      };
    case 'auth/user-disabled':
      return {
        code,
        message: 'Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.',
        showOpenInNewTab: false,
        suggestRedirect: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: env.isIframe
          ? 'Trình duyệt đang hạn chế xác thực Google trong khung xem trước (iframe). Vui lòng mở trang trong tab mới để đăng nhập Gmail.'
          : canSuggestRedirect
            ? 'Trình duyệt điện thoại gặp lỗi khi mở popup đăng nhập. Hãy bấm "Đăng nhập chuyển hướng" bên dưới hoặc mở trang bằng Chrome/Safari.'
            : `Lỗi nội bộ khi đăng nhập Google (${rawMsg}). Vui lòng thử lại.`,
        showOpenInNewTab: env.isIframe,
        suggestRedirect: canSuggestRedirect,
      };
    default:
      return {
        code,
        message: `Đăng nhập Google không thành công (${code}). ${
          env.isIframe
            ? 'Hãy thử mở trang trong tab mới rồi đăng nhập lại.'
            : canSuggestRedirect
              ? 'Hãy thử nút "Đăng nhập chuyển hướng" hoặc mở trang bằng Chrome/Safari.'
              : 'Vui lòng kiểm tra kết nối và thử lại.'
        }`,
        showOpenInNewTab: env.isIframe,
        suggestRedirect: canSuggestRedirect,
      };
  }
}

// MUST remain synchronous (no await before signInWithPopup) so mobile browsers preserve the tap gesture.
export function signInWithGoogle(): Promise<User> {
  return signInWithPopup(auth, googleProvider, browserPopupRedirectResolver).then(
    (credential) => credential.user
  );
}

// Synchronous redirect fallback for top-level mobile browsers where popups/Custom Tabs show a blank page.
export function signInWithGoogleRedirect(): Promise<void> {
  return signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  if (isRunningInIframe()) return null;
  const result = await getRedirectResult(auth, browserPopupRedirectResolver);
  return result?.user ?? null;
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
