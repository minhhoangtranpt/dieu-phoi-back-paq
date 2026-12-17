// ============================================================================
// Lõi dùng chung & đồng bộ dữ liệu (common.js)
// Phiên bản tập trung: Chỉ Dịch xuôi (không phân biệt T1/T2) & Điều phối viên
// ============================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  collection,
  getDocs,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  setDoc,
  deleteDoc,
  serverTimestamp
};

// ============================================================================
// 1. CẤU HÌNH KẾT NỐI MÁY CHỦ DỮ LIỆU
// ============================================================================
export const MANUAL_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDTcb9gUB0bNRe9EKXhk0pTdc_gLlJe4l8",
  authDomain: "chuyen-ngu-back-paq.firebaseapp.com",
  projectId: "chuyen-ngu-back-paq",
  storageBucket: "chuyen-ngu-back-paq.firebasestorage.app",
  messagingSenderId: "265825247311",
  appId: "1:265825247311:web:a4c1c38e2bec1ba82e0a3a",
  measurementId: "G-FYMM0VVRYS"
};

export const appId = typeof __app_id !== 'undefined' ? __app_id : 'chuyen-ngu-back-paq';
export const firebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : MANUAL_FIREBASE_CONFIG;

// Chuẩn hóa vai trò: chỉ giữ Điều phối viên và Dịch giả xuôi (tương thích tài khoản cũ)
export function normalizeRole(role, email = '') {
  if (email) {
    return isAllowedCoordinatorEmail(email) ? 'coordinator' : 'forward';
  }
  if (role === 'coordinator' || role === 't12') return 'coordinator';
  return 'forward';
}

export const ROLE_PAGES = {
  coordinator: './coordinator.html',
  forward: './forward.html'
};

export const ROLE_LABELS = {
  coordinator: 'Điều phối viên',
  forward: 'Dịch giả xuôi'
};

// Danh sách Email mặc định DUY NHẤT được phép có quyền Điều phối viên
export const ALLOWED_COORDINATOR_EMAILS = [
  'hoangtran1483@gmail.com',
  'nghiencuukhoahoc.ltv@gmail.com'
];

export function isAllowedCoordinatorEmail(email) {
  return ALLOWED_COORDINATOR_EMAILS.includes(String(email || '').trim().toLowerCase());
}

export const DEFAULT_SOURCE_ITEMS = [
  { id: 'TITLE', group: 'A', groupLabel: 'Tiêu đề & Hướng dẫn', source: 'Back pain attitudes questionnaire - 10 item' },
  { id: 'INST_1', group: 'A', groupLabel: 'Tiêu đề & Hướng dẫn', source: 'Please answer all questions' },
  { id: 'INST_2', group: 'A', groupLabel: 'Tiêu đề & Hướng dẫn', source: 'Mark your answers like this ☑' },
  { id: 'INST_3', group: 'A', groupLabel: 'Tiêu đề & Hướng dẫn', source: 'If you make a mistake, do this ☒ then tick the correct response ☑' },
  { id: 'SCALE_PROMPT', group: 'A', groupLabel: 'Tiêu đề & Hướng dẫn', source: 'Please rate each statement as:' },
  { id: 'SCALE_1', group: 'B', groupLabel: 'Thang đo 5 mức độ', source: 'False' },
  { id: 'SCALE_2', group: 'B', groupLabel: 'Thang đo 5 mức độ', source: 'Possibly false' },
  { id: 'SCALE_3', group: 'B', groupLabel: 'Thang đo 5 mức độ', source: 'Unsure' },
  { id: 'SCALE_4', group: 'B', groupLabel: 'Thang đo 5 mức độ', source: 'Possibly true' },
  { id: 'SCALE_5', group: 'B', groupLabel: 'Thang đo 5 mức độ', source: 'True' },
  { id: 'SEC_1', group: 'C', groupLabel: 'Các phần & 10 mục', source: 'These questions are about your own back' },
  { id: 'ITEM_1', group: 'C', groupLabel: 'Các phần & 10 mục', source: '1. It is easy to injure your back' },
  { id: 'ITEM_2', group: 'C', groupLabel: 'Các phần & 10 mục', source: '2. You could injure your back if you are not careful' },
  { id: 'SEC_2', group: 'C', groupLabel: 'Các phần & 10 mục', source: 'These questions are about back pain in general' },
  { id: 'ITEM_3', group: 'C', groupLabel: 'Các phần & 10 mục', source: '3. Back pain means that you have injured your back' },
  { id: 'ITEM_4', group: 'C', groupLabel: 'Các phần & 10 mục', source: '4. A twinge in your back can be the first sign of a serious injury' },
  { id: 'SEC_3', group: 'C', groupLabel: 'Các phần & 10 mục', source: 'These questions are about what you should do if you have back pain' },
  { id: 'ITEM_5', group: 'C', groupLabel: 'Các phần & 10 mục', source: '5. If you have back pain you should avoid exercise' },
  { id: 'ITEM_6', group: 'C', groupLabel: 'Các phần & 10 mục', source: '6. If you have back pain you should try to stay active' },
  { id: 'SEC_4', group: 'C', groupLabel: 'Các phần & 10 mục', source: 'These questions are about recovering from back pain' },
  { id: 'ITEM_7', group: 'C', groupLabel: 'Các phần & 10 mục', source: '7. Focussing on things other than your back helps you to recover from back pain' },
  { id: 'ITEM_8', group: 'C', groupLabel: 'Các phần & 10 mục', source: '8. Expecting your back pain to get better helps you to recover from back pain' },
  { id: 'ITEM_9', group: 'C', groupLabel: 'Các phần & 10 mục', source: '9. Once you have had back pain there is always a weakness' },
  { id: 'ITEM_10', group: 'C', groupLabel: 'Các phần & 10 mục', source: '10. There is a high chance that an episode of back pain will not resolve' }
];

// ============================================================================
// 2. BIẾN KẾT NỐI, THAM CHIẾU DỮ LIỆU & TRẠNG THÁI CHUNG
// ============================================================================
let app = null;
let auth = null;
let db = null;
let fbUser = null;
let isCloudConnected = false;
let activeUnsubscribers = [];
let currentPageKey = 'forward';
let currentRenderCallback = () => {};
let currentSubmittedModalFilterKey = 'ALL';
let pendingProfileUser = null;
let pendingAllAccounts = [];
let autoSaveTimer = null;
let isAutoSaving = false;
let hasQueuedAutoSave = false;

export function getAuthInstance() { return auth; }
export function getDbInstance() { return db; }
export function getFbUser() { return fbUser; }
export function isCloudReady() { return Boolean(isCloudConnected && db && fbUser); }
export function triggerRender() {
  if (typeof currentRenderCallback === 'function') currentRenderCallback();
}

export function getAccountsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_accounts');
}
export function getAccountDoc(id) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_accounts', id);
}
export function getItemsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_items');
}
export function getItemDoc(itemId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_items', itemId);
}
export function getForwardDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_forward_drafts');
}
export function getForwardDraftDoc(translatorKey) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_forward_drafts', translatorKey);
}
export function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
}
export function getSubmissionHistoryDoc(versionId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history', versionId);
}

export function createEmptyItemsMap() {
  const map = {};
  DEFAULT_SOURCE_ITEMS.forEach((item, idx) => {
    map[item.id] = {
      id: item.id,
      order: idx,
      group: item.group,
      groupLabel: item.groupLabel,
      source: item.source
    };
  });
  return map;
}

export const state = {
  currentUser: null,
  activeTab: 'overview',
  filterGroup: 'ALL',
  searchQuery: '',
  currentItemIndex: 0,
  accounts: [],
  items: createEmptyItemsMap(),
  forwardDraftsByUser: {},
  forwardSubmissions: [],
  itemDrafts: {}
};

export function isCoordinatorUser() {
  const email = (fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '';
  return Boolean(state.currentUser && isAllowedCoordinatorEmail(email));
}

export function getMyTranslatorKey() {
  if (state.currentUser && state.currentUser.id) return state.currentUser.id;
  if (fbUser && fbUser.uid) return fbUser.uid;
  return '';
}

export function sortAccountsList(list) {
  return [...list].sort((a, b) => {
    const ra = isAllowedCoordinatorEmail(a.email) ? 0 : 1;
    const rb = isAllowedCoordinatorEmail(b.email) ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), 'vi');
  });
}

