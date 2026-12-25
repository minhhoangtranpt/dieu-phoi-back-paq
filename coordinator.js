// ============================================================================
// Trang Điều phối viên độc lập — Chuyển ngữ Back-PAQ-10 (coordinator.js)
// Tích hợp đầy đủ đăng nhập Google, khóa quyền Điều phối viên,
// theo dõi tiến độ Người dịch, xem bản đã gửi & xuất bảng tổng hợp Excel
// (không cần dùng chung common.js)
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
  onSnapshot,
  collection,
  getDocs,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ============================================================================
// 1. CẤU HÌNH FIREBASE, PHÂN QUYỀN & DANH SÁCH MỤC BACK-PAQ-10
// ============================================================================
const MANUAL_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDTcb9gUB0bNRe9EKXhk0pTdc_gLlJe4l8",
  authDomain: "chuyen-ngu-back-paq.firebaseapp.com",
  projectId: "chuyen-ngu-back-paq",
  storageBucket: "chuyen-ngu-back-paq.firebasestorage.app",
  messagingSenderId: "265825247311",
  appId: "1:265825247311:web:a4c1c38e2bec1ba82e0a3a",
  measurementId: "G-FYMM0VVRYS"
};

const appId = typeof __app_id !== 'undefined' ? __app_id : 'chuyen-ngu-back-paq';
const firebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : MANUAL_FIREBASE_CONFIG;

const ALLOWED_COORDINATOR_EMAILS = [
  'hoangtran1483@gmail.com',
  'nghiencuukhoahoc.ltv@gmail.com'
];

const COORDINATOR_TABS = ['forward', 'back', 'expert', 'accounts'];
const TAB_META = {
  forward: { label: 'DỊCH XUÔI' },
  back: { label: 'DỊCH NGƯỢC' },
  expert: { label: 'ĐÁNH GIÁ CHUYÊN GIA' },
  accounts: { label: 'Quản lý Tài khoản' }
};

const EXPERT_SCORE_RUBRIC = [
  {
    score: 1,
    level: 'Không phù hợp',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200'
  },
  {
    score: 2,
    level: 'Ít phù hợp',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  {
    score: 3,
    level: 'Phù hợp',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200'
  },
  {
    score: 4,
    level: 'Rất phù hợp',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
];

const DEFAULT_SOURCE_ITEMS = [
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
// 2. BIẾN KẾT NỐI FIRESTORE & TRẠNG THÁI ỨNG DỤNG
// ============================================================================
let app = null;
let auth = null;
let db = null;
let fbUser = null;
let isCloudConnected = false;
let activeUnsubscribers = [];
let currentSubmittedModalFilterKey = 'ALL';
let currentSubmittedModalCategory = 'forward';
let submissionsTabFilterKey = 'ALL';
let backSubmissionsTabFilterKey = 'ALL';
let expertSubmissionsTabFilterKey = 'ALL';
let sheetJsPromise = null;
let synthesisAutoSaveTimer = null;
let isSynthesisAutoSaving = false;
let hasQueuedSynthesisAutoSave = false;
let isPublishingSynthesis = false;

function readInitialSidebarCollapsed() {
  try {
    return localStorage.getItem('backpaq_coord_sidebar_collapsed') === '1';
  } catch (_) {
    return false;
  }
}

function createEmptyItemsMap() {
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

const state = {
  currentUser: null,
  activeTab: 'forward',
  forwardSubTab: 'overview',
  backSubTab: 'overview',
  expertSubTab: 'overview',
  sidebarCollapsed: readInitialSidebarCollapsed(),
  synthesisMode: 'view', // 'view' (chỉ đọc) | 'edit' (chỉnh sửa)
  synthesisFilter: 'ALL',
  accounts: [],
  items: createEmptyItemsMap(),
  forwardDraftsByUser: {},
  backDraftsByUser: {},
  expertDraftsByUser: {},
  forwardSubmissions: [],
  backSubmissions: [],
  expertSubmissions: [],
  synthesisDoc: null,
  synthesisVersions: [],
  synthesisLocalDrafts: {}
};

function isCloudReady() {
  return Boolean(isCloudConnected && db && fbUser);
}

function getAccountsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_accounts');
}
function getAccountDoc(id) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_accounts', id);
}
function getItemsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_items');
}
function getItemDoc(itemId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_items', itemId);
}
function getForwardDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_forward_drafts');
}
function getBackDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_back_drafts');
}
function getExpertDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_expert_drafts');
}
function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
}
function getForwardSynthesisDoc() {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_meta', 'forward_synthesis');
}
function getSynthesisVersionsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_synthesis_versions');
}
function getSynthesisVersionDoc(versionId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_synthesis_versions', versionId);
}

// ============================================================================
// 3. TIỆN ÍCH CHUNG
// ============================================================================
function isAllowedCoordinatorEmail(email) {
  return ALLOWED_COORDINATOR_EMAILS.includes(String(email || '').trim().toLowerCase());
}

function getUserEmail(user) {
  if (!user) return '';
  if (user.email) return String(user.email).trim().toLowerCase();
  if (Array.isArray(user.providerData)) {
    const withEmail = user.providerData.find(p => p && p.email);
    if (withEmail) return String(withEmail.email).trim().toLowerCase();
  }
  return '';
}

function sortAccountsList(list) {
  return [...(list || [])].sort((a, b) => {
    const ra = isAllowedCoordinatorEmail(a.email) ? 0 : 1;
    const rb = isAllowedCoordinatorEmail(b.email) ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), 'vi');
  });
}

function getOrderedItemIds() {
  return Object.values(state.items)
    .filter(i => i.id !== 'ATTRIBUTION')
    .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
    .map(i => i.id);
}

function stripLeadingNumber(text) {
  return String(text || '').replace(/^\s*\d+\.\s*/, '');
}

function toSentenceCase(text) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  return lower.replace(/\p{L}/u, (ch) => ch.toUpperCase());
}

function getDegreeAbbreviation(degree) {
  const raw = String(degree || '').trim();
  if (!raw) return '';
  const match = raw.match(/\(([^)]+)\)/);
  const abbr = (match ? match[1] : raw).trim();
  if (!abbr) return '';
  return abbr.endsWith('.') ? abbr : `${abbr}.`;
}

function formatFullNameWithDegree(name, degree = '') {
  const cleanName = String(name || '').trim();
  if (!cleanName) return '';
  const abbr = getDegreeAbbreviation(degree);
  if (!abbr) return cleanName;
  if (cleanName.toLowerCase().startsWith(abbr.toLowerCase())) return cleanName;
  return `${abbr} ${cleanName}`;
}

function getSubmissionDisplayName(sub) {
  if (!sub) return 'Người tham gia';
  const baseName = String(sub.submittedBy || '').trim();
  let degree = sub.submittedByDegree || '';
  if (!degree) {
    const emailLower = String(sub.submittedByEmail || '').trim().toLowerCase();
    const matchedAcc = state.accounts.find(a =>
      (sub.translatorKey && a.id === sub.translatorKey) ||
      (sub.expertKey && a.id === sub.expertKey) ||
      (emailLower && String(a.email || '').trim().toLowerCase() === emailLower)
    );
    if (matchedAcc && matchedAcc.degree) {
      degree = matchedAcc.degree;
    }
  }
  return formatFullNameWithDegree(baseName, degree) || sub.submittedByEmail || 'Người tham gia';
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

function formatSavedTime(val) {
  const ms = getTimestampMs(val);
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString('vi-VN', {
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

function getRubricItem(score) {
  return EXPERT_SCORE_RUBRIC.find(r => r.score === Number(score)) || null;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeAttr(str) {
  return String(str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    info: 'bg-sky-700 text-white'
  };
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium transition-all duration-300 max-w-md ${colors[type] || colors.info}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 4800);
}

// ============================================================================
// 4. QUẢN LÝ MÀN HÌNH, ĐĂNG NHẬP GOOGLE & ĐỒNG BỘ FIRESTORE
// ============================================================================
function hideLoadingScreen() {
  const loader = document.getElementById('loading-screen');
  if (loader) loader.classList.add('hidden');
}

function showLoginScreen(errorMessage = '') {
  hideLoadingScreen();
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

function showWorkspace() {
  hideLoadingScreen();
  const loginEl = document.getElementById('login-screen');
  if (loginEl) loginEl.classList.add('hidden');
  const workEl = document.getElementById('workspace-wrapper');
  if (workEl) workEl.classList.remove('hidden');
  updateHeaderUserBar();
  applySidebarCollapseUI();
  renderCoordinatorPage();
}

function applySidebarCollapseUI() {
  const sidebar = document.getElementById('coordinator-sidebar');
  const toggleBtn = document.getElementById('sidebar-toggle-btn');
  if (sidebar) {
    sidebar.classList.toggle('hidden', Boolean(state.sidebarCollapsed));
  }
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', state.sidebarCollapsed ? 'false' : 'true');
    toggleBtn.title = state.sidebarCollapsed ? 'Mở rộng menu điều hướng' : 'Thu gọn menu điều hướng';
    toggleBtn.className = `w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition ${
      state.sidebarCollapsed
        ? 'border-sky-500 bg-sky-500 text-white hover:bg-sky-600'
        : 'border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900'
    }`;
  }
}

function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  try {
    localStorage.setItem('backpaq_coord_sidebar_collapsed', state.sidebarCollapsed ? '1' : '0');
  } catch (_) {}
  applySidebarCollapseUI();
}

function updateHeaderUserBar() {
  const nameEl = document.getElementById('user-display-name');
  if (!nameEl || !state.currentUser) return;
  const email = getUserEmail(fbUser) || state.currentUser.email || '';
  const displayName = formatFullNameWithDegree(state.currentUser.name, state.currentUser.degree) || email || '—';
  nameEl.innerHTML = `
    <div class="text-xs font-bold text-sky-950 leading-tight">${escapeHtml(displayName)}</div>
    ${email ? `<div class="text-[11px] font-mono text-sky-700 leading-tight">${escapeHtml(email)}</div>` : ''}
  `;
}

function stopRealtimeListeners() {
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

async function handleGoogleLogin() {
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

function initCoordinatorAuth() {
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
        await resolveCoordinatorUserProfile(user);
      } catch (err) {
        console.error('Lỗi tải hồ sơ Điều phối viên:', err);
        const msg = err && err.code === 'permission-denied'
          ? 'Tài khoản chưa có quyền đọc/ghi dữ liệu trên Firestore Rules.'
          : 'Không thể đọc dữ liệu phân quyền từ hệ thống. Vui lòng kiểm tra kết nối và thử lại.';
        showLoginScreen(msg);
      }
    });
  } catch (err) {
    console.error('Lỗi khởi tạo Firebase:', err);
    isCloudConnected = false;
    showLoginScreen();
  }
}

async function resolveCoordinatorUserProfile(user) {
  const emailLower = getUserEmail(user);
  if (!isAllowedCoordinatorEmail(emailLower)) {
    await signOut(auth);
    showLoginScreen('Tài khoản Google này không có quyền Điều phối viên.');
    return;
  }

  const snap = await getDocs(getAccountsCol());
  const allAccounts = [];
  snap.forEach(d => allAccounts.push({ id: d.id, ...d.data() }));

  let matched = allAccounts.find(
    a => a.id === user.uid || a.authUid === user.uid || (a.email && a.email.trim().toLowerCase() === emailLower)
  );
  const nowIso = new Date().toISOString();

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
      profileCompleted: true,
      lastAccessAt: nowIso
    };
    await setDoc(getAccountDoc(user.uid), matched, { merge: true });
    allAccounts.push(matched);
  } else {
    matched.role = 'coordinator';
    matched.authUid = user.uid;
    matched.email = emailLower;
    matched.profileCompleted = true;
    matched.lastAccessAt = nowIso;
    await setDoc(getAccountDoc(matched.id), {
      role: 'coordinator',
      authUid: user.uid,
      email: emailLower,
      profileCompleted: true,
      lastAccessAt: nowIso
    }, { merge: true });
  }

  state.accounts = sortAccountsList(allAccounts);
  state.currentUser = matched;
  state.activeTab = 'forward';
  state.forwardSubTab = 'overview';

  startRealtimeListeners();
  showWorkspace();
}

function startRealtimeListeners() {
  stopRealtimeListeners();
  if (!db || !fbUser) return;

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
        smartRefreshCoordinatorUI();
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
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Items snapshot error:', err)
  );

  // 3. Lắng nghe bản nháp dịch xuôi
  const unsubForwardDrafts = onSnapshot(
    getForwardDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.forwardDraftsByUser = map;
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Forward drafts snapshot error:', err)
  );

  // 4. Lắng nghe bản nháp dịch ngược
  const unsubBackDrafts = onSnapshot(
    getBackDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.backDraftsByUser = map;
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Back drafts snapshot error:', err)
  );

  // 5. Lắng nghe bản nháp đánh giá Hội đồng chuyên gia
  const unsubExpertDrafts = onSnapshot(
    getExpertDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.expertDraftsByUser = map;
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Expert drafts snapshot error:', err)
  );

  // 6. Lắng nghe toàn bộ lịch sử đã gửi (phân tách Dịch xuôi, Dịch ngược, Đánh giá chuyên gia)
  const unsubHistory = onSnapshot(
    getSubmissionHistoryCol(),
    (snap) => {
      const forwardList = [];
      const backList = [];
      const expertList = [];

      snap.forEach(d => {
        const rec = { id: d.id, ...d.data() };
        // Không tính các bản gửi từ 2 tài khoản Điều phối viên vào vai trò khác
        if (isAllowedCoordinatorEmail(rec.submittedByEmail)) return;

        const rk = String(rec.roleKey || '').trim().toLowerCase();
        if (rk === 'back') {
          backList.push(rec);
        } else if (rk === 'expert_forward') {
          expertList.push(rec);
        } else if (!rk || rk === 'forward' || rk === 't1' || rk === 't2') {
          forwardList.push(rec);
        }
      });

      const sortNewest = (a, b) => getTimestampMs(b.serverTimestamp || b.submittedAt) - getTimestampMs(a.serverTimestamp || a.submittedAt);
      forwardList.sort(sortNewest);
      backList.sort(sortNewest);
      expertList.sort(sortNewest);

      state.forwardSubmissions = forwardList;
      state.backSubmissions = backList;
      state.expertSubmissions = expertList;

      if (state.currentUser) {
        smartRefreshCoordinatorUI();
        const modal = document.getElementById('submitted-preview-modal');
        if (modal && !modal.classList.contains('hidden')) {
          renderSubmittedModalContent();
        }
      }
    },
    (err) => console.error('Submission history snapshot error:', err)
  );

  // 7. Lắng nghe Bản dịch xuôi tổng hợp
  const unsubSynthesis = onSnapshot(
    getForwardSynthesisDoc(),
    (snap) => {
      state.synthesisDoc = snap.exists() ? (snap.data() || null) : null;
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Forward synthesis snapshot error:', err)
  );

  // 8. Lắng nghe toàn bộ các phiên bản Bản dịch xuôi tổng hợp đã lưu
  const unsubSynthesisVersions = onSnapshot(
    getSynthesisVersionsCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const va = Number(a.versionNumber || 0);
        const vb = Number(b.versionNumber || 0);
        if (vb !== va) return vb - va;
        return getTimestampMs(b.serverTimestamp || b.createdAt) - getTimestampMs(a.serverTimestamp || a.createdAt);
      });
      state.synthesisVersions = list;
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Synthesis versions snapshot error:', err)
  );

  activeUnsubscribers = [
    unsubAccounts,
    unsubItems,
    unsubForwardDrafts,
    unsubBackDrafts,
    unsubExpertDrafts,
    unsubHistory,
    unsubSynthesis,
    unsubSynthesisVersions
  ];
}

