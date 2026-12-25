// ============================================================================
// Trang Điều phối viên độc lập — Chuyển ngữ Back-PAQ-10 (coordinator.js)
// - Chỉ cho phép 2 Email Điều phối viên mặc định đăng nhập bằng Google
// - Thanh điều hướng có thể thu gọn + mục Link mời gọn gàng (nút ⋯ căn giữa Sửa)
// - 4 mục chính: DỊCH XUÔI | DỊCH NGƯỢC | ĐÁNH GIÁ CHUYÊN GIA | QUẢN LÝ TÀI KHOẢN
// - Không tính 2 tài khoản Điều phối viên vào thống kê các vai trò khác
// - Không cho phép xóa tài khoản; thay cột Vai trò bằng Lần truy cập gần nhất
// - Bản dịch xuôi tổng hợp: tách bạch chế độ Xem & Chỉnh sửa, tự động lưu nháp,
//   bắt buộc điền đủ 24/24 mục mới được bấm Đồng bộ (lưu phiên bản mới và tự
//   đồng bộ sang cả trang Dịch ngược & Hội đồng chuyên gia)
// - Đánh giá chuyên gia: chỉ tổng hợp (Điểm TB, I-CVI, S-CVI/Ave & xuất Excel)
//   từ các phiếu thuộc đúng phiên bản tổng hợp mới nhất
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
// 1. CẤU HÌNH FIREBASE, PHÂN QUYỀN, HỆ MÀU NÚT & DANH SÁCH MỤC BACK-PAQ-10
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

const SIDEBAR_STORAGE_KEY = 'backpaq_coordinator_sidebar_collapsed';

// Hệ màu nút thống nhất cho tất cả các tab trên trang Điều phối viên
const BTN = {
  tabActive: 'bg-sky-500 text-white border border-sky-600 shadow-sm',
  tabIdle: 'bg-white text-sky-900 border border-sky-200 hover:bg-sky-50',
  excelPrimary: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm',
  excelCompact: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200',
  editPrimary: 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm',
  editCompact: 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200',
  view: 'bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200',
  syncPrimary: 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm',
  neutral: 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
};

const NAV_ITEMS = [
  { key: 'forward', label: 'DỊCH XUÔI' },
  { key: 'back', label: 'DỊCH NGƯỢC' },
  { key: 'expert', label: 'ĐÁNH GIÁ CHUYÊN GIA' },
  { key: 'accounts', label: 'QUẢN LÝ TÀI KHOẢN' }
];

const INVITE_LINK_ITEMS = [
  { key: 'forward', label: 'Dịch xuôi' },
  { key: 'back', label: 'Dịch ngược' },
  { key: 'expert', label: 'Chuyên gia' }
];

const SCORE_RUBRIC = [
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
let sheetJsPromise = null;
let synthesisAutoSaveTimer = null;
let isSynthesisAutoSaving = false;
let hasQueuedSynthesisSave = false;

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
  activeTab: 'forward',       // 'forward' | 'back' | 'expert' | 'accounts'
  forwardSubTab: 'overview',  // 'overview' | 'submissions' | 'synthesis'
  backSubTab: 'overview',     // 'overview' | 'submissions'
  expertSubTab: 'overview',   // 'overview' | 'submissions'
  forwardSubFilter: 'ALL',
  backSubFilter: 'ALL',
  expertSubFilter: 'ALL',
  synthesisMode: 'view',      // 'view' | 'edit'
  synthesisFilter: 'ALL',     // 'ALL' | 'UNFINISHED'
  submittedModalKind: 'forward',
  submittedModalFilterKey: 'ALL',
  accounts: [],
  items: createEmptyItemsMap(),
  inviteLinks: { forward: '', back: '', expert: '' },
  forwardDraftsByUser: {},
  backDraftsByUser: {},
  expertDraftsByUser: {},
  forwardSubmissions: [],
  backSubmissions: [],
  expertSubmissions: [],
  synthesisDoc: null,
  synthesisVersions: [],
  localSynthesisDrafts: {}    // { [itemId]: { text?, note? } }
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
function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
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

function isCoordinatorDraftOrSubmission(rec) {
  if (!rec) return false;
  const email = String(
    rec.submittedByEmail || rec.translatorEmail || rec.expertEmail || rec.email || ''
  ).trim().toLowerCase();
  if (email && isAllowedCoordinatorEmail(email)) return true;

  const uidCandidates = [rec.submittedByUid, rec.translatorKey, rec.translatorId, rec.expertKey, rec.expertId, rec.id]
    .filter(Boolean)
    .map(String);
  if (uidCandidates.length > 0) {
    const acc = state.accounts.find(a =>
      uidCandidates.includes(String(a.id || '')) || uidCandidates.includes(String(a.authUid || ''))
    );
    if (acc && isAllowedCoordinatorEmail(acc.email)) return true;
  }
  return false;
}

function getNonCoordinatorForwardSubmissions() {
  return state.forwardSubmissions.filter(s => !isCoordinatorDraftOrSubmission(s));
}
function getNonCoordinatorBackSubmissions() {
  return state.backSubmissions.filter(s => !isCoordinatorDraftOrSubmission(s));
}
function getNonCoordinatorExpertSubmissions() {
  return state.expertSubmissions.filter(s => !isCoordinatorDraftOrSubmission(s));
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
    const matchedAcc = state.accounts.find(a =>
      (sub.translatorKey && (a.id === sub.translatorKey || a.authUid === sub.translatorKey)) ||
      (sub.expertKey && (a.id === sub.expertKey || a.authUid === sub.expertKey)) ||
      (emailLower && String(a.email || '').trim().toLowerCase() === emailLower)
    );
    if (matchedAcc && matchedAcc.degree) degree = matchedAcc.degree;
  }
  return formatFullNameWithDegree(baseName, degree) || sub.submittedByEmail || fallbackLabel;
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

// ============================================================================
// 4. QUẢN LÝ MÀN HÌNH, ĐĂNG NHẬP GOOGLE & HỒ SƠ ĐIỀU PHỐI VIÊN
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
  applySidebarVisibility();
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

  document.addEventListener('click', (e) => {
    if (state.openInviteMenuKey && !e.target.closest('[data-invite-menu-wrap]')) {
      state.openInviteMenuKey = null;
      renderSidebarInviteLinks();
    }
  });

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
    try {
      await setDoc(getAccountDoc(matched.id), {
        role: 'coordinator',
        authUid: user.uid,
        email: emailLower,
        profileCompleted: true,
        lastAccessAt: nowIso
      }, { merge: true });
    } catch (_) {}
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
    role: 'coordinator',
    authUid: fbUser.uid,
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
  state.localSynthesisDrafts = {};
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
        const updatedMe = state.accounts.find(a => a.id === state.currentUser.id || a.email === state.currentUser.email);
        if (updatedMe) state.currentUser = updatedMe;
        updateHeaderUserBar();
        smartRefreshUI();
      }
    },
    (err) => console.error('Accounts snapshot error:', err)
  );

  // 2. Danh sách mục gốc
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

  // 3. Link mời
  const unsubInviteLinks = onSnapshot(
    getInviteLinksDoc(),
    (snap) => {
      const data = snap.exists() ? (snap.data() || {}) : {};
      state.inviteLinks = {
        forward: String(data.forward || '').trim(),
        back: String(data.back || '').trim(),
        expert: String(data.expert || '').trim()
      };
      if (state.currentUser) renderSidebarInviteLinks();
    },
    (err) => console.error('Invite links snapshot error:', err)
  );

  // 4. Bản nháp Dịch xuôi
  const unsubForwardDrafts = onSnapshot(
    getForwardDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => { map[d.id] = { id: d.id, ...d.data() }; });
      state.forwardDraftsByUser = map;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Forward drafts snapshot error:', err)
  );

  // 5. Bản nháp Dịch ngược
  const unsubBackDrafts = onSnapshot(
    getBackDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => { map[d.id] = { id: d.id, ...d.data() }; });
      state.backDraftsByUser = map;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Back drafts snapshot error:', err)
  );

  // 6. Bản nháp Chuyên gia
  const unsubExpertDrafts = onSnapshot(
    getExpertDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => { map[d.id] = { id: d.id, ...d.data() }; });
      state.expertDraftsByUser = map;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Expert drafts snapshot error:', err)
  );

  // 7. Toàn bộ lịch sử nộp (tách thành Dịch xuôi / Dịch ngược / Chuyên gia)
  const unsubHistory = onSnapshot(
    getSubmissionHistoryCol(),
    (snap) => {
      const fwd = [];
      const bck = [];
      const exp = [];
      snap.forEach(d => {
        const rec = { id: d.id, ...d.data() };
        const rk = String(rec.roleKey || '').trim().toLowerCase();
        if (rk === 'back' || rk === 'bt1' || rk === 'bt2') bck.push(rec);
        else if (rk === 'expert_forward' || rk === 'expert') exp.push(rec);
        else fwd.push(rec);
      });
      const sortDesc = (a, b) => getTimestampMs(b.serverTimestamp || b.submittedAt) - getTimestampMs(a.serverTimestamp || a.submittedAt);
      fwd.sort(sortDesc);
      bck.sort(sortDesc);
      exp.sort(sortDesc);

      state.forwardSubmissions = fwd;
      state.backSubmissions = bck;
      state.expertSubmissions = exp;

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

  // 8. Bản dịch xuôi tổng hợp
  const unsubSynthesis = onSnapshot(
    getForwardSynthesisDoc(),
    (snap) => {
      state.synthesisDoc = snap.exists() ? (snap.data() || null) : null;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Forward synthesis snapshot error:', err)
  );

  // 9. Lịch sử các phiên bản của Bản dịch xuôi tổng hợp
  const unsubSynVersions = onSnapshot(
    getSynthesisVersionsCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const na = Number(a.versionNumber) || 0;
        const nb = Number(b.versionNumber) || 0;
        if (nb !== na) return nb - na;
        return getTimestampMs(b.serverTimestamp || b.createdAt) - getTimestampMs(a.serverTimestamp || a.createdAt);
      });
      state.synthesisVersions = list;
      if (state.currentUser) smartRefreshUI();
    },
    (err) => console.error('Synthesis versions snapshot error:', err)
  );

  activeUnsubscribers = [
    unsubAccounts,
    unsubItems,
    unsubInviteLinks,
    unsubForwardDrafts,
    unsubBackDrafts,
    unsubExpertDrafts,
    unsubHistory,
    unsubSynthesis,
    unsubSynVersions
  ];
}

function smartRefreshUI() {
  const activeEl = document.activeElement;
  const isTypingInSynthesis = activeEl && activeEl.hasAttribute('data-bind-synthesis');
  if (isTypingInSynthesis) {
    document.querySelectorAll('[data-bind-synthesis]').forEach(el => {
      if (el === activeEl) return;
      const [itemId, prop] = el.getAttribute('data-bind-synthesis').split(':');
      if (!(state.localSynthesisDrafts[itemId] && prop in state.localSynthesisDrafts[itemId])) {
        const savedVal = getSavedSynthesisEntry(itemId)[prop] || '';
        if (el.value !== savedVal) {
          el.value = savedVal;
          autoResizeTextarea(el);
        }
      }
    });
    updateSynthesisLiveProgressUI();
    return;
  }
  renderCoordinatorPage();
}

