// ============================================================================
// Trang Điều phối viên độc lập — Chuyển ngữ Back-PAQ-10 (coordinator.js)
// - Quản lý 3 mục chính: DỊCH XUÔI, DỊCH NGƯỢC, ĐÁNH GIÁ CHUYÊN GIA + Quản lý Tài khoản
// - Tích hợp mục Link mời (Dịch xuôi, Dịch ngược, Chuyên gia) có Sửa & Sao chép
// - Bản dịch xuôi tổng hợp: tách bạch chế độ Xem & Chỉnh sửa, tự động lưu nháp,
//   bắt buộc đủ 24/24 mục mới được bấm Đồng bộ sang trang Dịch ngược & Chuyên gia
// - Loại trừ 2 tài khoản Điều phối viên khỏi thống kê & danh sách các vai trò khác
// - Thống nhất hệ màu nút theo chức năng trên toàn bộ các tab
// - Hoạt động hoàn toàn độc lập (không cần common.js)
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

// Danh sách Email mặc định DUY NHẤT được phép truy cập trang Điều phối viên
const ALLOWED_COORDINATOR_EMAILS = [
  'hoangtran1483@gmail.com',
  'nghiencuukhoahoc.ltv@gmail.com'
];

const COORDINATOR_TABS = ['forward', 'back', 'expert', 'accounts'];

const TAB_META = {
  forward:  { label: 'DỊCH XUÔI' },
  back:     { label: 'DỊCH NGƯỢC' },
  expert:   { label: 'ĐÁNH GIÁ CHUYÊN GIA' },
  accounts: { label: 'QUẢN LÝ TÀI KHOẢN' }
};

const INVITE_LINK_ITEMS = [
  { key: 'forward', label: 'Dịch xuôi' },
  { key: 'back',    label: 'Dịch ngược' },
  { key: 'expert',  label: 'Chuyên gia' }
];

const SIDEBAR_STORAGE_KEY = 'beaton_coordinator_sidebar_collapsed';

const SCORE_RUBRIC = [
  { score: 1, level: 'Không phù hợp', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  { score: 2, level: 'Ít phù hợp',    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  { score: 3, level: 'Phù hợp',       badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  { score: 4, level: 'Rất phù hợp',   badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
];

// Hệ lớp nút thống nhất theo chức năng trên mọi tab
const BTN = {
  tabActive:     'bg-sky-500 text-white border-sky-600 shadow-sm',
  tabIdle:       'bg-white border-sky-200 text-sky-900 hover:bg-sky-50',
  view:          'border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900',
  copy:          'border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900',
  editPrimary:   'bg-amber-500 hover:bg-amber-600 text-white shadow-sm',
  editCompact:   'border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800',
  excelPrimary:  'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm',
  excelCompact:  'border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800',
  commitPrimary: 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm',
  commitDisabled:'bg-slate-200 hover:bg-slate-300 text-slate-600',
  commitCompact: 'border border-sky-300 bg-white hover:bg-sky-50 text-sky-800',
  danger:        'border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700',
  cancel:        'border border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
};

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
let sheetJsPromise = null;

// Tự động lưu & đồng bộ bản dịch xuôi tổng hợp
let synthesisAutoSaveTimer = null;
let isSynthesisAutoSaving = false;
let hasQueuedSynthesisAutoSave = false;
let isPublishingSynthesis = false;

// Trạng thái hộp thoại xem danh sách bản đã gửi
let submittedModalContext = {
  type: 'forward', // 'forward' | 'back' | 'expert'
  filterKey: 'ALL'
};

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
  sidebarCollapsed: false,
  openInviteMenuKey: null,
  activeTab: 'forward',
  forwardSubTab: 'overview',      // 'overview' | 'submitted' | 'synthesis'
  backSubTab: 'overview',         // 'overview' | 'submitted'
  expertSubTab: 'overview',       // 'overview' | 'submitted'
  synthesisMode: 'view',          // 'view' | 'edit'
  synthesisFilter: 'ALL',         // 'ALL' | 'UNFINISHED'
  forwardSubmittedFilter: 'ALL',
  backSubmittedFilter: 'ALL',
  expertSubmittedFilter: 'ALL',
  accounts: [],
  items: createEmptyItemsMap(),
  forwardDraftsByUser: {},
  backDraftsByUser: {},
  expertDraftsByUser: {},
  forwardSubmissions: [],
  backSubmissions: [],
  expertSubmissions: [],
  synthesisDoc: null,
  synthesisLocalDrafts: {},
  synthesisVersions: [],
  inviteLinks: { forward: '', back: '', expert: '' }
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
function getForwardDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_forward_drafts');
}
function getBackDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_back_drafts');
}
function getExpertDraftsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_expert_drafts');
}
function getForwardSynthesisDoc() {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_meta', 'forward_synthesis');
}
function getInviteLinksDoc() {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_meta', 'invite_links');
}
function getSynthesisVersionsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_synthesis_versions');
}
function getSynthesisVersionDoc(versionId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_synthesis_versions', versionId);
}
function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
}

// ============================================================================
// 3. TIỆN ÍCH CHUNG
// ============================================================================
function getUserEmail(user) {
  if (!user) return '';
  if (user.email) return String(user.email).trim().toLowerCase();
  if (Array.isArray(user.providerData)) {
    const withEmail = user.providerData.find(p => p && p.email);
    if (withEmail) return String(withEmail.email).trim().toLowerCase();
  }
  return '';
}

function isAllowedCoordinatorEmail(email) {
  return ALLOWED_COORDINATOR_EMAILS.includes(String(email || '').trim().toLowerCase());
}

function isCoordinatorAccount(acc) {
  if (!acc) return false;
  return isAllowedCoordinatorEmail(acc.email);
}

function isCoordinatorDraftOrSubmission(rec) {
  if (!rec) return false;
  const email = rec.submittedByEmail || rec.translatorEmail || rec.expertEmail || rec.email || '';
  if (email && isAllowedCoordinatorEmail(email)) return true;
  const key = rec.translatorKey || rec.translatorId || rec.expertKey || rec.expertId || rec.submittedByUid || rec.id || '';
  if (key) {
    const matched = state.accounts.find(a => a.id === key || a.authUid === key);
    if (matched && isCoordinatorAccount(matched)) return true;
  }
  return false;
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

function sortAccountsList(list) {
  return [...list].sort((a, b) => {
    const ta = getTimestampMs(a.lastAccessAt);
    const tb = getTimestampMs(b.lastAccessAt);
    if (tb !== ta) return tb - ta;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), 'vi');
  });
}

function getOrderedItemIds() {
  return Object.values(state.items)
    .filter(i => i.id !== 'ATTRIBUTION')
    .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
    .map(i => i.id);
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

function getSubmissionDisplayName(sub, fallbackLabel = 'Thành viên') {
  if (!sub) return fallbackLabel;
  const baseName = String(sub.submittedBy || '').trim();
  let degree = sub.submittedByDegree || '';
  if (!degree) {
    const emailLower = String(sub.submittedByEmail || '').trim().toLowerCase();
    const key = sub.translatorKey || sub.expertKey || sub.submittedByUid || '';
    const matchedAcc = state.accounts.find(a =>
      (key && (a.id === key || a.authUid === key)) ||
      (emailLower && String(a.email || '').trim().toLowerCase() === emailLower)
    );
    if (matchedAcc && matchedAcc.degree) degree = matchedAcc.degree;
  }
  return formatFullNameWithDegree(baseName, degree) || sub.submittedByEmail || fallbackLabel;
}

function getRubricItem(score) {
  return SCORE_RUBRIC.find(r => r.score === Number(score)) || null;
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
  }, 4500);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (_) {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

// ============================================================================
// 4. QUẢN LÝ MÀN HÌNH, ĐĂNG NHẬP GOOGLE & SỬA THÔNG TIN CÁ NHÂN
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
  applySidebarState();
  updateHeaderUserBar();
  renderCoordinatorPage();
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
  try {
    state.sidebarCollapsed = localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch (_) {
    state.sidebarCollapsed = false;
  }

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
        showLoginScreen('Không thể đọc dữ liệu phân quyền từ hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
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
    showLoginScreen('Tài khoản Google này không có quyền truy cập trang Điều phối viên.');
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
    matched.authUid = user.uid;
    matched.email = emailLower;
    matched.role = 'coordinator';
    matched.profileCompleted = true;
    matched.lastAccessAt = nowIso;
    await setDoc(getAccountDoc(matched.id), {
      authUid: user.uid,
      email: emailLower,
      role: 'coordinator',
      profileCompleted: true,
      lastAccessAt: nowIso
    }, { merge: true });
  }

  state.accounts = sortAccountsList(allAccounts);
  state.currentUser = matched;
  startRealtimeListeners();
  showWorkspace();
}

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
    showToast('Đã cập nhật thông tin cá nhân thành công.', 'success');
  } catch (err) {
    console.error('Lỗi cập nhật thông tin Điều phối viên:', err);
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

async function handleLogout() {
  clearTimeout(synthesisAutoSaveTimer);
  stopRealtimeListeners();
  state.currentUser = null;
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
// 5. ĐỒNG BỘ THỜI GIAN THỰC FIRESTORE
// ============================================================================
function startRealtimeListeners() {
  stopRealtimeListeners();
  if (!db || !fbUser) return;

  // 1. Tài khoản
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
        smartRefreshUI();
      }
    },
    (err) => console.error('Accounts snapshot error:', err)
  );

  // 2. Mục gốc Back-PAQ-10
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

  // 3. Bản nháp Dịch xuôi
  const unsubForwardDrafts = onSnapshot(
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

  // 4. Bản nháp Dịch ngược
  const unsubBackDrafts = onSnapshot(
    getBackDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.backDraftsByUser = map;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Back drafts snapshot error:', err)
  );

  // 5. Bản nháp Hội đồng chuyên gia
  const unsubExpertDrafts = onSnapshot(
    getExpertDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.expertDraftsByUser = map;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Expert drafts snapshot error:', err)
  );

  // 6. Bản dịch xuôi tổng hợp
  const unsubSynthesis = onSnapshot(
    getForwardSynthesisDoc(),
    (snap) => {
      state.synthesisDoc = snap.exists() ? (snap.data() || { items: {} }) : { items: {} };
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Forward synthesis snapshot error:', err)
  );

  // 7. Lịch sử các phiên bản của Bản dịch xuôi tổng hợp
  const unsubSynthesisVersions = onSnapshot(
    getSynthesisVersionsCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => getTimestampMs(b.serverTimestamp || b.createdAt) - getTimestampMs(a.serverTimestamp || a.createdAt));
      state.synthesisVersions = list;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Synthesis versions snapshot error:', err)
  );

  // 8. Danh sách Link mời (Dịch xuôi, Dịch ngược, Chuyên gia)
  const unsubInviteLinks = onSnapshot(
    getInviteLinksDoc(),
    (snap) => {
      const d = snap.exists() ? (snap.data() || {}) : {};
      state.inviteLinks = {
        forward: String(d.forward || '').trim(),
        back: String(d.back || '').trim(),
        expert: String(d.expert || '').trim()
      };
      renderSidebarInviteLinks();
    },
    (err) => console.error('Invite links snapshot error:', err)
  );

  // 9. Toàn bộ lịch sử bản đã gửi (tách rõ Dịch xuôi / Dịch ngược / Chuyên gia)
  const unsubHistory = onSnapshot(
    getSubmissionHistoryCol(),
    (snap) => {
      const forwardList = [];
      const backList = [];
      const expertList = [];

      snap.forEach(d => {
        const rec = { id: d.id, ...d.data() };
        const rk = String(rec.roleKey || '').trim().toLowerCase();
        if (rk === 'back') {
          backList.push(rec);
        } else if (rk === 'expert_forward' || rk === 'expert') {
          expertList.push(rec);
        } else if (!rk || rk === 'forward' || rk === 't1' || rk === 't2') {
          forwardList.push(rec);
        }
      });

      const byNewest = (a, b) => getTimestampMs(b.serverTimestamp || b.submittedAt) - getTimestampMs(a.serverTimestamp || a.submittedAt);
      forwardList.sort(byNewest);
      backList.sort(byNewest);
      expertList.sort(byNewest);

      state.forwardSubmissions = forwardList;
      state.backSubmissions = backList;
      state.expertSubmissions = expertList;

      if (state.currentUser) {
        smartRefreshUI();
        const modal = document.getElementById('submitted-preview-modal');
        if (modal && !modal.classList.contains('hidden')) {
          renderSubmittedModalContent();
        }
      }
    },
    (err) => console.error('Submission history snapshot error:', err)
  );

  activeUnsubscribers = [
    unsubAccounts,
    unsubItems,
    unsubForwardDrafts,
    unsubBackDrafts,
    unsubExpertDrafts,
    unsubSynthesis,
    unsubSynthesisVersions,
    unsubInviteLinks,
    unsubHistory
  ];
}

