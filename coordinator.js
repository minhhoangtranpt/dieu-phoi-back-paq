// ============================================================================
// Logic riêng cho Trang Điều phối viên (coordinator.html)
// Phiên bản tập trung: Tổng quan Dịch xuôi, Quản lý Tài khoản, Bản dịch đã gửi
// ============================================================================

import {
  state,
  ROLE_LABELS,
  isAllowedCoordinatorEmail,
  isCloudReady,
  getAccountDoc,
  getItemDoc,
  getForwardDraftDoc,
  getSubmissionHistoryDoc,
  setDoc,
  deleteDoc,
  getOrderedItemIds,
  formatSavedTime,
  stripLeadingNumber,
  formatFullNameWithDegree,
  getSubmissionDisplayName,
  calcForwardProgress,
  getForwardSubmissionsForUser,
  buildSubmittedListHTML,
  openModal,
  closeModal,
  openConfirmDialog,
  showToast,
  escapeHtml,
  escapeAttr,
  registerCommonWindowHandlers,
  bootPage
} from './common.js';

const COORDINATOR_TABS = ['overview', 'submissions', 'accounts'];

const TAB_META = {
  overview:    { label: 'Tổng quan Dịch xuôi' },
  submissions: { label: 'Bản dịch đã gửi' },
  accounts:    { label: 'Quản lý Tài khoản' }
};

let selectedTranslatorFilter = 'ALL';

// ============================================================================
// 1. ĐIỀU HƯỚNG TAB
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

// ============================================================================
// 2. QUẢN LÝ TÀI KHOẢN & MỤC GỐC
// ============================================================================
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
    roleSelect.innerHTML = isCoordAcc
      ? '<option value="coordinator">Điều phối viên (Mặc định)</option>'
      : '<option value="forward">Dịch giả xuôi</option>';
    roleSelect.value = isCoordAcc ? 'coordinator' : 'forward';
    roleSelect.disabled = true;
    document.getElementById('acc-name').value = acc.name || '';
    document.getElementById('acc-degree').value = acc.degree || '';
    document.getElementById('acc-specialty').value = acc.specialty || '';
    document.getElementById('acc-org').value = acc.org || '';
  } else {
    title.textContent = 'Cấp tài khoản chuyên gia mới';
    document.getElementById('account-form').reset();
    document.getElementById('acc-id').value = '';
    roleSelect.innerHTML = '<option value="forward">Dịch giả xuôi</option>';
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
  // Khóa cứng: chỉ 2 email điều phối viên mặc định mới có vai trò coordinator
  const roleVal = isAllowedCoordinatorEmail(email) ? 'coordinator' : 'forward';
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
  const roleLabel = ROLE_LABELS[isAllowedCoordinatorEmail(acc.email) ? 'coordinator' : 'forward'] || 'Dịch giả xuôi';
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

// ============================================================================
// 3. SAO LƯU, NHẬP GỘP & XUẤT BẢNG ĐỐI CHIẾU
// ============================================================================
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
  // Lấy bản gửi mới nhất của từng người dịch xuôi để đối chiếu theo cột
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
    const row = [idx + 1, item.groupLabel, stripLeadingNumber(item.source)];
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
// 4. RENDER CÁC TAB CỦA ĐIỀU PHỐI VIÊN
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
                const normRole = isAllowedCoordinatorEmail(acc.email) ? 'coordinator' : 'forward';
                const displayName = formatFullNameWithDegree(acc.name, acc.degree) || acc.email;
                return `
                  <tr class="hover:bg-sky-50/50 transition">
                    <td class="px-4 py-3">
                      <div class="font-bold text-sky-950">${escapeHtml(displayName)}</div>
                      ${acc.specialty || acc.org ? `<div class="text-xs text-slate-500">${escapeHtml(acc.specialty || '')}${acc.specialty && acc.org ? ' • ' : ''}${escapeHtml(acc.org || '')}</div>` : ''}
                    </td>
                    <td class="px-4 py-3">
                      <span class="inline-block px-2.5 py-1 rounded-lg font-semibold text-xs ${
                        normRole === 'coordinator' ? 'bg-sky-600 text-white' : 'bg-amber-100 text-amber-900'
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
      <button onclick="openOriginalPreviewModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100 text-sky-900 transition">
        Xem bản gốc Tiếng Anh
      </button>
      <button onclick="openSourceModal()" class="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100 text-sky-900 transition">
        Quản lý mục gốc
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
  else if (state.activeTab === 'accounts') main.innerHTML = renderAccounts();
}

registerCommonWindowHandlers({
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
  exportCSV
});

bootPage('coordinator', renderCoordinatorPage);