// ============================================================================
// 6. SIDEBAR THU GỌN & QUẢN LÝ LINK MỜI (NÚT ⋯ ẨN NÚT SỬA CĂN GIỮA)
// ============================================================================
function applySidebarVisibility() {
  const sidebar = document.getElementById('coordinator-sidebar');
  const toggleBtn = document.getElementById('sidebar-toggle-btn');
  if (sidebar) sidebar.classList.toggle('hidden', state.sidebarCollapsed);
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', state.sidebarCollapsed ? 'false' : 'true');
}

function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, state.sidebarCollapsed ? '1' : '0');
  } catch (_) {}
  applySidebarVisibility();
}

function toggleInviteLinkMenu(key, event) {
  if (event) event.stopPropagation();
  state.openInviteMenuKey = state.openInviteMenuKey === key ? null : key;
  renderSidebarInviteLinks();
}

function renderSidebarInviteLinks() {
  const container = document.getElementById('sidebar-invite-links');
  if (!container) return;

  container.innerHTML = INVITE_LINK_ITEMS.map(item => {
    const url = (state.inviteLinks && state.inviteLinks[item.key]) || '';
    const hasLink = Boolean(url);
    const isMenuOpen = state.openInviteMenuKey === item.key;
    return `
      <div class="relative flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-100 bg-sky-50/40" data-invite-menu-wrap>
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2 h-2 rounded-full shrink-0 ${hasLink ? 'bg-emerald-500' : 'bg-slate-300'}" title="${hasLink ? 'Đã có link mời' : 'Chưa dán link mời'}"></span>
          <span class="text-xs font-semibold text-sky-950 truncate" title="${hasLink ? escapeAttr(url) : 'Chưa dán link mời'}">${escapeHtml(item.label)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick="copyInviteLink('${item.key}')"
            class="px-2 py-1 text-[11px] font-semibold rounded-lg transition ${BTN.view}"
          >
            Sao chép
          </button>
          <button
            type="button"
            onclick="toggleInviteLinkMenu('${item.key}', event)"
            title="Tùy chọn"
            aria-label="Tùy chọn ${escapeAttr(item.label)}"
            class="w-7 h-7 flex items-center justify-center text-xs font-bold rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition"
          >
            ⋯
          </button>
        </div>
        ${isMenuOpen ? `
          <div class="absolute right-2 top-full mt-1 z-30 w-24 bg-white rounded-xl border border-sky-200 shadow-lg p-1">
            <button
              type="button"
              onclick="openInviteLinkModal('${item.key}')"
              class="w-full px-2.5 py-1.5 text-xs font-semibold text-center rounded-lg transition ${BTN.editCompact}"
            >
              Sửa
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function openInviteLinkModal(key) {
  state.openInviteMenuKey = null;
  renderSidebarInviteLinks();

  const meta = INVITE_LINK_ITEMS.find(x => x.key === key);
  if (!meta) return;
  const titleEl = document.getElementById('invite-link-modal-title');
  const keyEl = document.getElementById('invite-link-key');
  const urlEl = document.getElementById('invite-link-url');
  const errEl = document.getElementById('invite-link-error');
  const btnEl = document.getElementById('invite-link-submit-btn');

  if (titleEl) titleEl.textContent = `Cập nhật Link mời — ${meta.label}`;
  if (keyEl) keyEl.value = key;
  if (urlEl) urlEl.value = (state.inviteLinks && state.inviteLinks[key]) || '';
  if (errEl) errEl.classList.add('hidden');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.textContent = 'Lưu link';
  }
  openModal('invite-link-modal');
  if (urlEl) setTimeout(() => urlEl.focus(), 50);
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

  const key = (keyEl ? keyEl.value : '').trim();
  const url = (urlEl ? urlEl.value : '').trim();
  const meta = INVITE_LINK_ITEMS.find(x => x.key === key);
  if (!meta) return;

  if (url && !/^https?:\/\//i.test(url)) {
    if (errEl) {
      errEl.textContent = 'Đường dẫn phải bắt đầu bằng https:// hoặc http://';
      errEl.classList.remove('hidden');
    }
    if (urlEl) urlEl.focus();
    return;
  }

  if (errEl) errEl.classList.add('hidden');
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Đang lưu...';
  }

  try {
    await setDoc(getInviteLinksDoc(), {
      [key]: url,
      updatedAt: new Date().toISOString(),
      updatedBy: getUserEmail(fbUser)
    }, { merge: true });
    state.inviteLinks[key] = url;
    renderSidebarInviteLinks();
    closeModal('invite-link-modal');
    showToast(url ? `Đã lưu link mời ${meta.label}.` : `Đã xóa link mời ${meta.label}.`, 'success');
  } catch (err) {
    console.error('Save invite link error:', err);
    if (errEl) {
      errEl.textContent = 'Không thể lưu đường dẫn lên hệ thống. Vui lòng thử lại.';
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
  const url = (state.inviteLinks && state.inviteLinks[key]) || '';
  if (!url) {
    showToast(`Chưa có link mời cho ${meta ? meta.label : key}. Hãy bấm nút ⋯ → Sửa để dán link.`, 'error');
    return;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(`Đã sao chép link mời ${meta ? meta.label : ''}.`, 'success');
  } catch (_) {
    showToast('Không thể sao chép vào bộ nhớ tạm.', 'error');
  }
}

// ============================================================================
// 7. ĐIỀU HƯỚNG TAB & RENDER CHÍNH
// ============================================================================
async function setActiveTab(tab) {
  if (!NAV_ITEMS.some(x => x.key === tab)) return;
  if (state.activeTab === 'forward' && state.forwardSubTab === 'synthesis' && state.synthesisMode === 'edit') {
    await flushAutoSaveSynthesis();
    state.synthesisMode = 'view';
  }
  state.activeTab = tab;
  renderCoordinatorPage();
}

async function setForwardSubTab(subTab) {
  if (state.forwardSubTab === 'synthesis' && state.synthesisMode === 'edit' && subTab !== 'synthesis') {
    await flushAutoSaveSynthesis();
    state.synthesisMode = 'view';
  }
  state.forwardSubTab = subTab;
  renderCoordinatorPage();
}

function setBackSubTab(subTab) {
  state.backSubTab = subTab;
  renderCoordinatorPage();
}

function setExpertSubTab(subTab) {
  state.expertSubTab = subTab;
  renderCoordinatorPage();
}

function setForwardSubFilter(key) {
  state.forwardSubFilter = key || 'ALL';
  renderCoordinatorPage();
}

function setBackSubFilter(key) {
  state.backSubFilter = key || 'ALL';
  renderCoordinatorPage();
}

function setExpertSubFilter(key) {
  state.expertSubFilter = key || 'ALL';
  renderCoordinatorPage();
}

function renderSidebar() {
  const tabsEl = document.getElementById('sidebar-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = NAV_ITEMS.map(item => {
      const active = state.activeTab === item.key;
      return `
        <button
          type="button"
          onclick="setActiveTab('${item.key}')"
          class="w-full text-left px-3 py-2 text-xs sm:text-sm font-bold rounded-xl transition ${
            active ? BTN.tabActive : 'text-sky-950 hover:bg-sky-50 border border-transparent'
          }"
        >
          ${item.label}
        </button>
      `;
    }).join('');
  }

  renderSidebarInviteLinks();

  const actionsEl = document.getElementById('sidebar-actions');
  if (actionsEl) {
    actionsEl.innerHTML = `
      <button type="button" onclick="openOriginalPreviewModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl transition ${BTN.view}">
        Xem bản gốc (EN)
      </button>
      <button type="button" onclick="openModal('export-modal')" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl transition ${BTN.excelCompact}">
        Xuất dữ liệu
      </button>
    `;
  }
}

function renderCoordinatorPage() {
  if (!state.currentUser) return;
  renderSidebar();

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
    main.innerHTML = renderAccountsSection();
  }
}

// ============================================================================
// 8A. MỤC 1: DỊCH XUÔI (Tổng quan | Bản đã gửi | Bản tổng hợp)
// ============================================================================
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
        submissions: []
      });
    }
    return map.get(mapKey);
  };

  Object.values(state.forwardDraftsByUser).forEach(draft => {
    if (isCoordinatorDraftOrSubmission(draft)) return;
    const acc = state.accounts.find(a =>
      a.id === draft.id || a.authUid === draft.id ||
      (draft.translatorEmail && String(a.email || '').toLowerCase() === String(draft.translatorEmail).toLowerCase())
    );
    const name = acc ? formatFullNameWithDegree(acc.name, acc.degree) : (draft.translatorName || draft.translatorEmail || 'Người dịch xuôi');
    const email = (acc && acc.email) || draft.translatorEmail || '';
    const entry = ensureEntry(draft.id, name, email);
    if (!entry) return;
    const itemsMap = draft.items || {};
    const comp = orderedIds.filter(id => String((itemsMap[id] && itemsMap[id].text) || '').trim().length > 0).length;
    if (comp > entry.completed) entry.completed = comp;
    entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
  });

  subs.forEach(sub => {
    const name = getSubmissionDisplayName(sub, 'Người dịch xuôi');
    const entry = ensureEntry(sub.translatorKey || sub.submittedByUid, name, sub.submittedByEmail);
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

function getLatestForwardSubPerTranslator() {
  const subs = getNonCoordinatorForwardSubmissions();
  const latestMap = new Map();
  subs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
    if (!latestMap.has(key)) latestMap.set(key, s);
  });
  return Array.from(latestMap.values());
}

