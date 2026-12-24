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
  getDocs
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

const ROLE_LABELS = {
  coordinator: 'Điều phối viên',
  forward: 'Người dịch'
};

const COORDINATOR_TABS = ['overview', 'submissions', 'accounts'];
const TAB_META = {
  overview: { label: 'Tổng quan Dịch xuôi' },
  submissions: { label: 'Bản dịch đã gửi' },
  accounts: { label: 'Quản lý Tài khoản' }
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
let currentSubmittedModalFilterKey = 'ALL';
let submissionsTabFilterKey = 'ALL';
let sheetJsPromise = null;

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
  activeTab: 'overview',
  accounts: [],
  items: createEmptyItemsMap(),
  forwardDraftsByUser: {},
  forwardSubmissions: []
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
function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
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
  return [...list].sort((a, b) => {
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
  if (!sub) return 'Người dịch';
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
  return formatFullNameWithDegree(baseName, degree) || sub.submittedByEmail || 'Người dịch';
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
  } else if (matched.role !== 'coordinator' || matched.authUid !== user.uid) {
    matched.role = 'coordinator';
    matched.authUid = user.uid;
    matched.profileCompleted = true;
    await setDoc(getAccountDoc(matched.id), {
      role: 'coordinator',
      authUid: user.uid,
      profileCompleted: true
    }, { merge: true });
  }

  state.accounts = sortAccountsList(allAccounts);
  state.currentUser = matched;
  state.activeTab = 'overview';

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
        renderCoordinatorPage();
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
      if (state.currentUser) renderCoordinatorPage();
    },
    (err) => console.error('Items snapshot error:', err)
  );

  // 3. Lắng nghe toàn bộ bản nháp dịch xuôi
  const unsubDrafts = onSnapshot(
    getForwardDraftsCol(),
    (snap) => {
      const map = {};
      snap.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.forwardDraftsByUser = map;
      if (state.currentUser) renderCoordinatorPage();
    },
    (err) => console.error('Forward drafts snapshot error:', err)
  );

  // 4. Lắng nghe toàn bộ lịch sử các bản dịch xuôi đã gửi
  const unsubHistory = onSnapshot(
    getSubmissionHistoryCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => {
        const rec = { id: d.id, ...d.data() };
        const rk = String(rec.roleKey || '').trim().toLowerCase();
        if (!rk || rk === 'forward' || rk === 't1' || rk === 't2') {
          list.push(rec);
        }
      });
      list.sort((a, b) => getTimestampMs(b.serverTimestamp || b.submittedAt) - getTimestampMs(a.serverTimestamp || a.submittedAt));
      state.forwardSubmissions = list;
      if (state.currentUser) {
        renderCoordinatorPage();
        const modal = document.getElementById('submitted-preview-modal');
        if (modal && !modal.classList.contains('hidden')) {
          renderSubmittedModalContent();
        }
      }
    },
    (err) => console.error('Submission history snapshot error:', err)
  );

  activeUnsubscribers = [unsubAccounts, unsubItems, unsubDrafts, unsubHistory];
}

async function handleLogout() {
  stopRealtimeListeners();
  state.currentUser = null;
  state.accounts = [];
  state.forwardDraftsByUser = {};
  state.forwardSubmissions = [];
  try {
    if (auth) await signOut(auth);
  } catch (err) {
    console.error('Sign out error:', err);
  }
  showLoginScreen();
  showToast('Đã đăng xuất khỏi tài khoản.', 'info');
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
  const roleKey = isAllowedCoordinatorEmail(acc.email) ? 'coordinator' : 'forward';
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || '—';
  };
  setText('view-acc-name', formatFullNameWithDegree(acc.name, acc.degree) || acc.name || '—');
  setText('view-acc-role', ROLE_LABELS[roleKey]);
  setText('view-acc-degree', acc.degree || 'Chưa cập nhật');
  setText('view-acc-specialty', acc.specialty || 'Chưa cập nhật');
  setText('view-acc-org', acc.org || 'Chưa cập nhật');
  setText('view-acc-email', acc.email || '—');
  openModal('account-view-modal');
}