function smartRefreshCoordinatorUI() {
  const activeEl = document.activeElement;
  const isTypingInSynthesis =
    state.activeTab === 'forward' &&
    state.forwardSubTab === 'synthesis' &&
    state.synthesisMode === 'edit' &&
    activeEl &&
    (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT');

  if (!isTypingInSynthesis) {
    renderCoordinatorPage();
    return;
  }

  document.querySelectorAll('[data-bind-synthesis]').forEach(el => {
    if (el === activeEl) return;
    const [itemId, prop] = el.getAttribute('data-bind-synthesis').split(':');
    if (!(state.synthesisLocalDrafts[itemId] && prop in state.synthesisLocalDrafts[itemId])) {
      const savedVal = getSavedSynthesisEntry(itemId)[prop] || '';
      if (el.value !== savedVal) {
        el.value = savedVal;
        autoResizeTextarea(el);
      }
    }
  });
  updateSynthesisLiveProgressUI();
}

async function handleLogout() {
  clearTimeout(synthesisAutoSaveTimer);
  stopRealtimeListeners();
  state.currentUser = null;
  state.accounts = [];
  state.forwardDraftsByUser = {};
  state.backDraftsByUser = {};
  state.expertDraftsByUser = {};
  state.forwardSubmissions = [];
  state.backSubmissions = [];
  state.expertSubmissions = [];
  state.synthesisDoc = null;
  state.synthesisVersions = [];
  state.synthesisLocalDrafts = {};
  try {
    if (auth) await signOut(auth);
  } catch (err) {
    console.error('Sign out error:', err);
  }
  showLoginScreen();
  showToast('Đã đăng xuất khỏi tài khoản.', 'info');
}

// ============================================================================
// 7. RENDER GIAO DIỆN ĐIỀU PHỐI VIÊN (3 MỤC CHÍNH + QUẢN LÝ TÀI KHOẢN)
// ============================================================================
function setActiveTab(tab) {
  if (!COORDINATOR_TABS.includes(tab)) return;
  if (state.activeTab === 'forward' && state.forwardSubTab === 'synthesis' && tab !== 'forward') {
    state.synthesisLocalDrafts = {};
    state.synthesisMode = 'view';
  }
  state.activeTab = tab;
  renderCoordinatorPage();
}

function setForwardSubTab(subTab) {
  if (state.forwardSubTab === 'synthesis' && subTab !== 'synthesis') {
    state.synthesisLocalDrafts = {};
    state.synthesisMode = 'view';
  }
  state.activeTab = 'forward';
  state.forwardSubTab = subTab || 'overview';
  renderCoordinatorPage();
}

function setSynthesisMode(mode) {
  const nextMode = mode === 'edit' ? 'edit' : 'view';
  if (state.synthesisMode === 'edit' && nextMode === 'view') {
    state.synthesisLocalDrafts = {};
  }
  state.synthesisMode = nextMode;
  renderCoordinatorPage();
}

function setBackSubTab(subTab) {
  state.activeTab = 'back';
  state.backSubTab = subTab || 'overview';
  renderCoordinatorPage();
}

function setExpertSubTab(subTab) {
  state.activeTab = 'expert';
  state.expertSubTab = subTab || 'overview';
  renderCoordinatorPage();
}

function switchSubmissionsTabFilter(filterKey) {
  submissionsTabFilterKey = filterKey || 'ALL';
  renderCoordinatorPage();
}

function switchBackSubmissionsTabFilter(filterKey) {
  backSubmissionsTabFilterKey = filterKey || 'ALL';
  renderCoordinatorPage();
}

function switchExpertSubmissionsTabFilter(filterKey) {
  expertSubmissionsTabFilterKey = filterKey || 'ALL';
  renderCoordinatorPage();
}

function renderCoordinatorPage() {
  if (!state.currentUser) return;

  const badgeCounts = {
    forward: state.forwardSubmissions.length,
    back: state.backSubmissions.length,
    expert: state.expertSubmissions.length,
    accounts: state.accounts.length
  };

  const tabsEl = document.getElementById('sidebar-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = COORDINATOR_TABS.map((t, idx) => {
      const active = state.activeTab === t;
      const divider = idx === 3 ? '<div class="my-1.5 border-t border-sky-100"></div>' : '';
      return `
        ${divider}
        <button type="button" onclick="setActiveTab('${t}')" class="w-full text-left px-3 py-2 text-sm font-semibold rounded-xl transition flex items-center justify-between gap-2 ${
          active ? 'bg-sky-500 text-white shadow-sm' : 'text-sky-900 hover:bg-sky-50'
        }">
          <span>${TAB_META[t].label}</span>
          <span class="px-2 py-0.5 text-[11px] font-bold rounded-full ${
            active ? 'bg-white/20 text-white' : 'bg-sky-100 text-sky-800'
          }">${badgeCounts[t]}</span>
        </button>
      `;
    }).join('');
  }

  const actionsEl = document.getElementById('sidebar-actions');
  if (actionsEl) {
    actionsEl.innerHTML = `
      <button type="button" onclick="openOriginalPreviewModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100 text-sky-900 transition">
        Xem bản gốc (EN)
      </button>
      <button type="button" onclick="openExportModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
        Xuất dữ liệu
      </button>
    `;
  }

  const main = document.getElementById('app-content');
  if (!main) return;

  if (state.activeTab === 'forward') {
    main.innerHTML = renderForwardSection();
    if (state.forwardSubTab === 'synthesis' && state.synthesisMode === 'edit') {
      requestAnimationFrame(() => {
        document.querySelectorAll('#app-content textarea[data-bind-synthesis]').forEach(autoResizeTextarea);
      });
    }
  } else if (state.activeTab === 'back') {
    main.innerHTML = renderBackSection();
  } else if (state.activeTab === 'expert') {
    main.innerHTML = renderExpertSection();
  } else if (state.activeTab === 'accounts') {
    main.innerHTML = renderAccountsTab();
  }
}

// ============================================================================
// 5. CHỈNH SỬA THÔNG TIN CÁ NHÂN ĐIỀU PHỐI VIÊN & XEM THÔNG TIN TÀI KHOẢN
// ============================================================================
function openProfileEditModal() {
  if (!state.currentUser) return;
  const nameEl = document.getElementById('edit-profile-name');
  const degreeEl = document.getElementById('edit-profile-degree');
  const specEl = document.getElementById('edit-profile-specialty');
  const orgEl = document.getElementById('edit-profile-org');
  const emailEl = document.getElementById('edit-profile-email');
  const errEl = document.getElementById('edit-profile-error');
  const btnEl = document.getElementById('edit-profile-submit-btn');

  if (nameEl) nameEl.value = state.currentUser.name || '';
  if (degreeEl) degreeEl.value = state.currentUser.degree || '';
  if (specEl) specEl.value = state.currentUser.specialty || '';
  if (orgEl) orgEl.value = state.currentUser.org || '';
  if (emailEl) emailEl.value = getUserEmail(fbUser) || state.currentUser.email || '';
  if (errEl) errEl.classList.add('hidden');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.textContent = 'Lưu thông tin';
  }
  openModal('profile-edit-modal');
  if (nameEl) setTimeout(() => nameEl.focus(), 50);
}

async function handleProfileEditSubmit(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!state.currentUser || !isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const nameEl = document.getElementById('edit-profile-name');
  const degreeEl = document.getElementById('edit-profile-degree');
  const specEl = document.getElementById('edit-profile-specialty');
  const orgEl = document.getElementById('edit-profile-org');
  const errEl = document.getElementById('edit-profile-error');
  const btnEl = document.getElementById('edit-profile-submit-btn');

  const fullName = (nameEl ? nameEl.value : '').trim();
  const degreeVal = (degreeEl ? degreeEl.value : '').trim();
  const specialtyVal = (specEl ? specEl.value : '').trim();
  const orgVal = (orgEl ? orgEl.value : '').trim();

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
    btnEl.textContent = 'Đang lưu...';
  }

  const accountId = state.currentUser.id || fbUser.uid;
  const lockedEmail = getUserEmail(fbUser) || (state.currentUser.email || '').trim().toLowerCase();
  const patch = {
    name: fullName,
    degree: degreeVal,
    specialty: specialtyVal,
    org: orgVal,
    email: lockedEmail,
    authUid: fbUser.uid,
    role: 'coordinator',
    profileCompleted: true
  };

  try {
    await setDoc(getAccountDoc(accountId), patch, { merge: true });
    state.currentUser = { ...state.currentUser, ...patch };
    updateHeaderUserBar();
    closeModal('profile-edit-modal');
    renderCoordinatorPage();
    showToast('Đã cập nhật thông tin cá nhân thành công.', 'success');
  } catch (err) {
    console.error('Lỗi cập nhật thông tin cá nhân:', err);
    if (errEl) {
      errEl.textContent = 'Không thể lưu thông tin. Vui lòng thử lại.';
      errEl.classList.remove('hidden');
    }
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = 'Lưu thông tin';
    }
  }
}

function openAccountViewModal(accId) {
  const acc = state.accounts.find(a => a.id === accId);
  if (!acc) return;
  const lastAccessMs = getAccountLastAccessMs(acc);
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || '—';
  };
  setText('view-acc-name', formatFullNameWithDegree(acc.name, acc.degree) || acc.name || '—');
  setText('view-acc-last-access', lastAccessMs ? formatSavedTime(lastAccessMs) : 'Chưa ghi nhận');
  setText('view-acc-degree', acc.degree || 'Chưa cập nhật');
  setText('view-acc-specialty', acc.specialty || 'Chưa cập nhật');
  setText('view-acc-org', acc.org || 'Chưa cập nhật');
  setText('view-acc-email', acc.email || '—');
  openModal('account-view-modal');
}

// ============================================================================
// 6. TÍNH TOÁN TIẾN ĐỘ (DỊCH XUÔI / DỊCH NGƯỢC / CHUYÊN GIA) & LẦN TRUY CẬP GẦN NHẤT
// ============================================================================
function findUserDraftDoc(draftMap, acc, emailField = 'translatorEmail') {
  const accEmail = String(acc.email || '').trim().toLowerCase();
  let draftDoc = draftMap[acc.id] || (acc.authUid && draftMap[acc.authUid]);
  if (!draftDoc && accEmail) {
    draftDoc = Object.values(draftMap).find(
      d => String(d[emailField] || '').trim().toLowerCase() === accEmail
    );
  }
  return draftDoc || null;
}

function getTranslatorDraftProgress(acc) {
  const ids = getOrderedItemIds();
  const total = ids.length;
  const draftDoc = findUserDraftDoc(state.forwardDraftsByUser, acc, 'translatorEmail');
  const itemsMap = (draftDoc && draftDoc.items) || {};
  const completed = ids.filter(id => ((itemsMap[id] && itemsMap[id].text) || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percent, hasDraft: Boolean(draftDoc), updatedAt: (draftDoc && draftDoc.updatedAt) || '' };
}

function getBackDraftProgress(acc) {
  const ids = getOrderedItemIds();
  const total = ids.length;
  const draftDoc = findUserDraftDoc(state.backDraftsByUser, acc, 'translatorEmail');
  const itemsMap = (draftDoc && draftDoc.items) || {};
  const completed = ids.filter(id => ((itemsMap[id] && itemsMap[id].text) || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percent, hasDraft: Boolean(draftDoc), updatedAt: (draftDoc && draftDoc.updatedAt) || '' };
}

function getExpertDraftProgress(acc) {
  const ids = getOrderedItemIds();
  const total = ids.length;
  const draftDoc = findUserDraftDoc(state.expertDraftsByUser, acc, 'expertEmail');
  const forwardEval = (draftDoc && draftDoc.forward) || {};
  const completed = ids.filter(id => {
    const entry = forwardEval[id];
    if (!entry) return false;
    const sc = Number(entry.score || 0);
    if (sc < 1 || sc > 4) return false;
    if (sc <= 3 && !String(entry.comment || '').trim()) return false;
    return true;
  }).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percent, hasDraft: Boolean(draftDoc), updatedAt: (draftDoc && draftDoc.updatedAt) || '' };
}

function getSubmissionsForAccountInList(acc, list) {
  const accEmail = String(acc.email || '').trim().toLowerCase();
  return (list || []).filter(sub => {
    const subEmail = String(sub.submittedByEmail || '').trim().toLowerCase();
    return (
      (acc.id && (sub.translatorKey === acc.id || sub.expertKey === acc.id || sub.submittedByUid === acc.id)) ||
      (acc.authUid && (sub.submittedByUid === acc.authUid || sub.translatorKey === acc.authUid || sub.expertKey === acc.authUid)) ||
      (accEmail && subEmail === accEmail)
    );
  });
}

function getSubmissionsForAccount(acc) {
  return getSubmissionsForAccountInList(acc, state.forwardSubmissions);
}

function getBackSubmissionsForAccount(acc) {
  return getSubmissionsForAccountInList(acc, state.backSubmissions);
}

function getExpertSubmissionsForAccount(acc) {
  return getSubmissionsForAccountInList(acc, state.expertSubmissions);
}

function getAccountLastAccessMs(acc) {
  if (!acc) return 0;
  const candidates = [
    getTimestampMs(acc.lastAccessAt),
    getTimestampMs(acc.updatedAt)
  ];

  const fd = findUserDraftDoc(state.forwardDraftsByUser, acc, 'translatorEmail');
  if (fd) candidates.push(getTimestampMs(fd.updatedAt));

  const bd = findUserDraftDoc(state.backDraftsByUser, acc, 'translatorEmail');
  if (bd) candidates.push(getTimestampMs(bd.updatedAt));

  const ed = findUserDraftDoc(state.expertDraftsByUser, acc, 'expertEmail');
  if (ed) candidates.push(getTimestampMs(ed.updatedAt));

  [
    ...getSubmissionsForAccount(acc),
    ...getBackSubmissionsForAccount(acc),
    ...getExpertSubmissionsForAccount(acc)
  ].forEach(sub => {
    candidates.push(getTimestampMs(sub.serverTimestamp || sub.submittedAt));
  });

  return Math.max(0, ...candidates);
}

function matchesSubmissionFilter(sub, filterKey) {
  if (!filterKey || filterKey === 'ALL') return true;
  const keyLower = String(filterKey).trim().toLowerCase();
  const subKey = String(sub.translatorKey || sub.expertKey || '').trim();
  const subUid = String(sub.submittedByUid || '').trim();
  const subEmail = String(sub.submittedByEmail || '').trim().toLowerCase();
  const subBy = String(sub.submittedBy || '').trim().toLowerCase();

  if (subKey === filterKey || subUid === filterKey || subEmail === keyLower || subBy === keyLower) {
    return true;
  }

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

// ============================================================================
// 6B. XỬ LÝ BẢN DỊCH XUÔI TỔNG HỢP (TỰ ĐỘNG LƯU & ĐƯA SANG CHUYÊN GIA / DỊCH NGƯỢC)
// ============================================================================
function getSavedSynthesisEntry(itemId) {
  if (state.synthesisDoc && state.synthesisDoc.items && state.synthesisDoc.items[itemId]) {
    const entry = state.synthesisDoc.items[itemId];
    return {
      text: entry.text || '',
      note: entry.note || '',
      updatedAt: entry.updatedAt || ''
    };
  }
  const fallbackT12 = (state.items[itemId] && state.items[itemId].t12) || '';
  return { text: fallbackT12, note: '', updatedAt: '' };
}

function getSynthesisFieldValue(itemId, prop) {
  if (state.synthesisLocalDrafts[itemId] && prop in state.synthesisLocalDrafts[itemId]) {
    return state.synthesisLocalDrafts[itemId][prop];
  }
  return getSavedSynthesisEntry(itemId)[prop] || '';
}

function getDirtySynthesisIds() {
  return Object.keys(state.synthesisLocalDrafts).filter(
    id => state.synthesisLocalDrafts[id] && Object.keys(state.synthesisLocalDrafts[id]).length > 0
  );
}

function setSynthesisAutoSaveStatusUI(status, detail = '') {
  const el = document.getElementById('synthesis-auto-save-status');
  if (!el) return;
  if (status === 'dirty') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>${escapeHtml(detail || 'Có thay đổi chưa lưu')}</span>`;
  } else if (status === 'saving') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span><span>${escapeHtml(detail || 'Đang lưu...')}</span>`;
  } else if (status === 'error') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-rose-50 text-rose-700 border border-rose-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span><span>${escapeHtml(detail || 'Lỗi khi lưu')}</span>`;
  } else {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>${escapeHtml(detail || 'Đã lưu')}</span>`;
  }
}

