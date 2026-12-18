// ============================================================================
// Logic độc lập cho Trang Điều phối viên (coordinator.html)
// Tích hợp đầy đủ kết nối, xác thực Google, quản lý & xuất Excel (không cần common.js)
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
  getDocs
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ============================================================================
// 1. CẤU HÌNH KẾT NỐI MÁY CHỦ DỮ LIỆU & DỮ LIỆU GỐC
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

const ROLE_LABELS = {
  coordinator: 'Điều phối viên',
  forward: 'Dịch giả xuôi',
  expert: 'Chuyên gia đánh giá'
};

// Danh sách Email mặc định DUY NHẤT được phép có quyền Điều phối viên
const ALLOWED_COORDINATOR_EMAILS = [
  'hoangtran1483@gmail.com',
  'nghiencuukhoahoc.ltv@gmail.com'
];

function isAllowedCoordinatorEmail(email) {
  return ALLOWED_COORDINATOR_EMAILS.includes(String(email || '').trim().toLowerCase());
}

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

const COORDINATOR_TABS = ['overview', 'submissions', 'survey', 'accounts'];

const TAB_META = {
  overview:    { label: 'Tổng quan Dịch xuôi' },
  submissions: { label: 'Bản dịch đã gửi' },
  survey:      { label: 'PHIẾU KHẢO SÁT' },
  accounts:    { label: 'Quản lý Tài khoản' }
};

// Cấu trúc mặc định của phiếu khảo sát lớn "PHIẾU KHẢO SÁT" (gồm Bộ Back-PAQ và các phần còn lại)
const DEFAULT_SURVEY_TITLE = 'PHIẾU KHẢO SÁT';
const DEFAULT_SURVEY_SECTIONS = [
  {
    id: 'sec_general',
    order: 1,
    scope: 'other',
    title: 'Phần 1: Thông tin chung & Nhân khẩu học',
    description: 'Tuổi, giới tính, trình độ học vấn, nghề nghiệp, nơi cư trú và các đặc điểm nền của đối tượng khảo sát.'
  },
  {
    id: 'sec_clinical',
    order: 2,
    scope: 'other',
    title: 'Phần 2: Tiền sử & Đặc điểm đau lưng',
    description: 'Tiền sử đau lưng, thời gian khởi phát, tần suất, mức độ ảnh hưởng đến sinh hoạt và điều trị trước đây.'
  },
  {
    id: 'sec_backpaq',
    order: 3,
    scope: 'backpaq',
    title: 'Phần 3: Bộ câu hỏi Back-PAQ (Thái độ về đau lưng)',
    description: 'Bộ câu hỏi Back Pain Attitudes Questionnaire (Back-PAQ-10) gồm tiêu đề, hướng dẫn, thang đo 5 mức độ và 10 mục câu hỏi — được đánh giá chuyên biệt riêng.'
  },
  {
    id: 'sec_overall',
    order: 4,
    scope: 'other',
    title: 'Phần 4: Bố cục, tính rõ ràng & Tổng thể các phần còn lại',
    description: 'Đánh giá trình tự sắp xếp câu hỏi, hướng dẫn điền phiếu, thời lượng trả lời và mức độ phù hợp chung của các phần ngoài Back-PAQ.'
  }
];

const REVIEW_SCORE_LABELS = {
  1: '1 - Không phù hợp',
  2: '2 - Ít phù hợp',
  3: '3 - Phù hợp',
  4: '4 - Rất phù hợp'
};

// ============================================================================
// 2. BIẾN KẾT NỐI, THAM CHIẾU DỮ LIỆU & TRẠNG THÁI
// ============================================================================
let app = null;
let auth = null;
let db = null;
let fbUser = null;
let isCloudConnected = false;
let activeUnsubscribers = [];
let selectedTranslatorFilter = 'ALL';
let currentSubmittedModalFilterKey = 'ALL';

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
function getForwardDraftDoc(translatorKey) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_forward_drafts', translatorKey);
}
function getSubmissionHistoryCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history');
}
function getSubmissionHistoryDoc(versionId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_submission_history', versionId);
}
function getSurveyMetaDoc() {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_meta', 'survey_structure');
}
function getSurveyReviewsCol() {
  return collection(db, 'artifacts', appId, 'public', 'data', 'beaton_survey_reviews');
}
function getSurveyReviewDoc(reviewId) {
  return doc(db, 'artifacts', appId, 'public', 'data', 'beaton_survey_reviews', reviewId);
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
  activeTab: 'overview',
  accounts: [],
  items: createEmptyItemsMap(),
  forwardDraftsByUser: {},
  forwardSubmissions: [],
  surveyTitle: DEFAULT_SURVEY_TITLE,
  surveySections: DEFAULT_SURVEY_SECTIONS.map(s => ({ ...s })),
  surveyReviews: [],
  surveySubView: 'all' // 'all' | 'backpaq' | 'other'
};

function sortAccountsList(list) {
  return [...list].sort((a, b) => {
    const getRank = (acc) => {
      if (isAllowedCoordinatorEmail(acc.email)) return 0;
      if (acc.role === 'expert') return 2;
      return 1;
    };
    const ra = getRank(a);
    const rb = getRank(b);
    if (ra !== rb) return ra - rb;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), 'vi');
  });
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
  if (cleanName.toLowerCase().startsWith(abbr.toLowerCase())) {
    return cleanName;
  }
  return `${abbr} ${cleanName}`;
}

function getSubmissionDisplayName(sub) {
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
// 3. XÁC THỰC GOOGLE & LẮNG NGHE DỮ LIỆU THỜI GIAN THỰC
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
  const email = (fbUser && fbUser.email) || state.currentUser.email || '';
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
        console.error('Lỗi tải hồ sơ điều phối viên:', err);
        showLoginScreen('Không thể đọc dữ liệu phân quyền từ hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
      }
    });
  } catch (err) {
    console.error('Lỗi khởi tạo hệ thống:', err);
    isCloudConnected = false;
    showLoginScreen();
  }
}

async function resolveCoordinatorUserProfile(user) {
  const emailLower = (user.email || '').trim().toLowerCase();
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

  const unsubSubmissionHistory = onSnapshot(
    getSubmissionHistoryCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => {
        const rec = { id: d.id, ...d.data() };
        const rk = String(rec.roleKey || '').trim().toLowerCase();
        const isForwardRec = !rk || rk === 'forward' || rk === 't1' || rk === 't2';
        if (!isForwardRec) return;
        list.push(rec);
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
    (err) => {
      console.error('Submission history snapshot error:', err);
      showToast('Không thể tải lịch sử bản dịch đã gửi từ hệ thống.', 'error');
    }
  );

  // Lắng nghe cấu trúc PHIẾU KHẢO SÁT lớn
  const unsubSurveyMeta = onSnapshot(
    getSurveyMetaDoc(),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.title) state.surveyTitle = data.title;
        if (Array.isArray(data.sections) && data.sections.length > 0) {
          state.surveySections = data.sections
            .map((s, i) => ({
              id: s.id || `sec_${i + 1}`,
              order: Number(s.order) || i + 1,
              scope: s.scope === 'backpaq' ? 'backpaq' : 'other',
              title: s.title || '',
              description: s.description || ''
            }))
            .sort((a, b) => a.order - b.order);
        }
      }
      if (state.currentUser && state.activeTab === 'survey') {
        renderCoordinatorPage();
      }
    },
    (err) => console.error('Survey meta snapshot error:', err)
  );

  // Lắng nghe danh sách đánh giá chuyên gia cho PHIẾU KHẢO SÁT (riêng Back-PAQ & riêng các phần còn lại)
  const unsubSurveyReviews = onSnapshot(
    getSurveyReviewsCol(),
    (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => getTimestampMs(b.updatedAt || b.createdAt) - getTimestampMs(a.updatedAt || a.createdAt));
      state.surveyReviews = list;
      if (state.currentUser && state.activeTab === 'survey') {
        renderCoordinatorPage();
      }
    },
    (err) => console.error('Survey reviews snapshot error:', err)
  );

  activeUnsubscribers = [
    unsubAccounts,
    unsubItems,
    unsubDrafts,
    unsubSubmissionHistory,
    unsubSurveyMeta,
    unsubSurveyReviews
  ];
}