function smartRefreshUI() {
  const activeEl = document.activeElement;
  const isTyping = activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT');
  if (!isTyping) {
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

// ============================================================================
// 6. SIDEBAR THU GỌN & QUẢN LÝ LINK MỜI (DỊCH XUÔI / DỊCH NGƯỢC / CHUYÊN GIA)
// ============================================================================
function applySidebarState() {
  const sidebar = document.getElementById('coordinator-sidebar');
  const toggleBtn = document.getElementById('sidebar-toggle-btn');
  if (sidebar) {
    sidebar.classList.toggle('hidden', state.sidebarCollapsed);
  }
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', state.sidebarCollapsed ? 'false' : 'true');
  }
}

function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, state.sidebarCollapsed ? '1' : '0');
  } catch (_) {}
  applySidebarState();
}

function renderSidebarInviteLinks() {
  const container = document.getElementById('sidebar-invite-links');
  if (!container) return;

  container.innerHTML = INVITE_LINK_ITEMS.map(item => {
    const url = state.inviteLinks[item.key] || '';
    const hasLink = url.length > 0;
    const isMenuOpen = state.openInviteMenuKey === item.key;

    return `
      <div class="relative flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-100 bg-sky-50/40">
        <div class="flex items-center gap-1.5 min-w-0" title="${escapeAttr(hasLink ? url : 'Chưa gắn link')}">
          <span class="w-2 h-2 rounded-full shrink-0 ${hasLink ? 'bg-emerald-500' : 'bg-slate-300'}"></span>
          <span class="text-xs font-bold text-sky-950 truncate">${escapeHtml(item.label)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick="copyInviteLink('${item.key}')"
            title="${escapeAttr(hasLink ? 'Sao chép link: ' + url : 'Sao chép link')}"
            class="px-2 py-1 text-[11px] font-semibold rounded-lg transition ${BTN.copy}"
          >
            Sao chép
          </button>
          <button
            type="button"
            onclick="toggleInviteLinkMenu('${item.key}', event)"
            aria-expanded="${isMenuOpen ? 'true' : 'false'}"
            title="Tùy chọn"
            class="w-6 h-6 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-bold flex items-center justify-center transition"
          >
            ⋯
          </button>
        </div>
        ${isMenuOpen ? `
          <div
            onclick="event.stopPropagation()"
            class="absolute right-1 top-full mt-1 z-30 min-w-[100px] bg-white rounded-xl border border-sky-200 shadow-lg p-1"
          >
            <button
              type="button"
              onclick="openInviteLinkModal('${item.key}')"
              class="w-full text-center px-2.5 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.editCompact}"
            >
              Sửa
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function toggleInviteLinkMenu(key, event) {
  if (event && typeof event.stopPropagation === 'function') {
    event.stopPropagation();
  }
  state.openInviteMenuKey = state.openInviteMenuKey === key ? null : key;
  renderSidebarInviteLinks();
}

function openInviteLinkModal(key) {
  const meta = INVITE_LINK_ITEMS.find(x => x.key === key);
  if (!meta) return;

  if (state.openInviteMenuKey) {
    state.openInviteMenuKey = null;
    renderSidebarInviteLinks();
  }

  const titleEl = document.getElementById('invite-link-modal-title');
  const keyEl = document.getElementById('invite-link-key');
  const urlEl = document.getElementById('invite-link-url');
  const errEl = document.getElementById('invite-link-error');
  const btnEl = document.getElementById('invite-link-submit-btn');

  if (titleEl) titleEl.textContent = `Sửa Link mời — ${meta.label}`;
  if (keyEl) keyEl.value = key;
  if (urlEl) urlEl.value = state.inviteLinks[key] || '';
  if (errEl) errEl.classList.add('hidden');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.textContent = 'Lưu link';
  }

  openModal('invite-link-modal');
  if (urlEl) setTimeout(() => { urlEl.focus(); urlEl.select(); }, 50);
}

async function handleInviteLinkSubmit(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const keyEl = document.getElementById('invite-link-key');
  const urlEl = document.getElementById('invite-link-url');
  const errEl = document.getElementById('invite-link-error');
  const btnEl = document.getElementById('invite-link-submit-btn');

  const key = keyEl ? keyEl.value : '';
  const meta = INVITE_LINK_ITEMS.find(x => x.key === key);
  if (!meta) return;

  let rawUrl = (urlEl ? urlEl.value : '').trim();
  if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
    rawUrl = `https://${rawUrl}`;
  }
  if (rawUrl) {
    try {
      new URL(rawUrl);
    } catch (_) {
      if (errEl) {
        errEl.textContent = 'Đường dẫn không hợp lệ. Vui lòng dán đúng link bắt đầu bằng https:// hoặc http://.';
        errEl.classList.remove('hidden');
      }
      if (urlEl) urlEl.focus();
      return;
    }
  }

  if (errEl) errEl.classList.add('hidden');
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Đang lưu...';
  }

  const updatedBy = formatFullNameWithDegree(
    state.currentUser && state.currentUser.name,
    state.currentUser && state.currentUser.degree
  ) || getUserEmail(fbUser) || 'Điều phối viên';

  try {
    await setDoc(getInviteLinksDoc(), {
      [key]: rawUrl,
      updatedAt: new Date().toISOString(),
      updatedBy
    }, { merge: true });

    state.inviteLinks[key] = rawUrl;
    renderSidebarInviteLinks();
    closeModal('invite-link-modal');
    showToast(
      rawUrl ? `Đã lưu link mời ${meta.label} thành công.` : `Đã xóa link mời ${meta.label}.`,
      'success'
    );
  } catch (err) {
    console.error('Lỗi lưu link mời:', err);
    if (errEl) {
      errEl.textContent = 'Không thể lưu link mời lên hệ thống. Vui lòng thử lại.';
      errEl.classList.remove('hidden');
    }
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = 'Lưu link';
    }
  }
}

async function copyInviteLink(key) {
  const meta = INVITE_LINK_ITEMS.find(x => x.key === key);
  if (!meta) return;
  const url = (state.inviteLinks[key] || '').trim();
  if (!url) {
    showToast(`Chưa có link mời ${meta.label}. Vui lòng bấm Sửa để dán link.`, 'error');
    openInviteLinkModal(key);
    return;
  }
  const ok = await copyTextToClipboard(url);
  if (ok) {
    showToast(`Đã sao chép link mời ${meta.label}!`, 'success');
  } else {
    showToast('Không thể sao chép tự động. Vui lòng bấm Sửa để sao chép thủ công.', 'error');
  }
}

// ============================================================================
// 7. ĐIỀU HƯỚNG TAB & XỬ LÝ BẢN DỊCH XUÔI TỔNG HỢP (TỰ ĐỘNG LƯU & ĐỒNG BỘ)
// ============================================================================
function setActiveTab(tab) {
  if (!COORDINATOR_TABS.includes(tab)) return;
  if (state.activeTab === 'forward' && state.forwardSubTab === 'synthesis' && tab !== 'forward') {
    if (getDirtySynthesisIds().length > 0) flushAutoSaveSynthesis();
    state.synthesisMode = 'view';
  }
  state.activeTab = tab;
  renderCoordinatorPage();
}