function updateSynthesisLiveProgressUI() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isAllDone = total > 0 && completed >= total;

  const badge = document.getElementById('synthesis-progress-badge');
  if (badge) badge.textContent = `${completed}/${total} (${percent}%)`;

  const allEl = document.getElementById('syn-filter-all');
  if (allEl) allEl.textContent = String(total);

  const unfEl = document.getElementById('syn-filter-unfinished');
  if (unfEl) unfEl.textContent = String(total - completed);

  const syncBtn = document.getElementById('btn-sync-synthesis');
  if (syncBtn && !isPublishingSynthesis) {
    syncBtn.className = `px-4 py-2 text-sm font-bold rounded-xl shadow-sm transition ${
      isAllDone
        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
        : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
    }`;
    syncBtn.title = isAllDone
      ? 'Lưu phiên bản mới và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia'
      : `Cần điền đầy đủ tất cả ${total} mục trước khi đồng bộ`;
  }

  orderedIds.forEach(id => {
    const numEl = document.getElementById(`syn-row-num-${id}`);
    if (numEl) {
      const done = (getSynthesisFieldValue(id, 'text') || '').trim().length > 0;
      numEl.className = `text-xs font-bold ${done ? 'text-emerald-700' : 'text-slate-500'}`;
    }
  });
}

function setSynthesisFilter(filter) {
  state.synthesisFilter = filter || 'ALL';
  renderCoordinatorPage();
}

function updateSynthesisField(itemId, prop, value) {
  if (!state.items[itemId]) return;
  const savedVal = getSavedSynthesisEntry(itemId)[prop] || '';

  if (!state.synthesisLocalDrafts[itemId]) state.synthesisLocalDrafts[itemId] = {};
  if (savedVal === value) {
    delete state.synthesisLocalDrafts[itemId][prop];
    if (Object.keys(state.synthesisLocalDrafts[itemId]).length === 0) {
      delete state.synthesisLocalDrafts[itemId];
    }
  } else {
    state.synthesisLocalDrafts[itemId][prop] = value;
  }

  updateSynthesisLiveProgressUI();
  setSynthesisAutoSaveStatusUI(getDirtySynthesisIds().length > 0 ? 'dirty' : 'saved');
}

async function flushAutoSaveSynthesis() {
  clearTimeout(synthesisAutoSaveTimer);
  const dirtyIds = getDirtySynthesisIds();
  if (dirtyIds.length === 0) {
    setSynthesisAutoSaveStatusUI('saved');
    return true;
  }
  if (!isCloudReady()) {
    setSynthesisAutoSaveStatusUI('error', 'Chưa kết nối máy chủ');
    return false;
  }
  if (isSynthesisAutoSaving) {
    hasQueuedSynthesisAutoSave = true;
    return false;
  }

  isSynthesisAutoSaving = true;
  setSynthesisAutoSaveStatusUI('saving', 'Đang lưu bản nháp...');

  const nowIso = new Date().toISOString();
  const itemsPatch = {};
  const snapshotToClear = {};

  dirtyIds.forEach(id => {
    const prev = getSavedSynthesisEntry(id);
    const draft = state.synthesisLocalDrafts[id] || {};
    itemsPatch[id] = {
      text: 'text' in draft ? draft.text : (prev.text || ''),
      note: 'note' in draft ? draft.note : (prev.note || ''),
      updatedAt: nowIso
    };
    snapshotToClear[id] = { ...draft };
  });

  const updatedBy = formatFullNameWithDegree(
    state.currentUser && state.currentUser.name,
    state.currentUser && state.currentUser.degree
  ) || getUserEmail(fbUser) || 'Điều phối viên';

  try {
    await setDoc(getForwardSynthesisDoc(), {
      updatedAt: nowIso,
      updatedBy,
      items: itemsPatch
    }, { merge: true });

    if (!state.synthesisDoc) state.synthesisDoc = { items: {} };
    if (!state.synthesisDoc.items) state.synthesisDoc.items = {};
    Object.assign(state.synthesisDoc.items, itemsPatch);
    state.synthesisDoc.updatedAt = nowIso;
    state.synthesisDoc.updatedBy = updatedBy;

    Object.entries(snapshotToClear).forEach(([id, sentDraft]) => {
      if (!state.synthesisLocalDrafts[id]) return;
      Object.entries(sentDraft).forEach(([prop, sentVal]) => {
        if (state.synthesisLocalDrafts[id][prop] === sentVal) {
          delete state.synthesisLocalDrafts[id][prop];
        }
      });
      if (Object.keys(state.synthesisLocalDrafts[id]).length === 0) {
        delete state.synthesisLocalDrafts[id];
      }
    });

    updateSynthesisLiveProgressUI();
    const savedTime = new Date(nowIso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setSynthesisAutoSaveStatusUI('saved', `Đã lưu lúc ${savedTime}`);
    return true;
  } catch (err) {
    console.error('Error saving forward synthesis draft:', err);
    setSynthesisAutoSaveStatusUI('error', 'Lỗi khi lưu');
    return false;
  } finally {
    isSynthesisAutoSaving = false;
    hasQueuedSynthesisAutoSave = false;
  }
}

function updateSynthesisLiveProgressUI() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  const badge = document.getElementById('synthesis-progress-badge');
  if (badge) badge.textContent = `${completed}/${total} (${percent}%)`;

  const allEl = document.getElementById('syn-filter-all');
  if (allEl) allEl.textContent = String(total);

  const unfEl = document.getElementById('syn-filter-unfinished');
  if (unfEl) unfEl.textContent = String(total - completed);

  orderedIds.forEach(id => {
    const numEl = document.getElementById(`syn-row-num-${id}`);
    if (numEl) {
      const done = (getSynthesisFieldValue(id, 'text') || '').trim().length > 0;
      numEl.className = `text-xs font-bold ${done ? 'text-emerald-700' : 'text-slate-500'}`;
    }
  });
}

function setSynthesisFilter(filter) {
  state.synthesisFilter = filter || 'ALL';
  renderCoordinatorPage();
}

function updateSynthesisField(itemId, prop, value) {
  if (!state.items[itemId]) return;
  const savedVal = getSavedSynthesisEntry(itemId)[prop] || '';

  if (!state.synthesisLocalDrafts[itemId]) state.synthesisLocalDrafts[itemId] = {};
  if (savedVal === value) {
    delete state.synthesisLocalDrafts[itemId][prop];
    if (Object.keys(state.synthesisLocalDrafts[itemId]).length === 0) {
      delete state.synthesisLocalDrafts[itemId];
    }
  } else {
    state.synthesisLocalDrafts[itemId][prop] = value;
  }

  updateSynthesisLiveProgressUI();

  if (getDirtySynthesisIds().length > 0) {
    setSynthesisAutoSaveStatusUI('saving');
    clearTimeout(synthesisAutoSaveTimer);
    synthesisAutoSaveTimer = setTimeout(() => {
      flushAutoSaveSynthesis();
    }, 650);
  } else {
    clearTimeout(synthesisAutoSaveTimer);
    setSynthesisAutoSaveStatusUI('saved');
  }
}

async function flushAutoSaveSynthesis() {
  clearTimeout(synthesisAutoSaveTimer);
  const dirtyIds = getDirtySynthesisIds();
  if (dirtyIds.length === 0) {
    setSynthesisAutoSaveStatusUI('saved');
    return;
  }
  if (!isCloudReady()) {
    setSynthesisAutoSaveStatusUI('error', 'Chưa kết nối máy chủ');
    return;
  }
  if (isSynthesisAutoSaving) {
    hasQueuedSynthesisAutoSave = true;
    return;
  }

  isSynthesisAutoSaving = true;
  setSynthesisAutoSaveStatusUI('saving');

  const nowIso = new Date().toISOString();
  const itemsPatch = {};
  const snapshotToClear = {};

  dirtyIds.forEach(id => {
    const prev = getSavedSynthesisEntry(id);
    const draft = state.synthesisLocalDrafts[id] || {};
    itemsPatch[id] = {
      text: 'text' in draft ? draft.text : (prev.text || ''),
      note: 'note' in draft ? draft.note : (prev.note || ''),
      updatedAt: nowIso
    };
    snapshotToClear[id] = { ...draft };
  });

  const updatedBy = formatFullNameWithDegree(
    state.currentUser && state.currentUser.name,
    state.currentUser && state.currentUser.degree
  ) || getUserEmail(fbUser) || 'Điều phối viên';

  try {
    await setDoc(getForwardSynthesisDoc(), {
      updatedAt: nowIso,
      updatedBy,
      items: itemsPatch
    }, { merge: true });

    if (!state.synthesisDoc) state.synthesisDoc = { items: {} };
    if (!state.synthesisDoc.items) state.synthesisDoc.items = {};
    Object.assign(state.synthesisDoc.items, itemsPatch);
    state.synthesisDoc.updatedAt = nowIso;
    state.synthesisDoc.updatedBy = updatedBy;

    Object.entries(snapshotToClear).forEach(([id, sentDraft]) => {
      if (!state.synthesisLocalDrafts[id]) return;
      Object.entries(sentDraft).forEach(([prop, sentVal]) => {
        if (state.synthesisLocalDrafts[id][prop] === sentVal) {
          delete state.synthesisLocalDrafts[id][prop];
        }
      });
      if (Object.keys(state.synthesisLocalDrafts[id]).length === 0) {
        delete state.synthesisLocalDrafts[id];
      }
    });

    updateSynthesisLiveProgressUI();
    const savedTime = new Date(nowIso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setSynthesisAutoSaveStatusUI('saved', `Đã tự động lưu lúc ${savedTime}`);
  } catch (err) {
    console.error('Error auto-saving forward synthesis:', err);
    setSynthesisAutoSaveStatusUI('error', 'Lỗi tự động lưu');
  } finally {
    isSynthesisAutoSaving = false;
    if (hasQueuedSynthesisAutoSave || getDirtySynthesisIds().length > 0) {
      hasQueuedSynthesisAutoSave = false;
      clearTimeout(synthesisAutoSaveTimer);
      synthesisAutoSaveTimer = setTimeout(() => {
        flushAutoSaveSynthesis();
      }, 400);
    }
  }
}

function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

function focusCellTextarea(tdEl) {
  if (!tdEl) return;
  const ta = tdEl.querySelector('textarea');
  if (ta && document.activeElement !== ta) ta.focus();
}

function hasUnpublishedSynthesisChanges() {
  if (!state.synthesisDoc || !state.synthesisDoc.publishedToExpert) return false;
  const pubItems = state.synthesisDoc.publishedItems || {};
  return getOrderedItemIds().some(id => {
    const currentTxt = String(getSynthesisFieldValue(id, 'text') || '').trim();
    const pubTxt = String((pubItems[id] && pubItems[id].text) || '').trim();
    return currentTxt !== pubTxt;
  });
}

function hasUnpublishedSynthesisToBackChanges() {
  if (!state.synthesisDoc || !state.synthesisDoc.publishedToBack) return false;
  const pubItems = state.synthesisDoc.publishedToBackItems || {};
  return getOrderedItemIds().some(id => {
    const currentTxt = String(getSynthesisFieldValue(id, 'text') || '').trim();
    const pubTxt = String((pubItems[id] && pubItems[id].text) || '').trim();
    return currentTxt !== pubTxt;
  });
}

function hasUnsyncedSynthesisChanges() {
  const syn = state.synthesisDoc || {};
  if (!syn.publishedToExpert || !syn.publishedToBack) return true;
  if (state.synthesisVersions.length === 0) return true;
  if (hasUnpublishedSynthesisChanges() || hasUnpublishedSynthesisToBackChanges()) return true;

  const latestVer = state.synthesisVersions[0];
  if (!latestVer || !latestVer.snapshot) return true;
  return getOrderedItemIds().some(id => {
    const curText = String(getSynthesisFieldValue(id, 'text') || '').trim();
    const curNote = String(getSynthesisFieldValue(id, 'note') || '').trim();
    const snapItem = latestVer.snapshot[id] || {};
    return curText !== String(snapItem.text || '').trim() || curNote !== String(snapItem.note || '').trim();
  });
}

function getNextSynthesisVersionNumber() {
  const maxFromList = state.synthesisVersions.reduce(
    (max, v) => Math.max(max, Number(v.versionNumber || 0)),
    0
  );
  const fromDoc = Number((state.synthesisDoc && state.synthesisDoc.latestVersionNumber) || 0);
  return Math.max(maxFromList, fromDoc) + 1;
}

function copyTranslatorItemToSynthesis(itemId, subId) {
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub || !sub.snapshot || !sub.snapshot[itemId]) {
    showToast('Không tìm thấy nội dung để sao chép.', 'error');
    return;
  }
  const textVal = stripLeadingNumber(sub.snapshot[itemId].text || '').trim();
  if (!textVal) {
    showToast('Mục này đang trống.', 'error');
    return;
  }

  const ta = document.getElementById(`syn-text-${itemId}`);
  if (ta) {
    ta.value = textVal;
    autoResizeTextarea(ta);
  }
  updateSynthesisField(itemId, 'text', textVal);
  showToast('Đã chọn nội dung vào bảng tổng hợp. Nhấn "Lưu" hoặc "Đồng bộ" để xác nhận.', 'info');
}

function confirmPrefillSynthesisFromSelect() {
  const selectEl = document.getElementById('syn-prefill-select');
  const subId = selectEl ? selectEl.value : '';
  if (!subId) {
    showToast('Vui lòng chọn một bản dịch đã gửi để nạp.', 'error');
    return;
  }
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub) {
    showToast('Không tìm thấy bản dịch đã chọn.', 'error');
    return;
  }
  const label = getSubmissionDisplayName(sub);
  openConfirmDialog(
    'Xác nhận nạp nhanh vào bảng tổng hợp',
    `Toàn bộ cột TIẾNG VIỆT (TỔNG HỢP) sẽ được nạp theo bản dịch đã gửi của "${label}".\nBạn có muốn tiếp tục không?`,
    async () => {
      getOrderedItemIds().forEach(id => {
        const snap = (sub.snapshot && sub.snapshot[id]) || {};
        const nextText = stripLeadingNumber(snap.text || '');
        const savedText = getSavedSynthesisEntry(id).text || '';
        if (!state.synthesisLocalDrafts[id]) state.synthesisLocalDrafts[id] = {};
        if (savedText === nextText) {
          delete state.synthesisLocalDrafts[id].text;
          if (Object.keys(state.synthesisLocalDrafts[id]).length === 0) {
            delete state.synthesisLocalDrafts[id];
          }
        } else {
          state.synthesisLocalDrafts[id].text = nextText;
        }
      });

      renderCoordinatorPage();
      showToast(`Đã nạp bản dịch của ${label} vào bảng. Nhấn "Lưu" hoặc "Đồng bộ" để xác nhận.`, 'info');
    }
  );
}