// Chuyển học hàm/học vị sang dạng viết tắt có dấu chấm (VD: "Phó Giáo sư (PGS.TS)" -> "PGS.TS.")
export function getDegreeAbbreviation(degree) {
  const raw = String(degree || '').trim();
  if (!raw) return '';
  const match = raw.match(/\(([^)]+)\)/);
  const abbr = (match ? match[1] : raw).trim();
  if (!abbr) return '';
  return abbr.endsWith('.') ? abbr : `${abbr}.`;
}

// Ghép học hàm/học vị vào trước họ tên nếu có (VD: "PGS.TS. Nguyễn Văn A")
export function formatFullNameWithDegree(name, degree = '') {
  const cleanName = String(name || '').trim();
  if (!cleanName) return '';
  const abbr = getDegreeAbbreviation(degree);
  if (!abbr) return cleanName;
  if (cleanName.toLowerCase().startsWith(abbr.toLowerCase())) {
    return cleanName;
  }
  return `${abbr} ${cleanName}`;
}

// Lấy tên hiển thị kèm học hàm/học vị cho một bản dịch đã gửi (tự tra cứu hồ sơ nếu bản cũ chưa lưu sẵn)
export function getSubmissionDisplayName(sub) {
  if (!sub) return 'Người dịch xuôi';
  const baseName = String(sub.submittedBy || '').trim();
  let degree = sub.submittedByDegree || '';
  if (!degree) {
    const emailLower = String(sub.submittedByEmail || '').trim().toLowerCase();
    const matchedAcc = state.accounts.find(a =>
      (sub.translatorKey && a.id === sub.translatorKey) ||
      (emailLower && String(a.email || '').trim().toLowerCase() === emailLower)
    );
    if (matchedAcc && matchedAcc.degree) {
      degree = matchedAcc.degree;
    }
  }
  return formatFullNameWithDegree(baseName, degree) || sub.submittedByEmail || 'Người dịch xuôi';
}

// ============================================================================
// 3. XÁC THỰC, ĐĂNG NHẬP GOOGLE & LẮNG NGHE DỮ LIỆU THỜI GIAN THỰC
// ============================================================================
export function hideLoadingScreen() {
  const loader = document.getElementById('loading-screen');
  if (loader) loader.classList.add('hidden');
}

export function showLoginScreen(errorMessage = '') {
  hideLoadingScreen();
  pendingProfileUser = null;
  const setupEl = document.getElementById('profile-setup-screen');
  if (setupEl) setupEl.classList.add('hidden');
  const workEl = document.getElementById('workspace-wrapper');
  if (workEl) workEl.classList.add('hidden');
  const loginEl = document.getElementById('login-screen');
  if (loginEl) loginEl.classList.remove('hidden');

  const btn = document.getElementById('google-login-btn');
  const btnText = document.getElementById('google-login-btn-text');
  if (btn) btn.disabled = false;
  if (btnText) btnText.textContent = 'Đăng nhập bằng Google';

  const errBox = document.getElementById('login-error');
  if (errBox) {
    if (errorMessage) {
      errBox.textContent = errorMessage;
      errBox.classList.remove('hidden');
    } else {
      errBox.classList.add('hidden');
    }
  }
}

export function showProfileSetupScreen(profileDraft) {
  hideLoadingScreen();
  pendingProfileUser = profileDraft;
  const loginEl = document.getElementById('login-screen');
  if (loginEl) loginEl.classList.add('hidden');
  const workEl = document.getElementById('workspace-wrapper');
  if (workEl) workEl.classList.add('hidden');

  const setupEl = document.getElementById('profile-setup-screen');
  if (setupEl) setupEl.classList.remove('hidden');

  const emailEl = document.getElementById('setup-email');
  if (emailEl) emailEl.value = (profileDraft && profileDraft.email) || '';

  const nameEl = document.getElementById('setup-name');
  if (nameEl) {
    nameEl.value = (profileDraft && profileDraft.name) || '';
    setTimeout(() => nameEl.focus(), 50);
  }

  const degreeEl = document.getElementById('setup-degree');
  if (degreeEl) {
    degreeEl.value = (profileDraft && profileDraft.degree) || '';
  }

  const errEl = document.getElementById('setup-error');
  if (errEl) errEl.classList.add('hidden');

  const btnEl = document.getElementById('setup-submit-btn');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.textContent = 'Xác nhận & Bắt đầu dịch';
  }
}

export function showWorkspace() {
  hideLoadingScreen();
  const loginEl = document.getElementById('login-screen');
  if (loginEl) loginEl.classList.add('hidden');
  const setupEl = document.getElementById('profile-setup-screen');
  if (setupEl) setupEl.classList.add('hidden');
  const workEl = document.getElementById('workspace-wrapper');
  if (workEl) workEl.classList.remove('hidden');
  updateHeaderUserBar();
  triggerRender();
}

export function updateHeaderUserBar() {
  const nameEl = document.getElementById('user-display-name');
  if (!nameEl || !state.currentUser) return;
  const email = (fbUser && fbUser.email) || state.currentUser.email || '';
  const displayName = formatFullNameWithDegree(state.currentUser.name, state.currentUser.degree) || email || '—';
  nameEl.innerHTML = `
    <div class="text-xs font-bold text-sky-950 leading-tight">${escapeHtml(displayName)}</div>
    ${email ? `<div class="text-[11px] font-mono text-sky-700 leading-tight">${escapeHtml(email)}</div>` : ''}
  `;
}

export function stopRealtimeListeners() {
  activeUnsubscribers.forEach(fn => {
    try { fn(); } catch (_) {}
  });
  activeUnsubscribers = [];
}

function formatGoogleAuthError(err) {
  if (!err || !err.code) return 'Đăng nhập bằng Google thất bại. Vui lòng thử lại.';
  switch (err.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập bằng Google chưa được kích hoạt trên hệ thống.';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép đăng nhập.';
    case 'auth/network-request-failed':
      return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
    default:
      return `Đăng nhập bằng Google thất bại (${err.code}).`;
  }
}

export async function handleGoogleLogin() {
  const errBox = document.getElementById('login-error');
  const btn = document.getElementById('google-login-btn');
  const btnText = document.getElementById('google-login-btn-text');

  if (!auth) {
    showLoginScreen('Chưa kết nối được hệ thống xác thực.');
    return;
  }

  if (errBox) errBox.classList.add('hidden');
  if (btn) btn.disabled = true;
  if (btnText) btnText.textContent = 'Đang kết nối Google...';

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    console.error('Google login error:', err);
    if (err.code === 'auth/popup-blocked') {
      try {
        await signInWithRedirect(auth, provider);
        return;
      } catch (redirErr) {
        console.error('Google redirect login error:', redirErr);
        showLoginScreen(formatGoogleAuthError(redirErr));
      }
    } else {
      showLoginScreen(formatGoogleAuthError(err));
    }
  }
}

export function initPageAuth(pageKey, renderCallback) {
  currentPageKey = pageKey || 'forward';
  currentRenderCallback = typeof renderCallback === 'function' ? renderCallback : () => {};

  if (!firebaseConfig || !firebaseConfig.apiKey) {
    isCloudConnected = false;
    const notice = document.getElementById('firebase-config-notice');
    if (notice) notice.classList.remove('hidden');
    showLoginScreen();
    return;
  }

  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    isCloudConnected = true;

    getRedirectResult(auth).catch((err) => {
      console.error('Google redirect result error:', err);
      showLoginScreen(formatGoogleAuthError(err));
    });

    let resolvedFirstAuth = false;
    const fallbackTimer = setTimeout(() => {
      if (!resolvedFirstAuth) showLoginScreen();
    }, 6000);

    onAuthStateChanged(auth, async (user) => {
      resolvedFirstAuth = true;
      clearTimeout(fallbackTimer);

      if (!user || user.isAnonymous) {
        if (user && user.isAnonymous) {
          try { await signOut(auth); } catch (_) {}
        }
        fbUser = null;
        state.currentUser = null;
        stopRealtimeListeners();
        showLoginScreen();
        return;
      }

      fbUser = user;
      try {
        await resolveUserProfileAndRoute(user);
      } catch (err) {
        console.error('Lỗi tải hồ sơ người dùng:', err);
        showLoginScreen('Không thể đọc dữ liệu phân quyền từ hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
      }
    });
  } catch (err) {
    console.error('Lỗi khởi tạo hệ thống:', err);
    isCloudConnected = false;
    showLoginScreen();
  }
}