function setForwardSubTab(subTab) {
  if (state.forwardSubTab === 'synthesis' && subTab !== 'synthesis') {
    if (getDirtySynthesisIds().length > 0) flushAutoSaveSynthesis();
    state.synthesisMode = 'view';
  }
  state.activeTab = 'forward';
  state.forwardSubTab = subTab || 'overview';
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

function setSynthesisMode(mode) {
  const nextMode = mode === 'edit' ? 'edit' : 'view';
  if (state.synthesisMode === 'edit' && nextMode === 'view' && getDirtySynthesisIds().length > 0) {
    flushAutoSaveSynthesis();
  }
  state.synthesisMode = nextMode;
  renderCoordinatorPage();
}

function setSynthesisFilter(filterKey) {
  state.synthesisFilter = filterKey || 'ALL';
  renderCoordinatorPage();
}

function setForwardSubmittedFilter(filterKey) {
  state.forwardSubmittedFilter = filterKey || 'ALL';
  renderCoordinatorPage();
}

function setBackSubmittedFilter(filterKey) {
  state.backSubmittedFilter = filterKey || 'ALL';
  renderCoordinatorPage();
}

function setExpertSubmittedFilter(filterKey) {
  state.expertSubmittedFilter = filterKey || 'ALL';
  renderCoordinatorPage();
}

function getSavedSynthesisEntry(itemId) {
  const items = (state.synthesisDoc && state.synthesisDoc.items) || {};
  return items[itemId] || { text: '', note: '', updatedAt: '' };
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

function hasUnpublishedSynthesisChanges() {
  const syn = state.synthesisDoc || {};
  if (!syn.publishedToExpert || !syn.publishedToBack) return true;
  const pubExp = syn.publishedItems || {};
  const pubBack = syn.publishedToBackItems || {};
  return getOrderedItemIds().some(id => {
    const curr = (getSynthesisFieldValue(id, 'text') || '').trim();
    const expTxt = String((pubExp[id] && pubExp[id].text) || '').trim();
    const backTxt = String((pubBack[id] && pubBack[id].text) || '').trim();
    return curr !== expTxt || curr !== backTxt;
  });
}

function setSynthesisAutoSaveStatusUI(status, detail = '') {
  const el = document.getElementById('synthesis-auto-save-status');
  if (!el) return;
  if (status === 'saving') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span><span>${escapeHtml(detail || 'Đang tự động lưu...')}</span>`;
  } else if (status === 'error') {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-rose-50 text-rose-700 border border-rose-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span><span>${escapeHtml(detail || 'Lỗi tự động lưu')}</span>`;
  } else {
    el.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>${escapeHtml(detail || 'Đã tự động lưu')}</span>`;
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

  const syncBtn = document.getElementById('btn-sync-synthesis');
  if (syncBtn) {
    syncBtn.className = `px-4 py-2 text-sm font-bold rounded-xl transition ${
      isAllDone ? BTN.commitPrimary : BTN.commitDisabled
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
  setSynthesisAutoSaveStatusUI('saving', 'Đang tự động lưu...');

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
    return true;
  } catch (err) {
    console.error('Error saving forward synthesis draft:', err);
    setSynthesisAutoSaveStatusUI('error', 'Lỗi tự động lưu');
    return false;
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
  flushAutoSaveSynthesis();
  showToast('Đã chọn nội dung và tự động lưu nháp vào bảng tổng hợp.', 'success');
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
  const label = getSubmissionDisplayName(sub, 'Người dịch xuôi');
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

      await flushAutoSaveSynthesis();
      renderCoordinatorPage();
      showToast(`Đã nạp và tự động lưu nháp bản dịch của ${label} vào bảng.`, 'success');
    }
  );
}

async function closeSynthesisEditMode() {
  clearTimeout(synthesisAutoSaveTimer);
  if (getDirtySynthesisIds().length > 0) {
    await flushAutoSaveSynthesis();
  }
  state.synthesisMode = 'view';
  renderCoordinatorPage();
}

async function syncSynthesisToPages() {
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }
  if (isPublishingSynthesis) return;

  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const missingList = [];
  orderedIds.forEach((id, idx) => {
    const val = (getSynthesisFieldValue(id, 'text') || '').trim();
    if (!val) missingList.push({ id, stt: idx + 1 });
  });

  if (missingList.length > 0) {
    const preview = missingList.slice(0, 8).map(x => x.stt).join(', ') + (missingList.length > 8 ? '...' : '');
    showToast(`Bắt buộc điền đầy đủ tất cả ${total} mục mới được đồng bộ (còn thiếu ${missingList.length} mục — STT: ${preview}).`, 'error');
    const firstMissing = missingList[0];
    if (firstMissing) {
      const focusFirst = () => {
        const ta = document.getElementById(`syn-text-${firstMissing.id}`);
        if (ta) {
          ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => ta.focus(), 200);
        }
      };
      if (!document.getElementById(`syn-text-${firstMissing.id}`)) {
        state.synthesisFilter = 'ALL';
        renderCoordinatorPage();
        setTimeout(focusFirst, 100);
      } else {
        focusFirst();
      }
    }
    return;
  }

  openConfirmDialog(
    'Xác nhận đồng bộ Bản dịch xuôi tổng hợp',
    `Bạn đã điền đầy đủ ${total}/${total} mục.\nHệ thống sẽ lưu một phiên bản mới vào lịch sử và tự động đồng bộ sang cả trang Dịch ngược và trang Hội đồng chuyên gia.\nBạn có muốn tiếp tục không?`,
    async () => {
      isPublishingSynthesis = true;
      try {
        await flushAutoSaveSynthesis();

        const nowIso = new Date().toISOString();
        const publishedBy = formatFullNameWithDegree(
          state.currentUser && state.currentUser.name,
          state.currentUser && state.currentUser.degree
        ) || getUserEmail(fbUser) || 'Điều phối viên';
        const publishedByEmail = getUserEmail(fbUser) || (state.currentUser && state.currentUser.email) || '';

        const itemsMap = {};
        const publishedMap = {};
        orderedIds.forEach(id => {
          const textVal = stripLeadingNumber(getSynthesisFieldValue(id, 'text') || '').trim();
          const noteVal = String(getSynthesisFieldValue(id, 'note') || '').trim();
          itemsMap[id] = { text: textVal, note: noteVal, updatedAt: nowIso };
          publishedMap[id] = { text: textVal, note: noteVal };
        });

        const nextVersionNumber = state.synthesisVersions.length + 1;
        const versionId = `syn_v${nextVersionNumber}_${Date.now()}`;
        const versionRecord = {
          id: versionId,
          versionNumber: nextVersionNumber,
          createdAt: nowIso,
          createdBy: publishedBy,
          createdByEmail: publishedByEmail,
          completedCount: total,
          totalCount: total,
          items: publishedMap
        };

        await setDoc(getSynthesisVersionDoc(versionId), {
          ...versionRecord,
          serverTimestamp: serverTimestamp()
        });

        const synthesisPayload = {
          updatedAt: nowIso,
          updatedBy: publishedBy,
          items: itemsMap,
          publishedToExpert: true,
          publishedAt: nowIso,
          publishedBy,
          publishedItems: publishedMap,
          publishedToBack: true,
          publishedToBackAt: nowIso,
          publishedToBackBy: publishedBy,
          publishedToBackItems: publishedMap,
          latestVersionNumber: nextVersionNumber,
          latestVersionId: versionId
        };

        await setDoc(getForwardSynthesisDoc(), synthesisPayload, { merge: true });
        state.synthesisDoc = { ...(state.synthesisDoc || {}), ...synthesisPayload };
        state.synthesisLocalDrafts = {};
        state.synthesisMode = 'view';

        renderCoordinatorPage();
        showToast(`Đã lưu Phiên bản #${nextVersionNumber} và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia!`, 'success');
      } catch (err) {
        console.error('Error syncing synthesis:', err);
        showToast('Lỗi khi đồng bộ Bản dịch xuôi tổng hợp.', 'error');
      } finally {
        isPublishingSynthesis = false;
      }
    }
  );
}

function confirmRestoreSynthesisVersion(versionId) {
  const ver = state.synthesisVersions.find(v => v.id === versionId);
  if (!ver || !ver.items) {
    showToast('Không tìm thấy dữ liệu phiên bản này.', 'error');
    return;
  }
  const vNum = ver.versionNumber || '';
  openConfirmDialog(
    `Khôi phục Phiên bản #${vNum}`,
    `Toàn bộ nội dung Bản dịch xuôi tổng hợp sẽ được nạp lại theo Phiên bản #${vNum} để bạn kiểm tra hoặc chỉnh sửa tiếp.\nBạn có muốn tiếp tục không?`,
    async () => {
      const nowIso = new Date().toISOString();
      const updatedBy = formatFullNameWithDegree(
        state.currentUser && state.currentUser.name,
        state.currentUser && state.currentUser.degree
      ) || getUserEmail(fbUser) || 'Điều phối viên';

      const restoredItems = {};
      getOrderedItemIds().forEach(id => {
        const entry = ver.items[id] || {};
        restoredItems[id] = {
          text: stripLeadingNumber(entry.text || ''),
          note: String(entry.note || ''),
          updatedAt: nowIso
        };
      });

      try {
        await setDoc(getForwardSynthesisDoc(), {
          updatedAt: nowIso,
          updatedBy,
          items: restoredItems
        }, { merge: true });

        if (!state.synthesisDoc) state.synthesisDoc = {};
        state.synthesisDoc.items = restoredItems;
        state.synthesisDoc.updatedAt = nowIso;
        state.synthesisDoc.updatedBy = updatedBy;
        state.synthesisLocalDrafts = {};
        state.synthesisMode = 'edit';

        renderCoordinatorPage();
        showToast(`Đã khôi phục Phiên bản #${vNum} vào chế độ Chỉnh sửa.`, 'success');
      } catch (err) {
        console.error('Restore version error:', err);
        showToast('Lỗi khi khôi phục phiên bản.', 'error');
      }
    }
  );
}

// ============================================================================
// 8. RENDER GIAO DIỆN CHÍNH (3 MỤC CHÍNH + QUẢN LÝ TÀI KHOẢN)
// ============================================================================
function getNonCoordinatorAccounts() {
  return state.accounts.filter(acc => !isCoordinatorAccount(acc));
}

function getNonCoordinatorForwardSubmissions() {
  return state.forwardSubmissions.filter(sub => !isCoordinatorDraftOrSubmission(sub));
}

function getNonCoordinatorBackSubmissions() {
  return state.backSubmissions.filter(sub => !isCoordinatorDraftOrSubmission(sub));
}

function getNonCoordinatorExpertSubmissions() {
  return state.expertSubmissions.filter(sub => !isCoordinatorDraftOrSubmission(sub));
}

function renderCoordinatorPage() {
  if (!state.currentUser) return;

  // Render Sidebar Tabs
  const tabsEl = document.getElementById('sidebar-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = COORDINATOR_TABS.map(tabKey => {
      const active = state.activeTab === tabKey;
      return `
        <button
          type="button"
          onclick="setActiveTab('${tabKey}')"
          class="w-full text-left px-3.5 py-2.5 text-sm font-bold rounded-xl border transition ${
            active ? BTN.tabActive : 'border-transparent text-sky-900 hover:bg-sky-50'
          }"
        >
          ${TAB_META[tabKey].label}
        </button>
      `;
    }).join('');
  }

  // Render Link mời trong sidebar
  renderSidebarInviteLinks();

  // Render Sidebar Actions
  const actionsEl = document.getElementById('sidebar-actions');
  if (actionsEl) {
    actionsEl.innerHTML = `
      <button type="button" onclick="openOriginalPreviewModal()" class="w-full text-left px-3.5 py-2 text-xs font-semibold rounded-xl transition ${BTN.view}">
        Xem bản gốc (EN)
      </button>
      <button type="button" onclick="openExportModal()" class="w-full text-left px-3.5 py-2 text-xs font-semibold rounded-xl transition ${BTN.excelCompact}">
        Xuất dữ liệu
      </button>
    `;
  }

  const main = document.getElementById('app-content');
  if (!main) return;

  if (state.activeTab === 'forward') {
    main.innerHTML = renderForwardSection();
  } else if (state.activeTab === 'back') {
    main.innerHTML = renderBackSection();
  } else if (state.activeTab === 'expert') {
    main.innerHTML = renderExpertSection();
  } else {
    main.innerHTML = renderAccountsSection();
  }

  if (state.activeTab === 'forward' && state.forwardSubTab === 'synthesis' && state.synthesisMode === 'edit') {
    requestAnimationFrame(() => {
      document.querySelectorAll('#app-content textarea[data-bind-synthesis]').forEach(autoResizeTextarea);
    });
  }
}

// ----------------------------------------------------------------------------
// 8A. MỤC 1: DỊCH XUÔI (Tổng quan | Bản đã gửi | Bản tổng hợp)
// ----------------------------------------------------------------------------
function buildForwardParticipantsList() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const subs = getNonCoordinatorForwardSubmissions();
  const map = new Map();

  const ensureEntry = (key, name, email) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const mapKey = cleanEmail || String(key || '').trim();
    if (!mapKey || isAllowedCoordinatorEmail(cleanEmail)) return null;
    if (!map.has(mapKey)) {
      map.set(mapKey, {
        key: key || mapKey,
        name: name || cleanEmail || 'Người dịch xuôi',
        email: cleanEmail,
        completed: 0,
        total,
        percent: 0,
        updatedAt: '',
        submissions: []
      });
    }
    return map.get(mapKey);
  };

  // Từ bản nháp dịch xuôi
  Object.values(state.forwardDraftsByUser).forEach(draft => {
    if (isCoordinatorDraftOrSubmission(draft)) return;
    const acc = state.accounts.find(a => a.id === draft.id || a.authUid === draft.id || (draft.translatorEmail && String(a.email || '').toLowerCase() === String(draft.translatorEmail).toLowerCase()));
    const name = acc ? formatFullNameWithDegree(acc.name, acc.degree) : (draft.translatorName || draft.translatorEmail || 'Người dịch xuôi');
    const email = (acc && acc.email) || draft.translatorEmail || '';
    const entry = ensureEntry(draft.id, name, email);
    if (!entry) return;
    const items = draft.items || {};
    const comp = orderedIds.filter(id => String((items[id] && items[id].text) || '').trim().length > 0).length;
    if (comp > entry.completed) entry.completed = comp;
    entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
    if (getTimestampMs(draft.updatedAt) > getTimestampMs(entry.updatedAt)) {
      entry.updatedAt = draft.updatedAt || '';
    }
  });

  // Từ lịch sử bản đã gửi
  subs.forEach(sub => {
    const name = getSubmissionDisplayName(sub, 'Người dịch xuôi');
    const entry = ensureEntry(sub.translatorKey || sub.submittedByUid, name, sub.submittedByEmail);
    if (!entry) return;
    entry.submissions.push(sub);
    const comp = sub.completedCount ?? orderedIds.filter(id => String((sub.snapshot && sub.snapshot[id] && sub.snapshot[id].text) || '').trim().length > 0).length;
    if (comp > entry.completed) {
      entry.completed = comp;
      entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.submissions.length !== a.submissions.length) return b.submissions.length - a.submissions.length;
    if (b.completed !== a.completed) return b.completed - a.completed;
    return String(a.name).localeCompare(String(b.name), 'vi');
  });
}

