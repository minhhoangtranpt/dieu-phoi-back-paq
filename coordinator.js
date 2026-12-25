// ... existing code ...
// ============================================================================
// 7. RENDER GIAO DIỆN ĐIỀU PHỐI VIÊN (3 MỤC CHÍNH + QUẢN LÝ TÀI KHOẢN)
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

function setSynthesisMode(mode) {
  const nextMode = mode === 'edit' ? 'edit' : 'view';
  if (state.synthesisMode === 'edit' && nextMode === 'view' && getDirtySynthesisIds().length > 0) {
    flushAutoSaveSynthesis();
  }
  state.synthesisMode = nextMode;
  renderCoordinatorPage();
}
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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

      await flushAutoSaveSynthesis();
      renderCoordinatorPage();
      showToast(`Đã nạp và tự động lưu nháp bản dịch của ${label} vào bảng.`, 'success');
    }
  );
}
// ... existing code ...
async function closeSynthesisEditMode() {
  clearTimeout(synthesisAutoSaveTimer);
  if (getDirtySynthesisIds().length > 0) {
    await flushAutoSaveSynthesis();
  }
  state.synthesisMode = 'view';
  renderCoordinatorPage();
}

async function syncSynthesisToPages() {
// ... existing code ...
  } finally {
    isPublishingSynthesis = false;
  }
}

function scrollToSynthesisHistory() {
// ... existing code ...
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
// ... existing code ...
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
              class="px-3.5 py-2 text-sm font-semibold rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-sm transition"
            >
              Quay lại Xem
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
          Mọi thay đổi được <strong>tự động lưu nháp</strong> lên hệ thống (chưa đưa sang các trang). Bắt buộc điền đầy đủ <strong>${total}/${total} mục</strong> mới có thể bấm <strong>Đồng bộ</strong> để lưu phiên bản mới và cập nhật sang trang <strong>Dịch ngược</strong> &amp; <strong>Hội đồng chuyên gia</strong>.
        </div>
      ` : ''}
// ... existing code ...
  copyTranslatorItemToSynthesis,
  confirmPrefillSynthesisFromSelect,
  closeSynthesisEditMode,
  syncSynthesisToPages,
  scrollToSynthesisHistory,
// ... existing code ...
