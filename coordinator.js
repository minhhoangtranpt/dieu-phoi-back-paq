// ... existing code ...
        const maxExistingVer = state.synthesisVersions.reduce(
          (max, v) => Math.max(max, Number(v.versionNumber) || 0),
          Number((state.synthesisDoc && state.synthesisDoc.latestVersionNumber) || 0)
        );
        const nextVersionNumber = Math.max(state.synthesisVersions.length, maxExistingVer) + 1;
        const versionId = `syn_v${nextVersionNumber}_${Date.now()}`;
// ... existing code ...
// ----------------------------------------------------------------------------
// 8C. MỤC 3: ĐÁNH GIÁ CHUYÊN GIA (Tổng hợp đánh giá | Phiếu đã gửi)
// ----------------------------------------------------------------------------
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

// Kiểm tra phiếu đánh giá của chuyên gia có thuộc đúng phiên bản mới nhất hay không
function doesExpertSubmissionMatchVersion(sub, verInfo) {
  if (!sub || !verInfo) return false;
  if (sub.synthesisVersionId) {
    return String(sub.synthesisVersionId).trim() === verInfo.versionId;
  }
  if (sub.synthesisVersionNumber && verInfo.versionNumber) {
    return Number(sub.synthesisVersionNumber) === Number(verInfo.versionNumber);
  }
  // Tương thích phiếu cũ (gửi trước khi lưu synthesisVersionId):
  // Chỉ khớp khi gửi sau thời điểm đồng bộ bản mới nhất (nếu đã có >= 2 phiên bản) và khớp nội dung Tiếng Việt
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
    const acc = state.accounts.find(a => a.id === draft.id || a.authUid === draft.id || (draft.expertEmail && String(a.email || '').toLowerCase() === String(draft.expertEmail).toLowerCase()));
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

// Chỉ lấy phiếu mới nhất của mỗi chuyên gia thuộc ĐÚNG phiên bản tổng hợp mới nhất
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