function renderForwardSection() {
  const subs = getNonCoordinatorForwardSubmissions();
  const subTabs = [
    { key: 'overview',  label: 'Tổng quan' },
    { key: 'submitted', label: `Bản đã gửi (${subs.length})` },
    { key: 'synthesis', label: 'Bản tổng hợp' }
  ];

  let bodyHtml = '';
  if (state.forwardSubTab === 'submitted') bodyHtml = renderForwardSubmitted();
  else if (state.forwardSubTab === 'synthesis') bodyHtml = renderForwardSynthesis();
  else bodyHtml = renderForwardOverview();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950">DỊCH XUÔI</h2>
        <div class="flex flex-wrap items-center gap-2">
          ${subTabs.map(t => `
            <button
              type="button"
              onclick="setForwardSubTab('${t.key}')"
              class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
                state.forwardSubTab === t.key ? BTN.tabActive : BTN.tabIdle
              }"
            >
              ${t.label}
            </button>
          `).join('')}
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function renderForwardOverview() {
  const participants = buildForwardParticipantsList();
  const subs = getNonCoordinatorForwardSubmissions();
  const submittedUsersCount = participants.filter(p => p.submissions.length > 0).length;

  return `
    <div class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Người tham gia dịch xuôi</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${participants.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Đã gửi bản dịch</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${submittedUsersCount}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Tổng số bản đã gửi</div>
          <div class="text-2xl font-extrabold text-sky-700 mt-1">${subs.length}</div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ người dịch xuôi</h3>
          <button type="button" onclick="exportCSV()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        </div>
        ${participants.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">Chưa có người dịch xuôi nào thực hiện.</div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr class="bg-sky-50/70 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                  <th class="px-4 py-3 text-left">Người dịch</th>
                  <th class="px-4 py-3 text-left w-56">Tiến độ</th>
                  <th class="px-4 py-3 text-center">Trạng thái gửi</th>
                  <th class="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-100">
                ${participants.map(p => {
                  const latestSub = p.submissions[0] || null;
                  const latestTime = latestSub ? formatSavedTime(latestSub.serverTimestamp || latestSub.submittedAt) : '';
                  return `
                    <tr class="hover:bg-sky-50/40">
                      <td class="px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(p.name)}</div>
                        ${p.email ? `<div class="text-xs font-mono text-slate-500">${escapeHtml(p.email)}</div>` : ''}
                      </td>
                      <td class="px-4 py-3 align-middle">
                        <div class="flex items-center justify-between text-xs font-semibold mb-1">
                          <span class="text-sky-900">${p.completed}/${p.total} mục</span>
                          <span class="text-sky-700">${p.percent}%</span>
                        </div>
                        <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                          <div class="h-full bg-sky-500 rounded-full" style="width: ${p.percent}%"></div>
                        </div>
                      </td>
                      <td class="px-4 py-3 text-center align-middle">
                        ${latestSub
                          ? `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Đã gửi ${p.submissions.length} bản (${latestTime})</span>`
                          : `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa gửi</span>`}
                      </td>
                      <td class="px-4 py-3 text-center align-middle whitespace-nowrap space-x-1.5">
                        ${latestSub ? `
                          <button type="button" onclick="openSubmittedModal('forward', '${escapeAttr(p.email || p.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.view}">
                            Xem bản đã gửi
                          </button>
                          <button type="button" onclick="downloadSubmittedForwardExcel('${escapeAttr(latestSub.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                            Tải Excel
                          </button>
                        ` : '<span class="text-xs text-slate-400">—</span>'}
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

function renderForwardSubmitted() {
  const allSubs = getNonCoordinatorForwardSubmissions();
  const uniqueTranslators = [];
  const seen = new Set();
  allSubs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTranslators.push({ key, label: getSubmissionDisplayName(s, 'Người dịch xuôi') });
    }
  });

  const filtered = state.forwardSubmittedFilter === 'ALL'
    ? allSubs
    : allSubs.filter(s => {
        const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
        return key === state.forwardSubmittedFilter;
      });

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setForwardSubmittedFilter('ALL')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
            state.forwardSubmittedFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle
          }">
            Tất cả (${allSubs.length})
          </button>
          ${uniqueTranslators.map(t => {
            const cnt = allSubs.filter(s => (String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id) === t.key).length;
            return `
              <button type="button" onclick="setForwardSubmittedFilter('${escapeAttr(t.key)}')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
                state.forwardSubmittedFilter === t.key ? BTN.tabActive : BTN.tabIdle
              }">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>

        <button type="button" onclick="exportCSV()" class="px-3.5 py-2 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
          Xuất Excel tổng hợp
        </button>
      </div>

      ${buildSubmittedForwardListHTML(filtered)}
    </div>
  `;
}

function getLatestForwardSubPerTranslator() {
  const subs = getNonCoordinatorForwardSubmissions();
  const latestMap = new Map();
  subs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
    if (!latestMap.has(key)) latestMap.set(key, s);
  });
  return Array.from(latestMap.values());
}