function copyInviteInfo(accId) {
  const acc = state.accounts.find(a => a.id === accId);
  if (!acc) return;
  const roleLabel = isAllowedCoordinatorEmail(acc.email) ? ROLE_LABELS.coordinator : ROLE_LABELS.forward;
  const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
  const text = `Mời tham gia Chuyển ngữ - Back Pain Attitudes Questionnaire\n- Chuyên gia: ${displayName}\n- Vai trò: ${roleLabel}\n- Email Google đăng nhập: ${acc.email}\n(Vui lòng mở đường dẫn trang làm việc và bấm "Đăng nhập bằng Google" bằng đúng địa chỉ Email trên)`;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (_) {}
  document.body.removeChild(ta);
  showToast(`Đã sao chép thông tin mời cho ${displayName}.`, 'success');
}

// ============================================================================
// 6. TÍNH TOÁN TIẾN ĐỘ NGƯỜI DỊCH & LỌC BẢN ĐÃ GỬI
// ============================================================================
function getTranslatorDraftProgress(acc) {
  const ids = getOrderedItemIds();
  const total = ids.length;
  const accEmail = String(acc.email || '').trim().toLowerCase();

  let draftDoc = state.forwardDraftsByUser[acc.id] || (acc.authUid && state.forwardDraftsByUser[acc.authUid]);
  if (!draftDoc && accEmail) {
    draftDoc = Object.values(state.forwardDraftsByUser).find(
      d => String(d.translatorEmail || '').trim().toLowerCase() === accEmail
    );
  }

  const itemsMap = (draftDoc && draftDoc.items) || {};
  const completed = ids.filter(id => (itemsMap[id] && itemsMap[id].text || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percent, updatedAt: (draftDoc && draftDoc.updatedAt) || '' };
}

function getSubmissionsForAccount(acc) {
  const accEmail = String(acc.email || '').trim().toLowerCase();
  return state.forwardSubmissions.filter(sub => {
    const subEmail = String(sub.submittedByEmail || '').trim().toLowerCase();
    return (
      (acc.id && (sub.translatorKey === acc.id || sub.submittedByUid === acc.id)) ||
      (acc.authUid && (sub.submittedByUid === acc.authUid || sub.translatorKey === acc.authUid)) ||
      (accEmail && subEmail === accEmail)
    );
  });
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
// 7. RENDER GIAO DIỆN ĐIỀU PHỐI VIÊN (3 TAB + SIDEBAR)
// ============================================================================
function setActiveTab(tab) {
  if (!COORDINATOR_TABS.includes(tab)) return;
  state.activeTab = tab;
  renderCoordinatorPage();
}

function switchSubmissionsTabFilter(filterKey) {
  submissionsTabFilterKey = filterKey || 'ALL';
  renderCoordinatorPage();
}

function renderCoordinatorPage() {
  if (!state.currentUser) return;

  const tabsEl = document.getElementById('sidebar-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = COORDINATOR_TABS.map(t => {
      const active = state.activeTab === t;
      return `
        <button type="button" onclick="setActiveTab('${t}')" class="w-full text-left px-3 py-2 text-sm font-semibold rounded-xl transition ${
          active ? 'bg-sky-500 text-white shadow-sm' : 'text-sky-900 hover:bg-sky-50'
        }">
          ${TAB_META[t].label}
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
      <button type="button" onclick="openSubmittedModal('ALL')" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 transition">
        Xem các bản đã gửi (${state.forwardSubmissions.length})
      </button>
      <button type="button" onclick="openExportModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
        Xuất dữ liệu
      </button>
    `;
  }

  const main = document.getElementById('app-content');
  if (!main) return;

  if (state.activeTab === 'overview') main.innerHTML = renderOverviewTab();
  else if (state.activeTab === 'submissions') main.innerHTML = renderSubmissionsTab();
  else if (state.activeTab === 'accounts') main.innerHTML = renderAccountsTab();
}

function renderOverviewTab() {
  const translators = state.accounts.filter(a => !isAllowedCoordinatorEmail(a.email));
  const submittedTranslatorCount = translators.filter(a => getSubmissionsForAccount(a).length > 0).length;
  const totalSubmissions = state.forwardSubmissions.length;

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">Tổng quan Dịch xuôi</h2>
          <span class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${submittedTranslatorCount}/${translators.length} người dịch đã gửi
          </span>
        </div>
        <button type="button" onclick="exportCSV()" class="px-4 py-2 text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition">
          Xuất bảng tổng hợp Excel
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white rounded-2xl p-5 border border-sky-200 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Người dịch tham gia</div>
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
          <h3 class="text-sm font-bold text-sky-950 uppercase tracking-wider">Tiến độ từng người dịch</h3>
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
                    <button type="button" onclick="openSubmittedModal('${escapeAttr(acc.id)}')" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition">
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
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">Bản dịch đã gửi</h2>
          <span class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${state.forwardSubmissions.length} bản
          </span>
        </div>
        <button type="button" onclick="exportCSV()" class="px-4 py-2 text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition">
          Xuất bảng tổng hợp Excel
        </button>
      </div>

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

function renderAccountsTab() {
  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl px-5 py-3.5 border border-sky-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg font-bold text-sky-950">Quản lý Tài khoản</h2>
          <span class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${state.accounts.length} tài khoản
          </span>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
        ${state.accounts.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có người dịch nào đăng nhập vào hệ thống.
          </div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs sm:text-sm uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-4 py-3 align-middle">Họ và tên</th>
                  <th class="border-r border-sky-200 px-4 py-3 align-middle">Vai trò</th>
                  <th class="border-r border-sky-200 px-4 py-3 align-middle">Email Google</th>
                  <th class="px-4 py-3 text-right align-middle">Thao tác</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-sky-200 text-sm">
                ${state.accounts.map(acc => {
                  const isCoord = isAllowedCoordinatorEmail(acc.email);
                  const roleLabel = isCoord ? ROLE_LABELS.coordinator : ROLE_LABELS.forward;
                  const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
                  return `
                    <tr class="hover:bg-sky-50/40 transition">
                      <td class="border-r border-sky-200 px-4 py-3 align-middle">
                        <div class="font-bold text-sky-950">${escapeHtml(displayName)}</div>
                        ${(acc.specialty || acc.org) ? `<div class="text-xs text-slate-500">${escapeHtml([acc.specialty, acc.org].filter(Boolean).join(' • '))}</div>` : ''}
                      </td>
                      <td class="border-r border-sky-200 px-4 py-3 align-middle">
                        <span class="inline-block px-2.5 py-1 rounded-lg font-semibold text-xs ${
                          isCoord ? 'bg-sky-600 text-white' : 'bg-amber-100 text-amber-900'
                        }">
                          ${roleLabel}
                        </span>
                      </td>
                      <td class="border-r border-sky-200 px-4 py-3 align-middle font-mono text-slate-700 text-xs">${escapeHtml(acc.email || '')}</td>
                      <td class="px-4 py-3 align-middle text-right whitespace-nowrap space-x-1.5">
                        <button type="button" onclick="openAccountViewModal('${escapeAttr(acc.id)}')" class="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition">
                          Xem thông tin
                        </button>
                        <button type="button" onclick="copyInviteInfo('${escapeAttr(acc.id)}')" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition">
                          Sao chép mời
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

function buildSubmittedListHTML(submissionsList) {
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

function renderSubmittedModalContent() {
  const titleEl = document.getElementById('submitted-preview-modal-title');
  const bodyEl = document.getElementById('submitted-preview-modal-body');
  if (!bodyEl) return;
  if (titleEl) titleEl.textContent = 'Lịch sử các bản dịch xuôi đã gửi';

  const uniqueTranslators = getUniqueSubmittedTranslators();
  const filtered = currentSubmittedModalFilterKey === 'ALL'
    ? state.forwardSubmissions
    : state.forwardSubmissions.filter(s => matchesSubmissionFilter(s, currentSubmittedModalFilterKey));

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

function openSubmittedModal(filterKey = 'ALL') {
  currentSubmittedModalFilterKey = filterKey || 'ALL';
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

function exportJSON() {
  const payload = {
    exportedAt: new Date().toISOString(),
    accounts: state.accounts,
    items: state.items,
    forwardDraftsByUser: state.forwardDraftsByUser,
    forwardSubmissions: state.forwardSubmissions
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SaoLuu_DichXuoi_BackPAQ10_${new Date().toISOString().slice(0, 10)}.json`;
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
  setActiveTab,
  openProfileEditModal,
  handleProfileEditSubmit,
  openAccountViewModal,
  copyInviteInfo,
  openModal,
  closeModal,
  openExportModal,
  openOriginalPreviewModal,
  openSubmittedModal,
  switchSubmittedModalFilter,
  switchSubmissionsTabFilter,
  downloadSubmittedTranslationExcel,
  exportJSON,
  exportCSV
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCoordinatorAuth);
} else {
  initCoordinatorAuth();
}