async function resolveUserProfileAndRoute(user) {
  const emailLower = (user.email || '').trim().toLowerCase();
  const isAllowedCoordinator = isAllowedCoordinatorEmail(emailLower);
  const snap = await getDocs(getAccountsCol());
  const allAccounts = [];
  snap.forEach(d => allAccounts.push({ id: d.id, ...d.data() }));

  let matched = allAccounts.find(
    a => a.id === user.uid || a.authUid === user.uid || (a.email && a.email.trim().toLowerCase() === emailLower)
  );

  if (currentPageKey === 'coordinator') {
    // Khóa cứng: CHỈ 2 email điều phối viên mặc định mới được vào trang Điều phối viên
    if (!isAllowedCoordinator) {
      await signOut(auth);
      showLoginScreen('Tài khoản Google này không có quyền Điều phối viên.');
      return;
    }

    if (!matched) {
      matched = {
        id: user.uid,
        authUid: user.uid,
        email: emailLower,
        role: 'coordinator',
        name: user.displayName || emailLower.split('@')[0] || 'Điều phối viên',
        degree: '',
        specialty: '',
        org: '',
        profileCompleted: true
      };
      await setDoc(getAccountDoc(user.uid), matched, { merge: true });
      allAccounts.push(matched);
    } else if (matched.role !== 'coordinator') {
      matched.role = 'coordinator';
      matched.authUid = user.uid;
      matched.profileCompleted = true;
      await setDoc(getAccountDoc(matched.id), {
        role: 'coordinator',
        authUid: user.uid,
        profileCompleted: true
      }, { merge: true });
    }
  } else {
    // Trang Dịch xuôi: mọi tài khoản ngoài danh sách điều phối viên đều là Dịch giả xuôi
    if (!matched) {
      pendingAllAccounts = allAccounts;
      showProfileSetupScreen({
        id: user.uid,
        authUid: user.uid,
        email: emailLower,
        role: isAllowedCoordinator ? 'coordinator' : 'forward',
        name: user.displayName || '',
        degree: '',
        specialty: '',
        org: '',
        profileCompleted: false
      });
      return;
    }

    // Nếu tài khoản khác vô tình có role coordinator trong DB thì hạ về forward
    if (!isAllowedCoordinator && (matched.role === 'coordinator' || matched.role === 't12')) {
      matched.role = 'forward';
      try {
        await setDoc(getAccountDoc(matched.id), { role: 'forward' }, { merge: true });
      } catch (_) {}
    }

    if (matched.profileCompleted === false || !String(matched.name || '').trim()) {
      pendingAllAccounts = allAccounts;
      showProfileSetupScreen({
        ...matched,
        role: isAllowedCoordinator ? 'coordinator' : 'forward',
        authUid: user.uid,
        email: emailLower
      });
      return;
    }
  }

  if (matched.authUid !== user.uid) {
    matched.authUid = user.uid;
    try {
      await setDoc(getAccountDoc(matched.id), { authUid: user.uid }, { merge: true });
    } catch (_) {}
  }

  state.accounts = sortAccountsList(allAccounts);
  state.currentUser = matched;
  state.activeTab = currentPageKey === 'coordinator' ? 'overview' : 'forward';
  state.filterGroup = 'ALL';
  state.searchQuery = '';
  state.currentItemIndex = 0;

  startRealtimeListeners();
  showWorkspace();
}

export async function handleProfileSetupSubmit(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!fbUser || !pendingProfileUser) {
    showLoginScreen('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    return;
  }

  const nameEl = document.getElementById('setup-name');
  const degreeEl = document.getElementById('setup-degree');
  const errEl = document.getElementById('setup-error');
  const btnEl = document.getElementById('setup-submit-btn');
  const fullName = (nameEl ? nameEl.value : '').trim();
  const degreeVal = (degreeEl ? degreeEl.value : '').trim();

  if (!fullName) {
    if (errEl) {
      errEl.textContent = 'Vui lòng nhập đầy đủ họ và tên của bạn.';
      errEl.classList.remove('hidden');
    }
    if (nameEl) nameEl.focus();
    return;
  }

  if (errEl) errEl.classList.add('hidden');
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Đang lưu thông tin...';
  }

  const lockedEmail = (fbUser.email || pendingProfileUser.email || '').trim().toLowerCase();
  const completedProfile = {
    ...pendingProfileUser,
    id: pendingProfileUser.id || fbUser.uid,
    authUid: fbUser.uid,
    email: lockedEmail,
    name: fullName,
    degree: degreeVal,
    profileCompleted: true
  };

  try {
    if (db) {
      await setDoc(getAccountDoc(completedProfile.id), completedProfile, { merge: true });
    }
    const mergedAccounts = [
      ...pendingAllAccounts.filter(a => a.id !== completedProfile.id),
      completedProfile
    ];
    state.accounts = sortAccountsList(mergedAccounts);
    state.currentUser = completedProfile;
    state.filterGroup = 'ALL';
    state.searchQuery = '';
    state.currentItemIndex = 0;
    pendingProfileUser = null;
    pendingAllAccounts = [];

    startRealtimeListeners();
    showWorkspace();
    showToast(`Chào mừng ${formatFullNameWithDegree(fullName, degreeVal)}!`, 'success');
  } catch (err) {
    console.error('Lỗi lưu thông tin lần đầu:', err);
    if (errEl) {
      errEl.textContent = 'Không thể lưu thông tin lên hệ thống. Vui lòng thử lại.';
      errEl.classList.remove('hidden');
    }
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = 'Xác nhận & Bắt đầu dịch';
    }
  }
}

function startRealtimeListeners() {
  stopRealtimeListeners();
  if (!db || !fbUser) return;

  const isCoord = isCoordinatorUser();
  const myKey = getMyTranslatorKey();
  const myEmail = ((fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '').trim().toLowerCase();

  // 1. Lắng nghe danh sách tài khoản
  const unsubAccounts = onSnapshot(
    getAccountsCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      state.accounts = sortAccountsList(list);
      if (state.currentUser) {
        const updatedMe = state.accounts.find(
          a => a.id === state.currentUser.id || a.email === state.currentUser.email
        );
        if (updatedMe) state.currentUser = updatedMe;
        updateHeaderUserBar();
        if (currentPageKey === 'coordinator') smartRefreshUI();
      }
    },
    (err) => console.error('Accounts snapshot error:', err)
  );

  // 2. Lắng nghe danh sách mục gốc
  const unsubItems = onSnapshot(
    getItemsCol(),
    (snap) => {
      snap.forEach(d => {
        const id = d.id;
        const incoming = d.data();
        if (state.items[id]) {
          state.items[id] = { ...state.items[id], ...incoming };
        } else {
          state.items[id] = {
            id,
            order: incoming.order ?? Object.keys(state.items).length,
            group: incoming.group || 'CUSTOM',
            groupLabel: incoming.groupLabel || 'Mục bổ sung',
            source: incoming.source || '',
            ...incoming
          };
        }
      });
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Items snapshot error:', err)
  );

  // 3. Lắng nghe bản nháp dịch xuôi (làm mù: người dịch chỉ lắng nghe đúng bản nháp của mình)
  let unsubDrafts;
  if (isCoord) {
    unsubDrafts = onSnapshot(
      getForwardDraftsCol(),
      (snap) => {
        const map = {};
        snap.forEach(d => {
          map[d.id] = { id: d.id, ...d.data() };
        });
        state.forwardDraftsByUser = map;
        if (state.currentUser) smartRefreshUI();
      },
      (err) => console.error('Forward drafts snapshot error:', err)
    );
  } else {
    unsubDrafts = onSnapshot(
      getForwardDraftDoc(myKey),
      (snap) => {
        state.forwardDraftsByUser[myKey] = snap.exists()
          ? { id: snap.id, ...snap.data() }
          : { id: myKey, items: {} };
        if (state.currentUser) smartRefreshUI();
      },
      (err) => console.error('My forward draft snapshot error:', err)
    );
  }

  // 4. Lắng nghe lịch sử các bản dịch xuôi đã gửi (lưu vĩnh viễn, sắp xếp mới tới cũ)
  const unsubSubmissionHistory = onSnapshot(
    getSubmissionHistoryCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => {
        const rec = { id: d.id, ...d.data() };
        const rk = String(rec.roleKey || '').trim().toLowerCase();
        const isForwardRec = !rk || rk === 'forward' || rk === 't1' || rk === 't2';
        if (!isForwardRec) return;

        if (!isCoord) {
          const recEmail = String(rec.submittedByEmail || '').trim().toLowerCase();
          const isMine =
            (rec.translatorKey && (rec.translatorKey === myKey || (fbUser && rec.translatorKey === fbUser.uid))) ||
            (rec.submittedByUid && fbUser && rec.submittedByUid === fbUser.uid) ||
            (recEmail && recEmail === myEmail);
          if (!isMine) return;
        }
        list.push(rec);
      });
      list.sort((a, b) => getTimestampMs(b.serverTimestamp || b.submittedAt) - getTimestampMs(a.serverTimestamp || a.submittedAt));
      state.forwardSubmissions = list;
      if (state.currentUser) {
        smartRefreshUI();
        const modal = document.getElementById('submitted-preview-modal');
        if (modal && !modal.classList.contains('hidden')) {
          renderSubmittedModalContent();
        }
      }
    },
    (err) => {
      console.error('Submission history snapshot error:', err);
      showToast('Không thể tải lịch sử bản dịch đã gửi từ hệ thống.', 'error');
    }
  );

  activeUnsubscribers = [unsubAccounts, unsubItems, unsubDrafts, unsubSubmissionHistory];
}