function renderForwardSection() {
  const subTabs = [
    { key: 'overview', label: 'Tổng quan' },
    { key: 'submissions', label: `Bản đã gửi (${getNonCoordinatorForwardSubmissions().length})` },
    { key: 'synthesis', label: 'Bản tổng hợp' }
  ];

  let bodyHtml = '';
  if (state.forwardSubTab === 'overview') bodyHtml = renderForwardOverview();
  else if (state.forwardSubTab === 'submissions') bodyHtml = renderForwardSubmissionsTab();
  else bodyHtml = renderForwardSynthesisTab();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950 uppercase tracking-tight">DỊCH XUÔI</h2>
        <div class="flex flex-wrap items-center gap-2">
          ${subTabs.map(t => `
            <button
              type="button"
              onclick="setForwardSubTab('${t.key}')"
              class="px-3.5 py-1.5 text-sm font-semibold rounded-xl transition ${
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
  const latestSubs = getLatestForwardSubPerTranslator();
  const synDone = getSynthesisCompletedCount();
  const totalItems = getOrderedItemIds().length;
  const isSynPublished = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToExpert && state.synthesisDoc.publishedToBack);

  return `
    <div class="space-y-4">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Người dịch tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${participants.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Đã gửi bản hoàn chỉnh</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${latestSubs.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Tiến độ bản tổng hợp</div>
          <div class="text-2xl font-extrabold text-sky-700 mt-1">${synDone}/${totalItems}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Trạng thái đồng bộ</div>
          <div class="text-sm font-bold mt-2 ${isSynPublished ? 'text-emerald-700' : 'text-amber-700'}">
            ${isSynPublished
              ? `Đã đồng bộ${state.synthesisDoc.latestVersionNumber ? ` (Phiên bản #${state.synthesisDoc.latestVersionNumber})` : ''}`
              : 'Chưa đồng bộ'}
          </div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ dịch giả xuôi</h3>
          <button type="button" onclick="exportCSV()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        </div>
        ${participants.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">Chưa có dịch giả xuôi nào tham gia.</div>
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

function renderForwardSubmissionsTab() {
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

  const filtered = state.forwardSubFilter === 'ALL'
    ? allSubs
    : allSubs.filter(s => matchesFilterKey(s, state.forwardSubFilter));

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setForwardSubFilter('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${state.forwardSubFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle}">
            Tất cả (${allSubs.length})
          </button>
          ${uniqueTranslators.map(t => {
            const cnt = allSubs.filter(s => matchesFilterKey(s, t.key)).length;
            return `
              <button type="button" onclick="setForwardSubFilter('${escapeAttr(t.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${state.forwardSubFilter === t.key ? BTN.tabActive : BTN.tabIdle}">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>
        ${allSubs.length > 0 ? `
          <button type="button" onclick="exportCSV()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        ` : ''}
      </div>
      ${buildSubmittedForwardListHTML(filtered)}
    </div>
  `;
}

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
        const rowsHtml = orderedIds.map((id, idx) => {
          const item = state.items[id] || {};
          const snapItem = (sub.snapshot && sub.snapshot[id]) || { text: '', note: '' };
          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 align-middle w-[35%] whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium align-middle w-[38%] whitespace-pre-wrap">${snapItem.text ? escapeHtml(stripLeadingNumber(snapItem.text)) : '<span class="text-slate-400">—</span>'}</td>
              <td class="py-2.5 px-3 text-slate-700 align-middle whitespace-pre-wrap">${snapItem.note ? escapeHtml(snapItem.note) : '<span class="text-slate-400">—</span>'}</td>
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
              <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedForwardExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                Tải Excel
              </button>
            </summary>
            <div class="overflow-x-auto border-t border-sky-200">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center w-14">STT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left">TIẾNG ANH</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left">TIẾNG VIỆT</th>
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

// ============================================================================
// 8A-2. BẢN DỊCH XUÔI TỔNG HỢP (XEM & CHỈNH SỬA + TỰ ĐỘNG LƯU NHÁP + ĐỒNG BỘ)
// ============================================================================
function getSavedSynthesisEntry(itemId) {
  const docItems = (state.synthesisDoc && state.synthesisDoc.items) || {};
  return docItems[itemId] || { text: '', note: '', updatedAt: '' };
}

function getSynthesisFieldValue(itemId, prop) {
  if (state.localSynthesisDrafts[itemId] && prop in state.localSynthesisDrafts[itemId]) {
    return state.localSynthesisDrafts[itemId][prop];
  }
  return getSavedSynthesisEntry(itemId)[prop] || '';
}

function getDirtySynthesisItemIds() {
  return Object.keys(state.localSynthesisDrafts).filter(
    id => state.localSynthesisDrafts[id] && Object.keys(state.localSynthesisDrafts[id]).length > 0
  );
}

function getSynthesisCompletedCount() {
  return getOrderedItemIds().filter(id => String(getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
}

function setSynthesisAutoSaveStatusUI(status, detail = '') {
  const el = document.getElementById('synthesis-auto-save-status');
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

function updateSynthesisLiveProgressUI() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = getSynthesisCompletedCount();
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isAllDone = total > 0 && completed >= total;

  const badge = document.getElementById('synthesis-progress-badge');
  if (badge) badge.textContent = `${completed}/${total} (${percent}%)`;

  const syncBtn = document.getElementById('btn-sync-synthesis');
  if (syncBtn) {
    syncBtn.className = `px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition ${
      isAllDone ? BTN.syncPrimary : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
    }`;
    syncBtn.title = isAllDone
      ? 'Lưu phiên bản mới và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia'
      : `Cần điền đủ ${total}/${total} mục mới có thể đồng bộ`;
  }

  orderedIds.forEach(id => {
    const numEl = document.getElementById(`syn-row-num-${id}`);
    if (numEl) {
      const done = String(getSynthesisFieldValue(id, 'text') || '').trim().length > 0;
      numEl.className = `text-xs font-bold ${done ? 'text-emerald-700' : 'text-slate-500'}`;
    }
  });
}

function setSynthesisMode(mode) {
  if (mode === 'edit') {
    state.synthesisMode = 'edit';
    renderCoordinatorPage();
  } else {
    exitSynthesisEditMode();
  }
}

async function exitSynthesisEditMode() {
  await flushAutoSaveSynthesis();
  state.synthesisMode = 'view';
  renderCoordinatorPage();
}

function setSynthesisFilter(filter) {
  state.synthesisFilter = filter === 'UNFINISHED' ? 'UNFINISHED' : 'ALL';
  renderCoordinatorPage();
}

function updateSynthesisField(itemId, prop, value) {
  if (!state.items[itemId]) return;
  const savedVal = getSavedSynthesisEntry(itemId)[prop] || '';
  if (!state.localSynthesisDrafts[itemId]) state.localSynthesisDrafts[itemId] = {};
  if (savedVal === value) {
    delete state.localSynthesisDrafts[itemId][prop];
    if (Object.keys(state.localSynthesisDrafts[itemId]).length === 0) {
      delete state.localSynthesisDrafts[itemId];
    }
  } else {
    state.localSynthesisDrafts[itemId][prop] = value;
  }

  updateSynthesisLiveProgressUI();

  if (getDirtySynthesisItemIds().length > 0) {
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
  const dirtyIds = getDirtySynthesisItemIds();
  if (dirtyIds.length === 0) {
    setSynthesisAutoSaveStatusUI('saved');
    return;
  }
  if (!isCloudReady()) {
    setSynthesisAutoSaveStatusUI('error', 'Chưa kết nối máy chủ');
    return;
  }
  if (isSynthesisAutoSaving) {
    hasQueuedSynthesisSave = true;
    return;
  }

  isSynthesisAutoSaving = true;
  setSynthesisAutoSaveStatusUI('saving');

  const nowIso = new Date().toISOString();
  const itemsPatch = {};
  const sentSnapshot = {};

  dirtyIds.forEach(id => {
    const prev = getSavedSynthesisEntry(id);
    const draft = state.localSynthesisDrafts[id] || {};
    itemsPatch[id] = {
      text: 'text' in draft ? draft.text : (prev.text || ''),
      note: 'note' in draft ? draft.note : (prev.note || ''),
      updatedAt: nowIso
    };
    sentSnapshot[id] = { ...draft };
  });

  try {
    await setDoc(getForwardSynthesisDoc(), {
      updatedAt: nowIso,
      updatedBy: getUserEmail(fbUser),
      items: itemsPatch
    }, { merge: true });

    if (!state.synthesisDoc) state.synthesisDoc = { items: {} };
    if (!state.synthesisDoc.items) state.synthesisDoc.items = {};
    Object.assign(state.synthesisDoc.items, itemsPatch);
    state.synthesisDoc.updatedAt = nowIso;

    Object.entries(sentSnapshot).forEach(([id, sentDraft]) => {
      if (!state.localSynthesisDrafts[id]) return;
      Object.entries(sentDraft).forEach(([prop, sentVal]) => {
        if (state.localSynthesisDrafts[id][prop] === sentVal) {
          delete state.localSynthesisDrafts[id][prop];
        }
      });
      if (Object.keys(state.localSynthesisDrafts[id]).length === 0) {
        delete state.localSynthesisDrafts[id];
      }
    });

    updateSynthesisLiveProgressUI();
    const savedTime = new Date(nowIso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setSynthesisAutoSaveStatusUI('saved', `Đã tự động lưu lúc ${savedTime}`);
  } catch (err) {
    console.error('Error auto-saving synthesis draft:', err);
    setSynthesisAutoSaveStatusUI('error', 'Lỗi tự động lưu');
  } finally {
    isSynthesisAutoSaving = false;
    if (hasQueuedSynthesisSave || getDirtySynthesisItemIds().length > 0) {
      hasQueuedSynthesisSave = false;
      clearTimeout(synthesisAutoSaveTimer);
      synthesisAutoSaveTimer = setTimeout(() => {
        flushAutoSaveSynthesis();
      }, 400);
    }
  }
}

function copyTranslatorItemToSynthesis(itemId, subId) {
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub || !sub.snapshot || !sub.snapshot[itemId]) return;
  const textVal = stripLeadingNumber(sub.snapshot[itemId].text || '');
  updateSynthesisField(itemId, 'text', textVal);
  const ta = document.querySelector(`textarea[data-bind-synthesis="${itemId}:text"]`);
  if (ta) {
    ta.value = textVal;
    autoResizeTextarea(ta);
  }
  flushAutoSaveSynthesis();
}

function confirmPrefillSynthesisFromSelect() {
  const sel = document.getElementById('synthesis-prefill-select');
  const subId = sel ? sel.value : '';
  if (!subId) {
    showToast('Vui lòng chọn một bản dịch xuôi đã gửi để nạp vào bảng.', 'error');
    return;
  }
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub || !sub.snapshot) return;
  const senderName = getSubmissionDisplayName(sub, 'Người dịch xuôi');

  openConfirmDialog(
    'Xác nhận nạp toàn bộ từ bản đã gửi',
    `Toàn bộ 24 mục trong bảng nháp tổng hợp sẽ được điền bằng bản dịch của ${senderName}. Bạn vẫn có thể chỉnh sửa lại từng mục sau khi nạp. Tiếp tục?`,
    async () => {
      getOrderedItemIds().forEach(id => {
        const snapItem = sub.snapshot[id] || {};
        updateSynthesisField(id, 'text', stripLeadingNumber(snapItem.text || ''));
        if (snapItem.note) updateSynthesisField(id, 'note', snapItem.note);
      });
      await flushAutoSaveSynthesis();
      renderCoordinatorPage();
      showToast(`Đã nạp bản dịch của ${senderName} vào bảng tổng hợp.`, 'success');
    }
  );
}

function confirmSyncSynthesis() {
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const missingList = [];
  orderedIds.forEach((id, idx) => {
    if (!String(getSynthesisFieldValue(id, 'text') || '').trim()) {
      missingList.push({ id, stt: idx + 1 });
    }
  });

  if (missingList.length > 0) {
    const preview = missingList.slice(0, 8).map(x => x.stt).join(', ') + (missingList.length > 8 ? '...' : '');
    showToast(`Cần điền đầy đủ tất cả ${orderedIds.length} mục mới có thể đồng bộ (còn thiếu ${missingList.length} mục — STT: ${preview}).`, 'error');

    const firstId = missingList[0].id;
    const focusFirst = () => {
      const ta = document.querySelector(`textarea[data-bind-synthesis="${firstId}:text"]`);
      if (ta) {
        ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => ta.focus(), 200);
      }
    };
    if (!document.querySelector(`textarea[data-bind-synthesis="${firstId}:text"]`)) {
      state.synthesisFilter = 'ALL';
      renderCoordinatorPage();
      setTimeout(focusFirst, 100);
    } else {
      focusFirst();
    }
    return;
  }

  openConfirmDialog(
    'Xác nhận lưu phiên bản mới & Đồng bộ',
    'Hệ thống sẽ lưu Bản dịch xuôi tổng hợp thành một phiên bản mới và tự động đồng bộ sang cả trang Dịch ngược và trang Hội đồng chuyên gia.\n\nBạn có chắc chắn muốn thực hiện?',
    async () => {
      try {
        clearTimeout(synthesisAutoSaveTimer);
        const nowIso = new Date().toISOString();
        const finalItems = {};
        orderedIds.forEach(id => {
          finalItems[id] = {
            text: String(getSynthesisFieldValue(id, 'text') || '').trim(),
            note: String(getSynthesisFieldValue(id, 'note') || '').trim(),
            updatedAt: nowIso
          };
        });

        const maxExistingVer = state.synthesisVersions.reduce(
          (max, v) => Math.max(max, Number(v.versionNumber) || 0),
          Number((state.synthesisDoc && state.synthesisDoc.latestVersionNumber) || 0)
        );
        const nextVersionNumber = Math.max(state.synthesisVersions.length, maxExistingVer) + 1;
        const versionId = `syn_v${nextVersionNumber}_${Date.now()}`;
        const editorName = formatFullNameWithDegree(
          state.currentUser && state.currentUser.name,
          state.currentUser && state.currentUser.degree
        ) || getUserEmail(fbUser) || 'Điều phối viên';

        const versionRecord = {
          id: versionId,
          versionNumber: nextVersionNumber,
          createdAt: nowIso,
          createdBy: editorName,
          createdByEmail: getUserEmail(fbUser),
          items: finalItems
        };

        await setDoc(getSynthesisVersionDoc(versionId), {
          ...versionRecord,
          serverTimestamp: serverTimestamp()
        });

        const synthesisPayload = {
          updatedAt: nowIso,
          updatedBy: getUserEmail(fbUser),
          latestVersionId: versionId,
          latestVersionNumber: nextVersionNumber,
          items: finalItems,
          publishedToExpert: true,
          publishedItems: finalItems,
          publishedAt: nowIso,
          publishedBy: editorName,
          publishedToBack: true,
          publishedToBackItems: finalItems,
          publishedToBackAt: nowIso,
          publishedToBackBy: editorName
        };

        await setDoc(getForwardSynthesisDoc(), synthesisPayload, { merge: true });
        state.synthesisDoc = { ...(state.synthesisDoc || {}), ...synthesisPayload };
        state.localSynthesisDrafts = {};
        state.synthesisMode = 'view';

        renderCoordinatorPage();
        showToast(`Đã lưu Phiên bản #${nextVersionNumber} và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia!`, 'success');
      } catch (err) {
        console.error('Sync synthesis error:', err);
        showToast('Lỗi khi đồng bộ Bản dịch xuôi tổng hợp.', 'error');
      }
    }
  );
}

function restoreSynthesisVersion(versionId) {
  const ver = state.synthesisVersions.find(v => v.id === versionId);
  if (!ver || !ver.items) return;
  openConfirmDialog(
    `Khôi phục Phiên bản #${ver.versionNumber || ''}`,
    'Nội dung của phiên bản này sẽ được nạp vào bảng chỉnh sửa (bản nháp). Sau đó bạn có thể kiểm tra và bấm Đồng bộ để áp dụng. Tiếp tục?',
    async () => {
      state.synthesisMode = 'edit';
      getOrderedItemIds().forEach(id => {
        const entry = ver.items[id] || {};
        updateSynthesisField(id, 'text', entry.text || '');
        updateSynthesisField(id, 'note', entry.note || '');
      });
      await flushAutoSaveSynthesis();
      renderCoordinatorPage();
      showToast(`Đã nạp Phiên bản #${ver.versionNumber || ''} vào chế độ chỉnh sửa.`, 'success');
    }
  );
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

function renderForwardSynthesisTab() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = getSynthesisCompletedCount();
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isAllDone = total > 0 && completed >= total;
  const syn = state.synthesisDoc || {};
  const isSynced = Boolean(syn.publishedToExpert && syn.publishedToBack);
  const syncedTime = formatSavedTime(syn.publishedAt || syn.publishedToBackAt);
  const verNum = syn.latestVersionNumber || (state.synthesisVersions[0] && state.synthesisVersions[0].versionNumber) || null;

  // Chế độ XEM (mặc định) — bỏ nút Lịch sử phiên bản & Xuất Excel trên thanh tiêu đề, giữ nút Chỉnh sửa bên phải
  if (state.synthesisMode !== 'edit') {
    const viewRowsHtml = orderedIds.map((id, idx) => {
      const item = state.items[id] || {};
      const entry = getSavedSynthesisEntry(id);
      return `
        <tr class="border-b border-sky-200 hover:bg-sky-50/30 transition">
          <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-14 bg-sky-50/40 font-bold text-xs ${entry.text ? 'text-emerald-700' : 'text-slate-500'}">${idx + 1}</td>
          <td class="border-r border-sky-200 px-3.5 py-2.5 text-left align-middle w-[35%] bg-sky-50/20 text-sm sm:text-base leading-relaxed text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
          <td class="border-r border-sky-200 px-3.5 py-2.5 text-left align-middle w-[40%] bg-white text-sm sm:text-base leading-relaxed text-sky-950 font-medium whitespace-pre-wrap">${entry.text ? escapeHtml(stripLeadingNumber(entry.text)) : '<span class="text-slate-400 font-normal">—</span>'}</td>
          <td class="px-3.5 py-2.5 text-left align-middle bg-white text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">${entry.note ? escapeHtml(entry.note) : '<span class="text-slate-400">—</span>'}</td>
        </tr>
      `;
    }).join('');

    const versionsHistoryHtml = state.synthesisVersions.length > 0 ? `
      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3 bg-sky-100/80 border-b border-sky-200">
          <h4 class="text-xs sm:text-sm font-bold text-sky-950 uppercase tracking-wider">Các phiên bản đã đồng bộ (${state.synthesisVersions.length})</h4>
        </div>
        <div class="p-4 space-y-2.5">
          ${state.synthesisVersions.map((ver, idx) => {
            const vTime = formatSavedTime(ver.serverTimestamp || ver.createdAt) || '—';
            const isLatestVer = idx === 0;
            return `
              <details class="rounded-xl border ${isLatestVer ? 'border-sky-300 bg-sky-50/30' : 'border-sky-200 bg-white'} overflow-hidden">
                <summary class="cursor-pointer list-none px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-sky-50/70 transition">
                  <div class="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                    <span class="px-2 py-0.5 rounded-md text-xs font-bold ${isLatestVer ? 'bg-sky-500 text-white' : 'bg-sky-100 text-sky-900'}">
                      Phiên bản #${ver.versionNumber || (state.synthesisVersions.length - idx)}${isLatestVer ? ' • Đang áp dụng' : ''}
                    </span>
                    <span class="text-slate-700">Lưu lúc <strong class="text-sky-950">${vTime}</strong></span>
                    ${ver.createdBy ? `<span class="text-slate-500">• ${escapeHtml(ver.createdBy)}</span>` : ''}
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="event.preventDefault(); event.stopPropagation(); exportSynthesisExcel('${escapeAttr(ver.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                      Tải Excel
                    </button>
                    ${!isLatestVer ? `
                      <button type="button" onclick="event.preventDefault(); event.stopPropagation(); restoreSynthesisVersion('${escapeAttr(ver.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.editCompact}">
                        Khôi phục
                      </button>
                    ` : ''}
                  </div>
                </summary>
                <div class="overflow-x-auto border-t border-sky-200 bg-white">
                  <table class="w-full border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr class="bg-sky-50/70 text-sky-950 border-b border-sky-200 text-xs uppercase font-bold">
                        <th class="border-r border-sky-200 px-2 py-2 text-center w-12">STT</th>
                        <th class="border-r border-sky-200 px-3 py-2 text-left w-[36%]">TIẾNG ANH</th>
                        <th class="border-r border-sky-200 px-3 py-2 text-left w-[40%]">TIẾNG VIỆT</th>
                        <th class="px-3 py-2 text-left">GHI CHÚ</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${orderedIds.map((id, rIdx) => {
                        const it = state.items[id] || {};
                        const vEntry = (ver.items && ver.items[id]) || {};
                        return `
                          <tr class="border-b border-sky-100">
                            <td class="border-r border-sky-100 px-2 py-2 text-center font-bold text-sky-900">${rIdx + 1}</td>
                            <td class="border-r border-sky-100 px-3 py-2 text-slate-700 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(it.source || '')))}</td>
                            <td class="border-r border-sky-100 px-3 py-2 text-sky-950 font-medium whitespace-pre-wrap">${vEntry.text ? escapeHtml(stripLeadingNumber(vEntry.text)) : '—'}</td>
                            <td class="px-3 py-2 text-slate-600 whitespace-pre-wrap">${vEntry.note ? escapeHtml(vEntry.note) : '—'}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              </details>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    return `
      <div class="space-y-4">
        <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <h3 class="text-base font-bold text-sky-950">Bản dịch xuôi tổng hợp</h3>
            <span class="px-2.5 py-0.5 text-xs sm:text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
              ${completed}/${total} (${percent}%)
            </span>
            ${isSynced
              ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đồng bộ${verNum ? ` Phiên bản #${verNum}` : ''}${syncedTime ? ` (${syncedTime})` : ''}</span>`
              : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa đồng bộ sang Dịch ngược &amp; Chuyên gia</span>`}
          </div>
          <div class="ml-auto flex items-center gap-2">
            <button type="button" onclick="setSynthesisMode('edit')" class="px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition ${BTN.editPrimary}">
              Chỉnh sửa
            </button>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full border-collapse table-fixed min-w-[780px]">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs sm:text-sm uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-2 py-3 text-center w-14">STT</th>
                  <th class="border-r border-sky-200 px-3.5 py-3 text-left w-[35%]">TIẾNG ANH</th>
                  <th class="border-r border-sky-200 px-3.5 py-3 text-left w-[40%]">TIẾNG VIỆT (TỔNG HỢP)</th>
                  <th class="px-3.5 py-3 text-left">GHI CHÚ</th>
                </tr>
              </thead>
              <tbody>${viewRowsHtml}</tbody>
            </table>
          </div>
        </div>

        ${versionsHistoryHtml}
      </div>
    `;
  }

  // Chế độ CHỈNH SỬA — tự động lưu nháp + 2 nút Quay lại Xem & Đồng bộ (bắt buộc đủ 24/24 mục)
  const latestTranslatorSubs = getLatestForwardSubPerTranslator();
  const unfinishedCount = total - completed;
  const filteredIds = orderedIds.filter(id => {
    if (state.synthesisFilter === 'UNFINISHED') {
      return !String(getSynthesisFieldValue(id, 'text') || '').trim();
    }
    return true;
  });

  const editRowsHtml = filteredIds.map(id => {
    const item = state.items[id] || {};
    const stt = orderedIds.indexOf(id) + 1;
    const viVal = getSynthesisFieldValue(id, 'text');
    const noteVal = getSynthesisFieldValue(id, 'note');
    const isDone = String(viVal || '').trim().length > 0;

    const refCandidatesHtml = latestTranslatorSubs.length === 0
      ? '<span class="text-xs text-slate-400 italic">Chưa có bản dịch đã gửi</span>'
      : latestTranslatorSubs.map(sub => {
          const snapItem = (sub.snapshot && sub.snapshot[id]) || {};
          const txt = stripLeadingNumber(snapItem.text || '');
          const name = getSubmissionDisplayName(sub, 'Dịch giả');
          return `
            <div class="p-2 rounded-lg bg-sky-50/60 border border-sky-100 space-y-1">
              <div class="flex items-center justify-between gap-1.5">
                <span class="text-[11px] font-bold text-sky-800 truncate">${escapeHtml(name)}</span>
                ${txt ? `<button type="button" onclick="copyTranslatorItemToSynthesis('${escapeAttr(id)}', '${escapeAttr(sub.id)}')" class="shrink-0 px-2 py-0.5 text-[11px] font-semibold rounded-md transition ${BTN.view}">Chọn →</button>` : ''}
              </div>
              <div class="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">${txt ? escapeHtml(txt) : '<span class="text-slate-400">—</span>'}</div>
            </div>
          `;
        }).join('');

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/20 transition">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle w-12 bg-sky-50/40 select-none">
          <span id="syn-row-num-${item.id}" class="text-xs font-bold ${isDone ? 'text-emerald-700' : 'text-slate-500'}">${stt}</span>
        </td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle w-[22%] bg-sky-50/20 text-xs sm:text-sm leading-relaxed text-sky-950 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-2.5 py-2 text-left align-middle w-[26%] bg-white space-y-1.5">${refCandidatesHtml}</td>
        <td onclick="focusCellTextarea(this)" class="border-r border-sky-200 px-3 py-2 text-left align-middle w-[29%] bg-white cursor-text focus-within:ring-2 focus-within:ring-inset focus-within:ring-sky-400">
          <textarea
            rows="1"
            aria-label="Tiếng Việt tổng hợp mục ${stt}"
            data-bind-synthesis="${item.id}:text"
            oninput="updateSynthesisField('${item.id}', 'text', this.value); autoResizeTextarea(this)"
            onblur="flushAutoSaveSynthesis()"
            class="block w-full bg-transparent text-left text-sm leading-relaxed text-sky-950 outline-none resize-none overflow-hidden"
          >${escapeHtml(viVal)}</textarea>
        </td>
        <td onclick="focusCellTextarea(this)" class="px-3 py-2 text-left align-middle bg-white cursor-text focus-within:ring-2 focus-within:ring-inset focus-within:ring-sky-400">
          <textarea
            rows="1"
            aria-label="Ghi chú tổng hợp mục ${stt}"
            data-bind-synthesis="${item.id}:note"
            oninput="updateSynthesisField('${item.id}', 'note', this.value); autoResizeTextarea(this)"
            onblur="flushAutoSaveSynthesis()"
            class="block w-full bg-transparent text-left text-sm leading-relaxed text-slate-700 outline-none resize-none overflow-hidden"
          >${escapeHtml(noteVal)}</textarea>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <h3 class="text-base font-bold text-sky-950">Chỉnh sửa Bản dịch xuôi tổng hợp</h3>
          <span id="synthesis-progress-badge" class="px-2.5 py-0.5 text-xs sm:text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${completed}/${total} (${percent}%)
          </span>
          <span id="synthesis-auto-save-status" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Đã tự động lưu</span>
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="exitSynthesisEditMode()" class="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl transition ${BTN.neutral}">
            Quay lại Xem
          </button>
          <button
            id="btn-sync-synthesis"
            type="button"
            onclick="confirmSyncSynthesis()"
            title="${isAllDone ? 'Lưu phiên bản mới và đồng bộ sang trang Dịch ngược & Hội đồng chuyên gia' : `Cần điền đủ ${total}/${total} mục mới có thể đồng bộ`}"
            class="px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition ${isAllDone ? BTN.syncPrimary : 'bg-slate-200 hover:bg-slate-300 text-slate-600'}"
          >
            Đồng bộ
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setSynthesisFilter('ALL')" class="px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition ${state.synthesisFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle}">
            Tất cả (${total})
          </button>
          <button type="button" onclick="setSynthesisFilter('UNFINISHED')" class="px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition ${state.synthesisFilter === 'UNFINISHED' ? BTN.tabActive : BTN.tabIdle}">
            Chưa hoàn thành (${unfinishedCount})
          </button>
        </div>

        ${latestTranslatorSubs.length > 0 ? `
          <div class="flex flex-wrap items-center gap-2">
            <select id="synthesis-prefill-select" class="px-3 py-1.5 text-xs sm:text-sm rounded-xl border border-sky-200 bg-white text-sky-950 outline-none focus:ring-2 focus:ring-sky-400">
              <option value="">-- Nạp nhanh từ bản đã gửi --</option>
              ${latestTranslatorSubs.map(s => `
                <option value="${escapeAttr(s.id)}">${escapeHtml(getSubmissionDisplayName(s, 'Dịch giả'))} (${formatSavedTime(s.serverTimestamp || s.submittedAt)})</option>
              `).join('')}
            </select>
            <button type="button" onclick="confirmPrefillSynthesisFromSelect()" class="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition ${BTN.syncPrimary}">
              Nạp vào bảng
            </button>
          </div>
        ` : ''}
      </div>

      ${filteredIds.length === 0 ? `
        <div class="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-sky-200">
          Tất cả các mục đã được điền đầy đủ.
        </div>
      ` : `
        <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full border-collapse table-fixed min-w-[960px]">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-2 py-3 text-center w-12">STT</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left w-[22%]">TIẾNG ANH</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left w-[26%]">BẢN DỊCH ĐÃ GỬI</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left w-[29%]">TIẾNG VIỆT (TỔNG HỢP)</th>
                  <th class="px-3 py-3 text-left">GHI CHÚ</th>
                </tr>
              </thead>
              <tbody>${editRowsHtml}</tbody>
            </table>
          </div>
        </div>
      `}
    </div>
  `;
}

// ============================================================================
// 8B. MỤC 2: DỊCH NGƯỢC (Tổng quan | Bản đã gửi)
// ============================================================================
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
        submissions: []
      });
    }
    return map.get(mapKey);
  };

  Object.values(state.backDraftsByUser).forEach(draft => {
    if (isCoordinatorDraftOrSubmission(draft)) return;
    const acc = state.accounts.find(a =>
      a.id === draft.id || a.authUid === draft.id ||
      (draft.translatorEmail && String(a.email || '').toLowerCase() === String(draft.translatorEmail).toLowerCase())
    );
    const name = acc ? formatFullNameWithDegree(acc.name, acc.degree) : (draft.translatorName || draft.translatorEmail || 'Người dịch ngược');
    const email = (acc && acc.email) || draft.translatorEmail || '';
    const entry = ensureEntry(draft.id, name, email);
    if (!entry) return;
    const itemsMap = draft.items || {};
    const comp = orderedIds.filter(id => String((itemsMap[id] && itemsMap[id].text) || '').trim().length > 0).length;
    if (comp > entry.completed) entry.completed = comp;
    entry.percent = total > 0 ? Math.round((entry.completed / total) * 100) : 0;
  });

  subs.forEach(sub => {
    const name = getSubmissionDisplayName(sub, 'Người dịch ngược');
    const entry = ensureEntry(sub.translatorKey || sub.submittedByUid, name, sub.submittedByEmail);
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

function getLatestBackSubPerTranslator() {
  const subs = getNonCoordinatorBackSubmissions();
  const latestMap = new Map();
  subs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.translatorKey || s.id;
    if (!latestMap.has(key)) latestMap.set(key, s);
  });
  return Array.from(latestMap.values());
}

function renderBackSection() {
  const allSubs = getNonCoordinatorBackSubmissions();
  const subTabs = [
    { key: 'overview', label: 'Tổng quan' },
    { key: 'submissions', label: `Bản đã gửi (${allSubs.length})` }
  ];

  const bodyHtml = state.backSubTab === 'overview'
    ? renderBackOverview()
    : renderBackSubmissionsTab();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950 uppercase tracking-tight">DỊCH NGƯỢC</h2>
        <div class="flex flex-wrap items-center gap-2">
          ${subTabs.map(t => `
            <button
              type="button"
              onclick="setBackSubTab('${t.key}')"
              class="px-3.5 py-1.5 text-sm font-semibold rounded-xl transition ${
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
  const latestSubs = getLatestBackSubPerTranslator();
  const isSynced = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToBack && state.synthesisDoc.publishedToBackItems);

  return `
    <div class="space-y-4">
      ${!isSynced ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900">
          Chưa có <strong>Bản dịch xuôi tổng hợp</strong> nào được đồng bộ sang trang Dịch ngược. Hãy vào mục <strong>DỊCH XUÔI → Bản tổng hợp</strong> để chỉnh sửa và bấm <strong>Đồng bộ</strong>.
        </div>
      ` : ''}

      <div class="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Người dịch ngược tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${participants.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Đã gửi bản hoàn chỉnh</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${latestSubs.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm col-span-2 lg:col-span-1">
          <div class="text-xs font-semibold text-slate-500">Nguồn Tiếng Việt đồng bộ</div>
          <div class="text-sm font-bold mt-2 ${isSynced ? 'text-emerald-700' : 'text-amber-700'}">
            ${isSynced ? `Đã đồng bộ (${formatSavedTime(state.synthesisDoc.publishedToBackAt)})` : 'Chưa đồng bộ'}
          </div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ dịch giả ngược</h3>
          <button type="button" onclick="exportBackSummaryExcel()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        </div>
        ${participants.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">Chưa có dịch giả ngược nào tham gia.</div>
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

function renderBackSubmissionsTab() {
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

  const filtered = state.backSubFilter === 'ALL'
    ? allSubs
    : allSubs.filter(s => matchesFilterKey(s, state.backSubFilter));

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setBackSubFilter('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${state.backSubFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle}">
            Tất cả (${allSubs.length})
          </button>
          ${uniqueTranslators.map(t => {
            const cnt = allSubs.filter(s => matchesFilterKey(s, t.key)).length;
            return `
              <button type="button" onclick="setBackSubFilter('${escapeAttr(t.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${state.backSubFilter === t.key ? BTN.tabActive : BTN.tabIdle}">
                ${escapeHtml(t.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>
        ${allSubs.length > 0 ? `
          <button type="button" onclick="exportBackSummaryExcel()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        ` : ''}
      </div>
      ${buildSubmittedBackListHTML(filtered)}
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

        const rowsHtml = orderedIds.map((id, idx) => {
          const snapItem = (sub.snapshot && sub.snapshot[id]) || {};
          const synPub = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || {};
          const viText = stripLeadingNumber(snapItem.vietnamese || synPub.text || '');
          const enText = stripLeadingNumber(snapItem.text || '');
          return `
            <tr class="border-b border-sky-200 hover:bg-sky-50/40">
              <td class="border-r border-sky-200 py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center bg-sky-50/30">${idx + 1}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-slate-700 align-middle w-[35%] whitespace-pre-wrap">${viText ? escapeHtml(viText) : '<span class="text-slate-400">—</span>'}</td>
              <td class="border-r border-sky-200 py-2.5 px-3 text-sky-950 font-medium align-middle w-[38%] whitespace-pre-wrap">${enText ? escapeHtml(enText) : '<span class="text-slate-400">—</span>'}</td>
              <td class="py-2.5 px-3 text-slate-700 align-middle whitespace-pre-wrap">${snapItem.note ? escapeHtml(snapItem.note) : '<span class="text-slate-400">—</span>'}</td>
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
              <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedBackExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                Tải Excel
              </button>
            </summary>
            <div class="overflow-x-auto border-t border-sky-200">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center w-14">STT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left">TIẾNG VIỆT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left">TIẾNG ANH</th>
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

// ============================================================================
// 8C. MỤC 3: ĐÁNH GIÁ CHUYÊN GIA (Tổng hợp theo phiên bản mới nhất | Phiếu đã gửi)
// ============================================================================
function getLatestSynthesisVersionInfo() {
  const syn = state.synthesisDoc;
  if (!syn || !syn.publishedToExpert || !syn.publishedItems) return null;
  const latestVerDoc = state.synthesisVersions[0] || null;
  const versionId = String(
    syn.latestVersionId ||
    (latestVerDoc && latestVerDoc.id) ||
    (syn.publishedAt ? `pub_${syn.publishedAt}` : '')
  ).trim();
  const versionNumber = syn.latestVersionNumber
    ? Number(syn.latestVersionNumber)
    : (latestVerDoc && latestVerDoc.versionNumber
      ? Number(latestVerDoc.versionNumber)
      : (state.synthesisVersions.length || null));
  const publishedAt = syn.publishedAt || (latestVerDoc && (latestVerDoc.serverTimestamp || latestVerDoc.createdAt)) || '';
  return {
    versionId,
    versionNumber,
    publishedAt,
    publishedItems: syn.publishedItems
  };
}

function getLatestSynthesisVersionLabel(verInfo) {
  if (!verInfo) return 'Chưa đồng bộ';
  const verName = verInfo.versionNumber ? `Phiên bản #${verInfo.versionNumber}` : 'Phiên bản mới nhất';
  const timeStr = formatSavedTime(verInfo.publishedAt);
  return timeStr ? `${verName} (đồng bộ lúc ${timeStr})` : verName;
}

function doesExpertSubmissionMatchVersion(sub, verInfo) {
  if (!sub || !verInfo) return false;
  if (sub.synthesisVersionId) {
    return String(sub.synthesisVersionId).trim() === verInfo.versionId;
  }
  if (sub.synthesisVersionNumber && verInfo.versionNumber) {
    return Number(sub.synthesisVersionNumber) === Number(verInfo.versionNumber);
  }
  const pubMs = getTimestampMs(verInfo.publishedAt);
  const subMs = getTimestampMs(sub.serverTimestamp || sub.submittedAt);
  if (state.synthesisVersions.length > 1 && pubMs > 0 && subMs > 0 && subMs < pubMs) {
    return false;
  }
  const orderedIds = getOrderedItemIds();
  if (!sub.snapshot || orderedIds.length === 0) return false;
  return orderedIds.every(id => {
    const pubTxt = stripLeadingNumber((verInfo.publishedItems[id] && verInfo.publishedItems[id].text) || '').trim();
    const snapTxt = stripLeadingNumber((sub.snapshot[id] && sub.snapshot[id].vietnamese) || '').trim();
    return pubTxt === snapTxt;
  });
}

function getExpertDraftItemsForVersion(draft, verInfo) {
  if (!draft || !verInfo) return {};
  if (draft.forwardByVersion && draft.forwardByVersion[verInfo.versionId]) {
    return draft.forwardByVersion[verInfo.versionId];
  }
  if (draft.forward) {
    if (draft.synthesisVersionId && String(draft.synthesisVersionId).trim() === verInfo.versionId) {
      return draft.forward;
    }
    if (!draft.synthesisVersionId && (!verInfo.versionNumber || verInfo.versionNumber <= 1)) {
      const pubMs = getTimestampMs(verInfo.publishedAt);
      const updMs = getTimestampMs(draft.updatedAt);
      if (!(state.synthesisVersions.length > 1 && pubMs > 0 && updMs > 0 && updMs < pubMs)) {
        return draft.forward;
      }
    }
  }
  return {};
}

function buildExpertParticipantsList() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const verInfo = getLatestSynthesisVersionInfo();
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
        submissions: [],
        allSubmissions: []
      });
    }
    return map.get(mapKey);
  };

  Object.values(state.expertDraftsByUser).forEach(draft => {
    if (isCoordinatorDraftOrSubmission(draft)) return;
    const acc = state.accounts.find(a =>
      a.id === draft.id || a.authUid === draft.id ||
      (draft.expertEmail && String(a.email || '').toLowerCase() === String(draft.expertEmail).toLowerCase())
    );
    const name = acc ? formatFullNameWithDegree(acc.name, acc.degree) : (draft.expertName || draft.expertEmail || 'Chuyên gia');
    const email = (acc && acc.email) || draft.expertEmail || '';
    const entry = ensureEntry(draft.id, name, email);
    if (!entry) return;
    const fwd = getExpertDraftItemsForVersion(draft, verInfo);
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
    entry.allSubmissions.push(sub);
    if (verInfo && doesExpertSubmissionMatchVersion(sub, verInfo)) {
      entry.submissions.push(sub);
      entry.completed = total;
      entry.percent = 100;
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.submissions.length !== a.submissions.length) return b.submissions.length - a.submissions.length;
    if (b.completed !== a.completed) return b.completed - a.completed;
    return String(a.name).localeCompare(String(b.name), 'vi');
  });
}

function getLatestExpertSubPerMember() {
  const verInfo = getLatestSynthesisVersionInfo();
  if (!verInfo) return [];
  const subs = getNonCoordinatorExpertSubmissions().filter(s => doesExpertSubmissionMatchVersion(s, verInfo));
  const latestMap = new Map();
  subs.forEach(s => {
    const key = String(s.submittedByEmail || '').trim().toLowerCase() || s.expertKey || s.id;
    if (!latestMap.has(key)) latestMap.set(key, s);
  });
  return Array.from(latestMap.values());
}

function renderExpertSection() {
  const allSubs = getNonCoordinatorExpertSubmissions();
  const subTabs = [
    { key: 'overview', label: 'Tổng hợp đánh giá' },
    { key: 'submissions', label: `Phiếu đã gửi (${allSubs.length})` }
  ];

  const bodyHtml = state.expertSubTab === 'overview'
    ? renderExpertOverview()
    : renderExpertSubmissionsTab();

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950 uppercase tracking-tight">ĐÁNH GIÁ CHUYÊN GIA</h2>
        <div class="flex flex-wrap items-center gap-2">
          ${subTabs.map(t => `
            <button
              type="button"
              onclick="setExpertSubTab('${t.key}')"
              class="px-3.5 py-1.5 text-sm font-semibold rounded-xl transition ${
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
  const verInfo = getLatestSynthesisVersionInfo();
  const latestSubs = getLatestExpertSubPerMember();
  const allNonCoordSubs = getNonCoordinatorExpertSubmissions();
  const olderSubsCount = verInfo
    ? allNonCoordSubs.filter(s => !doesExpertSubmissionMatchVersion(s, verInfo)).length
    : allNonCoordSubs.length;
  const orderedIds = getOrderedItemIds();
  const isSynced = Boolean(verInfo);
  const versionTitle = verInfo && verInfo.versionNumber ? `Phiên bản #${verInfo.versionNumber}` : 'Phiên bản mới nhất';
  const versionLabel = getLatestSynthesisVersionLabel(verInfo);

  let totalScoreSum = 0;
  let totalScoreCount = 0;
  const icviValues = [];

  const matrixRowsHtml = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synItem = (verInfo && verInfo.publishedItems && verInfo.publishedItems[id])
      ? verInfo.publishedItems[id]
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

    let itemAvgStr = '—';
    let itemIcviStr = '—';
    let icviClass = 'text-slate-400';
    let agreeLabel = '';

    if (evals.length > 0) {
      const sum = evals.reduce((s, e) => s + e.score, 0);
      totalScoreSum += sum;
      totalScoreCount += evals.length;
      itemAvgStr = (sum / evals.length).toFixed(2);

      const agreeCount = evals.filter(e => e.score >= 3).length;
      const icvi = agreeCount / evals.length;
      icviValues.push(icvi);
      itemIcviStr = icvi.toFixed(2);
      agreeLabel = `${agreeCount}/${evals.length}`;
      icviClass = icvi >= 0.78 ? 'text-emerald-700' : (icvi >= 0.5 ? 'text-amber-700' : 'text-rose-700');
    }

    const detailsHtml = evals.length === 0
      ? '<span class="text-xs text-slate-400">—</span>'
      : `<div class="space-y-1.5">${evals.map(e => {
          const rb = getRubricItem(e.score);
          return `
            <div class="text-xs leading-relaxed">
              <span class="font-bold text-sky-950">${escapeHtml(e.expertName)}:</span>
              <span class="inline-block px-1.5 py-0.5 rounded border font-bold ${rb ? rb.badgeClass : 'bg-slate-50 text-slate-700 border-slate-200'}">${e.score}</span>
              ${e.comment ? `<span class="text-slate-700 ml-1">${escapeHtml(e.comment)}</span>` : ''}
            </div>
          `;
        }).join('')}</div>`;

    return `
      <tr class="border-b border-sky-200 hover:bg-sky-50/30">
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle font-bold text-xs text-sky-900 bg-sky-50/30">${idx + 1}</td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle text-xs sm:text-sm text-slate-700 whitespace-pre-wrap">${escapeHtml(toSentenceCase(stripLeadingNumber(item.source || '')))}</td>
        <td class="border-r border-sky-200 px-3 py-2.5 text-left align-middle text-xs sm:text-sm text-sky-950 font-medium whitespace-pre-wrap">${viText ? escapeHtml(viText) : '<span class="text-slate-400 font-normal">—</span>'}</td>
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle font-bold text-sm text-sky-900">${itemAvgStr}</td>
        <td class="border-r border-sky-200 px-2 py-2.5 text-center align-middle">
          <div class="font-bold text-sm ${icviClass}">${itemIcviStr}</div>
          ${agreeLabel ? `<div class="text-[11px] text-slate-500">(${agreeLabel})</div>` : ''}
        </td>
        <td class="px-3 py-2.5 text-left align-middle">${detailsHtml}</td>
      </tr>
    `;
  }).join('');

  const overallAvg = totalScoreCount > 0 ? (totalScoreSum / totalScoreCount).toFixed(2) : '—';
  const sCviAveNum = icviValues.length > 0
    ? icviValues.reduce((s, v) => s + v, 0) / icviValues.length
    : null;
  const sCviAveStr = sCviAveNum !== null ? sCviAveNum.toFixed(2) : '—';
  const sCviColorClass = sCviAveNum === null
    ? 'text-slate-400'
    : (sCviAveNum >= 0.9 ? 'text-emerald-700' : (sCviAveNum >= 0.8 ? 'text-sky-700' : 'text-amber-700'));

  return `
    <div class="space-y-4">
      ${!isSynced ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900">
          Chưa có <strong>Bản dịch xuôi tổng hợp</strong> nào được đồng bộ sang trang Hội đồng chuyên gia. Hãy vào mục <strong>DỊCH XUÔI → Bản tổng hợp</strong> để chỉnh sửa và bấm <strong>Đồng bộ</strong>.
        </div>
      ` : `
        <div class="bg-sky-50 border border-sky-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-sky-950">
          <div>
            Đang tổng hợp kết quả đánh giá của <strong class="text-sky-900">${escapeHtml(versionLabel)}</strong> — chỉ tính các chuyên gia đánh giá cùng phiên bản mới nhất này.
          </div>
          ${olderSubsCount > 0 ? `<span class="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">Không gộp ${olderSubsCount} phiếu của phiên bản cũ</span>` : ''}
        </div>
      `}

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Chuyên gia tham gia</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${participants.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Đã gửi phiếu (${escapeHtml(versionTitle)})</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${latestSubs.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm">
          <div class="text-xs font-semibold text-slate-500">Điểm trung bình chung</div>
          <div class="text-2xl font-extrabold text-sky-700 mt-1">${overallAvg}${overallAvg !== '—' ? '/4' : ''}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-200 shadow-sm" title="Trung bình cộng I-CVI của tất cả các mục trên phiên bản mới nhất">
          <div class="text-xs font-semibold text-slate-500">S-CVI/Ave</div>
          <div class="text-2xl font-extrabold ${sCviColorClass} mt-1">${sCviAveStr}</div>
        </div>
      </div>

      <!-- Tiến độ từng chuyên gia theo phiên bản mới nhất -->
      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ thành viên Hội đồng${isSynced ? ` (${escapeHtml(versionTitle)})` : ''}</h3>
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
                  <th class="px-4 py-3 text-left w-56">Tiến độ (${escapeHtml(versionTitle)})</th>
                  <th class="px-4 py-3 text-center">Trạng thái gửi</th>
                  <th class="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-100">
                ${participants.map(p => {
                  const latestVerSub = p.submissions[0] || null;
                  const latestTime = latestVerSub ? formatSavedTime(latestVerSub.serverTimestamp || latestVerSub.submittedAt) : '';
                  const hasOnlyOlderSubs = !latestVerSub && p.allSubmissions.length > 0;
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
                        ${latestVerSub
                          ? `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Đã gửi ${p.submissions.length} phiếu (${latestTime})</span>`
                          : (hasOnlyOlderSubs
                            ? `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa gửi ${escapeHtml(versionTitle)} (đã gửi bản cũ)</span>`
                            : `<span class="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa gửi</span>`)}
                      </td>
                      <td class="px-4 py-3 text-center align-middle whitespace-nowrap space-x-1.5">
                        ${(latestVerSub || hasOnlyOlderSubs) ? `
                          <button type="button" onclick="openSubmittedModal('expert', '${escapeAttr(p.email || p.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.view}">
                            Xem phiếu đã gửi
                          </button>
                          ${latestVerSub ? `
                            <button type="button" onclick="downloadSubmittedExpertExcel('${escapeAttr(latestVerSub.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                              Tải Excel
                            </button>
                          ` : ''}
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

      <!-- Bảng tổng hợp 24 mục kèm Điểm TB từng mục, I-CVI và S-CVI/Ave của phiên bản mới nhất -->
      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-sky-100/80 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tổng hợp điểm &amp; chỉ số CVI theo từng mục${isSynced ? ` — ${escapeHtml(versionTitle)}` : ''}</h3>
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
                    ? `Tính trên ${icviValues.length}/${orderedIds.length} mục từ ${latestSubs.length} chuyên gia cùng đánh giá ${escapeHtml(versionTitle)}`
                    : `Chưa có phiếu đánh giá nào được gửi cho ${escapeHtml(versionTitle)}`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderExpertSubmissionsTab() {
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

  const filtered = state.expertSubFilter === 'ALL'
    ? allSubs
    : allSubs.filter(s => matchesFilterKey(s, state.expertSubFilter));

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setExpertSubFilter('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${state.expertSubFilter === 'ALL' ? BTN.tabActive : BTN.tabIdle}">
            Tất cả (${allSubs.length})
          </button>
          ${uniqueExperts.map(ex => {
            const cnt = allSubs.filter(s => matchesFilterKey(s, ex.key)).length;
            return `
              <button type="button" onclick="setExpertSubFilter('${escapeAttr(ex.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-xl transition ${state.expertSubFilter === ex.key ? BTN.tabActive : BTN.tabIdle}">
                ${escapeHtml(ex.label)} (${cnt})
              </button>
            `;
          }).join('')}
        </div>
        ${allSubs.length > 0 ? `
          <button type="button" onclick="exportExpertSummaryExcel()" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${BTN.excelPrimary}">
            Xuất Excel tổng hợp
          </button>
        ` : ''}
      </div>
      ${buildSubmittedExpertListHTML(filtered)}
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
  const latestVerInfo = getLatestSynthesisVersionInfo();

  return `
    <div class="space-y-4">
      ${list.map((sub, vIdx) => {
        const versionNum = totalVersions - vIdx;
        const isLatest = vIdx === 0;
        const displayTime = formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—';
        const senderName = getSubmissionDisplayName(sub, 'Chuyên gia');
        const matchesLatestSyn = latestVerInfo ? doesExpertSubmissionMatchVersion(sub, latestVerInfo) : false;
        const synVerTag = sub.synthesisVersionNumber
          ? `Phiên bản #${sub.synthesisVersionNumber}`
          : (matchesLatestSyn && latestVerInfo && latestVerInfo.versionNumber ? `Phiên bản #${latestVerInfo.versionNumber}` : 'Phiên bản cũ');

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
                <span class="px-2 py-0.5 rounded-md text-xs font-semibold border ${
                  matchesLatestSyn
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }">
                  ${escapeHtml(synVerTag)}${matchesLatestSyn ? ' • Bản mới nhất' : ' (Bản cũ)'}
                </span>
                <span class="text-sm font-bold text-sky-950">${escapeHtml(senderName)}</span>
                ${sub.submittedByEmail ? `<span class="text-xs font-mono text-sky-700">(${escapeHtml(sub.submittedByEmail)})</span>` : ''}
                <span class="text-xs text-slate-600">• Lúc: <strong class="text-sky-900">${displayTime}</strong></span>
              </div>
              <div class="flex items-center gap-2">
                ${typeof sub.averageScore === 'number' ? `<span class="px-2.5 py-0.5 text-xs font-bold rounded-full bg-white text-sky-900 border border-sky-200">TB: ${sub.averageScore.toFixed(2)}/4</span>` : ''}
                <button type="button" onclick="event.preventDefault(); event.stopPropagation(); downloadSubmittedExpertExcel('${escapeAttr(sub.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg transition ${BTN.excelCompact}">
                  Tải Excel
                </button>
              </div>
            </summary>
            <div class="overflow-x-auto border-t border-sky-200">
              <table class="w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs uppercase tracking-wider font-bold">
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center w-14">STT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left">TIẾNG ANH</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-left">TIẾNG VIỆT</th>
                    <th class="border-r border-sky-200 py-2.5 px-3 text-center">MỨC ĐỘ PHÙ HỢP</th>
                    <th class="py-2.5 px-3 text-left">GÓP Ý CHỈNH SỬA</th>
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

// ============================================================================
// 8D. MỤC 4: QUẢN LÝ TÀI KHOẢN (KHÔNG XÓA, CỘT LẦN TRUY CẬP GẦN NHẤT, CĂN GIỮA THAO TÁC)
// ============================================================================
function renderAccountsSection() {
  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950 uppercase tracking-tight">QUẢN LÝ TÀI KHOẢN (${state.accounts.length})</h2>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        ${state.accounts.length === 0 ? `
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
                ${state.accounts.map(acc => {
                  const fullName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email || '—';
                  const subMeta = [acc.specialty, acc.org].filter(Boolean).join(' • ');
                  const lastAccess = formatSavedTime(acc.lastAccessAt) || '—';
                  return `
                    <tr class="hover:bg-sky-50/40">
                      <td class="px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(fullName)}</div>
                        ${subMeta ? `<div class="text-xs text-slate-500">${escapeHtml(subMeta)}</div>` : ''}
                      </td>
                      <td class="px-4 py-3 align-middle font-mono text-xs text-slate-700">${escapeHtml(acc.email || '—')}</td>
                      <td class="px-4 py-3 align-middle text-xs sm:text-sm text-slate-700">${escapeHtml(lastAccess)}</td>
                      <td class="px-4 py-3 align-middle text-center whitespace-nowrap">
                        <button type="button" onclick="openAccountViewModal('${escapeAttr(acc.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${BTN.view}">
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

function openAccountViewModal(accId) {
  const acc = state.accounts.find(a => a.id === accId);
  if (!acc) return;
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || '—';
  };
  setText('view-acc-name', formatFullNameWithDegree(acc.name, acc.degree) || acc.name || '—');
  setText('view-acc-last-access', formatSavedTime(acc.lastAccessAt) || '—');
  setText('view-acc-degree', acc.degree || '—');
  setText('view-acc-specialty', acc.specialty || '—');
  setText('view-acc-org', acc.org || '—');
  setText('view-acc-email', acc.email || '—');
  openModal('account-view-modal');
}

// ============================================================================
// 9. HỘP THOẠI DÙNG CHUNG, XEM BẢN GỐC & XEM LỊCH SỬ BẢN ĐÃ GỬI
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

function openOriginalPreviewModal() {
  const body = document.getElementById('original-preview-modal-body');
  if (!body) return;
  const getSrc = (id) => {
    const it = state.items[id];
    return it ? escapeHtml(toSentenceCase(stripLeadingNumber(it.source || ''))) : '';
  };
  const sections = [
    { secId: 'SEC_1', items: [{ id: 'ITEM_1', num: 1 }, { id: 'ITEM_2', num: 2 }] },
    { secId: 'SEC_2', items: [{ id: 'ITEM_3', num: 3 }, { id: 'ITEM_4', num: 4 }] },
    { secId: 'SEC_3', items: [{ id: 'ITEM_5', num: 5 }, { id: 'ITEM_6', num: 6 }] },
    { secId: 'SEC_4', items: [{ id: 'ITEM_7', num: 7 }, { id: 'ITEM_8', num: 8 }, { id: 'ITEM_9', num: 9 }, { id: 'ITEM_10', num: 10 }] }
  ];

  body.innerHTML = `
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
  openModal('original-preview-modal');
}

function matchesFilterKey(sub, filterKey) {
  if (!filterKey || filterKey === 'ALL') return true;
  const fLower = String(filterKey).trim().toLowerCase();
  const subEmail = String(sub.submittedByEmail || '').trim().toLowerCase();
  return (
    subEmail === fLower ||
    String(sub.translatorKey || '') === filterKey ||
    String(sub.expertKey || '') === filterKey ||
    String(sub.submittedByUid || '') === filterKey
  );
}

function openSubmittedModal(kind = 'forward', filterKey = 'ALL') {
  state.submittedModalKind = kind;
  state.submittedModalFilterKey = filterKey || 'ALL';
  renderSubmittedModalContent();
  openModal('submitted-preview-modal');
}

function renderSubmittedModalContent() {
  const titleEl = document.getElementById('submitted-preview-modal-title');
  const bodyEl = document.getElementById('submitted-preview-modal-body');
  if (!bodyEl) return;

  const kind = state.submittedModalKind;
  const fKey = state.submittedModalFilterKey;

  if (kind === 'back') {
    const list = getNonCoordinatorBackSubmissions().filter(s => matchesFilterKey(s, fKey));
    if (titleEl) titleEl.textContent = 'Lịch sử bản dịch ngược đã gửi';
    bodyEl.innerHTML = buildSubmittedBackListHTML(list);
  } else if (kind === 'expert') {
    const list = getNonCoordinatorExpertSubmissions().filter(s => matchesFilterKey(s, fKey));
    if (titleEl) titleEl.textContent = 'Lịch sử phiếu đánh giá chuyên gia đã gửi';
    bodyEl.innerHTML = buildSubmittedExpertListHTML(list);
  } else {
    const list = getNonCoordinatorForwardSubmissions().filter(s => matchesFilterKey(s, fKey));
    if (titleEl) titleEl.textContent = 'Lịch sử bản dịch xuôi đã gửi';
    bodyEl.innerHTML = buildSubmittedForwardListHTML(list);
  }
}

// ============================================================================
// 10. XUẤT DỮ LIỆU EXCEL (.XLSX) & SAO LƯU JSON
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

async function writeExcelOrCsv(filenameBase, sheetName, allRows, colWidths = []) {
  try {
    const XLSX = await loadSheetJS();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    if (colWidths.length > 0) {
      ws['!cols'] = colWidths.map(w => ({ wch: w }));
    }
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

async function downloadSubmittedForwardExcel(subId) {
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub) return;
  const orderedIds = getOrderedItemIds();
  const sender = getSubmissionDisplayName(sub, 'DichXuoi');
  const metaRows = [
    ['BẢN DỊCH XUÔI ĐÃ GỬI — BACK-PAQ-10', ''],
    ['Người dịch', `${sender}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—'],
    []
  ];
  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'GHI CHÚ'];
  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const snap = (sub.snapshot && sub.snapshot[id]) || {};
    return [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber(snap.text || ''),
      snap.note || ''
    ];
  });
  const safeName = String(sender).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const stamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`BanDichXuoi_${safeName}_${stamp}`, 'BanDichXuoi', [...metaRows, headerRow, ...dataRows], [8, 45, 45, 30]);
}

async function downloadSubmittedBackExcel(subId) {
  const sub = state.backSubmissions.find(s => s.id === subId);
  if (!sub) return;
  const orderedIds = getOrderedItemIds();
  const sender = getSubmissionDisplayName(sub, 'DichNguoc');
  const metaRows = [
    ['BẢN DỊCH NGƯỢC ĐÃ GỬI — BACK-PAQ-10', ''],
    ['Người dịch', `${sender}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—'],
    []
  ];
  const headerRow = ['STT', 'TIẾNG VIỆT', 'TIẾNG ANH', 'GHI CHÚ'];
  const dataRows = orderedIds.map((id, idx) => {
    const snap = (sub.snapshot && sub.snapshot[id]) || {};
    const synPub = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || {};
    return [
      idx + 1,
      stripLeadingNumber(snap.vietnamese || synPub.text || ''),
      stripLeadingNumber(snap.text || ''),
      snap.note || ''
    ];
  });
  const safeName = String(sender).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const stamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`BanDichNguoc_${safeName}_${stamp}`, 'BanDichNguoc', [...metaRows, headerRow, ...dataRows], [8, 45, 45, 30]);
}

async function downloadSubmittedExpertExcel(subId) {
  const sub = state.expertSubmissions.find(s => s.id === subId);
  if (!sub) return;
  const orderedIds = getOrderedItemIds();
  const sender = getSubmissionDisplayName(sub, 'ChuyenGia');
  const metaRows = [
    ['PHIẾU ĐÁNH GIÁ CHUYÊN GIA — BACK-PAQ-10', ''],
    ['Phiên bản đánh giá', sub.synthesisVersionNumber ? `Phiên bản #${sub.synthesisVersionNumber}` : 'Bản dịch xuôi tổng hợp'],
    ['Chuyên gia', `${sender}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
    ['Thời gian gửi', formatSavedTime(sub.serverTimestamp || sub.submittedAt) || '—'],
    []
  ];
  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'MỨC ĐỘ PHÙ HỢP', 'GÓP Ý CHỈNH SỬA'];
  const dataRows = orderedIds.map((id, idx) => {
    const snap = (sub.snapshot && sub.snapshot[id]) || {};
    const rb = getRubricItem(snap.score);
    return [
      idx + 1,
      snap.english || '',
      snap.vietnamese || '',
      rb ? `${rb.score} - ${rb.level}` : '',
      snap.comment || ''
    ];
  });
  const safeName = String(sender).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
  const stamp = (sub.submittedAt || new Date().toISOString()).slice(0, 10);
  await writeExcelOrCsv(`DanhGiaChuyenGia_${safeName}_${stamp}`, 'DanhGiaChuyenGia', [...metaRows, headerRow, ...dataRows], [8, 42, 42, 22, 34]);
}

async function exportSynthesisExcel(versionId = null) {
  const orderedIds = getOrderedItemIds();
  let itemsMap = (state.synthesisDoc && state.synthesisDoc.items) || {};
  let verLabel = 'Bản hiện tại';
  let verTag = '';
  if (versionId) {
    const ver = state.synthesisVersions.find(v => v.id === versionId);
    if (ver && ver.items) {
      itemsMap = ver.items;
      verLabel = `Phiên bản #${ver.versionNumber || ''} (${formatSavedTime(ver.serverTimestamp || ver.createdAt)})`;
      verTag = `_v${ver.versionNumber || ''}`;
    }
  }
  const metaRows = [
    ['BẢN DỊCH XUÔI TỔNG HỢP — BACK-PAQ-10', ''],
    ['Phiên bản', verLabel],
    []
  ];
  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT (TỔNG HỢP)', 'GHI CHÚ'];
  const dataRows = orderedIds.map((id, idx) => {
    const it = state.items[id] || {};
    const entry = itemsMap[id] || {};
    return [
      idx + 1,
      toSentenceCase(stripLeadingNumber(it.source || '')),
      stripLeadingNumber(entry.text || ''),
      entry.note || ''
    ];
  });
  const stamp = new Date().toISOString().slice(0, 10);
  await writeExcelOrCsv(`BanDichXuoiTongHop${verTag}_BackPAQ10_${stamp}`, 'TongHopDichXuoi', [...metaRows, headerRow, ...dataRows], [8, 46, 46, 30]);
}

// Xuất Excel tổng hợp Dịch xuôi (không có cột Nhom)
async function exportCSV() {
  const orderedIds = getOrderedItemIds();
  const latestSubs = getLatestForwardSubPerTranslator();
  const headerRow = ['STT', 'TIẾNG ANH'];
  const colWidths = [8, 44];

  latestSubs.forEach((sub, idx) => {
    const label = getSubmissionDisplayName(sub, `Dịch giả ${idx + 1}`);
    headerRow.push(`TIẾNG VIỆT - ${label}`, `GHI CHÚ - ${label}`);
    colWidths.push(42, 28);
  });

  headerRow.push('BẢN DỊCH XUÔI TỔNG HỢP', 'GHI CHÚ TỔNG HỢP');
  colWidths.push(44, 28);

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const row = [idx + 1, toSentenceCase(stripLeadingNumber(item.source || ''))];
    latestSubs.forEach(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      row.push(stripLeadingNumber(snap.text || ''), snap.note || '');
    });
    const synEntry = getSavedSynthesisEntry(id);
    row.push(stripLeadingNumber(synEntry.text || ''), synEntry.note || '');
    return row;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  await writeExcelOrCsv(`TongHop_DichXuoi_BackPAQ10_${stamp}`, 'TongHopDichXuoi', [headerRow, ...dataRows], colWidths);
}

// Xuất Excel tổng hợp Dịch ngược (đối chiếu Tiếng Anh gốc — Tiếng Việt tổng hợp — Dịch ngược)
async function exportBackSummaryExcel() {
  const orderedIds = getOrderedItemIds();
  const latestSubs = getLatestBackSubPerTranslator();
  const headerRow = ['STT', 'TIẾNG ANH GỐC', 'TIẾNG VIỆT TỔNG HỢP'];
  const colWidths = [8, 42, 42];

  latestSubs.forEach((sub, idx) => {
    const label = getSubmissionDisplayName(sub, `Dịch giả ngược ${idx + 1}`);
    headerRow.push(`DỊCH NGƯỢC - ${label}`, `GHI CHÚ - ${label}`);
    colWidths.push(42, 28);
  });

  const dataRows = orderedIds.map((id, idx) => {
    const item = state.items[id] || {};
    const synPub = (state.synthesisDoc && state.synthesisDoc.publishedToBackItems && state.synthesisDoc.publishedToBackItems[id]) || {};
    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      stripLeadingNumber(synPub.text || '')
    ];
    latestSubs.forEach(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      row.push(stripLeadingNumber(snap.text || ''), snap.note || '');
    });
    return row;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  await writeExcelOrCsv(`TongHop_DichNguoc_BackPAQ10_${stamp}`, 'TongHopDichNguoc', [headerRow, ...dataRows], colWidths);
}

// Xuất Excel tổng hợp Đánh giá chuyên gia (chỉ tính các phiếu cùng phiên bản tổng hợp mới nhất)
async function exportExpertSummaryExcel() {
  const verInfo = getLatestSynthesisVersionInfo();
  if (!verInfo) {
    showToast('Chưa có Bản dịch xuôi tổng hợp nào được đồng bộ sang Hội đồng chuyên gia.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const latestSubs = getLatestExpertSubPerMember();
  const versionLabel = getLatestSynthesisVersionLabel(verInfo);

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
    const synItem = (verInfo.publishedItems && verInfo.publishedItems[id]) ? verInfo.publishedItems[id] : null;
    const viText = stripLeadingNumber((synItem && synItem.text) || '');

    const evals = latestSubs.map(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || {};
      return {
        score: Number(snap.score || 0),
        comment: String(snap.comment || '').trim()
      };
    });

    const validScores = evals.filter(e => e.score >= 1 && e.score <= 4);
    let itemAvg = '';
    let itemIcvi = '';
    let agreeStr = '';

    if (validScores.length > 0) {
      const sum = validScores.reduce((s, e) => s + e.score, 0);
      totalScoreSum += sum;
      totalScoreCount += validScores.length;
      itemAvg = Number((sum / validScores.length).toFixed(2));

      const agreeCnt = validScores.filter(e => e.score >= 3).length;
      const icvi = agreeCnt / validScores.length;
      icviValues.push(icvi);
      itemIcvi = Number(icvi.toFixed(2));
      agreeStr = `${agreeCnt}/${validScores.length}`;
    }

    const row = [
      idx + 1,
      toSentenceCase(stripLeadingNumber(item.source || '')),
      viText,
      itemAvg,
      itemIcvi,
      agreeStr
    ];

    evals.forEach(e => {
      const rb = getRubricItem(e.score);
      row.push(rb ? `${rb.score} - ${rb.level}` : '', e.comment || '');
    });

    return row;
  });

  const overallAvgNum = totalScoreCount > 0 ? Number((totalScoreSum / totalScoreCount).toFixed(2)) : '';
  const sCviAveNum = icviValues.length > 0
    ? Number((icviValues.reduce((s, v) => s + v, 0) / icviValues.length).toFixed(2))
    : '';

  const metaRows = [
    ['TỔNG HỢP ĐÁNH GIÁ HỘI ĐỒNG CHUYÊN GIA — BACK-PAQ-10', ''],
    ['Phiên bản tổng hợp được đánh giá', versionLabel],
    ['Số chuyên gia đã gửi phiếu (cùng phiên bản)', latestSubs.length],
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
  const verTag = verInfo.versionNumber ? `_v${verInfo.versionNumber}` : '';
  await writeExcelOrCsv(
    `TongHop_DanhGiaChuyenGia${verTag}_BackPAQ10_${stamp}`,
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
    synthesis: state.synthesisDoc,
    synthesisVersions: state.synthesisVersions,
    forwardDrafts: state.forwardDraftsByUser,
    backDrafts: state.backDraftsByUser,
    expertDrafts: state.expertDraftsByUser,
    forwardSubmissions: state.forwardSubmissions,
    backSubmissions: state.backSubmissions,
    expertSubmissions: state.expertSubmissions
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BackPAQ10_Backup_${new Date().toISOString().slice(0, 10)}.json`;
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
  setForwardSubFilter,
  setBackSubFilter,
  setExpertSubFilter,
  setSynthesisMode,
  exitSynthesisEditMode,
  setSynthesisFilter,
  updateSynthesisField,
  flushAutoSaveSynthesis,
  copyTranslatorItemToSynthesis,
  confirmPrefillSynthesisFromSelect,
  confirmSyncSynthesis,
  restoreSynthesisVersion,
  autoResizeTextarea,
  focusCellTextarea,
  openAccountViewModal,
  openModal,
  closeModal,
  openOriginalPreviewModal,
  openSubmittedModal,
  downloadSubmittedForwardExcel,
  downloadSubmittedBackExcel,
  downloadSubmittedExpertExcel,
  exportSynthesisExcel,
  exportCSV,
  exportBackSummaryExcel,
  exportExpertSummaryExcel,
  exportJSON
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCoordinatorAuth);
} else {
  initCoordinatorAuth();
}