async function handleLogout() {
  stopRealtimeListeners();
  state.currentUser = null;
  try {
    if (auth) await signOut(auth);
  } catch (err) {
    console.error('Sign out error:', err);
  }
  showLoginScreen();
  showToast('Đã đăng xuất khỏi tài khoản.', 'info');
}

// ============================================================================
// 4. TIỆN ÍCH DỮ LIỆU, XUẤT EXCEL & HIỂN THỊ BẢN ĐÃ GỬI
// ============================================================================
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

function getSavedForwardEntry(translatorKey, itemId) {
  const docData = state.forwardDraftsByUser[translatorKey];
  if (docData && docData.items && docData.items[itemId]) {
    return docData.items[itemId];
  }
  return { text: '', note: '', updatedAt: '' };
}

function calcForwardProgress(translatorKey) {
  const ids = getOrderedItemIds();
  const total = ids.length;
  const completed = ids.filter(id => (getSavedForwardEntry(translatorKey, id).text || '').trim().length > 0).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percent };
}

function getForwardSubmissionsForUser(translatorKey, email = '', uid = '') {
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
    ['Người gửi', `${senderDisplayName}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`],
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
  await exportRowsToExcelFile(`BanDichXuoi_${safeName}_${dateStamp}`, 'BanDichXuoi', metaRows, headerRow, dataRows);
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
            <tr class="border-b border-sky-100 hover:bg-sky-50/40">
              <td class="py-2.5 px-3 font-bold text-sky-900 align-middle w-14 text-center">${idx + 1}</td>
              <td class="py-2.5 px-3 text-left text-slate-700 align-middle w-[35%] whitespace-pre-wrap">${referenceText}</td>
              <td class="py-2.5 px-3 text-left text-sky-950 font-medium align-middle w-[38%] whitespace-pre-wrap">${translatedText}</td>
              <td class="py-2.5 px-3 text-left text-slate-600 align-middle whitespace-pre-wrap">${noteText}</td>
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

function openSubmittedModal(filterKey = 'ALL') {
  currentSubmittedModalFilterKey = filterKey || 'ALL';
  renderSubmittedModalContent();
  openModal('submitted-preview-modal');
}

function switchSubmittedModalFilter(filterKey) {
  currentSubmittedModalFilterKey = filterKey || 'ALL';
  renderSubmittedModalContent();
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
  toast.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium transition-all duration-300 ${colors[type] || colors.info}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

// ============================================================================
// 5. ĐIỀU HƯỚNG TAB, QUẢN LÝ TÀI KHOẢN, MỤC GỐC & SAO LƯU
// ============================================================================
function setActiveTab(tab) {
  if (!COORDINATOR_TABS.includes(tab)) return;
  state.activeTab = tab;
  renderCoordinatorPage();
}

function setSubmissionsTranslatorFilter(key) {
  selectedTranslatorFilter = key || 'ALL';
  renderCoordinatorPage();
}

function openAccountModal(accId = null) {
  const title = document.getElementById('account-modal-title');
  const emailInput = document.getElementById('acc-email');
  const roleSelect = document.getElementById('acc-role');

  if (accId) {
    const acc = state.accounts.find(a => a.id === accId);
    if (!acc) return;
    const isCoordAcc = isAllowedCoordinatorEmail(acc.email);
    title.textContent = 'Chỉnh sửa thông tin tài khoản';
    document.getElementById('acc-id').value = acc.id;
    emailInput.value = acc.email;
    emailInput.readOnly = true;
    if (isCoordAcc) {
      roleSelect.innerHTML = '<option value="coordinator">Điều phối viên (Mặc định)</option>';
      roleSelect.value = 'coordinator';
      roleSelect.disabled = true;
    } else {
      roleSelect.innerHTML = `
        <option value="forward">Dịch giả xuôi</option>
        <option value="expert">Chuyên gia đánh giá</option>
      `;
      roleSelect.value = acc.role === 'expert' ? 'expert' : 'forward';
      roleSelect.disabled = false;
    }
    document.getElementById('acc-name').value = acc.name || '';
    document.getElementById('acc-degree').value = acc.degree || '';
    document.getElementById('acc-specialty').value = acc.specialty || '';
    document.getElementById('acc-org').value = acc.org || '';
  } else {
    title.textContent = 'Cấp tài khoản chuyên gia mới';
    document.getElementById('account-form').reset();
    document.getElementById('acc-id').value = '';
    roleSelect.innerHTML = `
      <option value="forward">Dịch giả xuôi</option>
      <option value="expert">Chuyên gia đánh giá</option>
    `;
    roleSelect.value = 'forward';
    roleSelect.disabled = false;
    emailInput.readOnly = false;
  }
  openModal('account-modal');
}

async function saveAccountForm(e) {
  e.preventDefault();
  const existingId = document.getElementById('acc-id').value;
  const email = document.getElementById('acc-email').value.trim().toLowerCase();
  const selectedRole = document.getElementById('acc-role').value;
  const roleVal = isAllowedCoordinatorEmail(email)
    ? 'coordinator'
    : (selectedRole === 'expert' ? 'expert' : 'forward');
  const nameVal = document.getElementById('acc-name').value.trim();

  openConfirmDialog(
    existingId ? 'Xác nhận cập nhật tài khoản' : 'Xác nhận cấp tài khoản mới',
    existingId
      ? `Bạn có chắc chắn muốn lưu các thay đổi cho "${nameVal}" (${email})?`
      : `Bạn có chắc chắn muốn cấp quyền cho "${nameVal}" (${email}) với vai trò ${ROLE_LABELS[roleVal]}?`,
    async () => {
      const id = existingId || ('acc_' + Date.now());
      const accData = {
        id,
        email,
        role: roleVal,
        name: nameVal,
        degree: document.getElementById('acc-degree').value.trim(),
        specialty: document.getElementById('acc-specialty').value.trim(),
        org: document.getElementById('acc-org').value.trim()
      };

      if (isCloudReady()) {
        try {
          await setDoc(getAccountDoc(id), accData, { merge: true });
        } catch (err) {
          console.error('Error saving account:', err);
          showToast('Lỗi khi lưu thông tin tài khoản lên hệ thống.', 'error');
          return;
        }
      }

      closeModal('account-modal');
      renderCoordinatorPage();
      showToast(existingId ? 'Đã cập nhật thông tin tài khoản!' : 'Đã cấp quyền cho tài khoản thành công!', 'success');
    }
  );
}

function confirmDeleteAccount(accId) {
  const acc = state.accounts.find(a => a.id === accId);
  if (!acc) return;
  if (isAllowedCoordinatorEmail(acc.email)) {
    showToast('Không thể xóa tài khoản Điều phối viên mặc định.', 'error');
    return;
  }
  openConfirmDialog(
    'Xác nhận xóa tài khoản',
    `Bạn có chắc chắn muốn thu hồi quyền truy cập của "${acc.name}" (${acc.email})?`,
    async () => {
      if (isCloudReady()) {
        await deleteDoc(getAccountDoc(accId));
      }
      state.accounts = state.accounts.filter(a => a.id !== accId);
      renderCoordinatorPage();
      showToast('Đã xóa tài khoản khỏi hệ thống.', 'info');
    }
  );
}

function copyInviteInfo(accId) {
  const acc = state.accounts.find(a => a.id === accId);
  if (!acc) return;
  const normRole = isAllowedCoordinatorEmail(acc.email)
    ? 'coordinator'
    : (acc.role === 'expert' ? 'expert' : 'forward');
  const roleLabel = ROLE_LABELS[normRole] || 'Dịch giả xuôi';
  const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
  const text = `Mời tham gia Chuyển ngữ - Back Pain Attitudes Questionnaire\n- Chuyên gia: ${displayName}\n- Vai trò: ${roleLabel}\n- Email Google được cấp quyền: ${acc.email}\n(Vui lòng mở đường dẫn trang làm việc và bấm "Đăng nhập bằng Google" bằng đúng địa chỉ Email trên)`;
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

function openSourceModal() {
  const body = document.getElementById('source-modal-body');
  if (!body) return;
  const orderedIds = getOrderedItemIds();
  body.innerHTML = orderedIds.map((id, idx) => {
    const item = state.items[id];
    return `
      <div class="flex flex-col sm:flex-row sm:items-center gap-2" data-source-row="${escapeHtml(item.id)}">
        <span class="w-20 shrink-0 text-xs font-bold text-sky-900">Mục ${idx + 1}</span>
        <input type="text" data-source-id="${escapeHtml(item.id)}" value="${escapeHtml(item.source)}" class="flex-1 px-3 py-1.5 text-sm rounded-lg border border-sky-200 focus:ring-2 focus:ring-sky-400 outline-none" />
      </div>
    `;
  }).join('');
  openModal('source-modal');
}

function saveSourceItems() {
  const inputs = Array.from(document.querySelectorAll('#source-modal-body input[data-source-id]'));
  openConfirmDialog(
    'Xác nhận lưu danh sách mục gốc',
    'Bạn có chắc chắn muốn lưu các thay đổi cho danh sách mục gốc?',
    async () => {
      for (const inp of inputs) {
        const id = inp.getAttribute('data-source-id');
        const val = inp.value.trim();
        if (state.items[id]) {
          state.items[id].source = val;
          if (isCloudReady()) {
            await setDoc(getItemDoc(id), { source: val }, { merge: true });
          }
        }
      }
      closeModal('source-modal');
      renderCoordinatorPage();
      showToast('Đã cập nhật danh sách mục gốc.', 'success');
    }
  );
}

function openExportModal() {
  openModal('export-modal');
}

function exportJSON() {
  const payload = {
    exportedAt: new Date().toISOString(),
    items: state.items,
    forwardDraftsByUser: state.forwardDraftsByUser,
    forwardSubmissions: state.forwardSubmissions
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DichXuoi_BackPAQ10_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Đã xuất tệp sao lưu thành công.', 'success');
}

function handleImportJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      openConfirmDialog(
        'Xác nhận nhập và gộp dữ liệu',
        'Bạn có chắc chắn muốn gộp dữ liệu từ tệp sao lưu này lên hệ thống?',
        async () => {
          let mergedCount = 0;

          if (data.items) {
            for (const id of Object.keys(data.items)) {
              if (!state.items[id]) continue;
              const inc = data.items[id];
              if (typeof inc.source === 'string' && inc.source.trim() !== '') {
                state.items[id].source = inc.source;
                if (isCloudReady()) {
                  await setDoc(getItemDoc(id), { source: inc.source }, { merge: true });
                }
                mergedCount++;
              }
            }
          }

          if (data.forwardDraftsByUser && isCloudReady()) {
            for (const [userKey, draftObj] of Object.entries(data.forwardDraftsByUser)) {
              if (draftObj && typeof draftObj === 'object') {
                await setDoc(getForwardDraftDoc(userKey), draftObj, { merge: true });
                mergedCount++;
              }
            }
          }

          if (Array.isArray(data.forwardSubmissions) && isCloudReady()) {
            for (const rec of data.forwardSubmissions) {
              if (rec && rec.id) {
                await setDoc(getSubmissionHistoryDoc(rec.id), rec, { merge: true });
                mergedCount++;
              }
            }
          }

          renderCoordinatorPage();
          closeModal('export-modal');
          showToast(`Đã gộp ${mergedCount} mục dữ liệu lên hệ thống.`, 'success');
        }
      );
    } catch (err) {
      console.error(err);
      showToast('Tệp sao lưu không hợp lệ.', 'error');
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

function exportCSV() {
  const latestByTranslator = [];
  const seen = new Set();
  state.forwardSubmissions.forEach(sub => {
    const key = sub.translatorKey || String(sub.submittedByEmail || '').toLowerCase() || sub.submittedBy || sub.id;
    if (!seen.has(key)) {
      seen.add(key);
      latestByTranslator.push(sub);
    }
  });

  const headers = ['STT', 'Nhom', 'Ban_Goc_Tieng_Anh'];
  latestByTranslator.forEach((sub, i) => {
    const name = getSubmissionDisplayName(sub) || `Nguoi_dich_${i + 1}`;
    headers.push(`Ban_Dich_${name}`, `Ghi_Chu_${name}`);
  });

  const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
  const rows = getOrderedItemIds().map((id, idx) => {
    const item = state.items[id];
    const row = [idx + 1, item.groupLabel, toSentenceCase(stripLeadingNumber(item.source))];
    latestByTranslator.forEach(sub => {
      const snap = (sub.snapshot && sub.snapshot[id]) || { text: '', note: '' };
      row.push(stripLeadingNumber(snap.text || ''), snap.note || '');
    });
    return row.map(esc).join(',');
  });

  const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TongHop_DichXuoi_BackPAQ10_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Đã xuất bảng đối chiếu thành công.', 'success');
}

// ============================================================================
// 5B. QUẢN LÝ PHIẾU KHẢO SÁT LỚN & ĐÁNH GIÁ CHUYÊN GIA (RIÊNG BACK-PAQ & CÁC PHẦN CÒN LẠI)
// ============================================================================
function getSortedSurveySections() {
  return [...state.surveySections].sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));
}

function getOtherSurveySections() {
  return getSortedSurveySections().filter(s => s.scope !== 'backpaq');
}

function getBackPaqSurveySection() {
  return getSortedSurveySections().find(s => s.scope === 'backpaq') || {
    id: 'sec_backpaq',
    order: 3,
    scope: 'backpaq',
    title: 'Bộ câu hỏi Back-PAQ (Thái độ về đau lưng)',
    description: 'Bộ câu hỏi Back Pain Attitudes Questionnaire (Back-PAQ-10).'
  };
}

function setSurveySubView(view) {
  state.surveySubView = view || 'all';
  renderCoordinatorPage();
}

function computeScoreStats(scoreList) {
  const valid = scoreList.map(Number).filter(n => n >= 1 && n <= 4);
  if (valid.length === 0) return { count: 0, avg: null, cvi: null };
  const avg = (valid.reduce((s, n) => s + n, 0) / valid.length).toFixed(2);
  const pass = valid.filter(n => n >= 3).length;
  const cvi = Math.round((pass / valid.length) * 100);
  return { count: valid.length, avg, cvi };
}

function openSurveySectionModal(secId = null) {
  const titleEl = document.getElementById('survey-section-modal-title');
  const sections = getSortedSurveySections();
  if (secId) {
    const sec = sections.find(s => s.id === secId);
    if (!sec) return;
    if (titleEl) titleEl.textContent = sec.scope === 'backpaq' ? 'Chỉnh sửa vị trí hiển thị Bộ Back-PAQ trong phiếu' : 'Chỉnh sửa phần của PHIẾU KHẢO SÁT';
    document.getElementById('sec-id').value = sec.id;
    document.getElementById('sec-title').value = sec.title || '';
    document.getElementById('sec-order').value = sec.order || 1;
    document.getElementById('sec-desc').value = sec.description || '';
  } else {
    if (titleEl) titleEl.textContent = 'Thêm phần mới vào PHIẾU KHẢO SÁT';
    document.getElementById('survey-section-form').reset();
    document.getElementById('sec-id').value = '';
    document.getElementById('sec-order').value = sections.length + 1;
  }
  openModal('survey-section-modal');
}

async function saveSurveySectionForm(e) {
  e.preventDefault();
  const existingId = document.getElementById('sec-id').value;
  const title = document.getElementById('sec-title').value.trim();
  const order = Number(document.getElementById('sec-order').value) || 1;
  const description = document.getElementById('sec-desc').value.trim();

  if (!title) return;

  let nextSections = getSortedSurveySections();
  if (existingId) {
    nextSections = nextSections.map(s => s.id === existingId ? { ...s, title, order, description } : s);
  } else {
    nextSections.push({
      id: `sec_${Date.now()}`,
      order,
      scope: 'other',
      title,
      description
    });
  }
  nextSections.sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));

  try {
    if (isCloudReady()) {
      await setDoc(getSurveyMetaDoc(), {
        title: state.surveyTitle || DEFAULT_SURVEY_TITLE,
        sections: nextSections,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    }
    state.surveySections = nextSections;
    closeModal('survey-section-modal');
    renderCoordinatorPage();
    showToast(existingId ? 'Đã cập nhật phần trong PHIẾU KHẢO SÁT.' : 'Đã thêm phần mới vào PHIẾU KHẢO SÁT.', 'success');
  } catch (err) {
    console.error('Lỗi lưu phần phiếu khảo sát:', err);
    showToast('Không thể lưu cấu trúc phiếu lên hệ thống.', 'error');
  }
}

function confirmDeleteSurveySection(secId) {
  const sec = state.surveySections.find(s => s.id === secId);
  if (!sec || sec.scope === 'backpaq') return;
  openConfirmDialog(
    'Xác nhận xóa phần khỏi PHIẾU KHẢO SÁT',
    `Bạn có chắc chắn muốn xóa "${sec.title}" khỏi danh sách các phần của PHIẾU KHẢO SÁT?`,
    async () => {
      const nextSections = state.surveySections.filter(s => s.id !== secId);
      if (isCloudReady()) {
        await setDoc(getSurveyMetaDoc(), {
          title: state.surveyTitle || DEFAULT_SURVEY_TITLE,
          sections: nextSections,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }
      state.surveySections = nextSections;
      renderCoordinatorPage();
      showToast('Đã xóa phần khỏi PHIẾU KHẢO SÁT.', 'info');
    }
  );
}

function buildScoreSelectOptions(selectedVal) {
  const val = Number(selectedVal) || 0;
  return `
    <option value="">-- Chọn mức đánh giá --</option>
    ${[1, 2, 3, 4].map(n => `<option value="${n}" ${val === n ? 'selected' : ''}>${REVIEW_SCORE_LABELS[n]}</option>`).join('')}
  `;
}

function openSurveyReviewModal(reviewId = null) {
  const titleEl = document.getElementById('survey-review-modal-title');
  const container = document.getElementById('rev-dynamic-sections');
  const existing = reviewId ? state.surveyReviews.find(r => r.id === reviewId) : null;

  if (titleEl) {
    titleEl.textContent = existing
      ? 'Chỉnh sửa đánh giá chuyên gia — PHIẾU KHẢO SÁT'
      : 'Ghi nhận đánh giá chuyên gia — PHIẾU KHẢO SÁT';
  }

  document.getElementById('rev-id').value = existing ? existing.id : '';
  document.getElementById('rev-expert-name').value = existing ? (existing.expertName || '') : '';
  document.getElementById('rev-expert-email').value = existing ? (existing.expertEmail || '') : '';
  document.getElementById('rev-expert-org').value = existing ? (existing.expertOrg || '') : '';

  const bpEval = (existing && existing.backpaq) || {};
  const otherEvals = (existing && existing.otherSections) || {};
  const overallEval = (existing && existing.overallSurvey) || {};
  const backpaqSec = getBackPaqSurveySection();
  const otherSecs = getOtherSurveySections();

  if (container) {
    container.innerHTML = `
      <!-- Khối 1: Đánh giá riêng Bộ câu hỏi Back-PAQ -->
      <div class="p-4 rounded-xl border-2 border-sky-200 bg-sky-50/40 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 pb-2">
          <div>
            <span class="inline-block px-2 py-0.5 text-[11px] font-bold uppercase rounded bg-sky-500 text-white">Đánh giá riêng #1</span>
            <h4 class="font-bold text-sm text-sky-950 mt-1">${escapeHtml(backpaqSec.title)}</h4>
          </div>
          <span class="text-xs text-sky-700 font-medium">${getOrderedItemIds().length} mục Back-PAQ</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Mức độ phù hợp của riêng Bộ Back-PAQ *</label>
            <select id="rev-bp-score" required class="w-full px-3 py-2 text-sm rounded-xl border border-sky-200 bg-white focus:ring-2 focus:ring-sky-400 outline-none">
              ${buildScoreSelectOptions(bpEval.score)}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Nhận xét / Đề xuất chỉnh sửa riêng cho Back-PAQ</label>
            <textarea id="rev-bp-comment" rows="2" placeholder="Góp ý về ngữ nghĩa, văn hóa, diễn đạt của bộ Back-PAQ..." class="w-full px-3 py-2 text-sm rounded-xl border border-sky-200 bg-white focus:ring-2 focus:ring-sky-400 outline-none">${escapeHtml(bpEval.comment || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- Khối 2: Đánh giá riêng Các phần còn lại của PHIẾU KHẢO SÁT -->
      <div class="p-4 rounded-xl border-2 border-indigo-200 bg-indigo-50/30 space-y-3.5">
        <div class="border-b border-indigo-200 pb-2">
          <span class="inline-block px-2 py-0.5 text-[11px] font-bold uppercase rounded bg-indigo-600 text-white">Đánh giá riêng #2</span>
          <h4 class="font-bold text-sm text-indigo-950 mt-1">Các phần còn lại của ${escapeHtml(state.surveyTitle)}</h4>
        </div>

        <div class="space-y-3">
          ${otherSecs.map(sec => {
            const ev = otherEvals[sec.id] || {};
            return `
              <div class="p-3 rounded-xl bg-white border border-indigo-100 space-y-2" data-rev-other-sec="${escapeHtml(sec.id)}">
                <div class="font-semibold text-xs text-indigo-950">${escapeHtml(sec.title)}</div>
                ${sec.description ? `<div class="text-xs text-slate-500">${escapeHtml(sec.description)}</div>` : ''}
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-600 mb-1">Điểm đánh giá (1–4) *</label>
                    <select data-rev-sec-score="${escapeHtml(sec.id)}" required class="w-full px-3 py-1.5 text-sm rounded-lg border border-indigo-200 bg-white focus:ring-2 focus:ring-indigo-400 outline-none">
                      ${buildScoreSelectOptions(ev.score)}
                    </select>
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-600 mb-1">Góp ý cho phần này</label>
                    <input type="text" data-rev-sec-comment="${escapeHtml(sec.id)}" value="${escapeHtml(ev.comment || '')}" placeholder="Nhận xét riêng cho phần này..." class="w-full px-3 py-1.5 text-sm rounded-lg border border-indigo-200 bg-white focus:ring-2 focus:ring-indigo-400 outline-none" />
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Khối 3: Đánh giá tổng thể toàn bộ PHIẾU KHẢO SÁT -->
      <div class="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
        <div class="border-b border-emerald-200 pb-2">
          <span class="inline-block px-2 py-0.5 text-[11px] font-bold uppercase rounded bg-emerald-600 text-white">Tổng thể phiếu lớn</span>
          <h4 class="font-bold text-sm text-emerald-950 mt-1">Đánh giá chung toàn bộ ${escapeHtml(state.surveyTitle)}</h4>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Điểm tổng thể PHIẾU KHẢO SÁT *</label>
            <select id="rev-overall-score" required class="w-full px-3 py-2 text-sm rounded-xl border border-emerald-200 bg-white focus:ring-2 focus:ring-emerald-400 outline-none">
              ${buildScoreSelectOptions(overallEval.score)}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Kết luận / Nhận xét tổng thể phiếu</label>
            <textarea id="rev-overall-comment" rows="2" placeholder="Nhận xét về sự liên kết giữa bộ Back-PAQ và các phần còn lại trong PHIẾU KHẢO SÁT..." class="w-full px-3 py-2 text-sm rounded-xl border border-emerald-200 bg-white focus:ring-2 focus:ring-emerald-400 outline-none">${escapeHtml(overallEval.comment || '')}</textarea>
          </div>
        </div>
      </div>
    `;
  }

  openModal('survey-review-modal');
}

async function saveSurveyReviewForm(e) {
  e.preventDefault();
  const existingId = document.getElementById('rev-id').value;
  const expertName = document.getElementById('rev-expert-name').value.trim();
  const expertEmail = document.getElementById('rev-expert-email').value.trim().toLowerCase();
  const expertOrg = document.getElementById('rev-expert-org').value.trim();
  const bpScore = Number(document.getElementById('rev-bp-score').value);
  const bpComment = document.getElementById('rev-bp-comment').value.trim();
  const overallScore = Number(document.getElementById('rev-overall-score').value);
  const overallComment = document.getElementById('rev-overall-comment').value.trim();

  if (!expertName || !bpScore || !overallScore) {
    showToast('Vui lòng điền đầy đủ tên chuyên gia và điểm đánh giá.', 'error');
    return;
  }

  const otherSections = {};
  const otherSecs = getOtherSurveySections();
  for (const sec of otherSecs) {
    const scoreEl = document.querySelector(`[data-rev-sec-score="${sec.id}"]`);
    const commentEl = document.querySelector(`[data-rev-sec-comment="${sec.id}"]`);
    const sc = Number(scoreEl ? scoreEl.value : 0);
    if (!sc) {
      showToast(`Vui lòng chọn điểm đánh giá cho "${sec.title}".`, 'error');
      return;
    }
    otherSections[sec.id] = {
      title: sec.title,
      score: sc,
      comment: (commentEl ? commentEl.value : '').trim()
    };
  }

  const id = existingId || `rev_${Date.now()}`;
  const nowIso = new Date().toISOString();
  const record = {
    id,
    expertName,
    expertEmail,
    expertOrg,
    backpaq: { score: bpScore, comment: bpComment },
    otherSections,
    overallSurvey: { score: overallScore, comment: overallComment },
    updatedAt: nowIso,
    createdAt: existingId ? ((state.surveyReviews.find(r => r.id === existingId) || {}).createdAt || nowIso) : nowIso
  };

  try {
    if (isCloudReady()) {
      await setDoc(getSurveyReviewDoc(id), record, { merge: true });
    }
    state.surveyReviews = [record, ...state.surveyReviews.filter(r => r.id !== id)];
    closeModal('survey-review-modal');
    renderCoordinatorPage();
    showToast('Đã lưu đánh giá chuyên gia cho PHIẾU KHẢO SÁT.', 'success');
  } catch (err) {
    console.error('Lỗi lưu đánh giá chuyên gia:', err);
    showToast('Không thể lưu đánh giá lên hệ thống.', 'error');
  }
}

function confirmDeleteSurveyReview(reviewId) {
  const rev = state.surveyReviews.find(r => r.id === reviewId);
  if (!rev) return;
  openConfirmDialog(
    'Xác nhận xóa phiếu đánh giá',
    `Bạn có chắc chắn muốn xóa đánh giá của chuyên gia "${rev.expertName}"?`,
    async () => {
      if (isCloudReady()) {
        await deleteDoc(getSurveyReviewDoc(reviewId));
      }
      state.surveyReviews = state.surveyReviews.filter(r => r.id !== reviewId);
      renderCoordinatorPage();
      showToast('Đã xóa đánh giá chuyên gia.', 'info');
    }
  );
}

function openSurveyPreviewModal() {
  const body = document.getElementById('survey-preview-modal-body');
  if (!body) return;
  const sections = getSortedSurveySections();
  body.innerHTML = `
    <div class="bg-white p-6 sm:p-8 rounded-2xl border border-sky-200 shadow-sm max-w-3xl mx-auto space-y-5">
      <div class="text-center border-b-2 border-sky-800 pb-4">
        <div class="text-xs font-bold uppercase tracking-widest text-sky-600">Cấu trúc phiếu khảo sát tổng thể</div>
        <h2 class="text-2xl font-extrabold text-sky-950 mt-1">${escapeHtml(state.surveyTitle)}</h2>
        <p class="text-xs text-slate-500 mt-1">Gồm ${sections.length} phần (Bộ câu hỏi Back-PAQ là 1 phần độc lập bên trong phiếu lớn)</p>
      </div>
      <div class="space-y-3.5">
        ${sections.map((sec, idx) => {
          const isBp = sec.scope === 'backpaq';
          return `
            <div class="p-4 rounded-xl border ${isBp ? 'border-sky-300 bg-sky-50/60' : 'border-slate-200 bg-slate-50/50'} space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-bold text-sm text-sky-950">${idx + 1}. ${escapeHtml(sec.title)}</div>
                <span class="px-2.5 py-0.5 text-[11px] font-bold rounded-full ${isBp ? 'bg-sky-500 text-white' : 'bg-indigo-100 text-indigo-800'}">
                  ${isBp ? 'Đánh giá riêng: Bộ Back-PAQ' : 'Đánh giá riêng: Phần còn lại'}
                </span>
              </div>
              <p class="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">${escapeHtml(sec.description || 'Chưa có mô tả chi tiết.')}</p>
              ${isBp ? `
                <div class="pt-2">
                  <button type="button" onclick="closeModal('survey-preview-modal'); openOriginalPreviewModal();" class="text-xs font-semibold text-sky-700 hover:underline">
                    Xem chi tiết 24 mục của Bộ Back-PAQ →
                  </button>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
  openModal('survey-preview-modal');
}

async function exportSurveyReviewsExcel() {
  if (state.surveyReviews.length === 0) {
    showToast('Chưa có dữ liệu đánh giá chuyên gia để xuất Excel.', 'error');
    return;
  }

  const otherSecs = getOtherSurveySections();
  const metaRows = [
    [`TỔNG HỢP ĐÁNH GIÁ CHUYÊN GIA — ${state.surveyTitle}`, ''],
    ['Ngày xuất', formatSavedTime(new Date().toISOString())],
    ['Số chuyên gia đánh giá', state.surveyReviews.length]
  ];

  const headerRow = [
    'STT',
    'Chuyên gia',
    'Email / Đơn vị',
    'Điểm riêng Back-PAQ (1-4)',
    'Nhận xét riêng Back-PAQ',
    ...otherSecs.flatMap(s => [`Điểm: ${s.title}`, `Góp ý: ${s.title}`]),
    'Điểm tổng thể PHIẾU KHẢO SÁT (1-4)',
    'Nhận xét tổng thể PHIẾU KHẢO SÁT'
  ];

  const dataRows = state.surveyReviews.map((rev, idx) => {
    const otherCells = otherSecs.flatMap(s => {
      const ev = (rev.otherSections && rev.otherSections[s.id]) || {};
      return [ev.score || '', ev.comment || ''];
    });
    return [
      idx + 1,
      rev.expertName || '',
      [rev.expertEmail, rev.expertOrg].filter(Boolean).join(' • '),
      (rev.backpaq && rev.backpaq.score) || '',
      (rev.backpaq && rev.backpaq.comment) || '',
      ...otherCells,
      (rev.overallSurvey && rev.overallSurvey.score) || '',
      (rev.overallSurvey && rev.overallSurvey.comment) || ''
    ];
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  await exportRowsToExcelFile(`DanhGia_PhieuKhaoSat_${dateStamp}`, 'DanhGiaPhieuKhaoSat', metaRows, headerRow, dataRows);
}

// ============================================================================
// 6. RENDER CÁC TAB CỦA ĐIỀU PHỐI VIÊN
// ============================================================================
function renderOverview() {
  const forwardAccounts = state.accounts.filter(a => !isAllowedCoordinatorEmail(a.email));
  const totalItems = getOrderedItemIds().length;
  const totalSubmissions = state.forwardSubmissions.length;

  return `
    <div class="space-y-5">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Số mục cần dịch</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${totalItems}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-sky-600">Dịch giả xuôi</div>
          <div class="text-2xl font-extrabold text-sky-950 mt-1">${forwardAccounts.length}</div>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider text-emerald-600">Bản dịch đã gửi</div>
          <div class="text-2xl font-extrabold text-emerald-700 mt-1">${totalSubmissions}</div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-sky-100 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 border-b border-sky-100 bg-sky-50/70 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold text-base text-sky-950">Tiến độ từng Dịch giả xuôi</h3>
          <button type="button" onclick="openSubmittedModal('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition">
            Xem tất cả bản đã gửi
          </button>
        </div>

        ${forwardAccounts.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có tài khoản Dịch giả xuôi nào. Vào mục <strong>Quản lý Tài khoản</strong> để cấp quyền.
          </div>
        ` : `
          <div class="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            ${forwardAccounts.map(acc => {
              const p = calcForwardProgress(acc.id);
              const subs = getForwardSubmissionsForUser(acc.id, acc.email, acc.authUid);
              const latest = subs[0] || null;
              const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
              return `
                <div class="p-4 rounded-xl border border-sky-100 bg-sky-50/30 space-y-3">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="font-bold text-sm text-sky-950">${escapeHtml(displayName)}</div>
                      <div class="text-xs font-mono text-sky-700">${escapeHtml(acc.email)}</div>
                      ${acc.specialty || acc.org ? `<div class="text-xs text-slate-500 mt-0.5">${escapeHtml(acc.specialty || '')}${acc.specialty && acc.org ? ' • ' : ''}${escapeHtml(acc.org || '')}</div>` : ''}
                    </div>
                    <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${subs.length > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                      ${subs.length > 0 ? `Đã gửi ${subs.length} bản` : 'Chưa gửi'}
                    </span>
                  </div>

                  <div class="space-y-1">
                    <div class="flex justify-between text-xs font-medium">
                      <span class="text-slate-600">Tiến độ bản nháp</span>
                      <span class="text-sky-900 font-semibold">${p.percent}% (${p.completed}/${p.total})</span>
                    </div>
                    <div class="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
                      <div class="h-full bg-sky-500 rounded-full transition-all duration-300" style="width: ${p.percent}%"></div>
                    </div>
                  </div>

                  <div class="flex items-center justify-between gap-2 pt-2 border-t border-sky-100 text-xs">
                    <span class="text-slate-500">
                      ${latest ? `Gửi gần nhất: ${formatSavedTime(latest.serverTimestamp || latest.submittedAt)}` : 'Chưa có lần gửi nào'}
                    </span>
                    ${subs.length > 0 ? `
                      <button type="button" onclick="openSubmittedModal('${escapeAttr(acc.id)}')" class="text-sky-700 hover:underline font-semibold">
                        Xem bản đã gửi →
                      </button>
                    ` : ''}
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
  const uniqueTranslators = [];
  const seen = new Set();
  state.forwardSubmissions.forEach(s => {
    const key = s.translatorKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown';
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTranslators.push({ key, label: getSubmissionDisplayName(s) });
    }
  });

  const filtered = selectedTranslatorFilter === 'ALL'
    ? state.forwardSubmissions
    : state.forwardSubmissions.filter(s => {
        const key = s.translatorKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown';
        return key === selectedTranslatorFilter;
      });

  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950">Bản dịch xuôi đã gửi (${state.forwardSubmissions.length})</h2>
        ${uniqueTranslators.length > 1 ? `
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="setSubmissionsTranslatorFilter('ALL')" class="px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
              selectedTranslatorFilter === 'ALL'
                ? 'bg-sky-500 text-white border-sky-600'
                : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
            }">
              Tất cả (${state.forwardSubmissions.length})
            </button>
            ${uniqueTranslators.map(t => {
              const active = selectedTranslatorFilter === t.key;
              const cnt = state.forwardSubmissions.filter(s => (s.translatorKey || String(s.submittedByEmail || '').toLowerCase() || s.submittedBy || 'unknown') === t.key).length;
              return `
                <button type="button" onclick="setSubmissionsTranslatorFilter('${escapeAttr(t.key)}')" class="px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
                  active
                    ? 'bg-sky-500 text-white border-sky-600'
                    : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'
                }">
                  ${escapeHtml(t.label)} (${cnt})
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>

      ${buildSubmittedListHTML(filtered)}
    </div>
  `;
}

function renderAccounts() {
  return `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-sky-950">Quản lý Tài khoản (${state.accounts.length})</h2>
        <button onclick="openAccountModal()" class="px-4 py-2 text-sm font-semibold rounded-xl bg-sky-500 hover:bg-sky-600 text-white shadow-sm transition">
          + Cấp tài khoản mới
        </button>
      </div>

      <div class="bg-white rounded-2xl border border-sky-100 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-sky-50 border-b border-sky-100 text-xs uppercase tracking-wider text-sky-800">
                <th class="px-4 py-3 font-semibold">Chuyên gia</th>
                <th class="px-4 py-3 font-semibold">Vai trò</th>
                <th class="px-4 py-3 font-semibold">Email</th>
                <th class="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-sky-50 text-sm">
              ${state.accounts.map(acc => {
                const normRole = isAllowedCoordinatorEmail(acc.email)
                  ? 'coordinator'
                  : (acc.role === 'expert' ? 'expert' : 'forward');
                const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
                return `
                  <tr class="hover:bg-sky-50/50 transition">
                    <td class="px-4 py-3">
                      <div class="font-bold text-sky-950">${escapeHtml(displayName)}</div>
                      ${acc.specialty || acc.org ? `<div class="text-xs text-slate-500">${escapeHtml(acc.specialty || '')}${acc.specialty && acc.org ? ' • ' : ''}${escapeHtml(acc.org || '')}</div>` : ''}
                    </td>
                    <td class="px-4 py-3">
                      <span class="inline-block px-2.5 py-1 rounded-lg font-semibold text-xs ${
                        normRole === 'coordinator'
                          ? 'bg-sky-600 text-white'
                          : (normRole === 'expert' ? 'bg-indigo-100 text-indigo-900' : 'bg-amber-100 text-amber-900')
                      }">
                        ${ROLE_LABELS[normRole]}
                      </span>
                    </td>
                    <td class="px-4 py-3 font-mono text-slate-700 text-xs">${escapeHtml(acc.email)}</td>
                    <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button onclick="copyInviteInfo('${escapeAttr(acc.id)}')" class="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition">
                        Sao chép
                      </button>
                      <button onclick="openAccountModal('${escapeAttr(acc.id)}')" class="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition">
                        Sửa
                      </button>
                      ${!isAllowedCoordinatorEmail(acc.email) ? `
                        <button onclick="confirmDeleteAccount('${escapeAttr(acc.id)}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition">
                          Xóa
                        </button>
                      ` : ''}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderSurveyTab() {
  const sections = getSortedSurveySections();
  const backpaqSec = getBackPaqSurveySection();
  const otherSecs = getOtherSurveySections();
  const reviews = state.surveyReviews;

  const bpStats = computeScoreStats(reviews.map(r => r.backpaq && r.backpaq.score));
  const otherAllScores = reviews.flatMap(r =>
    otherSecs.map(s => r.otherSections && r.otherSections[s.id] && r.otherSections[s.id].score)
  );
  const otherStats = computeScoreStats(otherAllScores);
  const overallStats = computeScoreStats(reviews.map(r => r.overallSurvey && r.overallSurvey.score));

  const subView = state.surveySubView || 'all';

  return `
    <div class="space-y-5">
      <!-- Header PHIẾU KHẢO SÁT -->
      <div class="bg-white rounded-2xl p-5 border border-sky-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="inline-block px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full bg-sky-100 text-sky-800">
            Cấu trúc phiếu lớn & Thẩm định chuyên gia
          </span>
          <h2 class="text-xl font-extrabold text-sky-950 mt-1">${escapeHtml(state.surveyTitle)}</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Bộ câu hỏi Back-PAQ là 1 phần bên trong phiếu lớn. Chuyên gia đánh giá tách biệt <strong>riêng bộ Back-PAQ</strong> và <strong>riêng các phần còn lại</strong> của phiếu.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="openSurveyPreviewModal()" class="px-3.5 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 transition">
            Xem tổng thể phiếu
          </button>
          <button type="button" onclick="openSurveySectionModal()" class="px-3.5 py-2 text-xs font-semibold rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 transition">
            + Thêm phần khác
          </button>
          <button type="button" onclick="openSurveyReviewModal()" class="px-4 py-2 text-xs font-bold rounded-xl bg-sky-500 hover:bg-sky-600 text-white shadow-sm transition">
            + Ghi nhận đánh giá chuyên gia
          </button>
          <button type="button" onclick="exportSurveyReviewsExcel()" class="px-3.5 py-2 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition">
            Xuất Excel đánh giá
          </button>
        </div>
      </div>

      <!-- 3 Thẻ chỉ số tách biệt: Riêng Back-PAQ | Riêng các phần còn lại | Tổng thể PHIẾU KHẢO SÁT -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div class="bg-white rounded-2xl p-4 border-2 border-sky-200 shadow-sm space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-sky-700">1. Riêng Bộ Back-PAQ</span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">${reviews.length} chuyên gia</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-2xl font-extrabold text-sky-950">${bpStats.avg ? `${bpStats.avg}/4` : '—'}</span>
            <span class="text-xs font-semibold text-emerald-700">${bpStats.cvi !== null ? `Đồng thuận (≥3): ${bpStats.cvi}%` : 'Chưa có đánh giá'}</span>
          </div>
        </div>

        <div class="bg-white rounded-2xl p-4 border-2 border-indigo-200 shadow-sm space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-indigo-700">2. Riêng Các phần còn lại</span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">${otherSecs.length} phần</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-2xl font-extrabold text-indigo-950">${otherStats.avg ? `${otherStats.avg}/4` : '—'}</span>
            <span class="text-xs font-semibold text-emerald-700">${otherStats.cvi !== null ? `Đồng thuận (≥3): ${otherStats.cvi}%` : 'Chưa có đánh giá'}</span>
          </div>
        </div>

        <div class="bg-white rounded-2xl p-4 border-2 border-emerald-200 shadow-sm space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-emerald-700">3. Tổng thể PHIẾU KHẢO SÁT</span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">${sections.length} phần</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-2xl font-extrabold text-emerald-950">${overallStats.avg ? `${overallStats.avg}/4` : '—'}</span>
            <span class="text-xs font-semibold text-emerald-700">${overallStats.cvi !== null ? `Đồng thuận (≥3): ${overallStats.cvi}%` : 'Chưa có đánh giá'}</span>
          </div>
        </div>
      </div>

      <!-- Bộ lọc chế độ xem nhanh -->
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" onclick="setSurveySubView('all')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${subView === 'all' ? 'bg-sky-500 text-white border-sky-600' : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'}">
          Tất cả các phần (${sections.length})
        </button>
        <button type="button" onclick="setSurveySubView('backpaq')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${subView === 'backpaq' ? 'bg-sky-500 text-white border-sky-600' : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-50'}">
          Chỉ xem đánh giá riêng Back-PAQ
        </button>
        <button type="button" onclick="setSurveySubView('other')" class="px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition ${subView === 'other' ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white text-indigo-900 border-indigo-200 hover:bg-indigo-50'}">
          Chỉ xem các phần còn lại (${otherSecs.length})
        </button>
      </div>

      <!-- Khối A: Cấu trúc các phần trong PHIẾU KHẢO SÁT -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${subView !== 'other' ? `
          <div class="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden flex flex-col">
            <div class="px-5 py-3.5 bg-sky-50/80 border-b border-sky-200 flex items-center justify-between gap-2">
              <div>
                <span class="text-[11px] font-bold uppercase tracking-wider text-sky-700">Phần đánh giá riêng #1</span>
                <h3 class="font-bold text-sm text-sky-950">Bộ câu hỏi Back-PAQ trong PHIẾU KHẢO SÁT</h3>
              </div>
              <button type="button" onclick="openSurveySectionModal('${escapeAttr(backpaqSec.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-900 transition">
                Sửa vị trí
              </button>
            </div>
            <div class="p-5 space-y-3 flex-1">
              <div class="p-3.5 rounded-xl bg-sky-50/50 border border-sky-100 space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-sm text-sky-950">${escapeHtml(backpaqSec.title)}</span>
                  <span class="text-xs font-semibold text-sky-700">Thứ tự #${backpaqSec.order}</span>
                </div>
                <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(backpaqSec.description || '')}</p>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="text-slate-600">Bao gồm <strong>${getOrderedItemIds().length} mục</strong> (Tiêu đề, hướng dẫn, thang đo 5 mức & 10 câu hỏi).</span>
                <button type="button" onclick="openOriginalPreviewModal()" class="text-sky-700 font-semibold hover:underline">
                  Xem chi tiết Back-PAQ →
                </button>
              </div>
            </div>
          </div>
        ` : ''}

        ${subView !== 'backpaq' ? `
          <div class="bg-white rounded-2xl border border-indigo-200 shadow-sm overflow-hidden flex flex-col ${subView === 'other' ? 'lg:col-span-2' : ''}">
            <div class="px-5 py-3.5 bg-indigo-50/70 border-b border-indigo-200 flex items-center justify-between gap-2">
              <div>
                <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Phần đánh giá riêng #2</span>
                <h3 class="font-bold text-sm text-indigo-950">Các phần còn lại của PHIẾU KHẢO SÁT (${otherSecs.length})</h3>
              </div>
              <button type="button" onclick="openSurveySectionModal()" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition">
                + Thêm phần
              </button>
            </div>
            <div class="p-4 space-y-2.5 flex-1">
              ${otherSecs.length === 0 ? `
                <div class="p-4 text-center text-xs text-slate-500">Chưa có phần nào khác ngoài bộ Back-PAQ.</div>
              ` : otherSecs.map(sec => {
                const secStats = computeScoreStats(reviews.map(r => r.otherSections && r.otherSections[sec.id] && r.otherSections[sec.id].score));
                return `
                  <div class="p-3.5 rounded-xl border border-indigo-100 bg-indigo-50/20 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="px-2 py-0.5 text-[11px] font-bold rounded bg-indigo-100 text-indigo-900">#${sec.order}</span>
                        <span class="font-bold text-sm text-sky-950">${escapeHtml(sec.title)}</span>
                        ${secStats.avg ? `<span class="px-2 py-0.5 text-[11px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">TB: ${secStats.avg}/4 (${secStats.cvi}%)</span>` : ''}
                      </div>
                      ${sec.description ? `<p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(sec.description)}</p>` : ''}
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <button type="button" onclick="openSurveySectionModal('${escapeAttr(sec.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 transition">Sửa</button>
                      <button type="button" onclick="confirmDeleteSurveySection('${escapeAttr(sec.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition">Xóa</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Khối B: Danh sách đánh giá chi tiết của từng Chuyên gia -->
      <div class="bg-white rounded-2xl border border-sky-100 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 border-b border-sky-100 bg-sky-50/70 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold text-base text-sky-950">Kết quả đánh giá của Chuyên gia (${reviews.length})</h3>
          <button type="button" onclick="openSurveyReviewModal()" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition">
            + Nhập đánh giá mới
          </button>
        </div>

        ${reviews.length === 0 ? `
          <div class="p-8 text-center text-sm text-slate-500">
            Chưa có phiếu đánh giá chuyên gia nào. Bấm <strong>+ Ghi nhận đánh giá chuyên gia</strong> để bắt đầu nhập đánh giá riêng cho Bộ Back-PAQ và các phần còn lại của PHIẾU KHẢO SÁT.
          </div>
        ` : `
          <div class="p-4 space-y-3.5">
            ${reviews.map(rev => {
              const bpScore = rev.backpaq && rev.backpaq.score;
              const ovScore = rev.overallSurvey && rev.overallSurvey.score;
              return `
                <div class="p-4 rounded-xl border border-sky-200 bg-sky-50/20 space-y-3">
                  <div class="flex flex-wrap items-start justify-between gap-2 border-b border-sky-100 pb-2.5">
                    <div>
                      <div class="font-bold text-sm text-sky-950">${escapeHtml(rev.expertName)}</div>
                      <div class="text-xs text-slate-500">
                        ${[rev.expertEmail, rev.expertOrg].filter(Boolean).map(escapeHtml).join(' • ') || 'Chuyên gia thẩm định'}
                        ${rev.updatedAt ? ` • Cập nhật: ${formatSavedTime(rev.updatedAt)}` : ''}
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button type="button" onclick="openSurveyReviewModal('${escapeAttr(rev.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 transition">Sửa</button>
                      <button type="button" onclick="confirmDeleteSurveyReview('${escapeAttr(rev.id)}')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition">Xóa</button>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    ${subView !== 'other' ? `
                      <div class="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-xs font-bold text-sky-900">Đánh giá riêng: Bộ Back-PAQ</span>
                          <span class="px-2 py-0.5 text-xs font-bold rounded-full ${bpScore >= 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                            ${REVIEW_SCORE_LABELS[bpScore] || '—'}
                          </span>
                        </div>
                        <p class="text-xs text-slate-700 whitespace-pre-wrap">${escapeHtml((rev.backpaq && rev.backpaq.comment) || 'Không có ghi chú thêm.')}</p>
                      </div>
                    ` : ''}

                    ${subView !== 'backpaq' ? `
                      <div class="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-2 ${subView === 'other' ? 'lg:col-span-2' : ''}">
                        <div class="text-xs font-bold text-indigo-900">Đánh giá riêng: Các phần còn lại của PHIẾU KHẢO SÁT</div>
                        <div class="space-y-1.5">
                          ${otherSecs.map(sec => {
                            const ev = (rev.otherSections && rev.otherSections[sec.id]) || {};
                            return `
                              <div class="text-xs bg-white/90 px-2.5 py-1.5 rounded-lg border border-indigo-100">
                                <div class="flex flex-wrap items-center justify-between gap-1">
                                  <span class="font-semibold text-slate-800">${escapeHtml(sec.title)}</span>
                                  <span class="font-bold ${ev.score >= 3 ? 'text-emerald-700' : 'text-amber-700'}">${REVIEW_SCORE_LABELS[ev.score] || 'Chưa chấm'}</span>
                                </div>
                                ${ev.comment ? `<div class="text-slate-600 mt-0.5">${escapeHtml(ev.comment)}</div>` : ''}
                              </div>
                            `;
                          }).join('')}
                        </div>
                      </div>
                    ` : ''}
                  </div>

                  <div class="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span class="font-bold text-emerald-950">Tổng thể PHIẾU KHẢO SÁT:</span>
                      <span class="text-slate-700 ml-1">${escapeHtml((rev.overallSurvey && rev.overallSurvey.comment) || 'Không có nhận xét chung.')}</span>
                    </div>
                    <span class="px-2.5 py-0.5 font-bold rounded-full ${ovScore >= 3 ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}">
                      ${REVIEW_SCORE_LABELS[ovScore] || '—'}
                    </span>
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

function renderCoordinatorPage() {
  if (!state.currentUser) return;

  const tabsEl = document.getElementById('sidebar-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = COORDINATOR_TABS.map(t => {
      const active = state.activeTab === t;
      return `
        <button onclick="setActiveTab('${t}')" class="w-full text-left px-3 py-2 text-sm font-semibold rounded-xl transition ${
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
      <button onclick="openSurveyPreviewModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 text-indigo-900 transition">
        Xem tổng thể PHIẾU KHẢO SÁT
      </button>
      <button onclick="openOriginalPreviewModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100 text-sky-900 transition">
        Xem bản gốc Back-PAQ (EN)
      </button>
      <button onclick="openSourceModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100 text-sky-900 transition">
        Quản lý mục gốc Back-PAQ
      </button>
      <button onclick="openExportModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-900 transition">
        Xuất / Sao lưu dữ liệu
      </button>
    `;
  }

  const main = document.getElementById('app-content');
  if (!main) return;

  if (state.activeTab === 'overview') main.innerHTML = renderOverview();
  else if (state.activeTab === 'submissions') main.innerHTML = renderSubmissionsTab();
  else if (state.activeTab === 'survey') main.innerHTML = renderSurveyTab();
  else if (state.activeTab === 'accounts') main.innerHTML = renderAccounts();
}

// ============================================================================
// 7. ĐĂNG KÝ SỰ KIỆN WINDOW & KHỞI CHẠY
// ============================================================================
Object.assign(window, {
  handleGoogleLogin,
  handleLogout,
  openModal,
  closeModal,
  openOriginalPreviewModal,
  openSubmittedModal,
  switchSubmittedModalFilter,
  downloadSubmittedTranslationExcel,
  setActiveTab,
  setSubmissionsTranslatorFilter,
  openAccountModal,
  saveAccountForm,
  confirmDeleteAccount,
  copyInviteInfo,
  openSourceModal,
  saveSourceItems,
  openExportModal,
  exportJSON,
  handleImportJSON,
  exportCSV,
  setSurveySubView,
  openSurveySectionModal,
  saveSurveySectionForm,
  confirmDeleteSurveySection,
  openSurveyReviewModal,
  saveSurveyReviewForm,
  confirmDeleteSurveyReview,
  openSurveyPreviewModal,
  exportSurveyReviewsExcel
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCoordinatorAuth);
} else {
  initCoordinatorAuth();
}