function smartRefreshUI() {
  const activeEl = document.activeElement;
  const isTyping = activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT');
  if (!isTyping) {
    triggerRender();
    return;
  }
  const myKey = getMyTranslatorKey();
  document.querySelectorAll('[data-bind-forward]').forEach(el => {
    if (el === activeEl) return;
    const [itemId, prop] = el.getAttribute('data-bind-forward').split(':');
    if (!(state.itemDrafts[itemId] && prop in state.itemDrafts[itemId])) {
      const savedVal = getSavedForwardEntry(myKey, itemId)[prop] || '';
      if (el.value !== savedVal) el.value = savedVal;
    }
  });
}

export async function handleLogout() {
  stopRealtimeListeners();
  pendingProfileUser = null;
  pendingAllAccounts = [];
  state.currentUser = null;
  state.itemDrafts = {};
  try {
    if (auth) await signOut(auth);
  } catch (err) {
    console.error('Sign out error:', err);
  }
  showLoginScreen();
  showToast('Đã đăng xuất khỏi tài khoản.', 'info');
}

// ============================================================================
// 4. TIỆN ÍCH DỮ LIỆU DỊCH XUÔI, LƯU NHÁP & GỬI BẢN DỊCH
// ============================================================================
export function getOrderedItemIds() {
  return Object.values(state.items)
    .filter(i => i.id !== 'ATTRIBUTION')
    .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
    .map(i => i.id);
}

export function getItemOrdinal(itemId) {
  const idx = getOrderedItemIds().indexOf(itemId);
  return idx >= 0 ? idx + 1 : 0;
}

export function stripLeadingNumber(text) {
  return String(text || '').replace(/^\s*\d+\.\s*/, '');
}

// Định dạng kiểu viết hoa chữ cái đầu câu (Sentence case)
export function toSentenceCase(text) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  return lower.replace(/\p{L}/u, (ch) => ch.toUpperCase());
}

function getTimestampMs(val) {
  if (!val) return 0;
  try {
    if (typeof val.toDate === 'function') return val.toDate().getTime();
    if (typeof val === 'object' && typeof val.seconds === 'number') return val.seconds * 1000;
    const d = new Date(val);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  } catch (_) {
    return 0;
  }
}

export function formatSavedTime(val) {
  const ms = getTimestampMs(val);
  if (!ms) return '';
  try {
    const d = new Date(ms);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  } catch (_) {
    return '';
  }
}

export function getSavedForwardEntry(translatorKey, itemId) {
  const docData = state.forwardDraftsByUser[translatorKey];
  if (docData && docData.items && docData.items[itemId]) {
    return docData.items[itemId];
  }
  return { text: '', note: '', updatedAt: '' };
}

export function getForwardFieldValue(itemId, prop) {
  if (state.itemDrafts[itemId] && prop in state.itemDrafts[itemId]) {
    return state.itemDrafts[itemId][prop];
  }
  const myKey = getMyTranslatorKey();
  return getSavedForwardEntry(myKey, itemId)[prop] || '';
}

export function getForwardItemSavedTime(itemId) {
  const myKey = getMyTranslatorKey();
  const entry = getSavedForwardEntry(myKey, itemId);
  return formatSavedTime(entry.updatedAt || '');
}