async function publishSynthesisAndSaveVersion({ customItemsMap = null, notePrefix = '' } = {}) {
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return false;
  }

  const orderedIds = getOrderedItemIds();
  const readEntry = (id) => {
    if (customItemsMap && customItemsMap[id]) {
      return {
        text: String(customItemsMap[id].text || '').trim(),
        note: String(customItemsMap[id].note || '').trim()
      };
    }
    return {
      text: String(getSynthesisFieldValue(id, 'text') || '').trim(),
      note: String(getSynthesisFieldValue(id, 'note') || '').trim()
    };
  };

  const missingList = [];
  orderedIds.forEach((id, idx) => {
    if (!readEntry(id).text) missingList.push(idx + 1);
  });

  if (missingList.length > 0) {
    const previewMissing = missingList.slice(0, 6).join(', ') + (missingList.length > 6 ? '...' : '');
    showToast(
      `Bắt buộc điền đầy đủ tất cả ${orderedIds.length} mục mới có thể đồng bộ sang các trang (còn ${missingList.length} mục trống — STT: ${previewMissing}).`,
      'error'
    );
    return false;
  }

  const completed = orderedIds.length;
  const nowIso = new Date().toISOString();
  const itemsPatch = {};
  const publishedItems = {};
  const publishedToBackItems = {};
  const versionSnapshot = {};

  orderedIds.forEach(id => {
    const item = state.items[id] || {};
    const { text: textVal, note: noteVal } = readEntry(id);
    itemsPatch[id] = { text: textVal, note: noteVal, updatedAt: nowIso };
    publishedItems[id] = { text: textVal, note: noteVal };
    publishedToBackItems[id] = { text: textVal };
    versionSnapshot[id] = {
      english: toSentenceCase(stripLeadingNumber(item.source || '')),
      text: textVal,
      note: noteVal
    };
  });

  const publisher = formatFullNameWithDegree(
    state.currentUser && state.currentUser.name,
    state.currentUser && state.currentUser.degree
  ) || getUserEmail(fbUser) || 'Điều phối viên';

  const versionNumber = getNextSynthesisVersionNumber();
  const versionId = `syn_v${versionNumber}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const versionRecord = {
    id: versionId,
    versionNumber,
    createdAt: nowIso,
    createdBy: publisher,
    createdByEmail: getUserEmail(fbUser) || (state.currentUser && state.currentUser.email) || '',
    completedCount: completed,
    totalCount: orderedIds.length,
    syncedToBack: true,
    syncedToExpert: true,
    note: notePrefix || '',
    snapshot: versionSnapshot
  };

  const payload = {
    updatedAt: nowIso,
    updatedBy: publisher,
    items: itemsPatch,
    publishedToExpert: true,
    publishedAt: nowIso,
    publishedBy: publisher,
    publishedItems,
    publishedToBack: true,
    publishedToBackAt: nowIso,
    publishedToBackBy: publisher,
    publishedToBackItems,
    latestVersionNumber: versionNumber,
    latestVersionId: versionId
  };

  // Lưu bản tổng hợp hiện hành (đồng bộ sang cả Dịch ngược & Chuyên gia) và ghi phiên bản vào lịch sử
  await setDoc(getForwardSynthesisDoc(), payload, { merge: true });
  await setDoc(getSynthesisVersionDoc(versionId), {
    ...versionRecord,
    serverTimestamp: serverTimestamp()
  });

  // Đồng bộ dự phòng sang trường t12 trong beaton_items
  try {
    await Promise.all(orderedIds.map(id =>
      setDoc(getItemDoc(id), { t12: publishedItems[id].text }, { merge: true })
    ));
  } catch (_) {}

  state.synthesisDoc = { ...(state.synthesisDoc || {}), ...payload };
  state.synthesisLocalDrafts = {};
  state.synthesisVersions = [
    versionRecord,
    ...state.synthesisVersions.filter(v => v.id !== versionId)
  ];

  return versionRecord;
}

async function saveSynthesisDraftOnly() {
  if (isSynthesisAutoSaving || isPublishingSynthesis) return;
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const saveBtn = document.getElementById('btn-save-synthesis-draft');
  if (getDirtySynthesisIds().length === 0) {
    state.synthesisMode = 'view';
    renderCoordinatorPage();
    showToast('Đã lưu bản nháp Bản dịch xuôi tổng hợp (không có thay đổi mới).', 'info');
    return;
  }

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Đang lưu...';
  }

  const ok = await flushAutoSaveSynthesis();
  if (ok) {
    state.synthesisMode = 'view';
    renderCoordinatorPage();
    showToast('Đã lưu bản nháp Bản dịch xuôi tổng hợp (chưa đồng bộ sang các trang).', 'success');
  } else {
    showToast('Lỗi khi lưu bản nháp lên hệ thống.', 'error');
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Lưu';
    }
  }
}

async function syncSynthesisToPages() {
  if (isPublishingSynthesis) return;
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const missingList = [];
  orderedIds.forEach((id, idx) => {
    if (!(getSynthesisFieldValue(id, 'text') || '').trim()) {
      missingList.push({ id, stt: idx + 1 });
    }
  });

  if (missingList.length > 0) {
    const previewMissing = missingList.slice(0, 6).map(x => x.stt).join(', ') + (missingList.length > 6 ? '...' : '');
    showToast(
      `Bắt buộc điền đầy đủ tất cả ${orderedIds.length} mục mới có thể đồng bộ sang các trang (còn ${missingList.length} mục trống — STT: ${previewMissing}).`,
      'error'
    );
    const firstMissing = missingList[0];
    if (firstMissing) {
      const focusFirstMissing = () => {
        const ta = document.getElementById(`syn-text-${firstMissing.id}`);
        if (ta) {
          ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => ta.focus(), 200);
        }
      };
      if (!document.getElementById(`syn-text-${firstMissing.id}`)) {
        state.synthesisFilter = 'ALL';
        renderCoordinatorPage();
        setTimeout(focusFirstMissing, 100);
      } else {
        focusFirstMissing();
      }
    }
    return;
  }

  if (!hasUnsyncedSynthesisChanges()) {
    state.synthesisMode = 'view';
    renderCoordinatorPage();
    showToast('Bản dịch xuôi tổng hợp không có thay đổi mới và đã đồng bộ sang Dịch ngược & Chuyên gia.', 'info');
    return;
  }

  isPublishingSynthesis = true;
  const syncBtn = document.getElementById('btn-sync-synthesis');
  if (syncBtn) {
    syncBtn.disabled = true;
    syncBtn.textContent = 'Đang đồng bộ...';
  }

  try {
    clearTimeout(synthesisAutoSaveTimer);
    const savedVer = await publishSynthesisAndSaveVersion();
    if (savedVer) {
      state.synthesisMode = 'view';
      renderCoordinatorPage();
      showToast(
        `Đã lưu Phiên bản #${savedVer.versionNumber} và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia!`,
        'success'
      );
    }
  } catch (err) {
    console.error('Sync synthesis to pages error:', err);
    showToast('Lỗi khi đồng bộ dữ liệu sang các trang.', 'error');
    if (syncBtn) {
      syncBtn.disabled = false;
      syncBtn.textContent = 'Đồng bộ';
    }
  } finally {
    isPublishingSynthesis = false;
  }
}

function cancelSynthesisEditMode() {
  clearTimeout(synthesisAutoSaveTimer);
  const doCancel = () => {
    state.synthesisLocalDrafts = {};
    state.synthesisMode = 'view';
    renderCoordinatorPage();
  };

  if (getDirtySynthesisIds().length > 0) {
    openConfirmDialog(
      'Hủy thay đổi chưa lưu',
      'Bạn đang có thay đổi chưa được lưu trong Bản dịch xuôi tổng hợp.\nBạn có chắc chắn muốn hủy bỏ các thay đổi này và quay lại chế độ Xem?',
      doCancel
    );
  } else {
    doCancel();
  }
}

async function cancelSynthesisEditMode() {
  await flushAutoSaveSynthesis();
  state.synthesisMode = 'view';
  renderCoordinatorPage();
}

