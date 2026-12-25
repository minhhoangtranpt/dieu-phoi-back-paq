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

const COORDINATOR_TABS = ['overview', 'submissions', 'synthesis', 'accounts'];
const TAB_META = {
  overview: { label: 'Tổng quan Dịch xuôi' },
  submissions: { label: 'Bản dịch đã gửi' },
  synthesis: { label: 'Bản dịch xuôi tổng hợp' },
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
let synthesisAutoSaveTimer = null;
let isSynthesisAutoSaving = false;
let hasQueuedSynthesisAutoSave = false;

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
  synthesisFilter: 'ALL',
  accounts: [],
  items: createEmptyItemsMap(),
  forwardDraftsByUser: {},
  forwardSubmissions: [],
  synthesisDoc: null,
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
function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
}
function getForwardSynthesisDoc() {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_meta', 'forward_synthesis');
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

  // 3. Lắng nghe toàn bộ bản nháp dịch xuôi
  const unsubDrafts = onSnapshot(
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
        smartRefreshCoordinatorUI();
        const modal = document.getElementById('submitted-preview-modal');
        if (modal && !modal.classList.contains('hidden')) {
          renderSubmittedModalContent();
        }
      }
    },
    (err) => console.error('Submission history snapshot error:', err)
  );

  // 5. Lắng nghe Bản dịch xuôi tổng hợp
  const unsubSynthesis = onSnapshot(
    getForwardSynthesisDoc(),
    (snap) => {
      state.synthesisDoc = snap.exists() ? (snap.data() || null) : null;
      if (state.currentUser) smartRefreshCoordinatorUI();
    },
    (err) => console.error('Forward synthesis snapshot error:', err)
  );

  activeUnsubscribers = [unsubAccounts, unsubItems, unsubDrafts, unsubHistory, unsubSynthesis];
}