export function calcForwardProgress(translatorKey = getMyTranslatorKey()) {
  const ids = getOrderedItemIds();
  const total = ids.length;
  const completed = ids.filter(id => (getSavedForwardEntry(translatorKey, id).text || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percent };
}

export function getForwardSubmissionsForUser(translatorKey, email = '', uid = '') {
  const cleanKey = String(translatorKey || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanUid = String(uid || '').trim();
  return state.forwardSubmissions.filter(sub => {
    const subEmail = String(sub.submittedByEmail || '').trim().toLowerCase();
    return (
      (cleanKey && (sub.translatorKey === cleanKey || sub.submittedByUid === cleanKey)) ||
      (cleanUid && (sub.submittedByUid === cleanUid || sub.translatorKey === cleanUid)) ||
      (cleanEmail && subEmail === cleanEmail)
    );
  });
}

export function getMyForwardSubmissions() {
  const myKey = getMyTranslatorKey();
  const myEmail = ((fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '').trim().toLowerCase();
  const myUid = (fbUser && fbUser.uid) || (state.currentUser && state.currentUser.authUid) || '';
  return getForwardSubmissionsForUser(myKey, myEmail, myUid);
}

export function hasItemDraft(id) {
  return Boolean(state.itemDrafts[id] && Object.keys(state.itemDrafts[id]).length > 0);
}

export function getDirtyItemIds() {
  return Object.keys(state.itemDrafts).filter(id => hasItemDraft(id));
}

export function setAutoSaveStatusUI(status, detail = '') {
  const el = document.getElementById('auto-save-status');
  if (!el) return;
  if (status === 'saving') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span><span>Đang tự động lưu...</span>`;
  } else if (status === 'error') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-rose-50 text-rose-700 border border-rose-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span><span>${escapeHtml(detail || 'Lỗi tự động lưu')}</span>`;
  } else {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>${escapeHtml(detail || 'Đã tự động lưu')}</span>`;
  }
}

function updateForwardLiveProgressUI() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getForwardFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isAllDone = total > 0 && completed >= total;

  const badge = document.getElementById('forward-progress-badge');
  if (badge) {
    badge.textContent = `${completed}/${total} (${percent}%)`;
  }

  const submitBtn = document.getElementById('btn-submit-forward');
  if (submitBtn) {
    submitBtn.className = `px-4 py-2 text-sm font-bold rounded-xl shadow-sm transition ${
      isAllDone ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
    }`;
    submitBtn.title = isAllDone
      ? 'Gửi toàn bộ bản dịch cho Điều phối viên'
      : 'Cần hoàn thành tất cả các mục trước khi gửi';
  }

  orderedIds.forEach(id => {
    const numEl = document.getElementById(`row-num-${id}`);
    if (numEl) {
      const done = (getForwardFieldValue(id, 'text') || '').trim().length > 0;
      numEl.className = `text-xs font-bold ${done ? 'text-emerald-700' : 'text-slate-500'}`;
    }
  });
}

export function updateForwardField(id, prop, value) {
  if (!state.items[id]) return;
  const myKey = getMyTranslatorKey();
  const savedVal = getSavedForwardEntry(myKey, id)[prop] || '';

  if (!state.itemDrafts[id]) state.itemDrafts[id] = {};
  if (savedVal === value) {
    delete state.itemDrafts[id][prop];
    if (Object.keys(state.itemDrafts[id]).length === 0) delete state.itemDrafts[id];
  } else {
    state.itemDrafts[id][prop] = value;
  }

  updateForwardLiveProgressUI();

  if (getDirtyItemIds().length > 0) {
    setAutoSaveStatusUI('saving');
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      flushAutoSaveForwardDrafts();
    }, 650);
  } else {
    clearTimeout(autoSaveTimer);
    setAutoSaveStatusUI('saved');
  }
}

export async function flushAutoSaveForwardDrafts() {
  clearTimeout(autoSaveTimer);
  const dirtyIds = getDirtyItemIds();
  if (dirtyIds.length === 0) {
    setAutoSaveStatusUI('saved');
    return;
  }
  if (!isCloudReady()) {
    setAutoSaveStatusUI('error', 'Chưa kết nối máy chủ');
    return;
  }
  if (isAutoSaving) {
    hasQueuedAutoSave = true;
    return;
  }

  isAutoSaving = true;
  setAutoSaveStatusUI('saving');

  const myKey = getMyTranslatorKey();
  const nowIso = new Date().toISOString();
  const itemsPatch = {};
  const snapshotToClear = {};

  dirtyIds.forEach(id => {
    const prevEntry = getSavedForwardEntry(myKey, id);
    const draft = state.itemDrafts[id] || {};
    const nextText = 'text' in draft ? draft.text : (prevEntry.text || '');
    const nextNote = 'note' in draft ? draft.note : (prevEntry.note || '');
    itemsPatch[id] = {
      text: nextText,
      note: nextNote,
      updatedAt: nowIso
    };
    snapshotToClear[id] = { ...draft };
  });

  const payload = {
    translatorId: myKey,
    translatorName: formatFullNameWithDegree(state.currentUser && state.currentUser.name, state.currentUser && state.currentUser.degree) || (state.currentUser && state.currentUser.email) || '',
    translatorEmail: (fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '',
    updatedAt: nowIso,
    items: itemsPatch
  };

  try {
    await setDoc(getForwardDraftDoc(myKey), payload, { merge: true });
    if (!state.forwardDraftsByUser[myKey]) state.forwardDraftsByUser[myKey] = { id: myKey, items: {} };
    if (!state.forwardDraftsByUser[myKey].items) state.forwardDraftsByUser[myKey].items = {};
    Object.assign(state.forwardDraftsByUser[myKey].items, itemsPatch);

    // Chỉ xóa bản nháp đối với các trường chưa bị gõ thêm trong lúc đang lưu
    Object.entries(snapshotToClear).forEach(([id, sentDraft]) => {
      if (!state.itemDrafts[id]) return;
      Object.entries(sentDraft).forEach(([prop, sentVal]) => {
        if (state.itemDrafts[id][prop] === sentVal) {
          delete state.itemDrafts[id][prop];
        }
      });
      if (Object.keys(state.itemDrafts[id]).length === 0) {
        delete state.itemDrafts[id];
      }
    });

    updateForwardLiveProgressUI();
    const savedTime = new Date(nowIso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setAutoSaveStatusUI('saved', `Đã tự động lưu lúc ${savedTime}`);
  } catch (err) {
    console.error('Error auto-saving forward drafts:', err);
    setAutoSaveStatusUI('error', 'Lỗi tự động lưu');
  } finally {
    isAutoSaving = false;
    if (hasQueuedAutoSave || getDirtyItemIds().length > 0) {
      hasQueuedAutoSave = false;
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => {
        flushAutoSaveForwardDrafts();
      }, 400);
    }
  }
}

export function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export function confirmSaveItemDraft(id, afterSave = null) {
  if (!hasItemDraft(id)) {
    if (typeof afterSave === 'function') afterSave();
    return;
  }
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const fieldLabels = { text: 'Bản dịch Tiếng Việt', note: 'Ghi chú' };
  const draftEntries = Object.entries(state.itemDrafts[id] || {});
  const changesText = draftEntries.length === 1
    ? (String(draftEntries[0][1] || '').trim() || '(Trống)')
    : draftEntries
        .map(([k, v]) => `${fieldLabels[k] || k}: ${String(v || '').trim() || '(Trống)'}`)
        .join('\n');

  openConfirmDialog(
    'Xác nhận lưu thay đổi',
    `Bạn có chắc chắn muốn lưu "${changesText}"?`,
    async () => {
      const myKey = getMyTranslatorKey();
      const nowIso = new Date().toISOString();
      const prevEntry = getSavedForwardEntry(myKey, id);
      const nextEntry = {
        text: 'text' in state.itemDrafts[id] ? state.itemDrafts[id].text : (prevEntry.text || ''),
        note: 'note' in state.itemDrafts[id] ? state.itemDrafts[id].note : (prevEntry.note || ''),
        updatedAt: nowIso
      };

      const payload = {
        translatorId: myKey,
        translatorName: formatFullNameWithDegree(state.currentUser && state.currentUser.name, state.currentUser && state.currentUser.degree) || (state.currentUser && state.currentUser.email) || '',
        translatorEmail: (fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '',
        updatedAt: nowIso,
        items: {
          [id]: nextEntry
        }
      };

      try {
        await setDoc(getForwardDraftDoc(myKey), payload, { merge: true });
        if (!state.forwardDraftsByUser[myKey]) state.forwardDraftsByUser[myKey] = { id: myKey, items: {} };
        if (!state.forwardDraftsByUser[myKey].items) state.forwardDraftsByUser[myKey].items = {};
        state.forwardDraftsByUser[myKey].items[id] = nextEntry;
        delete state.itemDrafts[id];
        showToast('Đã lưu thay đổi thành công.', 'success');
        if (typeof afterSave === 'function') afterSave();
        else triggerRender();
      } catch (err) {
        console.error('Error saving forward draft:', err);
        showToast('Lỗi lưu dữ liệu lên hệ thống.', 'error');
      }
    }
  );
}

export function confirmSubmitForwardTranslation() {
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const totalCount = orderedIds.length;
  let completedCount = 0;

  orderedIds.forEach(id => {
    const val = (getForwardFieldValue(id, 'text') || '').trim();
    if (val.length > 0) completedCount += 1;
  });

  if (completedCount < totalCount) {
    const missingCount = totalCount - completedCount;
    showToast(
      `Bạn phải hoàn thành tất cả ${totalCount} mục mới có thể gửi cho Điều phối viên (còn ${missingCount} mục chưa hoàn thành).`,
      'error'
    );
    return;
  }

  openConfirmDialog(
    'Xác nhận gửi bản dịch xuôi',
    `Sau khi hoàn tất, bạn sẽ nhận được một bản sao của bản dịch qua địa chỉ email đã cung cấp, kèm theo đường liên kết xác nhận. Kính mong bạn kiểm tra nội dung và nhấn vào đường liên kết nếu đây đúng là bản dịch do bạn trực tiếp thực hiện.\n\nViệc xác nhận nhằm lưu lại minh chứng cho sự tham gia của bạn trong quá trình dịch thuật. Nếu nội dung đã chính xác về mặt thông tin người thực hiện, bạn chỉ cần nhấn vào đường liên kết, không cần thực hiện thêm bất kỳ thao tác nào. Trường hợp có sai sót hoặc đề xuất chỉnh sửa, bạn có thể phản hồi trực tiếp qua email.\n\nXin trân trọng cảm ơn sự hợp tác của bạn!`,
    async () => {
      try {
        const myKey = getMyTranslatorKey();
        const nowIso = new Date().toISOString();
        const snapshot = {};
        const draftItemsPatch = {};

        for (const id of orderedIds) {
          const textVal = getForwardFieldValue(id, 'text') || '';
          const noteVal = getForwardFieldValue(id, 'note') || '';

          if (state.itemDrafts[id]) {
            draftItemsPatch[id] = { text: textVal, note: noteVal, updatedAt: nowIso };
            delete state.itemDrafts[id];
          }
          snapshot[id] = { text: textVal, note: noteVal };
        }

        if (Object.keys(draftItemsPatch).length > 0) {
          await setDoc(getForwardDraftDoc(myKey), {
            translatorId: myKey,
            translatorName: formatFullNameWithDegree(state.currentUser && state.currentUser.name, state.currentUser && state.currentUser.degree) || (state.currentUser && state.currentUser.email) || '',
            translatorEmail: (fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '',
            updatedAt: nowIso,
            items: draftItemsPatch
          }, { merge: true });

          if (!state.forwardDraftsByUser[myKey]) state.forwardDraftsByUser[myKey] = { id: myKey, items: {} };
          if (!state.forwardDraftsByUser[myKey].items) state.forwardDraftsByUser[myKey].items = {};
          Object.assign(state.forwardDraftsByUser[myKey].items, draftItemsPatch);
        }

        const versionId = `forward_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const fullDisplayName = formatFullNameWithDegree(
          state.currentUser && state.currentUser.name,
          state.currentUser && state.currentUser.degree
        ) || (state.currentUser && state.currentUser.email) || 'Người dịch xuôi';

        const baseRecord = {
          id: versionId,
          roleKey: 'forward',
          translatorKey: myKey,
          submitted: true,
          submittedAt: nowIso,
          submittedBy: fullDisplayName,
          submittedByDegree: (state.currentUser && state.currentUser.degree) || '',
          submittedByEmail: (fbUser && fbUser.email) || (state.currentUser && state.currentUser.email) || '',
          submittedByUid: (fbUser && fbUser.uid) || '',
          completedCount,
          totalCount,
          snapshot
        };

        await setDoc(getSubmissionHistoryDoc(versionId), {
          ...baseRecord,
          serverTimestamp: serverTimestamp()
        });

        state.forwardSubmissions = [
          baseRecord,
          ...state.forwardSubmissions.filter(x => x.id !== versionId)
        ];

        triggerRender();
        showToast('Đã gửi toàn bộ bản dịch xuôi cho Điều phối viên thành công!', 'success');
      } catch (err) {
        console.error('Submit forward translation error:', err);
        showToast('Lỗi khi gửi bản dịch lên hệ thống.', 'error');
      }
    }
  );
}