function renderForwardSynthesis() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isAllDone = total > 0 && completed >= total;
  const isEditMode = state.synthesisMode === 'edit';
  const hasDirtyDraft = getDirtySynthesisIds().length > 0;
  const latestSubs = getLatestForwardSubPerTranslator();

  const syn = state.synthesisDoc || {};
  const syncedBoth = Boolean(syn.publishedToExpert && syn.publishedToBack);
  const syncedTime = formatSavedTime(syn.publishedAt || syn.publishedToBackAt);
  const needsResync = syncedBoth && hasUnpublishedSynthesisChanges();

  let syncStatusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa đồng bộ sang Dịch ngược &amp; Chuyên gia</span>';
  if (syncedBoth && !needsResync) {
    syncStatusBadge = `<span class="inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đồng bộ (${syncedTime || 'Mới nhất'})</span>`;
  } else if (syncedBoth && needsResync) {
    syncStatusBadge = `<span class="inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Có bản nháp mới chưa đồng bộ</span>`;
  }

  const filteredIds = isEditMode && state.synthesisFilter === 'UNFINISHED'
    ? orderedIds.filter(id => !(getSynthesisFieldValue(id, 'text') || '').trim())
    : orderedIds;

  const viewRowsHtml = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const viVal = stripLeadingNumber(getSynthesisFieldValue(id, 'text') || '');
    const noteVal = getSynthesisFieldValue(id, 'note') || '';
    const isDone = viVal.trim().length > 0;
    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/30 transition">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-14 bg-sky-50/40 font-bold text-xs ${isDone ? 'text-emerald-700' : 'text-slate-500'}">${idx + 1}</td>
        <td class="border-r border-sky-200 px-3.5 py-2.5 text-left align-middle w-[35%] bg-sky-50/20 text-sm sm:text-base leading-relaxed text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-3.5 py-2.5 text-left align-middle w-[40%] bg-white text-sm sm:text-base leading-relaxed text-sky-950 font-medium whitespace-pre-wrap">${viVal ? escapeHtml(viVal) : '<span class="text-slate-400 font-normal">—</span>'}</td>
        <td class="px-3.5 py-2.5 text-left align-middle bg-white text-sm sm:text-base leading-relaxed text-slate-700 whitespace-pre-wrap">${noteVal ? escapeHtml(noteVal) : '<span class="text-slate-400">—</span>'}</td>
      </tr>
    `;
  }).join('');

  const editRowsHtml = filteredIds.map(id => {
    const item = state.items[id] || {};
    const stt = orderedIds.indexOf(id) + 1;
    const viVal = getSynthesisFieldValue(id, 'text');
    const noteVal = getSynthesisFieldValue(id, 'note');
    const isDone = (viVal || '').trim().length > 0;

    const refCandidatesHtml = latestSubs.length === 0
      ? '<span class="text-xs text-slate-400">Chưa có bản dịch xuôi nào được gửi</span>'
      : latestSubs.map(sub => {
          const snap = (sub.snapshot && sub.snapshot[id]) || {};
          const txt = stripLeadingNumber(snap.text || '').trim();
          const sender = getSubmissionDisplayName(sub, 'Người dịch');
          return `
            <div class="p-2 rounded-lg bg-sky-50/60 border border-sky-100 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-sky-900 truncate">${escapeHtml(sender)}</span>
                ${txt ? `
                  <button
                    type="button"
                    onclick="copyTranslatorItemToSynthesis('${escapeAttr(id)}', '${escapeAttr(sub.id)}')"
                    class="px-2 py-0.5 text-[11px] font-semibold rounded-md transition shrink-0 ${BTN.commitCompact}"
                  >
                    Chọn →
                  </button>
                ` : ''}
              </div>
              <div class="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">${txt ? escapeHtml(txt) : '<span class="text-slate-400">—</span>'}</div>
            </div>
          `;
        }).join('');

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/20 transition">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-12 bg-sky-50/40 select-none">
          <span id="syn-row-num-${id}" class="text-xs font-bold ${isDone ? 'text-emerald-700' : 'text-slate-500'}">${stt}</span>
        </td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[22%] bg-sky-50/20 text-sm leading-relaxed text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-2.5 py-2.5 text-left align-middle w-[28%] bg-white space-y-1.5">
          ${refCandidatesHtml}
        </td>
        <td onclick="focusCellTextarea(this)" class="border-r border-sky-200 px-3 py-2 text-left align-middle w-[28%] bg-white cursor-text focus-within:ring-2 focus-within:ring-inset focus-within:ring-sky-400">
          <textarea
            id="syn-text-${id}"
            rows="1"
            aria-label="Tiếng Việt tổng hợp mục ${stt}"
            data-bind-synthesis="${id}:text"
            oninput="updateSynthesisField('${id}', 'text', this.value); autoResizeTextarea(this)"
            onblur="flushAutoSaveSynthesis()"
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
            onblur="flushAutoSaveSynthesis()"
            class="block w-full bg-transparent text-left text-sm sm:text-base leading-relaxed text-slate-700 outline-none resize-none overflow-hidden"
          >${escapeHtml(noteVal)}</textarea>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h3 class="text-base font-bold text-sky-950">Bản dịch xuôi tổng hợp</h3>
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
              <span class="w-2 h-2 rounded-full ${hasDirtyDraft ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}"></span>
              <span>${hasDirtyDraft ? 'Đang tự động lưu...' : 'Đã tự động lưu'}</span>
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
              onclick="closeSynthesisEditMode()"
              class="px-3.5 py-2 text-sm font-semibold rounded-xl transition ${BTN.view}"
            >
              Quay lại Xem
            </button>
            <button
              id="btn-sync-synthesis"
              type="button"
              onclick="syncSynthesisToPages()"
              title="${isAllDone ? 'Lưu phiên bản mới và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia' : `Cần điền đầy đủ tất cả ${total} mục trước khi đồng bộ`}"
              class="px-4 py-2 text-sm font-bold rounded-xl transition ${
                isAllDone ? BTN.commitPrimary : BTN.commitDisabled
              }"
            >
              Đồng bộ
            </button>
          ` : `
            <button
              type="button"
              onclick="setSynthesisMode('edit')"
              class="px-4 py-2 text-sm font-bold rounded-xl transition ${BTN.editPrimary}"
            >
              Chỉnh sửa
            </button>
          `}
        </div>
      </div>

      ${isEditMode ? `
        <div class="bg-sky-50 border border-sky-200 rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-sky-900">
          Mọi thay đổi được <strong>tự động lưu nháp</strong> lên hệ thống (chưa đưa sang các trang). Bắt buộc điền đầy đủ <strong>${total}/${total} mục</strong> mới có thể bấm <strong>Đồng bộ</strong> để lưu phiên bản mới và cập nhật sang trang <strong>Dịch ngược</strong> &amp; <strong>Hội đồng chuyên gia</strong>.
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="setSynthesisFilter('ALL')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
              state.synthesisFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle
            }">
              Tất cả (${total})
            </button>
            <button type="button" onclick="setSynthesisFilter('UNFINISHED')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
              state.synthesisFilter === 'UNFINISHED' ? BTN.tabActive : BTN.tabIdle
            }">
              Chưa hoàn thành (${total - completed})
            </button>
          </div>

          ${latestSubs.length > 0 ? `
            <div class="flex flex-wrap items-center gap-2">
              <select id="syn-prefill-select" class="px-3 py-1.5 text-xs rounded-xl border border-sky-200 bg-white text-sky-950 outline-none focus:ring-2 focus:ring-sky-400">
                <option value="">-- Nạp nhanh từ bản đã gửi --</option>
                ${latestSubs.map(s => `<option value="${escapeAttr(s.id)}">${escapeHtml(getSubmissionDisplayName(s, 'Người dịch'))} (${formatSavedTime(s.serverTimestamp || s.submittedAt)})</option>`).join('')}
              </select>
              <button type="button" onclick="confirmPrefillSynthesisFromSelect()" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.commitPrimary}">
                Nạp vào bảng
              </button>
            </div>
          ` : ''}
        </div>

        ${filteredIds.length === 0 ? `
          <div class="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-sky-200 shadow-sm">
            Không có mục nào khớp với bộ lọc hiện tại.
          </div>
        ` : `
          <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full border-collapse table-fixed min-w-[920px]">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 px-2 py-3 text-center align-middle w-12">STT</th>
                    <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[22%]">TIẾNG ANH</th>
                    <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[28%]">BẢN DỊCH ĐÃ GỬI</th>
                    <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[28%]">TIẾNG VIỆT (TỔNG HỢP)</th>
                    <th class="px-3 py-3 text-left align-middle">GHI CHÚ</th>
                  </tr>
                </thead>
                <tbody>${editRowsHtml}</tbody>
              </table>
            </div>
          </div>
        `}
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
              <tbody>${viewRowsHtml}</tbody>
            </table>
          </div>
        </div>

        ${renderSynthesisHistorySection()}
      `}
    </div>
  `;
}

function renderSynthesisHistorySection() {
  const list = state.synthesisVersions;
  if (!list || list.length === 0) return '';

  const orderedIds = getOrderedItemIds();
  return `
    <div id="synthesis-versions-section" class="space-y-3 pt-2">
      <h4 class="text-sm font-bold text-sky-950 uppercase tracking-wider px-1">
        Lịch sử phiên bản đã đồng bộ (${list.length})
      </h4>
      ${list.map((ver, idx) => {
        const isLatest = idx === 0;
        const vNum = ver.versionNumber || (list.length - idx);
        const createdTime = formatSavedTime(ver.serverTimestamp || ver.createdAt) || '—';
        const rowsHtml = orderedIds.map((id, i) => {
          const item = state.items[id] || {};
          const entry = (ver.items && ver.items[id]) || {};
          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2 px-3 font-bold text-sky-900 text-center align-middle w-14 bg-sky-50/30">${i + 1}</td>
              <td class="border-r border-sky-200 py-2 px-3 text-slate-700 align-middle w-[35%] whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
              <td class="border-r border-sky-200 py-2 px-3 text-sky-950 font-medium align-middle w-[38%] whitespace-pre-wrap">${entry.text ? escapeHtml(stripLeadingNumber(entry.text)) : '<span class="text-slate-400">—</span>'}</td>
              <td class="py-2 px-3 text-slate-600 align-middle whitespace-pre-wrap">${entry.note ? escapeHtml(entry.note) : '<span class="text-slate-400">—</span>'}</td>
            </tr>
          `;
        }).join('');

        return `
          <details class="bg-white rounded-2xl border ${isLatest ? 'border-sky-300' : 'border-sky-200'} shadow-sm overflow-hidden">
            <summary class="cursor-pointer list-none px-5 py-3 bg-sky-100/70 hover:bg-sky-100 flex flex-wrap items-center justify-between gap-2 transition">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${isLatest ? 'bg-sky-500 text-white' : 'bg-white text-sky-900 border border-sky-200'}">
                  Phiên bản #${vNum}${isLatest ? ' • Hiện hành' : ''}
                </span>
                <span class="text-sm font-bold text-sky-950">${escapeHtml(ver.createdBy || 'Điều phối viên')}</span>
                <span class="text-xs text-slate-600">• Đồng bộ lúc: <strong class="text-sky-900">${createdTime}</strong></span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSynthesisVersionExcel('${escapeAttr(ver.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                  Tải Excel
                </button>
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); confirmRestoreSynthesisVersion('${escapeAttr(ver.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.commitCompact}">
                  Khôi phục
                </button>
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
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
          </details>
        `;
      }).join('')}
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 8B. MỤC 2: DỊCH NGƯỢC (Tổng quan | Bản đã gửi)
// ----------------------------------------------------------------------------
function buildBackParticipantsList() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const subs = getNonCoordinatorBackSubmissions();
  const map = new Map();

  const ensureEntry = (key, name, email) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const mapKey = cleanEmail || String(key || '').trim();
    if (!mapKey || isAllowedCoordinatorEmail(cleanEmail)) return null;
    if (!map.has(mapKey)) {
      map.set(mapKey, {
        key: key || mapKey,
        name: name || cleanEmail || 'Người dịch ngược',
        email: cleanEmail,
        completed: 0,
        total,
        percent: 0,
        updatedAt: '',
        submissions: []
      });
    }
    return map.get(mapKey);
  };

  Object.values(state.backDraftsByUser).forEach(draft => {
    if (isCoordinatorDraftOrSubmission(draft)) return;
    const acc = state.accounts.find(a => a.id === draft.id || a.authUid === draft.id || (draft.translatorEmail && String(a.email || '').toLowerCase() === String(draft.translatorEmail).toLowerCase()));
    const name = acc ? formatFullNameWithDegree(acc.name, acc.degree) : (draft.translatorName || draft.translatorEmail || 'Người dịch ngược');
    const email = (acc && acc.email) || draft.translatorEmail || '';
    const entry = ensureEntry(draft.id, name, email);
    if (!entry) return;
    const items = draft.items || {};
    const comp = orderedIds.filter(id => String((items[id] && items[id].text) || '').trim().length > 0).length;
    if (comp > entry.completed) entry.completed = comp;
    entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
    if (getTimestampMs(draft.updatedAt) > getTimestampMs(entry.updatedAt)) {
      entry.updatedAt = draft.updatedAt || '';
    }
  });

  subs.forEach(sub => {
    const name = getSubmissionDisplayName(sub, 'Người dịch ngược');
    const entry = ensureEntry(sub.translatorKey || sub.submittedByUid, name, sub.submittedByEmail);
    if (!entry) return;
    entry.submissions.push(sub);
    const comp = sub.completedCount ?? orderedIds.filter(id => String((sub.snapshot && sub.snapshot[id] && sub.snapshot[id].text) || '').trim().length > 0).length;
    if (comp > entry.completed) {
      entry.completed = comp;
      entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.submissions.length !== a.submissions.length) return b.submissions.length - a.submissions.length;
    if (b.completed !== a.completed) return b.completed - a.completed;
    return String(a.name).localeCompare(String(b.name), 'vi');
  });
}

function renderBackSection() {
  const subs = getNonCoordinatorBackSubmissions();
  const subTabs = [
    { key: 'overview',  label: 'Tổng quan' },
    { key: 'submitted', label: `Bản đã gửi (${subs.length})` }
  ];

  const bodyHtml = state.backSubTab === 'submitted' ? renderBackSubmitted() : renderBackOverview();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950">DỊCH NGƯỢC</h2>
        <div class="flex flex-wrap items-center gap-2">
          ${subTabs.map(t => `
            <button
              type="button"
              onclick="setBackSubTab('${t.key}')"
              class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
                state.backSubTab === t.key ? BTN.tabActive : BTN.tabIdle
              }"
            >
              ${t.label}
            </button>
          `).join('')}
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function renderBackOverview() {
  const participants = buildBackParticipantsList();
  const subs = getNonCoordinatorBackSubmissions();
  const submittedUsersCount = participants.filter(p => p.submissions.length > 0).length;
  const isSynced = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToBack);

  return `
    <div class="space-y-4">
      ${!isSynced ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900">
          Chưa có <strong>Bản dịch xuôi tổng hợp</strong> nào được đồng bộ sang trang Dịch ngược. Hãy vào mục <strong>DỊCH XUÔI → Bản tổng hợp</strong> để chỉnh sửa và bấm <strong>Đồng bộ</strong>.
        </div>
      ` : ''}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Người tham gia dịch ngược</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${participants.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Đã gửi bản dịch ngược</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${submittedUsersCount}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Tổng số bản đã gửi</div>
          <div class="text-2xl font-extrabold text-sky-700 mt-1">${subs.length}</div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ người dịch ngược</h3>
          <button type="button" onclick="exportBackSummaryExcel()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        </div>
        ${participants.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">Chưa có người dịch ngược nào thực hiện.</div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr class="bg-sky-50/70 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                  <th class="px-4 py-3 text-left">Người dịch</th>
                  <th class="px-4 py-3 text-left w-56">Tiến độ</th>
                  <th class="px-4 py-3 text-center">Trạng thái gửi</th>
                  <th class="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-100">
                ${participants.map(p => {
                  const latestSub = p.submissions[0] || null;
                  const latestTime = latestSub ? formatSavedTime(latestSub.serverTimestamp || latestSub.submittedAt) : '';
                  return `
                    <tr class="hover:bg-sky-50/40">
                      <td class="px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(p.name)}</div>
                        ${p.email ? `<div class="text-xs font-mono text-slate-500">${escapeHtml(p.email)}</div>` : ''}
                      </td>
                      <td class="px-4 py-3 align-middle">
                        <div class="flex items-center justify-between text-xs font-semibold mb-1">
                          <span class="text-sky-900">${p.completed}/${p.total} mục</span>
                          <span class="text-sky-700">${p.percent}%</span>
                        </div>
                        <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                          <div class="h-full bg-sky-500 rounded-full" style="width: ${p.percent}%"></div>
                        </div>
                      </td>
                      <td class="px-4 py-3 text-center align-middle">
                        ${latestSub
                          ? `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Đã gửi ${p.submissions.length} bản (${latestTime})</span>`
                          : `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa gửi</span>`}
                      </td>
                      <td class="px-4 py-3 text-center align-middle whitespace-nowrap space-x-1.5">
                        ${latestSub ? `
                          <button type="button" onclick="openSubmittedModal('back', '${escapeAttr(p.email || p.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.view}">
                            Xem bản đã gửi
                          </button>
                          <button type="button" onclick="downloadSubmittedBackExcel('${escapeAttr(latestSub.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                            Tải Excel
                          </button>
                        ` : '<span class="text-xs text-slate-400">—</span>'}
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

function renderBackSubmitted() {
  const allSubs = getNonCoordinatorBackSubmissions();
  const uniqueTranslators = [];
  const seen = new Set();
  allSubs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTranslators.push({ key, label: getSubmissionDisplayName(s, 'Người dịch ngược') });
    }
  });

  const filtered = state.backSubmittedFilter === 'ALL'
    ? allSubs
    : allSubs.filter(s => {
        const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
        return key === state.backSubmittedFilter;
      });

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setBackSubmittedFilter('ALL')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
            state.backSubmittedFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle
          }">
            Tất cả (${allSubs.length})
          </button>
          ${uniqueTranslators.map(t => {
            const cnt = allSubs.filter(s => (String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id) === t.key).length;
            return `
              <button type="button" onclick="setBackSubmittedFilter('${escapeAttr(t.key)}')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
                state.backSubmittedFilter === t.key ? BTN.tabActive : BTN.tabIdle
              }">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>

        <button type="button" onclick="exportBackSummaryExcel()" class="px-3.5 py-2 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
          Xuất Excel tổng hợp
        </button>
      </div>

      ${buildSubmittedBackListHTML(filtered)}
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 8C. MỤC 3: ĐÁNH GIÁ CHUYÊN GIA (Tổng hợp đánh giá | Phiếu đã gửi)
// ----------------------------------------------------------------------------
function buildExpertParticipantsList() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const subs = getNonCoordinatorExpertSubmissions();
  const map = new Map();

  const ensureEntry = (key, name, email) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const mapKey = cleanEmail || String(key || '').trim();
    if (!mapKey || isAllowedCoordinatorEmail(cleanEmail)) return null;
    if (!map.has(mapKey)) {
      map.set(mapKey, {
        key: key || mapKey,
        name: name || cleanEmail || 'Chuyên gia',
        email: cleanEmail,
        completed: 0,
        total,
        percent: 0,
        submissions: []
      });
    }
    return map.get(mapKey);
  };

  Object.values(state.expertDraftsByUser).forEach(draft => {
    if (isCoordinatorDraftOrSubmission(draft)) return;
    const acc = state.accounts.find(a => a.id === draft.id || a.authUid === draft.id || (draft.expertEmail && String(a.email || '').toLowerCase() === String(draft.expertEmail).toLowerCase()));
    const name = acc ? formatFullNameWithDegree(acc.name, acc.degree) : (draft.expertName || draft.expertEmail || 'Chuyên gia');
    const email = (acc && acc.email) || draft.expertEmail || '';
    const entry = ensureEntry(draft.id, name, email);
    if (!entry) return;
    const fwd = draft.forward || {};
    const comp = orderedIds.filter(id => {
      const e = fwd[id];
      const sc = Number(e && e.score);
      if (!sc || sc < 1 || sc > 4) return false;
      if (sc <= 3 && !String((e && e.comment) || '').trim()) return false;
      return true;
    }).length;
    if (comp > entry.completed) entry.completed = comp;
    entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
  });

  subs.forEach(sub => {
    const name = getSubmissionDisplayName(sub, 'Chuyên gia');
    const entry = ensureEntry(sub.expertKey || sub.submittedByUid, name, sub.submittedByEmail);
    if (!entry) return;
    entry.submissions.push(sub);
    entry.completed = total;
    entry.percent = 100;
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.submissions.length !== a.submissions.length) return b.submissions.length - a.submissions.length;
    if (b.completed !== a.completed) return b.completed - a.completed;
    return String(a.name).localeCompare(String(b.name), 'vi');
  });
}

function getLatestExpertSubPerMember() {
  const subs = getNonCoordinatorExpertSubmissions();
  const latestMap = new Map();
  subs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.expertKey || s.id;
    if (!latestMap.has(key)) latestMap.set(key, s);
  });
  return Array.from(latestMap.values());
}

function renderExpertSection() {
  const subs = getNonCoordinatorExpertSubmissions();
  const subTabs = [
    { key: 'overview',  label: 'Tổng hợp đánh giá' },
    { key: 'submitted', label: `Phiếu đã gửi (${subs.length})` }
  ];

  const bodyHtml = state.expertSubTab === 'submitted' ? renderExpertSubmitted() : renderExpertOverview();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950">ĐÁNH GIÁ CHUYÊN GIA</h2>
        <div class="flex flex-wrap items-center gap-2">
          ${subTabs.map(t => `
            <button
              type="button"
              onclick="setExpertSubTab('${t.key}')"
              class="px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition ${
                state.expertSubTab === t.key ? BTN.tabActive : BTN.tabIdle
              }"
            >
              ${t.label}
            </button>
          `).join('')}
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function renderExpertOverview() {
  const participants = buildExpertParticipantsList();
  const latestSubs = getLatestExpertSubPerMember();
  const orderedIds = getOrderedItemIds();
  const isSynced = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToExpert);

  let totalScoreSum = 0;
  let totalScoreCount = 0;
  const icviValues = [];

  const matrixRowsHtml = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToExpert && state.synthesisDoc.publishedItems && state.synthesisDoc.publishedItems[id])
      ? state.synthesisDoc.publishedItems[id]
      : null;
    const viText = stripLeadingNumber((synItem && synItem.text) || '');

    const evals = latestSubs.map(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      return {
        expertName: getSubmissionDisplayName(sub, 'Chuyên gia'),
        score: Number(snap.score || 0),
        comment: String(snap.comment || '').trim()
      };
    }).filter(e => e.score >= 1 && e.score <= 4);

    let avgStr = '—';
    let icviHtml = '<span class="text-slate-400 font-normal">—</span>';
    if (evals.length > 0) {
      const sSum = evals.reduce((acc, e) => acc + e.score, 0);
      const ag = evals.filter(e => e.score >= 3).length;
      const itemMean = sSum / evals.length;
      const itemIcvi = ag / evals.length;

      totalScoreSum += sSum;
      totalScoreCount += evals.length;
      icviValues.push(itemIcvi);

      avgStr = itemMean.toFixed(2);
      const icviColorClass = itemIcvi >= 0.8
        ? 'text-emerald-700'
        : (itemIcvi >= 0.7 ? 'text-amber-700' : 'text-rose-700');
      icviHtml = `
        <div class="font-bold text-sm ${icviColorClass}">${itemIcvi.toFixed(2)}</div>
        <div class="text-[11px] font-medium text-slate-500">(${ag}/${evals.length})</div>
      `;
    }

    const detailHtml = evals.length === 0
      ? '<span class="text-xs text-slate-400">—</span>'
      : `<div class="space-y-1.5">${evals.map(e => {
          const rb = getRubricItem(e.score);
          return `
            <div class="text-xs leading-relaxed">
              <span class="font-bold text-sky-950">${escapeHtml(e.expertName)}:</span>
              <span class="inline-block px-1.5 py-0.5 rounded border text-[11px] font-bold ${rb ? rb.badgeClass : ''}">${e.score}</span>
              ${e.comment ? `<span class="text-slate-700 ml-1">${escapeHtml(e.comment)}</span>` : ''}
            </div>
          `;
        }).join('')}</div>`;

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/30">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-12 bg-sky-50/40 font-bold text-xs text-sky-900">${idx + 1}</td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[21%] bg-sky-50/20 text-xs sm:text-sm text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[21%] bg-white text-xs sm:text-sm text-sky-950 font-medium whitespace-pre-wrap">${viText ? escapeHtml(viText) : '<span class="text-slate-400">—</span>'}</td>
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-24 font-bold text-sm text-sky-950">${avgStr}</td>
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-24">${icviHtml}</td>
        <td class="px-3 py-2.5 text-left align-middle bg-white">${detailHtml}</td>
      </tr>
    `;
  }).join('');

  const overallAvg = totalScoreCount > 0 ? (totalScoreSum / totalScoreCount).toFixed(2) : '—';
  const sCviAve = icviValues.length > 0
    ? icviValues.reduce((sum, val) => sum + val, 0) / icviValues.length
    : null;
  const sCviAveStr = sCviAve !== null ? sCviAve.toFixed(2) : '—';
  const sCviColorClass = sCviAve === null
    ? 'text-sky-950'
    : (sCviAve >= 0.9 ? 'text-emerald-700' : (sCviAve >= 0.8 ? 'text-sky-700' : 'text-amber-700'));

  return `
    <div class="space-y-4">
      ${!isSynced ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900">
          Chưa có <strong>Bản dịch xuôi tổng hợp</strong> nào được đồng bộ sang trang Hội đồng chuyên gia. Hãy vào mục <strong>DỊCH XUÔI → Bản tổng hợp</strong> để chỉnh sửa và bấm <strong>Đồng bộ</strong>.
        </div>
      ` : ''}

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Chuyên gia tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${participants.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Đã gửi phiếu</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${latestSubs.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Điểm trung bình chung</div>
          <div class="text-2xl font-extrabold text-sky-700 mt-1">${overallAvg}${overallAvg !== '—' ? '/4' : ''}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm" title="Trung bình cộng I-CVI của tất cả các mục">
          <div class="text-xs font-semibold text-slate-500">S-CVI/Ave</div>
          <div class="text-2xl font-extrabold ${sCviColorClass} mt-1">${sCviAveStr}</div>
        </div>
      </div>

      <!-- Tiến độ từng chuyên gia -->
      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ thành viên Hội đồng</h3>
          <button type="button" onclick="exportExpertSummaryExcel()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        </div>
        ${participants.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">Chưa có thành viên Hội đồng nào tham gia đánh giá.</div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr class="bg-sky-50/70 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                  <th class="px-4 py-3 text-left">Chuyên gia</th>
                  <th class="px-4 py-3 text-left w-56">Tiến độ</th>
                  <th class="px-4 py-3 text-center">Trạng thái gửi</th>
                  <th class="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-100">
                ${participants.map(p => {
                  const latestSub = p.submissions[0] || null;
                  const latestTime = latestSub ? formatSavedTime(latestSub.serverTimestamp || latestSub.submittedAt) : '';
                  return `
                    <tr class="hover:bg-sky-50/40">
                      <td class="px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(p.name)}</div>
                        ${p.email ? `<div class="text-xs font-mono text-slate-500">${escapeHtml(p.email)}</div>` : ''}
                      </td>
                      <td class="px-4 py-3 align-middle">
                        <div class="flex items-center justify-between text-xs font-semibold mb-1">
                          <span class="text-sky-900">${p.completed}/${p.total} mục</span>
                          <span class="text-sky-700">${p.percent}%</span>
                        </div>
                        <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                          <div class="h-full bg-sky-500 rounded-full" style="width: ${p.percent}%"></div>
                        </div>
                      </td>
                      <td class="px-4 py-3 text-center align-middle">
                        ${latestSub
                          ? `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Đã gửi ${p.submissions.length} phiếu (${latestTime})</span>`
                          : `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa gửi</span>`}
                      </td>
                      <td class="px-4 py-3 text-center align-middle whitespace-nowrap space-x-1.5">
                        ${latestSub ? `
                          <button type="button" onclick="openSubmittedModal('expert', '${escapeAttr(p.email || p.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.view}">
                            Xem phiếu đã gửi
                          </button>
                          <button type="button" onclick="downloadSubmittedExpertExcel('${escapeAttr(latestSub.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                            Tải Excel
                          </button>
                        ` : '<span class="text-xs text-slate-400">—</span>'}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- Bảng tổng hợp 24 mục kèm Điểm TB từng mục, I-CVI và S-CVI/Ave -->
      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tổng hợp điểm &amp; chỉ số CVI theo từng mục</h3>
          <span class="text-xs text-sky-800 font-medium">I-CVI = (Số chuyên gia chấm 3–4) / (Tổng chuyên gia) • S-CVI/Ave = TB các I-CVI</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse min-w-[860px]">
            <thead>
              <tr class="bg-sky-50/70 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                <th class="border-r border-sky-200 px-2 py-3 text-center w-12">STT</th>
                <th class="border-r border-sky-200 px-3 py-3 text-left w-[21%]">TIẾNG ANH</th>
                <th class="border-r border-sky-200 px-3 py-3 text-left w-[21%]">TIẾNG VIỆT</th>
                <th class="border-r border-sky-200 px-2 py-3 text-center w-24">ĐIỂM TB</th>
                <th class="border-r border-sky-200 px-2 py-3 text-center w-24">I-CVI</th>
                <th class="px-3 py-3 text-left">CHI TIẾT ĐIỂM &amp; GÓP Ý</th>
              </tr>
            </thead>
            <tbody>${matrixRowsHtml}</tbody>
            <tfoot>
              <tr class="bg-sky-100/70 border-t-2 border-sky-200 font-bold text-sky-950 text-xs sm:text-sm">
                <td colspan="3" class="border-r border-sky-200 px-3.5 py-3 text-right uppercase tracking-wider">
                  Tổng hợp toàn thang đo (Điểm TB chung &amp; S-CVI/Ave)
                </td>
                <td class="border-r border-sky-200 px-2 py-3 text-center text-sky-950">${overallAvg}</td>
                <td class="border-r border-sky-200 px-2 py-3 text-center ${sCviColorClass}">${sCviAveStr}</td>
                <td class="px-3 py-3 text-left text-xs font-medium text-slate-600">
                  ${latestSubs.length > 0
                    ? `Tính trên ${icviValues.length}/${orderedIds.length} mục từ ${latestSubs.length} chuyên gia đã gửi phiếu`
                    : 'Chưa có phiếu đánh giá nào được gửi'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderExpertSubmitted() {
  const allSubs = getNonCoordinatorExpertSubmissions();
  const uniqueExperts = [];
  const seen = new Set();
  allSubs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.expertKey || s.id;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueExperts.push({ key, label: getSubmissionDisplayName(s, 'Chuyên gia') });
    }
  });

  const filtered = state.expertSubmittedFilter === 'ALL'
    ? allSubs
    : allSubs.filter(s => {
        const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.expertKey || s.id;
        return key === state.expertSubmittedFilter;
      });

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setExpertSubmittedFilter('ALL')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
            state.expertSubmittedFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle
          }">
            Tất cả (${allSubs.length})
          </button>
          ${uniqueExperts.map(t => {
            const cnt = allSubs.filter(s => (String(s.submittedByEmail || '').trim().toLowerCase() || s.expertKey || s.id) === t.key).length;
            return `
              <button type="button" onclick="setExpertSubmittedFilter('${escapeAttr(t.key)}')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${
                state.expertSubmittedFilter === t.key ? BTN.tabActive : BTN.tabIdle
              }">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>

        <button type="button" onclick="exportExpertSummaryExcel()" class="px-3.5 py-2 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
          Xuất Excel tổng hợp
        </button>
      </div>

      ${buildSubmittedExpertListHTML(filtered)}
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 8D. MỤC 4: QUẢN LÝ TÀI KHOẢN (CHỈ XEM, CỘT LẦN TRUY CẬP GẦN NHẤT, CĂN GIỮA THAO TÁC)
// ----------------------------------------------------------------------------
function renderAccountsSection() {
  const list = state.accounts;

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <h2 class="text-lg font-bold text-sky-950">QUẢN LÝ TÀI KHOẢN</h2>
          <span class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${list.length} tài khoản
          </span>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        ${list.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">Chưa có tài khoản nào đăng nhập vào hệ thống.</div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                  <th class="px-4 py-3 text-left">Họ và tên</th>
                  <th class="px-4 py-3 text-left">Email Google</th>
                  <th class="px-4 py-3 text-left">Lần truy cập gần nhất</th>
                  <th class="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-100">
                ${list.map(acc => {
                  const fullName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email || '—';
                  const lastAccess = formatSavedTime(acc.lastAccessAt) || '—';
                  return `
                    <tr class="hover:bg-sky-50/40 transition">
                      <td class="px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(fullName)}</div>
                        ${acc.org ? `<div class="text-xs text-slate-500">${escapeHtml(acc.org)}</div>` : ''}
                      </td>
                      <td class="px-4 py-3 align-middle font-mono text-xs text-slate-700">${escapeHtml(acc.email || '—')}</td>
                      <td class="px-4 py-3 align-middle text-xs text-slate-700">${escapeHtml(lastAccess)}</td>
                      <td class="px-4 py-3 text-center align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onclick="openAccountViewModal('${escapeAttr(acc.id)}')"
                          class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.view}"
                        >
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
// 9. DANH SÁCH CHI TIẾT BẢN ĐÃ GỬI & HỘP THOẠI DÙNG CHUNG
// ============================================================================
function buildSubmittedForwardListHTML(list) {
  if (!list || list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-2xl border border-sky-200 text-center text-sm text-amber-700">
        Chưa có bản dịch xuôi nào được gửi.
      </div>
    `;
  }

  const orderedIds = getOrderedItemIds();
  const totalVersions = list.length;

  return `
    <div class="space-y-4">
      ${list.map((sub, vIdx) => {
        const versionNum = totalVersions - vIdx;
        const isLatest = vIdx === 0;
        const displayTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
        const senderName = getSubmissionDisplayName(sub, 'Người dịch xuôi');
        const totalCnt = sub.totalCount ?? orderedIds.length;
        const compCnt = sub.completedCount ?? orderedIds.filter(id => ((sub.snapshot && sub.snapshot[id] && sub.snapshot[id].text) || '').trim().length > 0).length;

        const rowsHtml = orderedIds.map((id, idx) => {
          const item = state.items[id] || {};
          const snapItem = (sub.snapshot && sub.snapshot[id]) || { text: '', note: '' };
          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 align-middle w-[35%] whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium align-middle w-[38%] whitespace-pre-wrap">${snapItem.text ? escapeHtml(stripLeadingNumber(snapItem.text)) : '<span class="text-slate-400">—</span>'}</td>
              <td class="py-2.5 px-3 text-slate-600 align-middle whitespace-pre-wrap">${snapItem.note ? escapeHtml(snapItem.note) : '<span class="text-slate-400">—</span>'}</td>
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
                <span class="text-sm font-bold text-sky-950">${escapeHtml(senderName)}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedForwardExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                  Tải Excel
                </button>
                <span class="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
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

function buildSubmittedBackListHTML(list) {
  if (!list || list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-2xl border border-sky-200 text-center text-sm text-amber-700">
        Chưa có bản dịch ngược nào được gửi.
      </div>
    `;
  }

  const orderedIds = getOrderedItemIds();
  const totalVersions = list.length;

  return `
    <div class="space-y-4">
      ${list.map((sub, vIdx) => {
        const versionNum = totalVersions - vIdx;
        const isLatest = vIdx === 0;
        const displayTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
        const senderName = getSubmissionDisplayName(sub, 'Người dịch ngược');
        const totalCnt = sub.totalCount ?? orderedIds.length;
        const compCnt = sub.completedCount ?? orderedIds.filter(id => ((sub.snapshot && sub.snapshot[id] && sub.snapshot[id].text) || '').trim().length > 0).length;

        const rowsHtml = orderedIds.map((id, idx) => {
          const snapItem = (sub.snapshot && sub.snapshot[id]) || { vietnamese: '', text: '', note: '' };
          const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || getSavedSynthesisEntry(id);
          const viText = stripLeadingNumber(snapItem.vietnamese || (synItem && synItem.text) || '');
          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 align-middle w-[35%] whitespace-pre-wrap">${viText ? escapeHtml(viText) : '<span class="text-slate-400">—</span>'}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium align-middle w-[38%] whitespace-pre-wrap">${snapItem.text ? escapeHtml(stripLeadingNumber(snapItem.text)) : '<span class="text-slate-400">—</span>'}</td>
              <td class="py-2.5 px-3 text-slate-600 align-middle whitespace-pre-wrap">${snapItem.note ? escapeHtml(snapItem.note) : '<span class="text-slate-400">—</span>'}</td>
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
                <span class="text-sm font-bold text-sky-950">${escapeHtml(senderName)}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedBackExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                  Tải Excel
                </button>
                <span class="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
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

function buildSubmittedExpertListHTML(list) {
  if (!list || list.length === 0) {
    return `
      <div class="bg-white p-8 rounded-2xl border border-sky-200 text-center text-sm text-amber-700">
        Chưa có phiếu đánh giá nào được gửi từ Hội đồng chuyên gia.
      </div>
    `;
  }

  const orderedIds = getOrderedItemIds();
  const totalVersions = list.length;

  return `
    <div class="space-y-4">
      ${list.map((sub, vIdx) => {
        const versionNum = totalVersions - vIdx;
        const isLatest = vIdx === 0;
        const displayTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
        const senderName = getSubmissionDisplayName(sub, 'Chuyên gia');

        const rowsHtml = orderedIds.map((id, idx) => {
          const snapItem = (sub.snapshot && sub.snapshot[id]) || {};
          const rb = getRubricItem(snapItem.score);
          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 align-middle w-[25%] whitespace-pre-wrap">${snapItem.english ? escapeHtml(snapItem.english) : '<span class="text-slate-400">—</span>'}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium align-middle w-[25%] whitespace-pre-wrap">${snapItem.vietnamese ? escapeHtml(snapItem.vietnamese) : '<span class="text-slate-400">—</span>'}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-center align-middle w-[18%]">
                ${rb ? `<span class="inline-block px-2.5 py-1 rounded-lg border text-xs font-bold ${rb.badgeClass}">${rb.score} — ${escapeHtml(rb.level)}</span>` : '<span class="text-slate-400">—</span>'}
              </td>
              <td class="py-2.5 px-3 text-slate-700 align-middle whitespace-pre-wrap">${snapItem.comment ? escapeHtml(snapItem.comment) : '<span class="text-slate-400">—</span>'}</td>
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
                <span class="text-sm font-bold text-sky-950">${escapeHtml(senderName)}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                ${typeof sub.averageScore === 'number' ? `<span class="px-2.5 py-0.5 text-xs font-bold rounded-full bg-sky-100 text-sky-900 border border-sky-200">TB: ${sub.averageScore.toFixed(2)}/4</span>` : ''}
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedExpertExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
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

function openExportModal() {
  openModal('export-modal');
}

function openAccountViewModal(accId) {
  const acc = state.accounts.find(a => a.id === accId);
  if (!acc) return;
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || '—';
  };
  setTxt('view-acc-name', formatFullNameWithDegree(acc.name, acc.degree) || acc.email || '—');
  setTxt('view-acc-last-access', formatSavedTime(acc.lastAccessAt) || '—');
  setTxt('view-acc-degree', acc.degree || '—');
  setTxt('view-acc-specialty', acc.specialty || '—');
  setTxt('view-acc-org', acc.org || '—');
  setTxt('view-acc-email', acc.email || '—');
  openModal('account-view-modal');
}

function openSubmittedModal(type = 'forward', filterKey = 'ALL') {
  submittedModalContext = { type, filterKey: filterKey || 'ALL' };
  renderSubmittedModalContent();
  openModal('submitted-preview-modal');
}

function switchSubmittedModalFilter(filterKey) {
  submittedModalContext.filterKey = filterKey || 'ALL';
  renderSubmittedModalContent();
}

function renderSubmittedModalContent() {
  const titleEl = document.getElementById('submitted-preview-modal-title');
  const bodyEl = document.getElementById('submitted-preview-modal-body');
  if (!bodyEl) return;

  const { type, filterKey } = submittedModalContext;
  let allSubs = [];
  if (type === 'back') {
    if (titleEl) titleEl.textContent = 'Lịch sử các bản dịch ngược đã gửi';
    allSubs = getNonCoordinatorBackSubmissions();
  } else if (type === 'expert') {
    if (titleEl) titleEl.textContent = 'Lịch sử phiếu đánh giá chuyên gia đã gửi';
    allSubs = getNonCoordinatorExpertSubmissions();
  } else {
    if (titleEl) titleEl.textContent = 'Lịch sử các bản dịch xuôi đã gửi';
    allSubs = getNonCoordinatorForwardSubmissions();
  }

  const getKey = (s) => String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.expertKey || s.id;
  const filtered = filterKey === 'ALL'
    ? allSubs
    : allSubs.filter(s => getKey(s) === String(filterKey).trim().toLowerCase() || s.translatorKey === filterKey || s.expertKey === filterKey);

  if (type === 'back') bodyEl.innerHTML = buildSubmittedBackListHTML(filtered);
  else if (type === 'expert') bodyEl.innerHTML = buildSubmittedExpertListHTML(filtered);
  else bodyEl.innerHTML = buildSubmittedForwardListHTML(filtered);
}

// ============================================================================
// 10. XUẤT FILE EXCEL (.XLSX / .CSV) & SAO LƯU JSON
// ============================================================================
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

async function writeExcelOrCsv(filenameBase, sheetName, rows, colWidths = []) {
  try {
    const XLSX = await loadSheetJS();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    if (colWidths.length > 0) ws['!cols'] = colWidths.map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, `${filenameBase}.xlsx`);
    showToast(`Đã tải xuống tệp Excel (${filenameBase}.xlsx).`, 'success');
  } catch (err) {
    console.warn('Fallback sang xuất CSV UTF-8 BOM:', err);
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvLines = rows.map(r => r.map(esc).join(',')).join('\n');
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

async function downloadSubmittedForwardExcel(versionId) {
  const sub = state.forwardSubmissions.find(x => x.id === versionId);
  if (!sub) return;
  const orderedIds = getOrderedItemIds();
  const sender = getSubmissionDisplayName(sub, 'Người dịch xuôi');
  const sentTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';

  const rows = [
    ['BẢN DỊCH XUÔI ĐÃ GỬI — BACK-PAQ-10', ''],
    ['Người dịch', `${sender}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime],
    [],
    ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'GHI CHÚ'],
    ...orderedIds.map((id, idx) => {
      const item = state.items[id] || {};
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      return [
        idx + 1,
        toSentenceCase(stripLeadingNumber(item.source || '')),
        stripLeadingNumber(snap.text || ''),
        snap.note || ''
      ];
    })
  ];

  const safeName = sender.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const stamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`BanDichXuoi_${safeName}_${stamp}`, 'BanDichXuoi', rows, [8, 46, 46, 30]);
}

async function downloadSubmittedBackExcel(versionId) {
  const sub = state.backSubmissions.find(x => x.id === versionId);
  if (!sub) return;
  const orderedIds = getOrderedItemIds();
  const sender = getSubmissionDisplayName(sub, 'Người dịch ngược');
  const sentTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';

  const rows = [
    ['BẢN DỊCH NGƯỢC ĐÃ GỬI — BACK-PAQ-10', ''],
    ['Người dịch', `${sender}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime],
    [],
    ['STT', 'TIẾNG VIỆT', 'TIẾNG ANH', 'GHI CHÚ'],
    ...orderedIds.map((id, idx) => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || getSavedSynthesisEntry(id);
      return [
        idx + 1,
        stripLeadingNumber(snap.vietnamese || (synItem && synItem.text) || ''),
        stripLeadingNumber(snap.text || ''),
        snap.note || ''
      ];
    })
  ];

  const safeName = sender.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const stamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`BanDichNguoc_${safeName}_${stamp}`, 'BanDichNguoc', rows, [8, 46, 46, 30]);
}

async function downloadSubmittedExpertExcel(versionId) {
  const sub = state.expertSubmissions.find(x => x.id === versionId);
  if (!sub) return;
  const orderedIds = getOrderedItemIds();
  const sender = getSubmissionDisplayName(sub, 'Chuyên gia');
  const sentTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';

  const rows = [
    ['PHIẾU ĐÁNH GIÁ HỘI ĐỒNG CHUYÊN GIA — BACK-PAQ-10', ''],
    ['Chuyên gia', `${sender}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', sentTime],
    ['Điểm trung bình', typeof sub.averageScore === 'number' ? `${sub.averageScore.toFixed(2)} / 4` : '—'],
    [],
    ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'MỨC ĐỘ PHÙ HỢP', 'GÓP Ý CHỈNH SỬA'],
    ...orderedIds.map((id, idx) => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      const rb = getRubricItem(snap.score);
      return [
        idx + 1,
        snap.english || '',
        snap.vietnamese || '',
        rb ? `${rb.score} - ${rb.level}` : '',
        snap.comment || ''
      ];
    })
  ];

  const safeName = sender.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const stamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`DanhGiaChuyenGia_${safeName}_${stamp}`, 'DanhGiaChuyenGia', rows, [8, 42, 42, 22, 34]);
}

async function downloadSynthesisVersionExcel(versionId) {
  const ver = state.synthesisVersions.find(v => v.id === versionId);
  if (!ver) return;
  const orderedIds = getOrderedItemIds();
  const vNum = ver.versionNumber || '';
  const createdTime = formatSavedTime(ver.serverTimestamp || ver.createdAt) || '—';

  const rows = [
    [`BẢN DỊCH XUÔI TỔNG HỢP — PHIÊN BẢN #${vNum}`, ''],
    ['Người đồng bộ', ver.createdBy || 'Điều phối viên'],
    ['Thời gian đồng bộ', createdTime],
    [],
    ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT (TỔNG HỢP)', 'GHI CHÚ'],
    ...orderedIds.map((id, idx) => {
      const item = state.items[id] || {};
      const entry = (ver.items && ver.items[id]) || {};
      return [
        idx + 1,
        toSentenceCase(stripLeadingNumber(item.source || '')),
        stripLeadingNumber(entry.text || ''),
        entry.note || ''
      ];
    })
  ];

  const stamp = (ver.createdAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`BanDichXuoiTongHop_v${vNum}_${stamp}`, 'BanTongHop', rows, [8, 46, 46, 30]);
}

// Xuất Excel tổng hợp Dịch xuôi (không có cột Nhom)
async function exportCSV() {
  const orderedIds = getOrderedItemIds();
  const latestSubs = getLatestForwardSubPerTranslator();

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT (TỔNG HỢP)', 'GHI CHÚ TỔNG HỢP'];
  const colWidths = [8, 44, 44, 28];

  latestSubs.forEach((sub, i) => {
    const label = getSubmissionDisplayName(sub, `Người dịch ${i + 1}`);
    headerRow.push(`TIẾNG VIỆT - ${label}`, `GHI CHÚ - ${label}`);
    colWidths.push(42, 26);
  });

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synText = stripLeadingNumber(getSynthesisFieldValue(id, 'text') || '');
    const synNote = getSynthesisFieldValue(id, 'note') || '';
    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      synText,
      synNote
    ];
    latestSubs.forEach(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      row.push(stripLeadingNumber(snap.text || ''), snap.note || '');
    });
    return row;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  await writeExcelOrCsv(
    `TongHop_DichXuoi_BackPAQ10_${stamp}`,
    'TongHopDichXuoi',
    [headerRow, ...dataRows],
    colWidths
  );
}

function getLatestBackSubPerTranslator() {
  const subs = getNonCoordinatorBackSubmissions();
  const latestMap = new Map();
  subs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
    if (!latestMap.has(key)) latestMap.set(key, s);
  });
  return Array.from(latestMap.values());
}

// Xuất Excel tổng hợp Dịch ngược (đối chiếu Tiếng Anh gốc — Tiếng Việt tổng hợp — Tiếng Anh dịch ngược)
async function exportBackSummaryExcel() {
  const orderedIds = getOrderedItemIds();
  const latestSubs = getLatestBackSubPerTranslator();

  const headerRow = ['STT', 'TIẾNG ANH GỐC', 'TIẾNG VIỆT (TỔNG HỢP)'];
  const colWidths = [8, 44, 44];

  latestSubs.forEach((sub, i) => {
    const label = getSubmissionDisplayName(sub, `Người dịch ngược ${i + 1}`);
    headerRow.push(`DỊCH NGƯỢC (EN) - ${label}`, `GHI CHÚ - ${label}`);
    colWidths.push(42, 26);
  });

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || getSavedSynthesisEntry(id);
    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber((synItem && synItem.text) || '')
    ];
    latestSubs.forEach(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      row.push(stripLeadingNumber(snap.text || ''), snap.note || '');
    });
    return row;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  await writeExcelOrCsv(
    `TongHop_DichNguoc_BackPAQ10_${stamp}`,
    'TongHopDichNguoc',
    [headerRow, ...dataRows],
    colWidths
  );
}

// Xuất Excel tổng hợp Đánh giá chuyên gia (kèm Điểm TB từng mục, I-CVI và S-CVI/Ave)
async function exportExpertSummaryExcel() {
  const orderedIds = getOrderedItemIds();
  const latestSubs = getLatestExpertSubPerMember();

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT (TỔNG HỢP)', 'ĐIỂM TB TỪNG MỤC', 'I-CVI', 'ĐỒNG THUẬN (>=3)'];
  const colWidths = [8, 42, 42, 18, 12, 18];

  latestSubs.forEach((sub, i) => {
    const label = getSubmissionDisplayName(sub, `Chuyên gia ${i + 1}`);
    headerRow.push(`ĐIỂM - ${label}`, `GÓP Ý - ${label}`);
    colWidths.push(18, 32);
  });

  let totalScoreSum = 0;
  let totalScoreCount = 0;
  const icviValues = [];

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (state.synthesisDoc && state.synthesisDoc.publishedToExpert && state.synthesisDoc.publishedItems && state.synthesisDoc.publishedItems[id])
      ? state.synthesisDoc.publishedItems[id]
      : null;

    const scores = latestSubs
      .map(s => Number((s.snapshot && s.snapshot[id] && s.snapshot[id].score) || 0))
      .filter(sc => sc >= 1 && sc <= 4);

    let avgVal = '';
    let icviVal = '';
    let agreeLabel = '';

    if (scores.length > 0) {
      const sSum = scores.reduce((a, b) => a + b, 0);
      const ag = scores.filter(sc => sc >= 3).length;
      const itemMean = sSum / scores.length;
      const itemIcvi = ag / scores.length;

      totalScoreSum += sSum;
      totalScoreCount += scores.length;
      icviValues.push(itemIcvi);

      avgVal = Number(itemMean.toFixed(2));
      icviVal = Number(itemIcvi.toFixed(2));
      agreeLabel = `${ag}/${scores.length} (${Math.round(itemIcvi * 100)}%)`;
    }

    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber((synItem && synItem.text) || ''),
      avgVal,
      icviVal,
      agreeLabel
    ];

    latestSubs.forEach(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      const rb = getRubricItem(snap.score);
      row.push(rb ? `${rb.score} - ${rb.level}` : '', snap.comment || '');
    });
    return row;
  });

  const overallAvgNum = totalScoreCount > 0 ? Number((totalScoreSum / totalScoreCount).toFixed(2)) : '';
  const sCviAveNum = icviValues.length > 0
    ? Number((icviValues.reduce((a, b) => a + b, 0) / icviValues.length).toFixed(2))
    : '';

  const metaRows = [
    ['TỔNG HỢP ĐÁNH GIÁ HỘI ĐỒNG CHUYÊN GIA — BACK-PAQ-10', ''],
    ['Số chuyên gia đã gửi phiếu', latestSubs.length],
    ['Điểm trung bình chung', overallAvgNum !== '' ? overallAvgNum : '—'],
    ['S-CVI/Ave', sCviAveNum !== '' ? sCviAveNum : '—'],
    []
  ];

  const summaryRow = [
    '',
    '',
    'TỔNG HỢP (Điểm TB chung & S-CVI/Ave)',
    overallAvgNum,
    sCviAveNum,
    ''
  ];

  const stamp = new Date().toISOString().slice(0, 10);
  await writeExcelOrCsv(
    `TongHop_DanhGiaChuyenGia_BackPAQ10_${stamp}`,
    'TongHopChuyenGia',
    [...metaRows, headerRow, ...dataRows, summaryRow],
    colWidths
  );
}

function exportJSON() {
  const payload = {
    exportedAt: new Date().toISOString(),
    accounts: state.accounts,
    items: state.items,
    inviteLinks: state.inviteLinks,
    forwardDrafts: state.forwardDraftsByUser,
    backDrafts: state.backDraftsByUser,
    expertDrafts: state.expertDraftsByUser,
    forwardSynthesis: state.synthesisDoc,
    synthesisVersions: state.synthesisVersions,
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
// 11. ĐĂNG KÝ SỰ KIỆN TOÀN CỤC & KHỞI CHẠY
// ============================================================================
Object.assign(window, {
  handleGoogleLogin,
  handleLogout,
  openProfileEditModal,
  handleProfileEditSubmit,
  toggleSidebar,
  toggleInviteLinkMenu,
  openInviteLinkModal,
  handleInviteLinkSubmit,
  copyInviteLink,
  setActiveTab,
  setForwardSubTab,
  setBackSubTab,
  setExpertSubTab,
  setSynthesisMode,
  setSynthesisFilter,
  setForwardSubmittedFilter,
  setBackSubmittedFilter,
  setExpertSubmittedFilter,
  updateSynthesisField,
  flushAutoSaveSynthesis,
  autoResizeTextarea,
  focusCellTextarea,
  copyTranslatorItemToSynthesis,
  confirmPrefillSynthesisFromSelect,
  closeSynthesisEditMode,
  syncSynthesisToPages,
  confirmRestoreSynthesisVersion,
  downloadSynthesisVersionExcel,
  openModal,
  closeModal,
  openOriginalPreviewModal,
  openExportModal,
  openAccountViewModal,
  openSubmittedModal,
  switchSubmittedModalFilter,
  downloadSubmittedForwardExcel,
  downloadSubmittedBackExcel,
  downloadSubmittedExpertExcel,
  exportCSV,
  exportBackSummaryExcel,
  exportExpertSummaryExcel,
  exportJSON
});

document.addEventListener('click', () => {
  if (state.openInviteMenuKey) {
    state.openInviteMenuKey = null;
    renderSidebarInviteLinks();
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCoordinatorAuth);
} else {
  initCoordinatorAuth();
}