function smartRefreshCoordinatorUI() {
  const activeEl = document.activeElement;
  const isTypingInSynthesis =
    state.activeTab === 'synthesis' &&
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
  state.forwardSubmissions = [];
  state.synthesisDoc = null;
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
// 6B. LOGIC BẢN DỊCH XUÔI TỔNG HỢP (TỰ SỬA THỦ CÔNG & ĐƯA SANG TRANG CHUYÊN GIA)
// ============================================================================
function getSavedSynthesisEntry(itemId) {
  const docData = state.synthesisDoc;
  if (docData && docData.draftItems && docData.draftItems[itemId]) {
    return docData.draftItems[itemId];
  }
  if (docData && docData.publishedItems && docData.publishedItems[itemId]) {
    return docData.publishedItems[itemId];
  }
  if (docData && docData.publishedToBackItems && docData.publishedToBackItems[itemId]) {
    return docData.publishedToBackItems[itemId];
  }
  const item = state.items[itemId] || {};
  return {
    text: item.t12 || '',
    note: item.t12Note || '',
    updatedAt: item.t12UpdatedAt || ''
  };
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
  const docData = state.synthesisDoc;
  if (!docData || !docData.publishedToExpert || !docData.publishedItems) return false;
  return getOrderedItemIds().some(id => {
    const curText = String(getSynthesisFieldValue(id, 'text') || '').trim();
    const pubText = String((docData.publishedItems[id] && docData.publishedItems[id].text) || '').trim();
    return curText !== pubText;
  });
}

function hasUnpublishedSynthesisToBackChanges() {
  const docData = state.synthesisDoc;
  if (!docData || !docData.publishedToBack || !docData.publishedToBackItems) return false;
  return getOrderedItemIds().some(id => {
    const curText = String(getSynthesisFieldValue(id, 'text') || '').trim();
    const pubText = String((docData.publishedToBackItems[id] && docData.publishedToBackItems[id].text) || '').trim();
    return curText !== pubText;
  });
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
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const unfinished = total - completed;

  const badge = document.getElementById('synthesis-progress-badge');
  if (badge) badge.textContent = `${completed}/${total} (${percent}%)`;

  const cntAll = document.getElementById('syn-filter-all');
  if (cntAll) cntAll.textContent = String(total);
  const cntUnf = document.getElementById('syn-filter-unfinished');
  if (cntUnf) cntUnf.textContent = String(unfinished);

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
  const draftItemsPatch = {};
  const sentSnapshot = {};

  dirtyIds.forEach(id => {
    const prev = getSavedSynthesisEntry(id);
    const draft = state.synthesisLocalDrafts[id] || {};
    draftItemsPatch[id] = {
      text: 'text' in draft ? draft.text : (prev.text || ''),
      note: 'note' in draft ? draft.note : (prev.note || ''),
      updatedAt: nowIso
    };
    sentSnapshot[id] = { ...draft };
  });

  const editorName = formatFullNameWithDegree(
    state.currentUser && state.currentUser.name,
    state.currentUser && state.currentUser.degree
  ) || (state.currentUser && state.currentUser.email) || 'Điều phối viên';

  const payload = {
    updatedAt: nowIso,
    updatedBy: editorName,
    updatedByEmail: getUserEmail(fbUser) || (state.currentUser && state.currentUser.email) || '',
    draftItems: draftItemsPatch
  };

  try {
    await setDoc(getForwardSynthesisDoc(), payload, { merge: true });
    if (!state.synthesisDoc) state.synthesisDoc = {};
    if (!state.synthesisDoc.draftItems) state.synthesisDoc.draftItems = {};
    Object.assign(state.synthesisDoc.draftItems, draftItemsPatch);
    state.synthesisDoc.updatedAt = nowIso;

    Object.entries(sentSnapshot).forEach(([id, sentDraft]) => {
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
  if (ta && document.activeElement !== ta) {
    ta.focus();
  }
}

function setSynthesisFilter(mode) {
  state.synthesisFilter = mode || 'ALL';
  renderCoordinatorPage();
}

function copyTranslatorItemToSynthesis(itemId, subId) {
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub || !sub.snapshot || !sub.snapshot[itemId]) {
    showToast('Không tìm thấy nội dung bản dịch để sao chép.', 'error');
    return;
  }
  const textVal = stripLeadingNumber(sub.snapshot[itemId].text || '');
  if (!textVal.trim()) {
    showToast('Mục này trong bản đã gửi đang trống.', 'error');
    return;
  }

  updateSynthesisField(itemId, 'text', textVal);
  const ta = document.getElementById(`syn-text-${itemId}`);
  if (ta) {
    ta.value = textVal;
    autoResizeTextarea(ta);
  }
  flushAutoSaveSynthesis();
  showToast('Đã chọn nội dung sang Bản dịch xuôi tổng hợp.', 'success');
}

function confirmPrefillSynthesisFromSelect() {
  const sel = document.getElementById('syn-prefill-select');
  const subId = sel ? sel.value : '';
  if (!subId) {
    showToast('Vui lòng chọn một bản dịch đã gửi để nạp.', 'error');
    return;
  }
  const sub = state.forwardSubmissions.find(s => s.id === subId);
  if (!sub || !sub.snapshot) {
    showToast('Không tìm thấy bản dịch đã chọn.', 'error');
    return;
  }

  const senderLabel = getSubmissionDisplayName(sub);
  openConfirmDialog(
    'Nạp bản dịch vào Bản dịch xuôi tổng hợp',
    `Bạn có chắc chắn muốn nạp toàn bộ nội dung từ bản đã gửi của "${senderLabel}" vào Bản dịch xuôi tổng hợp?\nSau khi nạp, bạn vẫn có thể tự chỉnh sửa thủ công từng mục.`,
    async () => {
      const orderedIds = getOrderedItemIds();
      orderedIds.forEach(id => {
        const snap = sub.snapshot[id] || {};
        const txt = stripLeadingNumber(snap.text || '');
        const nt = snap.note || '';
        if (!state.synthesisLocalDrafts[id]) state.synthesisLocalDrafts[id] = {};
        state.synthesisLocalDrafts[id].text = txt;
        state.synthesisLocalDrafts[id].note = nt;
      });
      await flushAutoSaveSynthesis();
      renderCoordinatorPage();
      showToast(`Đã nạp bản dịch của ${senderLabel} vào Bản dịch xuôi tổng hợp.`, 'success');
    }
  );
}

function confirmPublishSynthesisToExpert() {
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;

  if (completed === 0) {
    showToast('Bản dịch xuôi tổng hợp đang trống. Vui lòng nhập hoặc chọn ít nhất 1 mục trước khi đưa sang trang Chuyên gia.', 'error');
    return;
  }

  const isRepublish = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToExpert);
  const missingNote = completed < total
    ? `\n(Lưu ý: Hiện mới điền ${completed}/${total} mục, còn ${total - completed} mục chưa có nội dung Tiếng Việt.)`
    : `\nĐã hoàn thành đầy đủ ${completed}/${total} mục.`;

  openConfirmDialog(
    isRepublish ? 'Cập nhật Bản dịch xuôi tổng hợp sang trang Chuyên gia' : 'Đưa Bản dịch xuôi tổng hợp sang trang Chuyên gia',
    `Bản dịch xuôi tổng hợp hiện tại sẽ được hiển thị ngay trên trang Hội đồng chuyên gia để các chuyên gia đánh giá.${missingNote}\nBạn có chắc chắn muốn thực hiện?`,
    async () => {
      try {
        clearTimeout(synthesisAutoSaveTimer);
        const nowIso = new Date().toISOString();
        const publishedItems = {};

        orderedIds.forEach(id => {
          const textVal = String(getSynthesisFieldValue(id, 'text') || '').trim();
          const noteVal = String(getSynthesisFieldValue(id, 'note') || '').trim();
          publishedItems[id] = {
            text: textVal,
            note: noteVal,
            updatedAt: nowIso
          };
        });

        const publisherName = formatFullNameWithDegree(
          state.currentUser && state.currentUser.name,
          state.currentUser && state.currentUser.degree
        ) || (state.currentUser && state.currentUser.email) || 'Điều phối viên';

        const payload = {
          draftItems: publishedItems,
          publishedItems,
          publishedToExpert: true,
          publishedAt: nowIso,
          publishedBy: publisherName,
          publishedByEmail: getUserEmail(fbUser) || (state.currentUser && state.currentUser.email) || '',
          updatedAt: nowIso,
          updatedBy: publisherName,
          completedCount: completed,
          totalCount: total
        };

        await setDoc(getForwardSynthesisDoc(), payload, { merge: true });

        // Đồng bộ song song trường t12 trong beaton_items để tương thích dữ liệu
        await Promise.all(
          orderedIds.map(id =>
            setDoc(
              getItemDoc(id),
              {
                t12: publishedItems[id].text,
                t12Note: publishedItems[id].note,
                t12UpdatedAt: nowIso
              },
              { merge: true }
            ).catch(() => {})
          )
        );

        state.synthesisDoc = { ...(state.synthesisDoc || {}), ...payload };
        state.synthesisLocalDrafts = {};
        renderCoordinatorPage();
        showToast('Đã đưa Bản dịch xuôi tổng hợp sang trang Hội đồng chuyên gia thành công!', 'success');
      } catch (err) {
        console.error('Publish synthesis error:', err);
        showToast('Lỗi khi đưa Bản dịch xuôi tổng hợp sang trang Chuyên gia.', 'error');
      }
    }
  );
}

function confirmPublishSynthesisToBack() {
  if (!isCloudReady()) {
    showToast('Chưa kết nối máy chủ dữ liệu.', 'error');
    return;
  }

  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;

  if (completed === 0) {
    showToast('Bản dịch xuôi tổng hợp đang trống. Vui lòng nhập hoặc chọn ít nhất 1 mục trước khi đưa sang trang Dịch ngược.', 'error');
    return;
  }

  const isRepublish = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToBack);
  const missingNote = completed < total
    ? `\n(Lưu ý: Hiện mới điền ${completed}/${total} mục, còn ${total - completed} mục chưa có nội dung Tiếng Việt.)`
    : `\nĐã hoàn thành đầy đủ ${completed}/${total} mục.`;

  openConfirmDialog(
    isRepublish ? 'Cập nhật Bản dịch xuôi tổng hợp sang trang Dịch ngược' : 'Đưa Bản dịch xuôi tổng hợp sang trang Dịch ngược',
    `Bản dịch xuôi tổng hợp hiện tại sẽ được hiển thị ngay trên trang Dịch ngược để người dịch ngược chuyển ngữ sang Tiếng Anh.${missingNote}\nBạn có chắc chắn muốn thực hiện?`,
    async () => {
      try {
        clearTimeout(synthesisAutoSaveTimer);
        const nowIso = new Date().toISOString();
        const publishedToBackItems = {};

        orderedIds.forEach(id => {
          const textVal = String(getSynthesisFieldValue(id, 'text') || '').trim();
          const noteVal = String(getSynthesisFieldValue(id, 'note') || '').trim();
          publishedToBackItems[id] = {
            text: textVal,
            note: noteVal,
            updatedAt: nowIso
          };
        });

        const publisherName = formatFullNameWithDegree(
          state.currentUser && state.currentUser.name,
          state.currentUser && state.currentUser.degree
        ) || (state.currentUser && state.currentUser.email) || 'Điều phối viên';

        const payload = {
          draftItems: publishedToBackItems,
          publishedToBackItems,
          publishedToBack: true,
          publishedToBackAt: nowIso,
          publishedToBackBy: publisherName,
          publishedToBackByEmail: getUserEmail(fbUser) || (state.currentUser && state.currentUser.email) || '',
          updatedAt: nowIso,
          updatedBy: publisherName,
          backCompletedCount: completed,
          totalCount: total
        };

        await setDoc(getForwardSynthesisDoc(), payload, { merge: true });

        // Đồng bộ song song trường t12 trong beaton_items để tương thích dữ liệu
        await Promise.all(
          orderedIds.map(id =>
            setDoc(
              getItemDoc(id),
              {
                t12: publishedToBackItems[id].text,
                t12Note: publishedToBackItems[id].note,
                t12UpdatedAt: nowIso
              },
              { merge: true }
            ).catch(() => {})
          )
        );

        state.synthesisDoc = { ...(state.synthesisDoc || {}), ...payload };
        state.synthesisLocalDrafts = {};
        renderCoordinatorPage();
        showToast('Đã đưa Bản dịch xuôi tổng hợp sang trang Dịch ngược thành công!', 'success');
      } catch (err) {
        console.error('Publish synthesis to back error:', err);
        showToast('Lỗi khi đưa Bản dịch xuôi tổng hợp sang trang Dịch ngược.', 'error');
      }
    }
  );
}

async function exportSynthesisExcel() {
  const orderedIds = getOrderedItemIds();
  const isPublished = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToExpert);
  const pubTime = isPublished && state.synthesisDoc.publishedAt
    ? formatSavedTime(state.synthesisDoc.publishedAt)
    : 'Chưa đưa sang trang Chuyên gia';
  const isPublishedToBack = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToBack);
  const pubBackTime = isPublishedToBack && state.synthesisDoc.publishedToBackAt
    ? formatSavedTime(state.synthesisDoc.publishedToBackAt)
    : 'Chưa đưa sang trang Dịch ngược';

  const metaRows = [
    ['BẢN DỊCH XUÔI TỔNG HỢP BACK-PAQ-10', ''],
    ['Trạng thái gửi Chuyên gia', isPublished ? `Đã đưa sang trang Chuyên gia (${pubTime})` : 'Chưa đưa sang trang Chuyên gia'],
    ['Trạng thái gửi Dịch ngược', isPublishedToBack ? `Đã đưa sang trang Dịch ngược (${pubBackTime})` : 'Chưa đưa sang trang Dịch ngược'],
    ['Ngày xuất tệp', new Date().toLocaleString('vi-VN')]
  ];

  const headerRow = ['STT', 'TIẾNG ANH', 'TIẾNG VIỆT', 'GHI CHÚ'];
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
// 7. RENDER GIAO DIỆN ĐIỀU PHỐI VIÊN (4 TAB + SIDEBAR)
// ============================================================================
function setActiveTab(tab) {
  if (!COORDINATOR_TABS.includes(tab)) return;
  if (state.activeTab === 'synthesis' && tab !== 'synthesis') {
    flushAutoSaveSynthesis();
  }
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
  else if (state.activeTab === 'synthesis') {
    main.innerHTML = renderSynthesisTab();
    requestAnimationFrame(() => {
      document.querySelectorAll('#app-content textarea[data-bind-synthesis]').forEach(autoResizeTextarea);
    });
  } else if (state.activeTab === 'accounts') main.innerHTML = renderAccountsTab();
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

function renderSynthesisTab() {
  const orderedIds = getOrderedItemIds();
  const total = orderedIds.length;
  const completed = orderedIds.filter(id => (getSynthesisFieldValue(id, 'text') || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const unfinishedCount = total - completed;
  const translators = getUniqueSubmittedTranslators();

  const isPublished = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToExpert);
  const publishedTime = isPublished && state.synthesisDoc.publishedAt
    ? formatSavedTime(state.synthesisDoc.publishedAt)
    : '';
  const hasPendingChanges = isPublished && hasUnpublishedSynthesisChanges();

  const isPublishedToBack = Boolean(state.synthesisDoc && state.synthesisDoc.publishedToBack);
  const publishedToBackTime = isPublishedToBack && state.synthesisDoc.publishedToBackAt
    ? formatSavedTime(state.synthesisDoc.publishedToBackAt)
    : '';
  const hasPendingBackChanges = isPublishedToBack && hasUnpublishedSynthesisToBackChanges();

  const filteredIds = orderedIds.filter(id => {
    if (state.synthesisFilter === 'UNFINISHED') {
      return !(getSynthesisFieldValue(id, 'text') || '').trim();
    }
    return true;
  });

  const publishStatusBadge = !isPublished
    ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa đưa sang Chuyên gia</span>`
    : (hasPendingChanges
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Có sửa chưa cập nhật Chuyên gia</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đưa sang Chuyên gia (${publishedTime})</span>`);

  const publishBackStatusBadge = !isPublishedToBack
    ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Chưa đưa sang Dịch ngược</span>`
    : (hasPendingBackChanges
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">Có sửa chưa cập nhật Dịch ngược</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-50 text-sky-800 border border-sky-200">✓ Đã đưa sang Dịch ngược (${publishedToBackTime})</span>`);

  const rowsHtml = filteredIds.map(id => {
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
          <h2 class="text-lg font-bold text-sky-950">Bản dịch xuôi tổng hợp</h2>
          <span id="synthesis-progress-badge" class="px-2.5 py-0.5 text-sm font-bold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            ${completed}/${total} (${percent}%)
          </span>
          <span id="synthesis-auto-save-status" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Đã tự động lưu</span>
          </span>
          ${publishStatusBadge}
          ${publishBackStatusBadge}
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" onclick="exportSynthesisExcel()" class="px-3.5 py-2 text-sm font-semibold rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 shadow-sm transition">
            Xuất Excel
          </button>
          <button
            type="button"
            onclick="confirmPublishSynthesisToBack()"
            class="px-4 py-2 text-sm font-bold rounded-xl bg-sky-600 hover:bg-sky-700 text-white shadow-sm transition"
          >
            ${isPublishedToBack ? 'Cập nhật sang trang Dịch ngược' : 'Đưa sang trang Dịch ngược'}
          </button>
          <button
            type="button"
            onclick="confirmPublishSynthesisToExpert()"
            class="px-4 py-2 text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition"
          >
            ${isPublished ? 'Cập nhật sang trang Chuyên gia' : 'Đưa sang trang Chuyên gia'}
          </button>
        </div>
      </div>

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

        ${translators.length > 0 ? `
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
      ` : `
        <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full border-collapse table-fixed min-w-[880px]">
              <thead>
                <tr class="bg-sky-100/80 text-sky-950 border-b border-sky-200 text-xs sm:text-sm uppercase tracking-wider font-bold">
                  <th class="border-r border-sky-200 px-2 py-3 text-center align-middle w-14">STT</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[24%]">TIẾNG ANH</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[27%]">BẢN DỊCH ĐÃ GỬI</th>
                  <th class="border-r border-sky-200 px-3 py-3 text-left align-middle w-[28%]">TIẾNG VIỆT (TỔNG HỢP)</th>
                  <th class="px-3 py-3 text-left align-middle">GHI CHÚ</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      `}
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
  setSynthesisFilter,
  updateSynthesisField,
  flushAutoSaveSynthesis,
  autoResizeTextarea,
  focusCellTextarea,
  copyTranslatorItemToSynthesis,
  confirmPrefillSynthesisFromSelect,
  confirmPublishSynthesisToExpert,
  confirmPublishSynthesisToBack,
  exportSynthesisExcel,
  downloadSubmittedTranslationExcel,
  exportJSON,
  exportCSV
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCoordinatorAuth);
} else {
  initCoordinatorAuth();
}