// ============================================================================
// 4B. TẢI FILE EXCEL BẢN DỊCH HOÀN CHỈNH ĐÃ GỬI (.XLSX — DỰ PHÒNG .CSV)
// ============================================================================
let sheetJsPromise = null;

function loadSheetJS() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (sheetJsPromise) return sheetJsPromise;

  sheetJsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    script.async = true;
    script.onload = () => {
      if (window.XLSX) resolve(window.XLSX);
      else reject(new Error('Không khởi tạo được thư viện Excel.'));
    };
    script.onerror = () => reject(new Error('Không thể tải thư viện Excel.'));
    document.head.appendChild(script);
  });

  return sheetJsPromise;
}

async function exportRowsToExcelFile(filenameBase, sheetName, metaRows, headerRow, dataRows) {
  const allRows = [...metaRows, [], headerRow, ...dataRows];
  try {
    const XLSX = await loadSheetJS();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    ws['!cols'] = [
      { wch: 8 },
      { wch: 48 },
      { wch: 48 },
      { wch: 32 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, `${filenameBase}.xlsx`);
    showToast(`Đã tải xuống tệp Excel (${filenameBase}.xlsx).`, 'success');
  } catch (err) {
    console.warn('Chuyển sang xuất CSV UTF-8 BOM do không tải được SheetJS:', err);
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvLines = allRows.map(row => row.map(esc).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenameBase}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Đã tải xuống tệp bảng tính (${filenameBase}.csv).`, 'success');
  }
}

export async function downloadSubmittedTranslationExcel(versionId) {
  const sub = state.forwardSubmissions.find(x => x.id === versionId);
  if (!sub) {
    showToast('Không tìm thấy bản dịch đã gửi để tải xuống.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const totalCount = sub.totalCount ?? orderedIds.length;
  const completedCount = sub.completedCount ?? orderedIds.filter(id => ((sub.snapshot && sub.snapshot[id] && sub.snapshot[id].text) || '').trim().length > 0).length;
  if (completedCount < totalCount) {
    showToast('Chỉ được tải Excel đối với bản dịch đã hoàn thành đầy đủ tất cả các mục.', 'error');
    return;
  }

  const sentTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
  const senderDisplayName = getSubmissionDisplayName(sub);
  const metaRows = [
    ['BẢN DỊCH XUÔI ĐÃ GỬI BACK-PAQ-10', ''],
    ['Người gửi', `${senderDisplayName}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime],
    ['Tiến độ hoàn thành', `${completedCount}/${totalCount} mục`]
  ];

  const headerRow = [
    'STT',
    'TIẾNG ANH',
    'TIẾNG VIỆT',
    'GHI CHÚ'
  ];

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const snapItem = (sub.snapshot && sub.snapshot[id]) || { text: '', note: '' };
    return [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber(snapItem.text || ''),
      snapItem.note || ''
    ];
  });

  const safeName = String(senderDisplayName || 'DichXuoi').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 28);
  const dateStamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  const filenameBase = `BanDichXuoi_${safeName}_${dateStamp}`;
  await exportRowsToExcelFile(filenameBase, 'BanDichXuoi', metaRows, headerRow, dataRows);
}