function scrollToSynthesisHistory() {
  const el = document.getElementById('synthesis-versions-section');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function confirmRestoreSynthesisVersion(versionId) {
  const ver = state.synthesisVersions.find(v => v.id === versionId);
  if (!ver || !ver.snapshot) {
    showToast('Không tìm thấy phiên bản để khôi phục.', 'error');
    return;
  }
  const verLabel = `Phiên bản #${ver.versionNumber || '?'}`;
  openConfirmDialog(
    `Khôi phục ${verLabel}`,
    `Nội dung Bản dịch xuôi tổng hợp sẽ được khôi phục theo ${verLabel}, đồng thời lưu thành phiên bản mới và tự động cập nhật sang trang Dịch ngược & Hội đồng chuyên gia.\nBạn có chắc chắn muốn tiếp tục?`,
    async () => {
      try {
        clearTimeout(synthesisAutoSaveTimer);
        const savedVer = await publishSynthesisAndSaveVersion({
          customItemsMap: ver.snapshot,
          notePrefix: `Khôi phục từ ${verLabel}`
        });
        if (savedVer) {
          state.synthesisMode = 'view';
          renderCoordinatorPage();
          showToast(
            `Đã khôi phục ${verLabel} thành Phiên bản #${savedVer.versionNumber} và cập nhật sang Dịch ngược & Chuyên gia!`,
            'success'
          );
        }
      } catch (err) {
        console.error('Restore synthesis version error:', err);
        showToast('Lỗi khi khôi phục phiên bản.', 'error');
      }
    }
  );
}

async function downloadSynthesisVersionExcel(versionId) {
  const ver = state.synthesisVersions.find(v => v.id === versionId);
  if (!ver) {
    showToast('Không tìm thấy phiên bản để tải xuống.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const verNum = ver.versionNumber || 1;
  const createdTime = formatSavedTime(ver.serverTimestamp || ver.createdAt) || '—';
  const metaRows = [
    [`BẢN DỊCH XUÔI TỔNG HỢP (PHIÊN BẢN #${verNum}) — BACK-PAQ-10`, ''],
    ['Người lưu', `${ver.createdBy || 'Điều phối viên'}${ver.createdByEmail ? ` (${ver.createdByEmail})` : ''}`],
    ['Thời gian lưu & đồng bộ', createdTime],
    ['Trạng thái đồng bộ', 'Đã đưa sang trang Dịch ngược & Hội đồng chuyên gia'],
    ['Tiến độ hoàn thành', `${ver.completedCount ?? orderedIds.length}/${ver.totalCount ?? orderedIds.length} mục`]
  ];

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT (TỔNG HỢP)', 'GHI CHÚ'];
  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const snap = (ver.snapshot && ver.snapshot[id]) || {};
    return [
      idx + 1,
      snap.english || toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber(snap.text || ''),
      snap.note || ''
    ];
  });

  const dateStamp = (ver.createdAt || new Date().toISOString()).slice(0, 10);
  await exportRowsToExcel(
    `BanDichXuoiTongHop_v${verNum}_BackPAQ10_${dateStamp}`,
    `PhienBan_${verNum}`,
    [...metaRows, [], headerRow, ...dataRows],
    [{ wch: 8 }, { wch: 48 }, { wch: 48 }, { wch: 32 }]
  );
}

async function exportSynthesisExcel() {
  const orderedIds = getOrderedItemIds();
  const syn = state.synthesisDoc || {};
  const latestVerNum = syn.latestVersionNumber || (state.synthesisVersions[0] && state.synthesisVersions[0].versionNumber) || '';
  const isSyncedBoth = Boolean(syn.publishedToExpert && syn.publishedToBack);
  const syncedTime = formatSavedTime(syn.publishedAt || syn.publishedToBackAt || syn.updatedAt) || '—';

  const metaRows = [
    ['BẢN DỊCH XUÔI TỔNG HỢP — BACK-PAQ-10', ''],
    ['Phiên bản hiện hành', latestVerNum ? `Phiên bản #${latestVerNum}` : 'Bản nháp'],
    ['Cập nhật lần cuối', syn.updatedAt ? formatSavedTime(syn.updatedAt) : '—'],
    ['Đồng bộ Dịch ngược & Chuyên gia', isSyncedBoth ? `Đã đồng bộ (${syncedTime})` : 'Chưa đồng bộ']
  ];

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT (TỔNG HỢP)', 'GHI CHÚ'];
  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    return [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber(getSynthesisFieldValue(id, 'text') || ''),
      getSynthesisFieldValue(id, 'note') || ''
    ];
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  await exportRowsToExcel(
    `BanDichXuoiTongHop_BackPAQ10_${dateStamp}`,
    'BanDichXuoiTongHop',
    [...metaRows, [], headerRow, ...dataRows],
    [{ wch: 8 }, { wch: 48 }, { wch: 48 }, { wch: 32 }]
  );
}

// ============================================================================
// 7B. MỤC CHÍNH 1: DỊCH XUÔI (Tổng quan | Bản đã gửi | Bản tổng hợp)
// ============================================================================
function renderForwardSection() {
  const subTabs = [
    { key: 'overview', label: 'Tổng quan' },
    { key: 'submissions', label: `Bản đã gửi (${state.forwardSubmissions.length})` },
    { key: 'synthesis', label: 'Bản tổng hợp' }
  ];

  let bodyHtml = '';
  if (state.forwardSubTab === 'submissions') bodyHtml = renderSubmissionsTab();
  else if (state.forwardSubTab === 'synthesis') bodyHtml = renderSynthesisTab();
  else bodyHtml = renderOverviewTab();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">DỊCH XUÔI</h2>
          <div class="flex flex-wrap items-center gap-1.5">
            ${subTabs.map(st => `
              <button type="button" onclick="setForwardSubTab('${st.key}')" class="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                state.forwardSubTab === st.key
                  ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                  : 'bg-sky-50/70 text-sky-900 border-sky-200 hover:bg-sky-100'
              }">
                ${st.label}
              </button>
            `).join('')}
          </div>
        </div>
        <button type="button" onclick="exportCSV()" class="px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition">
          Xuất bảng tổng hợp Excel
        </button>
      </div>

      ${bodyHtml}
    </div>
  `;
}

function renderOverviewTab() {
  const translators = state.accounts.filter(acc => {
    if (isAllowedCoordinatorEmail(acc.email)) return false;
    const hasActivity = getTranslatorDraftProgress(acc).hasDraft || getSubmissionsForAccount(acc).length > 0;
    const isForwardRole = !acc.role || acc.role === 'forward' || acc.role === 't1' || acc.role === 't2';
    return hasActivity || isForwardRole;
  });
  const submittedTranslatorCount = translators.filter(a => getSubmissionsForAccount(a).length > 0).length;
  const totalSubmissions = state.forwardSubmissions.length;

  return `
    <div class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Người dịch xuôi tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${translators.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-emerald-600">Người dịch đã gửi bản</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${submittedTranslatorCount} / ${translators.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Tổng số bản đã gửi</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${totalSubmissions}</div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 border-b border-sky-200 bg-sky-100/80 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ từng người dịch xuôi</h3>
        </div>

        ${translators.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có người dịch nào đăng nhập vào trang Dịch xuôi.
          </div>
        ` : `
          <div class="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            ${translators.map(acc => {
              const prog = getTranslatorDraftProgress(acc);
              const subs = getSubmissionsForAccount(acc);
              const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
              const latestSubTime = subs.length > 0 ? formatSavedTime(subs[0].serverTimestamp || subs[0].submittedAt) : '';
              return `
                <div class="p-4 rounded-xl border border-sky-200 bg-sky-50/30 space-y-3">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="font-bold text-sm text-sky-950">${escapeHtml(displayName)}</div>
                      <div class="text-xs font-mono text-slate-500">${escapeHtml(acc.email || '')}</div>
                      ${(acc.specialty || acc.org) ? `<div class="text-xs text-slate-500 mt-0.5">${escapeHtml([acc.specialty, acc.org].filter(Boolean).join(' • '))}</div>` : ''}
                    </div>
                    <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${subs.length > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                      ${subs.length > 0 ? `Đã gửi ${subs.length} bản` : 'Chưa gửi'}
                    </span>
                  </div>

                  <div class="space-y-1">
                    <div class="flex justify-between text-xs font-medium">
                      <span class="text-slate-600">Tiến độ bản nháp</span>
                      <span class="text-sky-900 font-bold">${prog.completed}/${prog.total} (${prog.percent}%)</span>
                    </div>
                    <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                      <div class="h-full bg-sky-500 rounded-full transition-all duration-300" style="width: ${prog.percent}%"></div>
                    </div>
                    ${latestSubTime ? `<div class="text-[11px] text-emerald-700 font-medium">Gửi mới nhất: ${latestSubTime}</div>` : ''}
                  </div>

                  <div class="pt-2 border-t border-sky-100 flex flex-wrap items-center justify-end gap-2">
                    <button type="button" onclick="openAccountViewModal('${escapeAttr(acc.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
                      Xem thông tin
                    </button>
                    <button type="button" onclick="openSubmittedModal('${escapeAttr(acc.id)}', 'forward')" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition">
                      Xem bản đã gửi (${subs.length})
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function renderSubmissionsTab() {
  const uniqueTranslators = getUniqueSubmittedTranslators();
  const filtered = submissionsTabFilterKey === 'ALL'
    ? state.forwardSubmissions
    : state.forwardSubmissions.filter(s => matchesSubmissionFilter(s, submissionsTabFilterKey));

  return `
    <div class="space-y-4">
      ${uniqueTranslators.length > 1 ? `
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="switchSubmissionsTabFilter('ALL')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
            submissionsTabFilterKey === 'ALL'
              ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
              : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
          }">
            Tất cả (${state.forwardSubmissions.length})
          </button>
          ${uniqueTranslators.map(t => {
            const active = submissionsTabFilterKey === t.key;
            const cnt = state.forwardSubmissions.filter(s => matchesSubmissionFilter(s, t.key)).length;
            return `
              <button type="button" onclick="switchSubmissionsTabFilter('${escapeAttr(t.key)}')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
                active
                  ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                  : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
              }">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}

      ${buildSubmittedListHTML(filtered)}
    </div>
  `;
}

function renderSynthesisTab() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const unfinishedCount = total - completed;
  const isAllDone = total > 0 && completed >= total;
  const hasDirtyDraft = getDirtySynthesisIds().length > 0;
  const translators = getUniqueSubmittedTranslators();
  const isEditMode = state.synthesisMode === 'edit';

  const syn = state.synthesisDoc || {};
  const isSyncedBoth = Boolean(syn.publishedToExpert && syn.publishedToBack);
  const latestVerNum = syn.latestVersionNumber || (state.synthesisVersions[0] && state.synthesisVersions[0].versionNumber) || 0;
  const syncedTime = formatSavedTime(syn.publishedAt || syn.publishedToBackAt || '');
  const hasPendingSync = isSyncedBoth && hasUnsyncedSynthesisChanges();

  const filteredIds = orderedIds.filter(id => {
    if (state.synthesisFilter === 'UNFINISHED') {
      return !(getSynthesisFieldValue(id, 'text') || '').trim();
    }
    return true;
  });

  const syncStatusBadge = !isSyncedBoth
    ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa đồng bộ Dịch ngược &amp; Chuyên gia</span>`
    : (hasPendingSync
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Có bản nháp chưa đồng bộ</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đồng bộ sang Dịch ngược &amp; Chuyên gia${latestVerNum ? ` • Phiên bản #${latestVerNum}` : ''}${syncedTime ? ` (${syncedTime})` : ''}</span>`);

  // Bảng ở chế độ CHỈ XEM (4 cột gọn gàng, chỉ đọc)
  const viewRowsHtml = filteredIds.map(id => {
    const item = state.items[id] || {};
    const stt = orderedIds.indexOf(id) + 1;
    const viVal = String(getSynthesisFieldValue(id, 'text') || '').trim();
    const noteVal = String(getSynthesisFieldValue(id, 'note') || '').trim();
    const isDone = viVal.length > 0;

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/30 transition">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-14 bg-sky-50/40 select-none">
          <span class="text-xs font-bold ${isDone ? 'text-emerald-700' : 'text-slate-500'}">${stt}</span>
        </td>
        <td class="border-r border-sky-200 px-3.5 py-2.5 text-left align-middle w-[35%] bg-sky-50/20 text-sm sm:text-base leading-relaxed text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-3.5 py-2.5 text-left align-middle w-[40%] bg-white text-sm sm:text-base leading-relaxed text-sky-950 font-medium whitespace-pre-wrap">${viVal ? escapeHtml(viVal) : '<span class="text-slate-400 font-normal">—</span>'}</td>
        <td class="px-3.5 py-2.5 text-left align-middle bg-white text-sm sm:text-base leading-relaxed text-slate-700 whitespace-pre-wrap">${noteVal ? escapeHtml(noteVal) : '<span class="text-slate-400">—</span>'}</td>
      </tr>
    `;
  }).join('');

  // Bảng ở chế độ CHỈNH SỬA (5 cột kèm bản dịch tham khảo & ô nhập liệu)
  const editRowsHtml = !isEditMode ? '' : filteredIds.map(id => {
    const item = state.items[id] || {};
    const stt = orderedIds.indexOf(id) + 1;
    const viVal = getSynthesisFieldValue(id, 'text');
    const noteVal = getSynthesisFieldValue(id, 'note');
    const isDone = (viVal || '').trim().length > 0;

    const refListHtml = translators.length === 0
      ? '<span class="text-xs text-slate-400">—</span>'
      : `<div class="space-y-2">${translators.map(t => {
          const snap = (t.latestSub && t.latestSub.snapshot && t.latestSub.snapshot[id]) || {};
          const refTxt = stripLeadingNumber(snap.text || '');
          const refNote = String(snap.note || '').trim();
          return `
            <div class="p-2 rounded-lg bg-sky-50/70 border border-sky-200/80 space-y-1">
              <div class="flex items-center justify-between gap-1.5">
                <span class="text-[11px] font-bold text-sky-900 truncate" title="${escapeAttr(t.label)}">${escapeHtml(t.label)}</span>
                ${refTxt.trim() ? `
                  <button
                    type="button"
                    onclick="copyTranslatorItemToSynthesis('${escapeAttr(id)}', '${escapeAttr(t.latestSub.id)}')"
                    class="shrink-0 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-white hover:bg-sky-500 hover:text-white text-sky-800 border border-sky-200 transition"
                  >
                    Chọn →
                  </button>
                ` : ''}
              </div>
              <div class="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-snug">${refTxt ? escapeHtml(refTxt) : '<span class="text-slate-400">—</span>'}</div>
              ${refNote ? `<div class="text-[11px] text-slate-500 border-t border-sky-100 pt-1">Ghi chú: ${escapeHtml(refNote)}</div>` : ''}
            </div>
          `;
        }).join('')}</div>`;

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/20 transition">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-14 bg-sky-50/40 select-none">
          <span id="syn-row-num-${id}" class="text-xs font-bold ${isDone ? 'text-emerald-700' : 'text-slate-500'}">${stt}</span>
        </td>

        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[24%] bg-sky-50/20 text-sm sm:text-base leading-relaxed text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>

        <td class="border-r border-sky-200 px-2.5 py-2 text-left align-middle w-[27%] bg-white">${refListHtml}</td>

        <td onclick="focusCellTextarea(this)" class="border-r border-sky-200 px-3 py-2 text-left align-middle w-[28%] bg-white cursor-text focus-within:ring-2 focus-within:ring-inset focus-within:ring-sky-400">
          <textarea
            id="syn-text-${id}"
            rows="1"
            aria-label="Tiếng Việt tổng hợp mục ${stt}"
            data-bind-synthesis="${id}:text"
            oninput="updateSynthesisField('${id}', 'text', this.value); autoResizeTextarea(this)"
            class="block w-full bg-transparent text-left text-sm sm:text-base leading-relaxed text-sky-950 outline-none resize-none overflow-hidden"
          >${escapeHtml(viVal)}</textarea>
        </td>

        <td onclick="focusCellTextarea(this)" class="px-3 py-2 text-left align-middle bg-white cursor-text focus-within:ring-2 focus-within:ring-inset focus-within:ring-sky-400">
          <textarea
            id="syn-note-${id}"
            rows="1"
            aria-label="Ghi chú tổng hợp mục ${stt}"
            data-bind-synthesis="${id}:note"
            oninput="updateSynthesisField('${id}', 'note', this.value); autoResizeTextarea(this)"
            class="block w-full bg-transparent text-left text-sm sm:text-base leading-relaxed text-slate-700 outline-none resize-none overflow-hidden"
          >${escapeHtml(noteVal)}</textarea>
        </td>
      </tr>
    `;
  }).join('');

  // Lịch sử toàn bộ các phiên bản đã lưu trong trang Điều phối viên
  const versionsHistoryHtml = isEditMode ? '' : `
    <div id="synthesis-versions-section" class="space-y-3 pt-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">
          Lịch sử các phiên bản Bản dịch xuôi tổng hợp (${state.synthesisVersions.length})
        </h3>
      </div>

      ${state.synthesisVersions.length === 0 ? `
        <div class="bg-white rounded-2xl p-6 text-center text-sm text-slate-500 border border-sky-200 shadow-sm">
          Chưa có phiên bản nào được đồng bộ. Khi bạn điền đầy đủ tất cả ${total} mục trong chế độ <strong>Chỉnh sửa</strong> rồi bấm <strong>Đồng bộ</strong>, hệ thống sẽ tự động lưu phiên bản tại đây và đưa sang trang Dịch ngược &amp; Hội đồng chuyên gia.
        </div>
      ` : `
        <div class="space-y-3">
          ${state.synthesisVersions.map((ver, idx) => {
            const isLatest = idx === 0;
            const verNum = ver.versionNumber || (state.synthesisVersions.length - idx);
            const displayTime = formatSavedTime(ver.serverTimestamp || ver.createdAt) || '—';
            const totalCnt = ver.totalCount ?? orderedIds.length;
            const compCnt = ver.completedCount ?? orderedIds.filter(id => ((ver.snapshot && ver.snapshot[id] && ver.snapshot[id].text) || '').trim().length > 0).length;

            const verRowsHtml = orderedIds.map((id, rIdx) => {
              const item = state.items[id] || {};
              const snap = (ver.snapshot && ver.snapshot[id]) || {};
              const enTxt = snap.english || toSentenceCase(stripLeadingNumber(item.source || ''));
              const viTxt = stripLeadingNumber(snap.text || '');
              const noteTxt = String(snap.note || '').trim();
              return `
                <tr class="border-b border-sky-200 hover:bg-sky-50/40">
                  <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 text-center align-middle w-14 bg-sky-50/30">${rIdx + 1}</td>
                  <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 text-left align-middle w-[35%] whitespace-pre-wrap">${enTxt ? escapeHtml(enTxt) : '<span class="text-slate-400">—</span>'}</td>
                  <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium text-left align-middle w-[40%] whitespace-pre-wrap">${viTxt ? escapeHtml(viTxt) : '<span class="text-slate-400 font-normal">—</span>'}</td>
                  <td class="py-2.5 px-3 text-slate-700 text-left align-middle whitespace-pre-wrap">${noteTxt ? escapeHtml(noteTxt) : '<span class="text-slate-400">—</span>'}</td>
                </tr>
              `;
            }).join('');

            return `
              <details class="bg-white rounded-2xl border ${isLatest ? 'border-sky-300' : 'border-sky-200'} shadow-sm overflow-hidden">
                <summary class="cursor-pointer list-none px-5 py-3.5 bg-sky-100/70 hover:bg-sky-100 flex flex-wrap items-center justify-between gap-2 transition">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${isLatest ? 'bg-sky-500 text-white' : 'bg-white text-sky-900 border border-sky-200'}">
                      Phiên bản #${verNum}${isLatest ? ' • Hiện hành' : ''}
                    </span>
                    <span class="text-sm font-bold text-sky-950">${escapeHtml(ver.createdBy || 'Điều phối viên')}</span>
                    <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
                    ${ver.note ? `<span class="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-sky-50 text-sky-800 border border-sky-200">${escapeHtml(ver.note)}</span>` : ''}
                  </div>
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ${compCnt}/${totalCnt} mục • Đã đưa sang Dịch ngược &amp; Chuyên gia
                    </span>
                    <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSynthesisVersionExcel('${escapeAttr(ver.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 transition">
                      Tải Excel
                    </button>
                    ${!isLatest ? `
                      <button type="button" onclick="event.preventDefault(); event.stopPropagation(); confirmRestoreSynthesisVersion('${escapeAttr(ver.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 transition">
                        Khôi phục phiên bản này
                      </button>
                    ` : ''}
                  </div>
                </summary>
                <div class="overflow-x-auto border-t border-sky-200">
                  <table class="w-full border-collapse text-sm">
                    <thead>
                      <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                        <th class="border-r border-sky-200 py-2.5 px-3 text-center align-middle w-14">STT</th>
                        <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG ANH</th>
                        <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG VIỆT (TỔNG HỢP)</th>
                        <th class="py-2.5 px-3 text-left align-middle">GHI CHÚ</th>
                      </tr>
                    </thead>
                    <tbody>${verRowsHtml}</tbody>
                  </table>
                </div>
              </details>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">Bản dịch xuôi tổng hợp</h2>
          <span id="synthesis-progress-badge" class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${completed}/${total} (${percent}%)
          </span>

          ${isEditMode ? `
            <span class="inline-flex items-center px-2.5 py-0.5 text-xs font-bold rounded-full bg-amber-100 text-amber-900 border border-amber-300">
              Chế độ Chỉnh sửa
            </span>
            <span id="synthesis-auto-save-status" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl ${
              hasDirtyDraft
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }">
              <span class="w-2 h-2 rounded-full ${hasDirtyDraft ? 'bg-amber-500' : 'bg-emerald-500'}"></span>
              <span>${hasDirtyDraft ? 'Có thay đổi chưa lưu' : 'Đã lưu'}</span>
            </span>
          ` : `
            <span class="inline-flex items-center px-2.5 py-0.5 text-xs font-bold rounded-full bg-sky-100 text-sky-900 border border-sky-200">
              Chế độ Xem
            </span>
            ${syncStatusBadge}
          `}
        </div>

        <div class="flex items-center gap-2 flex-wrap ml-auto">
          ${isEditMode ? `
            <button
              type="button"
              onclick="cancelSynthesisEditMode()"
              class="px-3.5 py-2 text-sm font-semibold rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-sm transition"
            >
              Hủy
            </button>
            <button
              id="btn-save-synthesis-draft"
              type="button"
              onclick="saveSynthesisDraftOnly()"
              class="px-4 py-2 text-sm font-bold rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-60 text-white shadow-sm transition"
            >
              Lưu
            </button>
            <button
              id="btn-sync-synthesis"
              type="button"
              onclick="syncSynthesisToPages()"
              title="${isAllDone ? 'Lưu phiên bản mới và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia' : `Cần điền đầy đủ tất cả ${total} mục trước khi đồng bộ`}"
              class="px-4 py-2 text-sm font-bold rounded-xl shadow-sm transition ${
                isAllDone
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
              }"
            >
              Đồng bộ
            </button>
          ` : `
            <button
              type="button"
              onclick="setSynthesisMode('edit')"
              class="px-4 py-2 text-sm font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition"
            >
              Chỉnh sửa
            </button>
          `}
        </div>
      </div>

      ${isEditMode ? `
        <div class="bg-sky-50 border border-sky-200 rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-sky-900">
          Bấm <strong>Lưu</strong> để lưu tạm tiến độ chỉnh sửa (chưa đưa sang các trang). Bắt buộc điền đầy đủ <strong>${total}/${total} mục</strong> mới có thể bấm <strong>Đồng bộ</strong> để lưu phiên bản mới và cập nhật sang trang <strong>Dịch ngược</strong> &amp; <strong>Hội đồng chuyên gia</strong>.
        </div>
      ` : ''}

      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setSynthesisFilter('ALL')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
            state.synthesisFilter === 'ALL'
              ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
              : 'bg-white border-sky-200 text-sky-900 hover:bg-sky-50'
          }">
            Tất cả (<span id="syn-filter-all">${total}</span>)
          </button>
          <button type="button" onclick="setSynthesisFilter('UNFINISHED')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
            state.synthesisFilter === 'UNFINISHED'
              ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
              : 'bg-white border-sky-200 text-sky-900 hover:bg-sky-50'
          }">
            Chưa hoàn thành (<span id="syn-filter-unfinished">${unfinishedCount}</span>)
          </button>
        </div>

        ${isEditMode && translators.length > 0 ? `
          <div class="flex flex-wrap items-center gap-2">
            <select id="syn-prefill-select" class="px-3 py-1.5 text-xs font-medium rounded-xl border border-sky-200 bg-white text-sky-950 focus:ring-2 focus:ring-sky-400 outline-none">
              <option value="">-- Nạp nhanh từ bản đã gửi --</option>
              ${translators.map(t => `<option value="${escapeAttr(t.latestSub.id)}">${escapeHtml(t.label)}</option>`).join('')}
            </select>
            <button type="button" onclick="confirmPrefillSynthesisFromSelect()" class="px-3 py-1.5 text-xs font-semibold rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
              Nạp vào bảng
            </button>
          </div>
        ` : ''}
      </div>

      ${filteredIds.length === 0 ? `
        <div class="bg-white rounded-2xl p-8 text-center text-base text-slate-500 border border-sky-200 shadow-sm">
          Không có mục nào khớp với bộ lọc hiện tại.
        </div>
      ` : (isEditMode ? `
        <div class="bg-white rounded-2xl border border-amber-300 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full border-collapse table-fixed min-w-[880px]">
              <thead>
                <tr class="bg-amber-50 text-sky-950 border-b border-amber-200 text-xs sm:text-sm uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-2 py-3 text-center align-middle w-14">STT</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[24%]">TIẾNG ANH</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[27%]">BẢN DỊCH ĐÃ GỬI</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[28%]">TIẾNG VIỆT (TỔNG HỢP)</th>
                  <th class="px-3 py-3 text-left align-middle">GHI CHÚ</th>
                </tr>
              </thead>
              <tbody>
                ${editRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      ` : `
        <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full border-collapse table-fixed min-w-[780px]">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs sm:text-sm uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-2 py-3 text-center align-middle w-14">STT</th>
                  <th class="border-r border-sky-200 px-3.5 py-3 text-left align-middle w-[35%]">TIẾNG ANH</th>
                  <th class="border-r border-sky-200 px-3.5 py-3 text-left align-middle w-[40%]">TIẾNG VIỆT (TỔNG HỢP)</th>
                  <th class="px-3.5 py-3 text-left align-middle">GHI CHÚ</th>
                </tr>
              </thead>
              <tbody>
                ${viewRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      `)}

      ${versionsHistoryHtml}
    </div>
  `;
}

// ============================================================================
// 7C. MỤC CHÍNH 2: DỊCH NGƯỢC (Tổng quan | Bản đã gửi)
// ============================================================================
function renderBackSection() {
  const subTabs = [
    { key: 'overview', label: 'Tổng quan' },
    { key: 'submissions', label: `Bản đã gửi (${state.backSubmissions.length})` }
  ];

  const bodyHtml = state.backSubTab === 'submissions'
    ? renderBackSubmissionsTab()
    : renderBackOverviewTab();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">DỊCH NGƯỢC</h2>
          <div class="flex flex-wrap items-center gap-1.5">
            ${subTabs.map(st => `
              <button type="button" onclick="setBackSubTab('${st.key}')" class="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                state.backSubTab === st.key
                  ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                  : 'bg-sky-50/70 text-sky-900 border-sky-200 hover:bg-sky-100'
              }">
                ${st.label}
              </button>
            `).join('')}
          </div>
        </div>
        <button type="button" onclick="exportBackSummaryExcel()" class="px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition">
          Xuất bảng tổng hợp Excel
        </button>
      </div>

      ${bodyHtml}
    </div>
  `;
}

function renderBackOverviewTab() {
  const isPublishedToBack = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToBack);
  const pubTime = isPublishedToBack && state.synthesisDoc.publishedToBackAt
    ? formatSavedTime(state.synthesisDoc.publishedToBackAt)
    : '';

  const backTranslators = state.accounts.filter(acc => {
    if (isAllowedCoordinatorEmail(acc.email)) return false;
    const hasActivity = getBackDraftProgress(acc).hasDraft || getBackSubmissionsForAccount(acc).length > 0;
    const isBackRole = acc.role === 'back' || acc.role === 'bt1' || acc.role === 'bt2';
    return hasActivity || isBackRole;
  });
  const submittedCount = backTranslators.filter(a => getBackSubmissionsForAccount(a).length > 0).length;

  return `
    <div class="space-y-4">
      ${!isPublishedToBack ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>Chưa đưa <strong>Bản dịch xuôi tổng hợp</strong> sang trang Dịch ngược.</span>
          <button type="button" onclick="setForwardSubTab('synthesis')" class="px-3 py-1.5 text-xs font-bold rounded-xl bg-sky-600 hover:bg-sky-700 text-white transition">
            Mở Bản dịch xuôi tổng hợp →
          </button>
        </div>
      ` : `
        <div class="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span>✓ Đã đưa Bản dịch xuôi tổng hợp sang trang Dịch ngược${pubTime ? ` lúc <strong>${pubTime}</strong>` : ''}.</span>
          <button type="button" onclick="setForwardSubTab('synthesis')" class="text-xs font-semibold text-sky-800 hover:underline">
            Cập nhật bản tổng hợp
          </button>
        </div>
      `}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Người dịch ngược tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${backTranslators.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-emerald-600">Người đã gửi bản</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${submittedCount} / ${backTranslators.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Tổng số bản đã gửi</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${state.backSubmissions.length}</div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 border-b border-sky-200 bg-sky-100/80">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ từng người dịch ngược</h3>
        </div>

        ${backTranslators.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có người dịch nào tham gia trang Dịch ngược.
          </div>
        ` : `
          <div class="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            ${backTranslators.map(acc => {
              const prog = getBackDraftProgress(acc);
              const subs = getBackSubmissionsForAccount(acc);
              const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
              const latestSubTime = subs.length > 0 ? formatSavedTime(subs[0].serverTimestamp || subs[0].submittedAt) : '';
              return `
                <div class="p-4 rounded-xl border border-sky-200 bg-sky-50/30 space-y-3">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="font-bold text-sm text-sky-950">${escapeHtml(displayName)}</div>
                      <div class="text-xs font-mono text-slate-500">${escapeHtml(acc.email || '')}</div>
                      ${(acc.specialty || acc.org) ? `<div class="text-xs text-slate-500 mt-0.5">${escapeHtml([acc.specialty, acc.org].filter(Boolean).join(' • '))}</div>` : ''}
                    </div>
                    <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${subs.length > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                      ${subs.length > 0 ? `Đã gửi ${subs.length} bản` : 'Chưa gửi'}
                    </span>
                  </div>

                  <div class="space-y-1">
                    <div class="flex justify-between text-xs font-medium">
                      <span class="text-slate-600">Tiến độ bản nháp</span>
                      <span class="text-sky-900 font-bold">${prog.completed}/${prog.total} (${prog.percent}%)</span>
                    </div>
                    <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                      <div class="h-full bg-sky-500 rounded-full transition-all duration-300" style="width: ${prog.percent}%"></div>
                    </div>
                    ${latestSubTime ? `<div class="text-[11px] text-emerald-700 font-medium">Gửi mới nhất: ${latestSubTime}</div>` : ''}
                  </div>

                  <div class="pt-2 border-t border-sky-100 flex flex-wrap items-center justify-end gap-2">
                    <button type="button" onclick="openAccountViewModal('${escapeAttr(acc.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
                      Xem thông tin
                    </button>
                    <button type="button" onclick="openSubmittedModal('${escapeAttr(acc.id)}', 'back')" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition">
                      Xem bản đã gửi (${subs.length})
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function renderBackSubmissionsTab() {
  const uniqueTranslators = getUniqueSubmittedBackTranslators();
  const filtered = backSubmissionsTabFilterKey === 'ALL'
    ? state.backSubmissions
    : state.backSubmissions.filter(s => matchesSubmissionFilter(s, backSubmissionsTabFilterKey));

  return `
    <div class="space-y-4">
      ${uniqueTranslators.length > 1 ? `
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="switchBackSubmissionsTabFilter('ALL')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
            backSubmissionsTabFilterKey === 'ALL'
              ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
              : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
          }">
            Tất cả (${state.backSubmissions.length})
          </button>
          ${uniqueTranslators.map(t => {
            const active = backSubmissionsTabFilterKey === t.key;
            const cnt = state.backSubmissions.filter(s => matchesSubmissionFilter(s, t.key)).length;
            return `
              <button type="button" onclick="switchBackSubmissionsTabFilter('${escapeAttr(t.key)}')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
                active
                  ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                  : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
              }">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}

      ${buildBackSubmittedListHTML(filtered)}
    </div>
  `;
}

// ============================================================================
// 7D. MỤC CHÍNH 3: ĐÁNH GIÁ CHUYÊN GIA (Tổng hợp đánh giá | Phiếu đã gửi)
// ============================================================================
function renderExpertSection() {
  const subTabs = [
    { key: 'overview', label: 'Tổng hợp đánh giá' },
    { key: 'submissions', label: `Phiếu đã gửi (${state.expertSubmissions.length})` }
  ];

  const bodyHtml = state.expertSubTab === 'submissions'
    ? renderExpertSubmissionsTab()
    : renderExpertOverviewTab();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">ĐÁNH GIÁ CHUYÊN GIA</h2>
          <div class="flex flex-wrap items-center gap-1.5">
            ${subTabs.map(st => `
              <button type="button" onclick="setExpertSubTab('${st.key}')" class="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                state.expertSubTab === st.key
                  ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                  : 'bg-sky-50/70 text-sky-900 border-sky-200 hover:bg-sky-100'
              }">
                ${st.label}
              </button>
            `).join('')}
          </div>
        </div>
        <button type="button" onclick="exportExpertSummaryExcel()" class="px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition">
          Xuất bảng tổng hợp Excel
        </button>
      </div>

      ${bodyHtml}
    </div>
  `;
}

function renderExpertOverviewTab() {
  const isPublishedToExpert = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToExpert);
  const pubTime = isPublishedToExpert && state.synthesisDoc.publishedAt
    ? formatSavedTime(state.synthesisDoc.publishedAt)
    : '';

  const expertAccounts = state.accounts.filter(acc => {
    if (isAllowedCoordinatorEmail(acc.email)) return false;
    const hasActivity = getExpertDraftProgress(acc).hasDraft || getExpertSubmissionsForAccount(acc).length > 0;
    return hasActivity || acc.role === 'expert';
  });
  const submittedExperts = getUniqueSubmittedExperts();
  const submittedAccCount = expertAccounts.filter(a => getExpertSubmissionsForAccount(a).length > 0).length;

  const orderedIds = getOrderedItemIds();
  const summaryRowsHtml = submittedExperts.length === 0 ? '' : orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedItems && state.synthesisDoc.publishedItems[id]) || getSavedSynthesisEntry(id);
    const viText = stripLeadingNumber((synItem && synItem.text) || '');

    const details = submittedExperts.map(ex => {
      const snap = (ex.latestSub && ex.latestSub.snapshot && ex.latestSub.snapshot[id]) || {};
      return {
        label: ex.label,
        score: Number(snap.score || 0),
        comment: String(snap.comment || '').trim()
      };
    });

    const validScores = details.filter(d => d.score >= 1 && d.score <= 4);
    const avg = validScores.length > 0
      ? (validScores.reduce((s, d) => s + d.score, 0) / validScores.length).toFixed(2)
      : '—';
    const agreeCount = validScores.filter(d => d.score >= 3).length;
    const agreePct = validScores.length > 0 ? Math.round((agreeCount / validScores.length) * 100) : 0;
    const isLowAgree = validScores.length > 0 && agreePct < 80;

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/30 transition">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-14 bg-sky-50/40 font-bold text-xs text-sky-900">${idx + 1}</td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[23%] text-sm text-slate-700 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[24%] text-sm font-medium text-sky-950 whitespace-pre-wrap">${viText ? escapeHtml(viText) : '<span class="text-slate-400">—</span>'}</td>
        <td class="border-r border-sky-200 px-2.5 py-2.5 text-center align-middle w-20 font-bold text-sm text-sky-950">${avg}</td>
        <td class="border-r border-sky-200 px-2.5 py-2.5 text-center align-middle w-28">
          <span class="inline-block px-2 py-0.5 rounded-full text-xs font-bold border ${
            isLowAgree
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }">${agreePct}% (${agreeCount}/${validScores.length})</span>
        </td>
        <td class="px-3 py-2.5 text-left align-middle text-xs space-y-1.5">
          ${details.map(d => {
            const rb = getRubricItem(d.score);
            return `
              <div class="p-2 rounded-lg bg-sky-50/50 border border-sky-100">
                <div class="flex flex-wrap items-center justify-between gap-1">
                  <span class="font-bold text-sky-950">${escapeHtml(d.label)}</span>
                  ${rb
                    ? `<span class="px-2 py-0.5 rounded border text-[11px] font-bold ${rb.badgeClass}">${rb.score} — ${escapeHtml(rb.level)}</span>`
                    : '<span class="text-slate-400">—</span>'}
                </div>
                ${d.comment ? `<div class="mt-1 text-slate-700 whitespace-pre-wrap">${escapeHtml(d.comment)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="space-y-4">
      ${!isPublishedToExpert ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>Chưa đưa <strong>Bản dịch xuôi tổng hợp</strong> sang trang Hội đồng chuyên gia.</span>
          <button type="button" onclick="setForwardSubTab('synthesis')" class="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition">
            Mở Bản dịch xuôi tổng hợp →
          </button>
        </div>
      ` : `
        <div class="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span>✓ Đã đưa Bản dịch xuôi tổng hợp sang trang Hội đồng chuyên gia${pubTime ? ` lúc <strong>${pubTime}</strong>` : ''}.</span>
          <button type="button" onclick="setForwardSubTab('synthesis')" class="text-xs font-semibold text-sky-800 hover:underline">
            Cập nhật bản tổng hợp
          </button>
        </div>
      `}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Chuyên gia tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${expertAccounts.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-emerald-600">Chuyên gia đã gửi phiếu</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${submittedAccCount} / ${expertAccounts.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Tổng số phiếu đã gửi</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${state.expertSubmissions.length}</div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 border-b border-sky-200 bg-sky-100/80">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ từng chuyên gia</h3>
        </div>

        ${expertAccounts.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có chuyên gia nào tham gia đánh giá.
          </div>
        ` : `
          <div class="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            ${expertAccounts.map(acc => {
              const prog = getExpertDraftProgress(acc);
              const subs = getExpertSubmissionsForAccount(acc);
              const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
              const latestSub = subs[0];
              const latestSubTime = latestSub ? formatSavedTime(latestSub.serverTimestamp || latestSub.submittedAt) : '';
              return `
                <div class="p-4 rounded-xl border border-sky-200 bg-sky-50/30 space-y-3">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="font-bold text-sm text-sky-950">${escapeHtml(displayName)}</div>
                      <div class="text-xs font-mono text-slate-500">${escapeHtml(acc.email || '')}</div>
                      ${(acc.specialty || acc.org) ? `<div class="text-xs text-slate-500 mt-0.5">${escapeHtml([acc.specialty, acc.org].filter(Boolean).join(' • '))}</div>` : ''}
                    </div>
                    <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${subs.length > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                      ${subs.length > 0 ? `Đã gửi ${subs.length} phiếu` : 'Chưa gửi'}
                    </span>
                  </div>

                  <div class="space-y-1">
                    <div class="flex justify-between text-xs font-medium">
                      <span class="text-slate-600">Tiến độ đánh giá</span>
                      <span class="text-sky-900 font-bold">${prog.completed}/${prog.total} (${prog.percent}%)</span>
                    </div>
                    <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                      <div class="h-full bg-sky-500 rounded-full transition-all duration-300" style="width: ${prog.percent}%"></div>
                    </div>
                    ${latestSubTime ? `<div class="text-[11px] text-emerald-700 font-medium">Gửi mới nhất: ${latestSubTime}${typeof latestSub.averageScore === 'number' ? ` • TB: ${latestSub.averageScore.toFixed(2)}/4` : ''}</div>` : ''}
                  </div>

                  <div class="pt-2 border-t border-sky-100 flex flex-wrap items-center justify-end gap-2">
                    <button type="button" onclick="openAccountViewModal('${escapeAttr(acc.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
                      Xem thông tin
                    </button>
                    <button type="button" onclick="openSubmittedModal('${escapeAttr(acc.id)}', 'expert')" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition">
                      Xem phiếu đã gửi (${subs.length})
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      ${submittedExperts.length > 0 ? `
        <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
          <div class="px-5 py-3.5 border-b border-sky-200 bg-sky-100/80 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Bảng tổng hợp điểm & góp ý theo từng mục (${submittedExperts.length} chuyên gia)</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse table-fixed min-w-[900px]">
              <thead>
                <tr class="bg-sky-50 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-2 py-3 text-center align-middle w-14">STT</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[23%]">TIẾNG ANH</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[24%]">TIẾNG VIỆT</th>
                  <th class="border-r border-sky-200 px-2.5 py-3 text-center align-middle w-20">ĐIỂM TB</th>
                  <th class="border-r border-sky-200 px-2.5 py-3 text-center align-middle w-28">ĐỒNG THUẬN</th>
                  <th class="px-3 py-3 text-left align-middle">CHI TIẾT ĐIỂM & GÓP Ý</th>
                </tr>
              </thead>
              <tbody>${summaryRowsHtml}</tbody>
            </table>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderExpertSubmissionsTab() {
  const uniqueExperts = getUniqueSubmittedExperts();
  const filtered = expertSubmissionsTabFilterKey === 'ALL'
    ? state.expertSubmissions
    : state.expertSubmissions.filter(s => matchesSubmissionFilter(s, expertSubmissionsTabFilterKey));

  return `
    <div class="space-y-4">
      ${uniqueExperts.length > 1 ? `
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="switchExpertSubmissionsTabFilter('ALL')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
            expertSubmissionsTabFilterKey === 'ALL'
              ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
              : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
          }">
            Tất cả (${state.expertSubmissions.length})
          </button>
          ${uniqueExperts.map(ex => {
            const active = expertSubmissionsTabFilterKey === ex.key;
            const cnt = state.expertSubmissions.filter(s => matchesSubmissionFilter(s, ex.key)).length;
            return `
              <button type="button" onclick="switchExpertSubmissionsTabFilter('${escapeAttr(ex.key)}')" class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
                active
                  ? 'bg-sky-500 text-white border-sky-600 shadow-sm'
                  : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
              }">
                ${escapeHtml(ex.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}

      ${buildExpertSubmittedListHTML(filtered)}
    </div>
  `;
}

// ============================================================================
// 7E. QUẢN LÝ TÀI KHOẢN (BỎ CỘT VAI TRÒ & SAO CHÉP MỜI — THAY BẰNG LẦN TRUY CẬP GẦN NHẤT)
// ============================================================================
function renderAccountsTab() {
  const sortedByAccess = [...state.accounts].sort((a, b) => {
    const diff = getAccountLastAccessMs(b) - getAccountLastAccessMs(a);
    if (diff !== 0) return diff;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), 'vi');
  });

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">Quản lý Tài khoản</h2>
          <span class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${sortedByAccess.length} tài khoản
          </span>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        ${sortedByAccess.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có tài khoản nào đăng nhập vào hệ thống.
          </div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs sm:text-sm uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-4 py-3 align-middle">Họ và tên</th>
                  <th class="border-r border-sky-200 px-4 py-3 align-middle">Email Google</th>
                  <th class="border-r border-sky-200 px-4 py-3 align-middle">Lần truy cập gần nhất</th>
                  <th class="px-4 py-3 text-center align-middle">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-200 text-sm">
                ${sortedByAccess.map(acc => {
                  const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
                  const lastAccessMs = getAccountLastAccessMs(acc);
                  const lastAccessText = lastAccessMs ? formatSavedTime(lastAccessMs) : 'Chưa ghi nhận';
                  return `
                    <tr class="hover:bg-sky-50/40 transition">
                      <td class="border-r border-sky-200 px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(displayName)}</div>
                        ${(acc.specialty || acc.org) ? `<div class="text-xs text-slate-500">${escapeHtml([acc.specialty, acc.org].filter(Boolean).join(' • '))}</div>` : ''}
                      </td>
                      <td class="border-r border-sky-200 px-4 py-3 align-middle font-mono text-slate-700 text-xs">${escapeHtml(acc.email || '')}</td>
                      <td class="border-r border-sky-200 px-4 py-3 align-middle text-xs sm:text-sm ${lastAccessMs ? 'text-sky-900 font-medium' : 'text-slate-400'}">
                        ${escapeHtml(lastAccessText)}
                      </td>
                      <td class="px-4 py-3 align-middle text-center whitespace-nowrap">
                        <button type="button" onclick="openAccountViewModal('${escapeAttr(acc.id)}')" class="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition">
                          Xem thông tin
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;
}

// ============================================================================
// 8. XEM BẢN GỐC, XEM CÁC BẢN ĐÃ GỬI & XUẤT DỮ LIỆU EXCEL / JSON
// ============================================================================
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.classList.add('flex');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  el.classList.remove('flex');
}

function openConfirmDialog(title, message, onConfirm) {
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

function openExportModal() {
  openModal('export-modal');
}

function buildOriginalSourceHTML() {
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

function openOriginalPreviewModal() {
  const body = document.getElementById('original-preview-modal-body');
  if (body) body.innerHTML = buildOriginalSourceHTML();
  openModal('original-preview-modal');
}

function getUniqueSubmittedTranslators() {
  const unique = [];
  const seen = new Set();
  state.forwardSubmissions.forEach(s => {
    const key = s.translatorKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown';
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ key, label: getSubmissionDisplayName(s), latestSub: s });
    }
  });
  return unique;
}

function getUniqueSubmittedBackTranslators() {
  const unique = [];
  const seen = new Set();
  state.backSubmissions.forEach(s => {
    const key = s.translatorKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown';
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ key, label: getSubmissionDisplayName(s), latestSub: s });
    }
  });
  return unique;
}

function getUniqueSubmittedExperts() {
  const unique = [];
  const seen = new Set();
  state.expertSubmissions.forEach(s => {
    const key = s.expertKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown';
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ key, label: getSubmissionDisplayName(s), latestSub: s });
    }
  });
  return unique;
}