// ============================================================================
// 5. THÀNH PHẦN GIAO DIỆN DÙNG CHUNG
// ============================================================================
export function renderSubmissionBadge() {
  const history = getMyForwardSubmissions();
  if (history.length > 0) {
    const latestTime = formatSavedTime(history[0].serverTimestamp || history[0].submittedAt);
    return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã gửi ${history.length} bản (mới nhất: ${latestTime})</span>`;
  }
  return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa gửi cho Điều phối viên</span>`;
}

export function renderSaveActionBar(itemId) {
  const dirty = hasItemDraft(itemId);
  return `
    <div id="save-bar-${itemId}" class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-sky-100">
      <div class="flex flex-wrap items-center gap-2">
        <span data-dirty-badge class="${dirty ? '' : 'hidden'} text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
          Có thay đổi chưa lưu
        </span>
      </div>
      <button data-save-btn type="button" ${dirty ? '' : 'disabled'} onclick="confirmSaveItemDraft('${itemId}')" class="ml-auto px-4 py-2 text-sm font-semibold rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-sm transition">
        Lưu thay đổi
      </button>
    </div>
  `;
}

export function clampItemIndex(total) {
  if (total <= 0) {
    state.currentItemIndex = 0;
    return 0;
  }
  if (state.currentItemIndex < 0) state.currentItemIndex = 0;
  if (state.currentItemIndex >= total) state.currentItemIndex = total - 1;
  return state.currentItemIndex;
}

export function renderItemStepperBar(filteredIds, currentIdx) {
  const total = filteredIds.length;
  const totalAll = getOrderedItemIds().length;
  const currentId = filteredIds[currentIdx];
  const currentItemNo = getItemOrdinal(currentId);
  const myKey = getMyTranslatorKey();
  const statusLabel = state.filterGroup === 'UNFINISHED'
    ? `Đang xem <span class="text-sky-600">Mục ${currentItemNo}</span> <span class="text-xs font-medium text-slate-500">(${currentIdx + 1}/${total} mục chưa hoàn thành)</span>`
    : `Đang xem <span class="text-sky-600">Mục ${currentItemNo}</span> / ${totalAll}`;

  return `
    <div class="bg-white rounded-2xl p-3.5 border border-sky-100 shadow-sm space-y-3">
      <div class="space-y-2">
        <div class="text-sm font-bold text-sky-950">
          ${statusLabel}
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${filteredIds.map((id, idx) => {
            const itemNo = getItemOrdinal(id);
            const isCurrent = idx === currentIdx;
            const isDone = (getSavedForwardEntry(myKey, id).text || '').trim().length > 0;
            const cls = isCurrent
              ? 'bg-sky-500 text-white border-sky-600 ring-2 ring-sky-200'
              : (isDone
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-sky-50/40 text-slate-600 border-sky-100 hover:bg-sky-100');
            return `
              <button onclick="goToItem(${idx}, '${currentId}')" title="Mục ${itemNo}" class="px-2.5 py-1 text-xs font-semibold rounded-md border transition ${cls}">
                ${itemNo}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-sky-100">
        <button onclick="prevItem('${currentId}')" ${currentIdx === 0 ? 'disabled' : ''} class="px-4 py-1.5 text-sm font-semibold rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed text-sky-900 transition">
          ← Mục trước
        </button>
        <button onclick="nextItem(${total}, '${currentId}')" ${currentIdx >= total - 1 ? 'disabled' : ''} class="px-4 py-1.5 text-sm font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition">
          Mục sau →
        </button>
      </div>
    </div>
  `;
}

export function renderFilterBar({ showSearch = false } = {}) {
  const orderedIds = getOrderedItemIds();
  const totalCount = orderedIds.length;
  const myKey = getMyTranslatorKey();
  const unfinishedCount = orderedIds.filter(id => !(getSavedForwardEntry(myKey, id).text || '').trim()).length;
  const filters = [
    { key: 'ALL', label: `Tất cả (${totalCount})` },
    { key: 'UNFINISHED', label: `Chưa hoàn thành (${unfinishedCount})` }
  ];
  return `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2">
        ${filters.map(f => `
          <button onclick="setFilter('${f.key}')" class="px-3.5 py-1.5 text-sm font-medium rounded-lg transition ${
            state.filterGroup === f.key
              ? 'bg-sky-500 text-white shadow-sm'
              : 'bg-white border border-sky-200 text-sky-800 hover:bg-sky-50'
          }">
            ${f.label}
          </button>
        `).join('')}
      </div>
      ${showSearch ? `
        <div class="relative w-full sm:w-64">
          <input type="text" aria-label="Tìm kiếm" value="${escapeHtml(state.searchQuery)}" oninput="setSearchQuery(this.value)" class="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-sky-200 bg-white focus:ring-2 focus:ring-sky-400 outline-none" />
          <svg class="w-4 h-4 text-sky-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
        </div>
      ` : ''}
    </div>
  `;
}

export function getFilteredForwardItemIds() {
  const q = (state.searchQuery || '').trim().toLowerCase();
  const myKey = getMyTranslatorKey();
  return getOrderedItemIds().filter(id => {
    const item = state.items[id];
    const savedText = getSavedForwardEntry(myKey, id).text || '';
    if (state.filterGroup === 'UNFINISHED' && savedText.trim()) return false;
    if (!q) return true;
    return (item.source || '').toLowerCase().includes(q) || savedText.toLowerCase().includes(q);
  });
}

function navigateWithDraftCheck(currentId, actionFn) {
  if (currentId && hasItemDraft(currentId)) {
    confirmSaveItemDraft(currentId, actionFn);
  } else {
    actionFn();
  }
}

export function prevItem(currentId = '') {
  if (state.currentItemIndex > 0) {
    navigateWithDraftCheck(currentId, () => {
      state.currentItemIndex -= 1;
      triggerRender();
    });
  }
}

export function nextItem(total, currentId = '') {
  if (state.currentItemIndex < total - 1) {
    navigateWithDraftCheck(currentId, () => {
      state.currentItemIndex += 1;
      triggerRender();
    });
  }
}

export function goToItem(idx, currentId = '') {
  navigateWithDraftCheck(currentId, () => {
    state.currentItemIndex = idx;
    triggerRender();
  });
}

export function setFilter(f) {
  state.filterGroup = f;
  state.currentItemIndex = 0;
  triggerRender();
}

export function setSearchQuery(q) {
  state.searchQuery = q;
  state.currentItemIndex = 0;
  triggerRender();
}

export function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.classList.add('flex');
}

export function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  el.classList.remove('flex');
}

export function openConfirmDialog(title, message, onConfirm) {
  const titleEl = document.getElementById('confirm-title');
  const msgEl = document.getElementById('confirm-message');
  const okBtn = document.getElementById('confirm-ok-btn');
  if (!titleEl || !msgEl || !okBtn) return;
  titleEl.textContent = title;
  msgEl.textContent = message;
  okBtn.onclick = async () => {
    closeModal('confirm-modal');
    if (typeof onConfirm === 'function') await onConfirm();
  };
  openModal('confirm-modal');
}

export function buildOriginalSourceHTML() {
  const getSrc = (id) => {
    const it = state.items[id];
    if (!it) return '';
    return escapeHtml(toSentenceCase(stripLeadingNumber(it.source || '')));
  };
  const sections = [
    { secId: 'SEC_1', items: [{ id: 'ITEM_1', num: 1 }, { id: 'ITEM_2', num: 2 }] },
    { secId: 'SEC_2', items: [{ id: 'ITEM_3', num: 3 }, { id: 'ITEM_4', num: 4 }] },
    { secId: 'SEC_3', items: [{ id: 'ITEM_5', num: 5 }, { id: 'ITEM_6', num: 6 }] },
    { secId: 'SEC_4', items: [{ id: 'ITEM_7', num: 7 }, { id: 'ITEM_8', num: 8 }, { id: 'ITEM_9', num: 9 }, { id: 'ITEM_10', num: 10 }] }
  ];

  return `
    <div class="bg-white p-6 sm:p-8 rounded-xl border border-sky-200 shadow-sm max-w-3xl mx-auto text-slate-900 space-y-5">
      <div class="border-b-2 border-sky-800 pb-3">
        <h2 class="text-xl font-bold text-sky-950">${getSrc('TITLE')}</h2>
        <p class="text-xs text-slate-600 mt-1">${getSrc('INST_1')} • ${getSrc('INST_2')} • ${getSrc('INST_3')}</p>
      </div>
      ${sections.map(sec => `
        <div class="space-y-2">
          <div class="bg-sky-50 px-3 py-1.5 font-bold text-xs tracking-wide text-sky-950 rounded">${getSrc(sec.secId)}</div>
          <table class="w-full border-collapse text-xs">
            <thead>
              <tr class="border-b border-slate-300 text-slate-600">
                <th class="text-left py-2 pr-2 font-medium w-1/2">${getSrc('SCALE_PROMPT')}</th>
                <th class="text-center py-2 px-1 w-[10%]">${getSrc('SCALE_1')}</th>
                <th class="text-center py-2 px-1 w-[10%]">${getSrc('SCALE_2')}</th>
                <th class="text-center py-2 px-1 w-[10%]">${getSrc('SCALE_3')}</th>
                <th class="text-center py-2 px-1 w-[10%]">${getSrc('SCALE_4')}</th>
                <th class="text-center py-2 px-1 w-[10%]">${getSrc('SCALE_5')}</th>
              </tr>
            </thead>
            <tbody>
              ${sec.items.map(itObj => `
                <tr class="border-b border-slate-200">
                  <td class="py-2.5 pr-2 font-medium text-slate-800">${itObj.num}. ${stripLeadingNumber(getSrc(itObj.id))}</td>
                  <td class="text-center py-2.5"><span class="inline-block w-4 h-4 border border-slate-500 rounded-sm"></span></td>
                  <td class="text-center py-2.5"><span class="inline-block w-4 h-4 border border-slate-500 rounded-sm"></span></td>
                  <td class="text-center py-2.5"><span class="inline-block w-4 h-4 border border-slate-500 rounded-sm"></span></td>
                  <td class="text-center py-2.5"><span class="inline-block w-4 h-4 border border-slate-500 rounded-sm"></span></td>
                  <td class="text-center py-2.5"><span class="inline-block w-4 h-4 border border-slate-500 rounded-sm"></span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `).join('')}
    </div>
  `;
}

export function openOriginalPreviewModal() {
  const body = document.getElementById('original-preview-modal-body');
  if (body) body.innerHTML = buildOriginalSourceHTML();
  openModal('original-preview-modal');
}

// Xây dựng danh sách các bản dịch xuôi đã gửi (mới nhất trước, không ghi đè hay xóa)
export function buildSubmittedListHTML(submissionsList) {
  const list = Array.isArray(submissionsList) ? submissionsList : [];
  if (list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-xl border border-sky-200 text-center space-y-2 max-w-2xl mx-auto">
        <div class="text-base font-bold text-sky-950">Bản dịch xuôi đã gửi</div>
        <p class="text-sm text-amber-700">Chưa có bản dịch nào được gửi cho Điều phối viên.</p>
      </div>
    `;
  }

  const orderedIds = getOrderedItemIds();
  const totalVersions = list.length;

  return `
    <div class="space-y-4">
      <div class="text-xs font-semibold text-sky-800">
        Tổng cộng ${totalVersions} bản đã gửi (sắp xếp từ mới tới cũ)
      </div>
      ${list.map((sub, vIdx) => {
        const versionNum = totalVersions - vIdx;
        const isLatest = vIdx === 0;
        const displayTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
        const totalCnt = sub.totalCount ?? orderedIds.length;
        const compCnt = sub.completedCount ?? orderedIds.filter(id => ((sub.snapshot && sub.snapshot[id] && sub.snapshot[id].text) || '').trim().length > 0).length;
        const isComplete = compCnt >= totalCnt && totalCnt > 0;

        const rowsHtml = orderedIds.map((id, idx) => {
          const item = state.items[id];
          const snapItem = (sub.snapshot && sub.snapshot[id]) || { text: '', note: '' };
          const referenceText = item && item.source
            ? escapeHtml(toSentenceCase(stripLeadingNumber(item.source)))
            : '<em class="text-slate-400">Trống</em>';
          const translatedText = snapItem.text
            ? escapeHtml(stripLeadingNumber(snapItem.text))
            : '<em class="text-slate-400">Trống</em>';
          const noteText = snapItem.note
            ? escapeHtml(snapItem.note)
            : '<span class="text-slate-400">—</span>';

          return `
            <tr class="border-b border-sky-100 hover:bg-sky-50/40">
              <td class="py-2.5 px-3 font-bold text-sky-900 align-top w-14 text-center">${idx + 1}</td>
              <td class="py-2.5 px-3 text-slate-700 align-top w-[35%] whitespace-pre-wrap">${referenceText}</td>
              <td class="py-2.5 px-3 text-sky-950 font-medium align-top w-[38%] whitespace-pre-wrap">${translatedText}</td>
              <td class="py-2.5 px-3 text-slate-600 align-top whitespace-pre-wrap">${noteText}</td>
            </tr>
          `;
        }).join('');

        return `
          <details ${isLatest ? 'open' : ''} class="bg-white rounded-xl border ${isLatest ? 'border-sky-300' : 'border-sky-200'} shadow-sm overflow-hidden">
            <summary class="cursor-pointer list-none px-5 py-3.5 bg-sky-50/70 hover:bg-sky-100/70 flex flex-wrap items-center justify-between gap-2 transition">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${isLatest ? 'bg-sky-500 text-white' : 'bg-sky-100 text-sky-900'}">
                  Bản #${versionNum}${isLatest ? ' • Mới nhất' : ''}
                </span>
                <span class="text-sm font-bold text-sky-950">${escapeHtml(getSubmissionDisplayName(sub))}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">
                  • Lúc: <strong class="text-sky-900">${displayTime}</strong>
                </span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                ${isComplete ? `
                  <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedTranslationExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 transition">
                    Tải Excel
                  </button>
                ` : ''}
                <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${isComplete ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                  ${compCnt}/${totalCnt} mục
                </span>
              </div>
            </summary>
            <div class="overflow-x-auto border-t border-sky-100">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-50/50 text-sky-900 border-b border-sky-200 text-xs uppercase tracking-wider">
                    <th class="py-2.5 px-3 text-center w-14">STT</th>
                    <th class="py-2.5 px-3 text-left">TIẾNG ANH</th>
                    <th class="py-2.5 px-3 text-left">TIẾNG VIỆT</th>
                    <th class="py-2.5 px-3 text-left">GHI CHÚ</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
          </details>
        `;
      }).join('')}
    </div>
  `;
}

function matchesSubmissionFilter(sub, filterKey) {
  if (!filterKey || filterKey === 'ALL') return true;
  const keyLower = String(filterKey).trim().toLowerCase();
  const subKey = String(sub.translatorKey || '').trim();
  const subUid = String(sub.submittedByUid || '').trim();
  const subEmail = String(sub.submittedByEmail || '').trim().toLowerCase();
  const subBy = String(sub.submittedBy || '').trim().toLowerCase();

  if (subKey === filterKey || subUid === filterKey || subEmail === keyLower || subBy === keyLower) {
    return true;
  }

  // Nếu filterKey là ID tài khoản trên trang Điều phối viên, đối chiếu thêm theo email & authUid của tài khoản đó
  const matchedAcc = state.accounts.find(a =>
    a.id === filterKey ||
    a.authUid === filterKey ||
    String(a.email || '').trim().toLowerCase() === keyLower
  );
  if (matchedAcc) {
    const accEmail = String(matchedAcc.email || '').trim().toLowerCase();
    return (
      (matchedAcc.id && subKey === matchedAcc.id) ||
      (matchedAcc.authUid && (subUid === matchedAcc.authUid || subKey === matchedAcc.authUid)) ||
      (accEmail && subEmail === accEmail)
    );
  }
  return false;
}

function renderSubmittedModalContent() {
  const titleEl = document.getElementById('submitted-preview-modal-title');
  const bodyEl = document.getElementById('submitted-preview-modal-body');
  if (!bodyEl) return;

  const isCoord = isCoordinatorUser();
  if (!isCoord || currentSubmittedModalFilterKey === 'MINE') {
    if (titleEl) titleEl.textContent = 'Lịch sử bản dịch xuôi đã gửi của tôi';
    bodyEl.innerHTML = buildSubmittedListHTML(getMyForwardSubmissions());
    return;
  }

  if (titleEl) titleEl.textContent = 'Lịch sử các bản dịch xuôi đã gửi';
  const filtered = currentSubmittedModalFilterKey === 'ALL'
    ? state.forwardSubmissions
    : state.forwardSubmissions.filter(s => matchesSubmissionFilter(s, currentSubmittedModalFilterKey));

  const uniqueTranslators = [];
  const seen = new Set();
  state.forwardSubmissions.forEach(s => {
    const key = s.translatorKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown';
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTranslators.push({ key, label: getSubmissionDisplayName(s) });
    }
  });

  const filterHtml = uniqueTranslators.length > 1 ? `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <button type="button" onclick="switchSubmittedModalFilter('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
        currentSubmittedModalFilterKey === 'ALL'
          ? 'bg-sky-500 text-white border-sky-600'
          : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
      }">
        Tất cả (${state.forwardSubmissions.length})
      </button>
      ${uniqueTranslators.map(t => {
        const active = currentSubmittedModalFilterKey === t.key;
        const cnt = state.forwardSubmissions.filter(s => matchesSubmissionFilter(s, t.key)).length;
        return `
          <button type="button" onclick="switchSubmittedModalFilter('${escapeAttr(t.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
            active
              ? 'bg-sky-500 text-white border-sky-600'
              : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
          }">
            ${escapeHtml(t.label)} (${cnt})
          </button>
        `;
      }).join('')}
    </div>
  ` : '';

  bodyEl.innerHTML = filterHtml + buildSubmittedListHTML(filtered);
}

export function openSubmittedModal(filterKey = 'ALL') {
  if (!isCoordinatorUser() || filterKey === 'MINE') {
    currentSubmittedModalFilterKey = 'MINE';
  } else {
    currentSubmittedModalFilterKey = filterKey || 'ALL';
  }
  renderSubmittedModalContent();
  openModal('submitted-preview-modal');
}

export function switchSubmittedModalFilter(filterKey) {
  if (!isCoordinatorUser()) return;
  currentSubmittedModalFilterKey = filterKey || 'ALL';
  renderSubmittedModalContent();
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function escapeAttr(str) {
  return String(str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    info: 'bg-sky-700 text-white'
  };
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium transition-all duration-300 ${colors[type] || colors.info}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

export function registerCommonWindowHandlers(extraHandlers = {}) {
  Object.assign(window, {
    handleGoogleLogin,
    handleProfileSetupSubmit,
    handleLogout,
    openModal,
    closeModal,
    setFilter,
    setSearchQuery,
    prevItem,
    nextItem,
    goToItem,
    updateForwardField,
    flushAutoSaveForwardDrafts,
    autoResizeTextarea,
    confirmSaveItemDraft,
    confirmSubmitForwardTranslation,
    downloadSubmittedTranslationExcel,
    openOriginalPreviewModal,
    openSubmittedModal,
    switchSubmittedModalFilter,
    ...extraHandlers
  });
}

export function bootPage(pageKey, renderCallback) {
  const start = () => initPageAuth(pageKey, renderCallback);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}