function buildSubmittedListHTML(submissionsList) {
  const list = Array.isArray(submissionsList) ? submissionsList : [];
  if (list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-xl border border-sky-200 text-center space-y-2 max-w-2xl mx-auto">
        <div class="text-base font-bold text-sky-950">Bản dịch xuôi đã gửi</div>
        <p class="text-sm text-amber-700">Chưa có bản dịch xuôi nào được gửi cho Điều phối viên.</p>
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
          const item = state.items[id] || {};
          const snapItem = (sub.snapshot && sub.snapshot[id]) || { text: '', note: '' };
          const referenceText = item.source
            ? escapeHtml(toSentenceCase(stripLeadingNumber(item.source)))
            : '<span class="text-slate-400">—</span>';
          const translatedText = snapItem.text
            ? escapeHtml(stripLeadingNumber(snapItem.text))
            : '<em class="text-slate-400">Trống</em>';
          const noteText = snapItem.note
            ? escapeHtml(snapItem.note)
            : '<span class="text-slate-400">—</span>';

          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 text-left align-middle w-[35%] whitespace-pre-wrap">${referenceText}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium text-left align-middle w-[38%] whitespace-pre-wrap">${translatedText}</td>
              <td class="py-2.5 px-3 text-slate-700 text-left align-middle whitespace-pre-wrap">${noteText}</td>
            </tr>
          `;
        }).join('');

        return `
          <details ${isLatest ? 'open' : ''} class="bg-white rounded-2xl border ${isLatest ? 'border-sky-300' : 'border-sky-200'} shadow-sm overflow-hidden">
            <summary class="cursor-pointer list-none px-5 py-3.5 bg-sky-100/70 hover:bg-sky-100 flex flex-wrap items-center justify-between gap-2 transition">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${isLatest ? 'bg-sky-500 text-white' : 'bg-white text-sky-900 border border-sky-200'}">
                  Bản #${versionNum}${isLatest ? ' • Mới nhất' : ''}
                </span>
                <span class="text-sm font-bold text-sky-950">${escapeHtml(getSubmissionDisplayName(sub))}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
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
            <div class="overflow-x-auto border-t border-sky-200">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center align-middle w-14">STT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG ANH</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG VIỆT</th>
                    <th class="py-2.5 px-3 text-left align-middle">GHI CHÚ</th>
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

function buildBackSubmittedListHTML(submissionsList) {
  const list = Array.isArray(submissionsList) ? submissionsList : [];
  if (list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-xl border border-sky-200 text-center space-y-2 max-w-2xl mx-auto">
        <div class="text-base font-bold text-sky-950">Bản dịch ngược đã gửi</div>
        <p class="text-sm text-amber-700">Chưa có bản dịch ngược nào được gửi cho Điều phối viên.</p>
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
          const snapItem = (sub.snapshot && sub.snapshot[id]) || { vietnamese: '', text: '', note: '' };
          const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || getSavedSynthesisEntry(id);
          const viText = snapItem.vietnamese || (synItem && synItem.text) || '';
          const referenceText = viText
            ? escapeHtml(stripLeadingNumber(viText))
            : '<span class="text-slate-400">—</span>';
          const translatedText = snapItem.text
            ? escapeHtml(stripLeadingNumber(snapItem.text))
            : '<em class="text-slate-400">Trống</em>';
          const noteText = snapItem.note
            ? escapeHtml(snapItem.note)
            : '<span class="text-slate-400">—</span>';

          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 text-left align-middle w-[35%] whitespace-pre-wrap">${referenceText}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium text-left align-middle w-[38%] whitespace-pre-wrap">${translatedText}</td>
              <td class="py-2.5 px-3 text-slate-700 text-left align-middle whitespace-pre-wrap">${noteText}</td>
            </tr>
          `;
        }).join('');

        return `
          <details ${isLatest ? 'open' : ''} class="bg-white rounded-2xl border ${isLatest ? 'border-sky-300' : 'border-sky-200'} shadow-sm overflow-hidden">
            <summary class="cursor-pointer list-none px-5 py-3.5 bg-sky-100/70 hover:bg-sky-100 flex flex-wrap items-center justify-between gap-2 transition">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${isLatest ? 'bg-sky-500 text-white' : 'bg-white text-sky-900 border border-sky-200'}">
                  Bản #${versionNum}${isLatest ? ' • Mới nhất' : ''}
                </span>
                <span class="text-sm font-bold text-sky-950">${escapeHtml(getSubmissionDisplayName(sub))}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                ${isComplete ? `
                  <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedBackExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 transition">
                    Tải Excel
                  </button>
                ` : ''}
                <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${isComplete ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                  ${compCnt}/${totalCnt} mục
                </span>
              </div>
            </summary>
            <div class="overflow-x-auto border-t border-sky-200">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center align-middle w-14">STT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG VIỆT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG ANH</th>
                    <th class="py-2.5 px-3 text-left align-middle">GHI CHÚ</th>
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

function buildExpertSubmittedListHTML(submissionsList) {
  const list = Array.isArray(submissionsList) ? submissionsList : [];
  if (list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-xl border border-sky-200 text-center space-y-2 max-w-2xl mx-auto">
        <div class="text-base font-bold text-sky-950">Phiếu đánh giá chuyên gia đã gửi</div>
        <p class="text-sm text-amber-700">Chưa có phiếu đánh giá nào được gửi cho Điều phối viên.</p>
      </div>
    `;
  }

  const orderedIds = getOrderedItemIds();
  const totalVersions = list.length;

  return `
    <div class="space-y-4">
      <div class="text-xs font-semibold text-sky-800">
        Tổng cộng ${totalVersions} phiếu đã gửi (sắp xếp từ mới tới cũ)
      </div>
      ${list.map((sub, vIdx) => {
        const versionNum = totalVersions - vIdx;
        const isLatest = vIdx === 0;
        const displayTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';

        const rowsHtml = orderedIds.map((id, idx) => {
          const snapItem = (sub.snapshot && sub.snapshot[id]) || {};
          const scoreNum = Number(snapItem.score || 0);
          const rb = getRubricItem(scoreNum);

          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 text-left align-middle w-[26%] whitespace-pre-wrap">${snapItem.english ? escapeHtml(snapItem.english) : '<span class="text-slate-400">—</span>'}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium text-left align-middle w-[26%] whitespace-pre-wrap">${snapItem.vietnamese ? escapeHtml(snapItem.vietnamese) : '<span class="text-slate-400">—</span>'}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-center align-middle w-[18%]">
                ${rb
                  ? `<span class="inline-block px-2.5 py-1 rounded-lg border text-xs font-bold ${rb.badgeClass}">${rb.score} — ${escapeHtml(rb.level)}</span>`
                  : '<span class="text-slate-400">—</span>'}
              </td>
              <td class="py-2.5 px-3 text-slate-700 text-left align-middle whitespace-pre-wrap">${snapItem.comment ? escapeHtml(snapItem.comment) : '<span class="text-slate-400">—</span>'}</td>
            </tr>
          `;
        }).join('');

        return `
          <details ${isLatest ? 'open' : ''} class="bg-white rounded-2xl border ${isLatest ? 'border-sky-300' : 'border-sky-200'} shadow-sm overflow-hidden">
            <summary class="cursor-pointer list-none px-5 py-3.5 bg-sky-100/70 hover:bg-sky-100 flex flex-wrap items-center justify-between gap-2 transition">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${isLatest ? 'bg-sky-500 text-white' : 'bg-white text-sky-900 border border-sky-200'}">
                  Phiếu #${versionNum}${isLatest ? ' • Mới nhất' : ''}
                </span>
                <span class="text-sm font-bold text-sky-950">${escapeHtml(getSubmissionDisplayName(sub))}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                ${typeof sub.averageScore === 'number' ? `<span class="px-2.5 py-0.5 text-xs font-bold rounded-full bg-sky-100 text-sky-900 border border-sky-200">TB: ${sub.averageScore.toFixed(2)}/4</span>` : ''}
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedExpertExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 transition">
                  Tải Excel
                </button>
              </div>
            </summary>
            <div class="overflow-x-auto border-t border-sky-200">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center align-middle w-14">STT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG ANH</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left align-middle">TIẾNG VIỆT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center align-middle">MỨC ĐỘ PHÙ HỢP</th>
                    <th class="py-2.5 px-3 text-left align-middle">GÓP Ý CHỈNH SỬA</th>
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

function renderSubmittedModalContent() {
  const titleEl = document.getElementById('submitted-preview-modal-title');
  const bodyEl = document.getElementById('submitted-preview-modal-body');
  if (!bodyEl) return;

  const isBack = currentSubmittedModalCategory === 'back';
  const isExpert = currentSubmittedModalCategory === 'expert';
  const sourceList = isBack
    ? state.backSubmissions
    : (isExpert ? state.expertSubmissions : state.forwardSubmissions);
  const uniquePeople = isBack
    ? getUniqueSubmittedBackTranslators()
    : (isExpert ? getUniqueSubmittedExperts() : getUniqueSubmittedTranslators());

  if (titleEl) {
    titleEl.textContent = isBack
      ? 'Lịch sử các bản dịch ngược đã gửi'
      : (isExpert ? 'Lịch sử phiếu đánh giá chuyên gia đã gửi' : 'Lịch sử các bản dịch xuôi đã gửi');
  }

  const filtered = currentSubmittedModalFilterKey === 'ALL'
    ? sourceList
    : sourceList.filter(s => matchesSubmissionFilter(s, currentSubmittedModalFilterKey));

  const filterHtml = uniquePeople.length > 1 ? `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <button type="button" onclick="switchSubmittedModalFilter('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
        currentSubmittedModalFilterKey === 'ALL'
          ? 'bg-sky-500 text-white border-sky-600'
          : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
      }">
        Tất cả (${sourceList.length})
      </button>
      ${uniquePeople.map(t => {
        const active = currentSubmittedModalFilterKey === t.key;
        const cnt = sourceList.filter(s => matchesSubmissionFilter(s, t.key)).length;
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

  const listHtml = isBack
    ? buildBackSubmittedListHTML(filtered)
    : (isExpert ? buildExpertSubmittedListHTML(filtered) : buildSubmittedListHTML(filtered));

  bodyEl.innerHTML = filterHtml + listHtml;
}

function openSubmittedModal(filterKey = 'ALL', category = 'forward') {
  currentSubmittedModalFilterKey = filterKey || 'ALL';
  currentSubmittedModalCategory = category || 'forward';
  renderSubmittedModalContent();
  openModal('submitted-preview-modal');
}

function switchSubmittedModalFilter(filterKey) {
  currentSubmittedModalFilterKey = filterKey || 'ALL';
  renderSubmittedModalContent();
}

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

async function exportRowsToExcel(filenameBase, sheetName, allRows, colWidths) {
  try {
    const XLSX = await loadSheetJS();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    if (Array.isArray(colWidths)) ws['!cols'] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, `${filenameBase}.xlsx`);
    showToast(`Đã tải xuống tệp Excel (${filenameBase}.xlsx).`, 'success');
  } catch (err) {
    console.warn('Chuyển sang xuất CSV UTF-8 BOM:', err);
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

async function downloadSubmittedTranslationExcel(versionId) {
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
    ['Người dịch', `${senderDisplayName}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime],
    ['Tiến độ hoàn thành', `${completedCount}/${totalCount} mục`]
  ];

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'GHI CHÚ'];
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
  await exportRowsToExcel(
    `BanDichXuoi_${safeName}_${dateStamp}`,
    'BanDichXuoi',
    [...metaRows, [], headerRow, ...dataRows],
    [{ wch: 8 }, { wch: 48 }, { wch: 48 }, { wch: 32 }]
  );
}

// Xuất bảng tổng hợp đối chiếu Excel (.xlsx) — bỏ cột Nhom, đồng bộ tên và định dạng cột với form nhập liệu
async function exportCSV() {
  const orderedIds = getOrderedItemIds();
  const translators = getUniqueSubmittedTranslators();

  const headerRow = ['STT', 'TIẾNG ANH'];
  const colWidths = [{ wch: 8 }, { wch: 48 }];

  translators.forEach(t => {
    headerRow.push(`TIẾNG VIỆT (${t.label})`);
    headerRow.push(`GHI CHÚ (${t.label})`);
    colWidths.push({ wch: 44 }, { wch: 28 });
  });

  if (translators.length === 0) {
    headerRow.push('TIẾNG VIỆT', 'GHI CHÚ');
    colWidths.push({ wch: 44 }, { wch: 28 });
  }

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || ''))
    ];

    if (translators.length === 0) {
      row.push('', '');
    } else {
      translators.forEach(t => {
        const snap = (t.latestSub && t.latestSub.snapshot && t.latestSub.snapshot[id]) || { text: '', note: '' };
        row.push(stripLeadingNumber(snap.text || ''));
        row.push(snap.note || '');
      });
    }
    return row;
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  await exportRowsToExcel(
    `TongHop_DichXuoi_BackPAQ10_${dateStamp}`,
    'TongHopDichXuoi',
    [headerRow, ...dataRows],
    colWidths
  );
}

async function downloadSubmittedBackExcel(versionId) {
  const sub = state.backSubmissions.find(x => x.id === versionId);
  if (!sub) {
    showToast('Không tìm thấy bản dịch ngược để tải xuống.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const sentTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
  const senderDisplayName = getSubmissionDisplayName(sub);
  const metaRows = [
    ['BẢN DỊCH NGƯỢC ĐÃ GỬI BACK-PAQ-10', ''],
    ['Người dịch', `${senderDisplayName}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime]
  ];

  const headerRow = ['STT', 'TIẾNG VIỆT', 'TIẾNG ANH', 'GHI CHÚ'];
  const dataRows = orderedIds.map((id, idx) => {
    const snapItem = (sub.snapshot && sub.snapshot[id]) || { vietnamese: '', text: '', note: '' };
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || getSavedSynthesisEntry(id);
    return [
      idx + 1,
      stripLeadingNumber(snapItem.vietnamese || (synItem && synItem.text) || ''),
      stripLeadingNumber(snapItem.text || ''),
      snapItem.note || ''
    ];
  });

  const safeName = String(senderDisplayName || 'DichNguoc').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 28);
  const dateStamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await exportRowsToExcel(
    `BanDichNguoc_${safeName}_${dateStamp}`,
    'BanDichNguoc',
    [...metaRows, [], headerRow, ...dataRows],
    [{ wch: 8 }, { wch: 48 }, { wch: 48 }, { wch: 32 }]
  );
}

async function exportBackSummaryExcel() {
  const orderedIds = getOrderedItemIds();
  const translators = getUniqueSubmittedBackTranslators();

  const headerRow = ['STT', 'TIẾNG ANH (GỐC)', 'TIẾNG VIỆT (TỔNG HỢP)'];
  const colWidths = [{ wch: 8 }, { wch: 44 }, { wch: 44 }];

  translators.forEach(t => {
    headerRow.push(`TIẾNG ANH DỊCH NGƯỢC (${t.label})`);
    headerRow.push(`GHI CHÚ (${t.label})`);
    colWidths.push({ wch: 44 }, { wch: 28 });
  });

  if (translators.length === 0) {
    headerRow.push('TIẾNG ANH DỊCH NGƯỢC', 'GHI CHÚ');
    colWidths.push({ wch: 44 }, { wch: 28 });
  }

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || getSavedSynthesisEntry(id);
    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber((synItem && synItem.text) || '')
    ];

    if (translators.length === 0) {
      row.push('', '');
    } else {
      translators.forEach(t => {
        const snap = (t.latestSub && t.latestSub.snapshot && t.latestSub.snapshot[id]) || { text: '', note: '' };
        row.push(stripLeadingNumber(snap.text || ''));
        row.push(snap.note || '');
      });
    }
    return row;
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  await exportRowsToExcel(
    `TongHop_DichNguoc_BackPAQ10_${dateStamp}`,
    'TongHopDichNguoc',
    [headerRow, ...dataRows],
    colWidths
  );
}

async function downloadSubmittedExpertExcel(versionId) {
  const sub = state.expertSubmissions.find(x => x.id === versionId);
  if (!sub) {
    showToast('Không tìm thấy phiếu đánh giá để tải xuống.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const sentTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
  const senderDisplayName = getSubmissionDisplayName(sub);
  const metaRows = [
    ['PHIẾU ĐÁNH GIÁ HỘI ĐỒNG CHUYÊN GIA — BACK-PAQ-10', ''],
    ['Chuyên gia', `${senderDisplayName}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime],
    ['Điểm trung bình', typeof sub.averageScore === 'number' ? `${sub.averageScore.toFixed(2)} / 4` : '—']
  ];

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'MỨC ĐỘ PHÙ HỢP', 'GÓP Ý CHỈNH SỬA'];
  const dataRows = orderedIds.map((id, idx) => {
    const snapItem = (sub.snapshot && sub.snapshot[id]) || {};
    const rb = getRubricItem(snapItem.score);
    return [
      idx + 1,
      snapItem.english || '',
      snapItem.vietnamese || '',
      rb ? `${rb.score} - ${rb.level}` : '',
      snapItem.comment || ''
    ];
  });

  const safeName = String(senderDisplayName || 'ChuyenGia').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const dateStamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await exportRowsToExcel(
    `DanhGia_ChuyenGia_${safeName}_${dateStamp}`,
    'DanhGiaChuyenGia',
    [...metaRows, [], headerRow, ...dataRows],
    [{ wch: 8 }, { wch: 42 }, { wch: 42 }, { wch: 22 }, { wch: 36 }]
  );
}

async function exportExpertSummaryExcel() {
  const orderedIds = getOrderedItemIds();
  const experts = getUniqueSubmittedExperts();

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'ĐIỂM TB', 'ĐỒNG THUẬN (≥3)'];
  const colWidths = [{ wch: 8 }, { wch: 40 }, { wch: 40 }, { wch: 12 }, { wch: 18 }];

  experts.forEach(ex => {
    headerRow.push(`ĐIỂM (${ex.label})`);
    headerRow.push(`GÓP Ý (${ex.label})`);
    colWidths.push({ wch: 18 }, { wch: 32 });
  });

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedItems && state.synthesisDoc.publishedItems[id]) || getSavedSynthesisEntry(id);
    const validScores = [];
    const perExpertCells = [];

    experts.forEach(ex => {
      const snap = (ex.latestSub && ex.latestSub.snapshot && ex.latestSub.snapshot[id]) || {};
      const sc = Number(snap.score || 0);
      const rb = getRubricItem(sc);
      if (sc >= 1 && sc <= 4) validScores.push(sc);
      perExpertCells.push(rb ? `${rb.score} - ${rb.level}` : '', snap.comment || '');
    });

    const avg = validScores.length > 0
      ? (validScores.reduce((s, v) => s + v, 0) / validScores.length).toFixed(2)
      : '';
    const agreeCount = validScores.filter(v => v >= 3).length;
    const agreeText = validScores.length > 0
      ? `${Math.round((agreeCount / validScores.length) * 100)}% (${agreeCount}/${validScores.length})`
      : '';

    return [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber((synItem && synItem.text) || ''),
      avg,
      agreeText,
      ...perExpertCells
    ];
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  await exportRowsToExcel(
    `TongHop_DanhGiaChuyenGia_BackPAQ10_${dateStamp}`,
    'TongHopChuyenGia',
    [headerRow, ...dataRows],
    colWidths
  );
}

function exportJSON() {
  const payload = {
    exportedAt: new Date().toISOString(),
    accounts: state.accounts,
    items: state.items,
    synthesisDoc: state.synthesisDoc,
    synthesisVersions: state.synthesisVersions,
    forwardDraftsByUser: state.forwardDraftsByUser,
    backDraftsByUser: state.backDraftsByUser,
    expertDraftsByUser: state.expertDraftsByUser,
    forwardSubmissions: state.forwardSubmissions,
    backSubmissions: state.backSubmissions,
    expertSubmissions: state.expertSubmissions
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SaoLuu_BackPAQ10_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Đã xuất tệp sao lưu JSON thành công.', 'success');
}

// ============================================================================
// 9. ĐĂNG KÝ SỰ KIỆN TOÀN CỤC & KHỞI CHẠY
// ============================================================================
Object.assign(window, {
  handleGoogleLogin,
  handleLogout,
  toggleSidebar,
  setActiveTab,
  setForwardSubTab,
  setBackSubTab,
  setExpertSubTab,
  setSynthesisMode,
  openProfileEditModal,
  handleProfileEditSubmit,
  openAccountViewModal,
  openModal,
  closeModal,
  openExportModal,
  openOriginalPreviewModal,
  openSubmittedModal,
  switchSubmittedModalFilter,
  switchSubmissionsTabFilter,
  switchBackSubmissionsTabFilter,
  switchExpertSubmissionsTabFilter,
  setSynthesisFilter,
  updateSynthesisField,
  flushAutoSaveSynthesis,
  autoResizeTextarea,
  focusCellTextarea,
  copyTranslatorItemToSynthesis,
  confirmPrefillSynthesisFromSelect,
  saveSynthesisDraftOnly,
  syncSynthesisToPages,
  cancelSynthesisEditMode,
  scrollToSynthesisHistory,
  confirmRestoreSynthesisVersion,
  downloadSynthesisVersionExcel,
  exportSynthesisExcel,
  downloadSubmittedTranslationExcel,
  downloadSubmittedBackExcel,
  downloadSubmittedExpertExcel,
  exportBackSummaryExcel,
  exportExpertSummaryExcel,
  exportJSON,
  exportCSV
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCoordinatorAuth);
} else {
  initCoordinatorAuth();
}
