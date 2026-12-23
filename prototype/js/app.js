/* =========================================================
   接手 · 交互层（v1.0 完整前端 · 本地版）
   导航 / 角色守卫 / 表单 / 弹层 / 计时器 / 呼吸练习 / 备份导入
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const U = JS.util;
  const S = JS.store;
  const V = JS.views;

  const els = {};
  const ui = {
    activeTab: "today",
    viewRole: "dad", // 本机体验身份：dad | mom | viewer（不写入数据 state）
    prepPosition: "左侧卧",
    fetalStatsDate: U.dateKey(new Date()),
    sessionOpen: false,
    sessionView: null,
    summaryId: null,
    timerId: null,
    hourAlerted: false,
    sessionToken: 0,
    sheetOpen: false,
    sheetToken: 0,
    lastFocus: null,
    dialog: null,
    toastTimer: null,
    growthMetric: "weight",
    vaccineFilter: "upcoming",
    breathTimer: null,
    breathEndAt: 0,
    breathRunning: false,
    breathDone: false,
    contractionTimer: null,
    contractionIntensity: "中",
    contractionLastTapId: null,
    mealMeal: "breakfast",
    mealItems: {},
    mealNote: "",
    mealEditId: null,
    adminUsers: null,
    adminError: "",
    adminTab: "pending",
  };
  // 把运行时 UI 状态显式挂到既有全局命名空间，供视图层读取（例如产检准备包的“换图”权限）。
  // 只暴露引用、不改语义；视图层不得再直接引用本文件 IIFE 内的局部变量。
  JS.ui = ui;

  const VIEWER_BLOCKED = new Set([
    "start-flow", "open-quick", "open-fetal-prep", "start-session", "tap-fetal", "undo-tap",
    "pause-session", "resume-session", "finish-session", "request-exit-session", "finish-summary",
    "restart-session", "save-and-close-session", "open-contraction", "tap-contraction", "set-contraction-intensity", "undo-contraction", "open-vitals", "open-baby-form",
    "open-manual-session", "open-manual-visit", "open-visit-form", "toggle-today", "toggle-task",
    "toggle-bag", "open-handoff", "take-over", "mark-vaccine", "undo-vaccine", "delete-session", "invite-family",
    "export-data", "reset-demo", "open-profile-edit", "open-reminder", "set-stage",
    "toggle-med-taken", "toggle-milestone", "open-med-plan-form", "delete-med-plan",
    "delete-symptom", "open-growth-form", "delete-growth", "open-vaccine-form", "delete-vaccine",
    "open-appointment-form", "delete-visit", "open-birth", "remove-member", "copy-invite", "open-start-fresh",
    "cloud-remove-member", "cloud-revoke-invite", "open-meal", "meal-food-toggle", "meal-qty", "delete-meal",
  ]);
  const OWNER_ONLY = new Set([
    "open-profile-edit", "invite-family", "open-reminder", "copy-invite", "copy-invite-code",
    "cloud-remove-member", "cloud-revoke-invite",
  ]);

  function isLocalMode() { return !!JS.LOCAL_MODE; }

  function canRecordHealth() {
    return ui.viewRole === "mom" || ui.viewRole === "dad";
  }

  // 本机离线模式（?local=1 / 安卓离线包）：单人设备，不存在云端角色，妈妈、爸爸都可管理档案与家庭设置
  function canManageLocal() {
    return isLocalMode() || ui.viewRole === "mom" || !!(JS.sync && JS.sync.isManager && JS.sync.isManager());
  }

  function cache() {
    els.app = document.getElementById("app");
    els.topbar = document.getElementById("topbar");
    els.screen = document.getElementById("screen");
    els.tabbar = document.getElementById("tabbar");
    els.fab = document.getElementById("fab");
    els.sheetLayer = document.getElementById("sheetLayer");
    els.sessionLayer = document.getElementById("sessionLayer");
    els.dialogLayer = document.getElementById("dialogLayer");
    els.toast = document.getElementById("toast");
  }

  function applyTheme() {
    const theme = S.get().theme === "night" ? "night" : "light";
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "night" ? "#101714" : "#F4F1EA");
  }

  function render(options) {
    const opts = options || {};
    const state = S.get();
    const prevScroll = els.screen ? els.screen.scrollTop : 0;
    applyTheme();
    if (els.app) els.app.dataset.tab = ui.activeTab;
    if (els.screen) els.screen.classList.toggle("is-enter", !!opts.enter);
    els.topbar.innerHTML = V.topbar(state, ui.activeTab, ui.viewRole);
    els.tabbar.innerHTML = V.tabbar(ui.activeTab);
    els.screen.innerHTML = V.screen(state, ui);
    if (V.tunePhotoScrim) V.tunePhotoScrim(els.screen);
    const showFab = ["records", "together"].includes(ui.activeTab) && ui.viewRole !== "viewer";
    els.fab.classList.toggle("is-hidden", !showFab);
    els.fab.innerHTML = V.icon("plus");
    els.fab.setAttribute("aria-label", "快速记录");
    if (els.app) els.app.scrollTop = 0;
    if (opts.resetScroll) els.screen.scrollTop = 0;
    else els.screen.scrollTop = prevScroll;
    lastRenderedState = JSON.stringify(state);
    lastSyncSig = syncSignature();
  }

  function resetShellScroll() {
    if (els.app) els.app.scrollTop = 0;
    if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0;
    if (document.body.scrollTop) document.body.scrollTop = 0;
  }

  /* ---------- 通用 ---------- */
  function toast(message) {
    window.clearTimeout(ui.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add("is-show");
    ui.toastTimer = window.setTimeout(() => els.toast.classList.remove("is-show"), 2400);
  }

  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (err) { /* ignore */ }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (err) { /* fallthrough */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (err) { return false; }
  }

  function downloadJSON() {
    const text = S.exportJSON();
    const filename = `jieshou-backup-${U.dateKey(new Date())}.json`;
    // 安卓离线包：通过原生桥接保存到手机存储（WebView 不支持 blob 下载）
    if (window.JieshouAndroid && typeof window.JieshouAndroid.saveBackupFile === "function") {
      try {
        const saved = String(window.JieshouAndroid.saveBackupFile(filename, text) || "");
        if (saved) { toast("备份已保存到手机：" + saved); return true; }
      } catch (err) { /* 回退到浏览器下载 */ }
    }
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return false;
  }

  function guard(action) {
    if (ui.viewRole === "viewer" && VIEWER_BLOCKED.has(action)) {
      toast("当前为祖辈视角：只读，不能修改");
      return false;
    }
    if (ui.viewRole === "dad" && OWNER_ONLY.has(action)) {
      // 爸爸作为家庭管理员（例如创建家庭者）可管理成员、编辑家庭档案与提醒；健康记录与妈妈一致可读可写
      const managerActions = new Set([
        "open-profile-edit", "invite-family", "open-reminder", "copy-invite",
        "copy-invite-code", "cloud-remove-member", "cloud-revoke-invite",
      ]);
      const isManager = canManageLocal();
      if (!(isManager && managerActions.has(action))) {
        toast("仅妈妈或家庭管理员可操作");
        return false;
      }
    }
    return true;
  }

  /* ---------- 弹层 ---------- */
  function openSheet(view, opts) {
    if (!view) return;
    const keepScroll = !!(opts && opts.keepScroll);
    const prevBody = els.sheetLayer.querySelector(".sheet-body");
    const prevScroll = keepScroll && prevBody ? prevBody.scrollTop : 0;
    if (!ui.sheetOpen) ui.lastFocus = document.activeElement;
    ui.sheetToken += 1;
    const kicker = view.kicker ? `<span class="eyebrow">${U.esc(view.kicker)}</span>` : "";
    const subtitle = view.subtitle ? `<p>${U.esc(view.subtitle)}</p>` : "";
    const footer = view.footer || `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`;
    els.sheetLayer.innerHTML = `<div class="sheet-backdrop" data-action="close-sheet"></div>
      <section class="sheet ${view.full ? "sheet--full" : ""}" role="dialog" aria-modal="true" aria-label="${U.esc(view.title || "弹层")}" tabindex="-1">
        <div class="sheet-grab"></div>
        <header class="sheet-head"><div>${kicker}<h2>${U.esc(view.title || "")}</h2>${subtitle}</div><button class="icon-btn" type="button" data-action="close-sheet" aria-label="关闭">${V.icon("x")}</button></header>
        <div class="sheet-body">${view.body || ""}</div>
        <footer class="sheet-foot">${footer}</footer>
      </section>`;
    els.sheetLayer.setAttribute("aria-hidden", "false");
    if (V.tunePhotoScrim) V.tunePhotoScrim(els.sheetLayer);
    ui.sheetOpen = true;
    syncBreathSheet();
    syncContractionTicker();
    window.requestAnimationFrame(() => {
      els.sheetLayer.classList.add("is-open");
      const sheet = els.sheetLayer.querySelector(".sheet");
      const body = els.sheetLayer.querySelector(".sheet-body");
      if (body && prevScroll) body.scrollTop = prevScroll;
      if (sheet) sheet.focus({ preventScroll: true });
      resetShellScroll();
    });
    const babyForm = els.sheetLayer.querySelector("#babyForm");
    if (babyForm) syncConditions(babyForm);
  }

  function refreshSheet(view) {
    if (!view) return;
    openSheet(view, { keepScroll: true });
  }

  function closeSheet(immediate) {
    if (!ui.sheetOpen) return;
    stopBreath(true);
    stopContractionTicker();
    ui.sheetOpen = false;
    ui.sheetToken += 1;
    const token = ui.sheetToken;
    els.sheetLayer.classList.remove("is-open");
    els.sheetLayer.setAttribute("aria-hidden", "true");
    const finish = () => { if (token === ui.sheetToken && !ui.sheetOpen) els.sheetLayer.innerHTML = ""; };
    if (immediate) finish(); else window.setTimeout(finish, 310);
    if (ui.lastFocus && document.contains(ui.lastFocus)) {
      try { ui.lastFocus.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }
    resetShellScroll();
  }

  function replaceSheet(view) {
    closeSheet(true);
    openSheet(view);
  }

  /* ---------- 相册封面：本地压缩照片，随家庭同步 ---------- */
  function compressPhotoFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || "")) return reject(new Error("请选择图片文件"));
      if (file.size > 15 * 1024 * 1024) return reject(new Error("图片超过 15MB，请先压缩或换一张"));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        try {
          let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error("无法读取这张图片");
          const scale = Math.min(1, 960 / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
          const c = document.createElement("canvas"); c.width = w; c.height = h;
          const ctx = c.getContext("2d"); ctx.fillStyle = "#F7F3EC"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
          let q = 0.72, out = c.toDataURL("image/jpeg", q);
          while (out.length > 160000 && q > 0.42) { q = Math.round((q - 0.07) * 100) / 100; out = c.toDataURL("image/jpeg", q); }
          if (out.length > 190000) {
            const s2 = Math.min(1, 720 / Math.max(c.width, c.height));
            const c2 = document.createElement("canvas"); c2.width = Math.max(1, Math.round(c.width * s2)); c2.height = Math.max(1, Math.round(c.height * s2));
            const x2 = c2.getContext("2d"); x2.fillStyle = "#F7F3EC"; x2.fillRect(0, 0, c2.width, c2.height); x2.drawImage(c, 0, 0, c2.width, c2.height);
            out = c2.toDataURL("image/jpeg", 0.62);
          }
          URL.revokeObjectURL(url);
          resolve(out);
        } catch (err) { URL.revokeObjectURL(url); reject(err); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("无法读取这张图片，请换 JPG / PNG 试试")); };
      img.src = url;
    });
  }

  async function handlePhotoUpload(input) {
    const slot = input && input.dataset ? input.dataset.photoInput : "";
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (!canRecordHealth()) { input.value = ""; return toast("当前身份为只读，不能修改封面"); }
    try {
      toast("正在处理照片…");
      const dataUrl = await compressPhotoFile(file);
      if (!S.setPhoto(slot, dataUrl)) throw new Error("未知的相册位置");
      render({ resetScroll: false });
      if (ui.sheetOpen && V.photosSheet) refreshSheet(V.photosSheet(S.get(), ui));
      toast(`封面已更新 · 约 ${Math.max(1, Math.round(dataUrl.length * 0.75 / 1024))}KB`);
    } catch (err) {
      toast("照片处理失败：" + (err && err.message ? err.message : "请换一张试试"));
    } finally {
      input.value = "";
    }
  }

  /* ---------- 饮食：点选常吃食物记一餐 ---------- */
  function openMealSheet(meal) {
    if (!V.mealSheet) return;
    if (!canRecordHealth()) { openSheet(V.nutritionSheet(S.get(), ui)); return; }
    const key = ["breakfast", "lunch", "dinner", "snack"].includes(meal) ? meal : "breakfast";
    const existing = S.getMealLogByMeal(key);
    ui.mealMeal = key;
    ui.mealEditId = existing ? existing.id : null;
    ui.mealNote = existing ? existing.note || "" : "";
    const picked = {};
    if (existing) {
      existing.items.forEach((it) => {
        let fid = it.id;
        if (!fid || !(JS.mealFoods || []).some((f) => f.id === fid)) {
          const hit = (JS.mealFoods || []).find((f) => f.name === it.name);
          fid = hit ? hit.id : "";
        }
        if (fid) picked[fid] = (picked[fid] || 0) + (Number(it.qty) || 1);
      });
    }
    ui.mealItems = picked;
    openSheet(V.mealSheet(S.get(), ui));
  }

  function mealItemsForSave() {
    const picked = ui.mealItems || {};
    return (JS.mealFoods || []).filter((f) => Number(picked[f.id]) > 0).map((f) => Object.assign({}, f, { qty: Number(picked[f.id]) }));
  }

  function toggleMealFood(id) {
    if (!(JS.mealFoods || []).some((f) => f.id === id)) return;
    const cur = Number((ui.mealItems || {})[id]) || 0;
    ui.mealItems = Object.assign({}, ui.mealItems || {});
    if (cur > 0) delete ui.mealItems[id];
    else ui.mealItems[id] = 1;
  }

  function stepMealFood(id, delta) {
    const foods = JS.mealFoods || [];
    if (!foods.some((f) => f.id === id)) return;
    const cur = Number((ui.mealItems || {})[id]) || 0;
    const next = Math.max(0, Math.min(10, cur + delta));
    ui.mealItems = Object.assign({}, ui.mealItems || {});
    if (next > 0) ui.mealItems[id] = next;
    else delete ui.mealItems[id];
  }

  /* ---------- 宫缩：单点记录 ---------- */
  function openContractionSheet() {
    if (!V.contractionSheet) return;
    if (ui.sheetOpen) closeSheet(true);
    const list = S.getContractions();
    ui.contractionIntensity = (list[0] && ["轻", "中", "强"].includes(list[0].intensity)) ? list[0].intensity : "中";
    ui.contractionLastTapId = null;
    openSheet(V.contractionSheet(ui));
    startContractionTicker();
  }

  function updateContractionLiveUI() {
    const root = els.sheetLayer.querySelector("#contractionSheetUi");
    if (!root) { stopContractionTicker(); return; }
    const live = document.getElementById("contractionGapLive");
    if (!live) return;
    const last = S.getContractions()[0];
    if (!last) return;
    const sec = Math.max(0, Math.round((Date.now() - U.toDate(last.at).getTime()) / 1000));
    const next = V.formatGapSec ? V.formatGapSec(sec) : `${sec} 秒`;
    if (live.textContent !== next) live.textContent = next;
  }

  function startContractionTicker() {
    stopContractionTicker();
    if (!els.sheetLayer.querySelector("#contractionSheetUi")) return;
    ui.contractionTimer = window.setInterval(updateContractionLiveUI, 500);
  }

  function stopContractionTicker() {
    if (ui.contractionTimer) { window.clearInterval(ui.contractionTimer); ui.contractionTimer = null; }
  }

  function syncContractionTicker() {
    if (!els.sheetLayer.querySelector("#contractionSheetUi")) stopContractionTicker();
  }

  /* ---------- 情绪支持：1 分钟呼吸 ---------- */
  function breathPaint(phaseText, remainMs) {
    const orb = document.getElementById("breathOrb");
    const phase = document.getElementById("breathPhase");
    const count = document.getElementById("breathCount");
    const btn = document.getElementById("breathBtn");
    if (phase) phase.textContent = phaseText;
    if (count) count.textContent = remainMs > 0 ? `还剩 ${Math.ceil(remainMs / 1000)} 秒` : "完成，感觉好一点了吗？";
    if (btn) btn.textContent = ui.breathRunning ? "先停一下" : remainMs === 0 && ui.breathDone ? "再来 1 分钟" : "开始 1 分钟呼吸";
    if (orb) {
      orb.classList.toggle("is-in", ui.breathRunning && phaseText === "吸气");
      orb.classList.toggle("is-out", ui.breathRunning && phaseText === "呼气");
    }
  }

  function breathTick() {
    if (!ui.breathRunning) return;
    const remain = ui.breathEndAt - Date.now();
    if (remain <= 0) {
      ui.breathRunning = false;
      ui.breathDone = true;
      if (ui.breathTimer) { window.clearInterval(ui.breathTimer); ui.breathTimer = null; }
      breathPaint("完成", 0);
      toast("1 分钟呼吸完成。慢慢动一动手指，感觉一下身体。");
      return;
    }
    const elapsed = 60000 - Math.max(0, remain);
    const phase = elapsed % 10000 < 4000 ? "吸气" : "呼气";
    breathPaint(phase, remain);
  }

  function startBreath() {
    stopBreath(false);
    ui.breathRunning = true;
    ui.breathDone = false;
    ui.breathEndAt = Date.now() + 60000;
    breathPaint("吸气", 60000);
    ui.breathTimer = window.setInterval(breathTick, 120);
  }

  function stopBreath(resetText) {
    if (ui.breathTimer) { window.clearInterval(ui.breathTimer); ui.breathTimer = null; }
    ui.breathRunning = false;
    if (!resetText) return;
    ui.breathDone = false;
    const orb = document.getElementById("breathOrb");
    if (orb) { orb.classList.remove("is-in", "is-out"); }
    const phase = document.getElementById("breathPhase");
    if (phase) phase.textContent = "准备好了吗";
    const count = document.getElementById("breathCount");
    if (count) count.textContent = "约 1 分钟 · 6 轮呼吸";
    const btn = document.getElementById("breathBtn");
    if (btn) btn.textContent = "开始 1 分钟呼吸";
  }

  function syncBreathSheet() {
    if (!els.sheetLayer.querySelector("#breathOrb")) {
      if (ui.breathRunning || ui.breathTimer) stopBreath(false);
    }
  }

  function syncConditions(form) {
    if (!form) return;
    form.querySelectorAll("[data-when]").forEach((group) => {
      const [name, value] = String(group.dataset.when || "").split("=");
      const checked = form.querySelector(`[name="${name}"]:checked`);
      const show = !!checked && checked.value === value;
      group.hidden = !show;
      group.querySelectorAll("input, select, textarea").forEach((input) => { input.disabled = !show; });
    });
  }

  /* ---------- 对话框 ---------- */
  function openDialog(cfg) {
    ui.dialog = Object.assign({ dismissible: true, actions: [] }, cfg || {});
    const actions = (ui.dialog.actions || []).map((a, i) => {
      const cls = a.kind === "primary" ? "btn" : a.kind === "ghost" ? "btn btn--ghost" : a.kind === "danger" ? "btn btn--danger" : a.kind === "text danger" ? "btn btn--text btn--danger" : "btn btn--text";
      return `<button class="${cls}" type="button" data-action="dialog-choice" data-index="${i}">${U.esc(a.label)}</button>`;
    }).join("");
    els.dialogLayer.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true" aria-label="${U.esc(ui.dialog.title || "提示")}"><h3>${U.esc(ui.dialog.title || "")}</h3>${ui.dialog.message ? `<p>${U.esc(ui.dialog.message)}</p>` : ""}<div class="dialog-actions">${actions}</div></div>`;
    els.dialogLayer.classList.add("is-open");
    els.dialogLayer.setAttribute("aria-hidden", "false");
    const first = els.dialogLayer.querySelector("button");
    if (first) first.focus({ preventScroll: true });
  }

  function closeDialog() {
    if (!els.dialogLayer) return;
    els.dialogLayer.classList.remove("is-open");
    els.dialogLayer.setAttribute("aria-hidden", "true");
    els.dialogLayer.innerHTML = "";
    ui.dialog = null;
  }

  /* ---------- 胎动全屏流程（复用 v0.2 状态机） ---------- */
  function showSessionContent(html) {
    ui.sessionToken += 1;
    els.sessionLayer.innerHTML = html;
    els.sessionLayer.setAttribute("aria-hidden", "false");
    if (!ui.sessionOpen) {
      ui.sessionOpen = true;
      window.requestAnimationFrame(() => els.sessionLayer.classList.add("is-open"));
    }
  }

  function hideSessionLayer() {
    stopTicker();
    ui.sessionOpen = false;
    ui.sessionToken += 1;
    const token = ui.sessionToken;
    els.sessionLayer.classList.remove("is-open");
    els.sessionLayer.setAttribute("aria-hidden", "true");
    window.setTimeout(() => { if (token === ui.sessionToken && !ui.sessionOpen) els.sessionLayer.innerHTML = ""; }, 340);
    ui.sessionView = null;
    ui.summaryId = null;
  }

  function renderSessionView() {
    const state = S.get();
    if (ui.sessionView === "prep") showSessionContent(V.sessionPrep(state, ui));
    else if (ui.sessionView === "active") {
      if (!state.activeSession) { hideSessionLayer(); return; }
      showSessionContent(V.sessionActive(state.activeSession, new Date()));
    } else if (ui.sessionView === "summary") {
      const session = S.getSession(ui.summaryId);
      if (!session) { hideSessionLayer(); return; }
      showSessionContent(V.sessionSummary(session));
    }
  }

  function openSessionView(view) { ui.sessionView = view; renderSessionView(); }
  function openFetalFlow() { startFlow(); }

  function startFlow() {
    const state = S.get();
    if (state.activeSession) {
      ui.hourAlerted = false;
      openSessionView("active"); startTicker(); updateActiveUI(); return;
    }
    if (state.stage !== "pregnancy") { toast("当前是新生儿阶段，胎动计时在孕期使用"); return; }
    const last = S.getLastSession();
    const position = ui.prepPosition || (last && last.position) || "左侧卧";
    ui.prepPosition = position;
    ui.hourAlerted = false;
    S.startActiveSession(position);
    ui.summaryId = null;
    ui.sessionView = "active";
    renderSessionView(); startTicker(); updateActiveUI(); vibrate(12);
  }

  function openPrep() {
    const state = S.get();
    if (state.activeSession) { ui.hourAlerted = false; openSessionView("active"); startTicker(); updateActiveUI(); return; }
    if (state.stage !== "pregnancy") { toast("当前是新生儿阶段，胎动计时在孕期使用"); return; }
    const last = S.getLastSession();
    ui.prepPosition = (last && last.position) || "左侧卧";
    openSessionView("prep");
  }

  function startTicker() {
    stopTicker();
    if (ui.sessionView !== "active") return;
    ui.timerId = window.setInterval(() => { if (ui.sessionView === "active") updateActiveUI(); }, 250);
  }
  function stopTicker() {
    if (ui.timerId) { window.clearInterval(ui.timerId); ui.timerId = null; }
  }

  function updateActiveUI() {
    if (ui.sessionView !== "active") return;
    const active = S.get().activeSession;
    if (!active) return;
    const ms = S.activeElapsedMs(active, new Date());
    const timer = document.getElementById("sessionTimer");
    if (timer) timer.textContent = U.formatClock(ms);
    const countEl = document.getElementById("sessionCount");
    if (countEl) countEl.textContent = String(active.count);
    const banner = document.getElementById("sessionBanner");
    if (banner) banner.hidden = ms < 3600 * 1000;
    if (ms >= 3600 * 1000 && active.running && !ui.hourAlerted) {
      ui.hourAlerted = true; toast("已满 1 小时，可以结束并保存"); vibrate([30, 40, 30]);
    }
    const undo = document.getElementById("undoBtn");
    if (undo) undo.disabled = !active.count;
  }

  function tapFetal() {
    const active = S.tapActiveSession();
    if (!active) { toast("现在已暂停，先点“继续记录”"); return; }
    updateActiveUI();
    const btn = document.getElementById("tapBtn");
    if (btn) { btn.classList.add("is-pulsing"); window.setTimeout(() => btn.classList.remove("is-pulsing"), 150); }
    const countEl = document.getElementById("sessionCount");
    if (countEl) { countEl.classList.remove("is-bump"); void countEl.offsetWidth; countEl.classList.add("is-bump"); }
    const zone = document.querySelector(".tap-zone");
    if (zone) { const pop = document.createElement("span"); pop.className = "tap-pop"; pop.textContent = "+1"; zone.appendChild(pop); window.setTimeout(() => pop.remove(), 650); }
    vibrate(8);
  }

  function pauseSession() { S.pauseActiveSession(); stopTicker(); renderSessionView(); }
  function resumeSession() { S.resumeActiveSession(); renderSessionView(); startTicker(); }

  function finishActiveFlow() {
    const state = S.get();
    const active = state.activeSession;
    if (!active) return;
    if (!active.count) {
      openDialog({
        title: "还没有记录到胎动", message: "可以继续记录；如果现在结束，本次不会保存。", dismissible: true,
        actions: [
          { label: "继续记录", kind: "primary", onClick: () => { if (S.get().activeSession && !S.get().activeSession.running) { S.resumeActiveSession(); renderSessionView(); startTicker(); } } },
          { label: "放弃本次", kind: "text danger", onClick: () => { S.discardActiveSession(); hideSessionLayer(); render({ resetScroll: false }); toast("本次没有保存"); } },
        ],
      });
      return;
    }
    const session = S.finishActiveSession();
    stopTicker();
    ui.summaryId = session.id;
    ui.sessionView = "summary";
    renderSessionView();
  }

  function requestExitActive() {
    const active = S.get().activeSession;
    if (!active) { hideSessionLayer(); render({ resetScroll: false }); return; }
    const wasRunning = !!active.running;
    if (wasRunning) S.pauseActiveSession();
    renderSessionView(); stopTicker();
    openDialog({
      title: "要先暂停一下吗？",
      message: `本次已记录 ${active.count} 次胎动，计时 ${U.formatClock(S.activeElapsedMs(active, new Date()))}。`,
      dismissible: true,
      onDismiss: () => { if (wasRunning) { S.resumeActiveSession(); renderSessionView(); startTicker(); } },
      actions: [
        { label: "继续记录", kind: "primary", onClick: () => { if (S.get().activeSession && !S.get().activeSession.running) S.resumeActiveSession(); renderSessionView(); startTicker(); } },
        { label: active.count > 0 ? "结束并保存" : "结束本次", kind: "ghost", onClick: () => { if (S.get().activeSession && S.get().activeSession.count > 0) finishActiveFlow(); else { S.discardActiveSession(); hideSessionLayer(); render({ resetScroll: false }); toast("本次没有保存"); } } },
        { label: "放弃本次", kind: "text danger", onClick: () => confirmDiscardActive() },
      ],
    });
  }

  function confirmDiscardActive() {
    const active = S.get().activeSession;
    if (!active) return;
    openDialog({
      title: "确定放弃这次记录？", message: `已记录的 ${active.count} 次胎动不会保存。`, dismissible: true,
      actions: [
        { label: "继续保留", kind: "primary", onClick: () => {} },
        { label: "放弃本次", kind: "text danger", onClick: () => { S.discardActiveSession(); hideSessionLayer(); render({ resetScroll: false }); toast("已放弃本次记录"); } },
      ],
    });
  }

  function saveSummaryNote() {
    if (!ui.summaryId) return;
    const ta = document.getElementById("summaryNote");
    if (ta) S.updateSessionNote(ui.summaryId, ta.value);
  }

  function finishSummary() {
    saveSummaryNote(); hideSessionLayer(); render({ resetScroll: true });
    toast("记录已保存，可以在“记录 → 孕期 / 胎动统计”回看");
  }

  function summaryGoStats() {
    saveSummaryNote();
    const s = S.getSession(ui.summaryId);
    hideSessionLayer();
    ui.activeTab = "records";
    S.setRecordsTab("pregnancy");
    if (s) ui.fetalStatsDate = s.date;
    render({ resetScroll: true });
    openSheet(V.fetalStatsSheet(S.get(), ui));
  }

  function restartSession() {
    saveSummaryNote();
    const s = S.getSession(ui.summaryId);
    ui.prepPosition = (s && s.position) || "左侧卧";
    ui.summaryId = null;
    ui.sessionView = "prep";
    renderSessionView();
  }

  /* ---------- 导航 ---------- */
  function switchTab(tab) {
    if (!["today", "records", "together", "me"].includes(tab)) return;
    ui.activeTab = tab;
    render({ resetScroll: true, enter: true });
  }

  function openRecords(tab) {
    if (tab) S.setRecordsTab(tab);
    ui.activeTab = "records";
    render({ resetScroll: true, enter: true });
  }

  function openManual(date) { openSheet(V.manualSheet(date || U.dateKey(new Date()))); }

  /* ---------- 表单处理 ---------- */
  function handleManualSubmit(form) {
    const fd = new FormData(form);
    const todayKey = U.dateKey(new Date());
    const date = String(fd.get("date") || "");
    const startTime = String(fd.get("startTime") || "");
    const endTime = String(fd.get("endTime") || "");
    const count = U.int(fd.get("count"), 0);
    if (!date || !startTime || !endTime) return toast("请填写日期、开始时间和结束时间");
    if (date > todayKey) return toast("补录日期不能晚于今天");
    const start = new Date(`${date}T${startTime}:00`);
    const end = new Date(`${date}T${endTime}:00`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return toast("时间格式不正确");
    const dur = Math.round((end.getTime() - start.getTime()) / 1000);
    if (dur <= 0) return toast("结束时间要晚于开始时间");
    if (dur < 60) return toast("补录时长至少 1 分钟");
    if (dur > 6 * 3600) return toast("单次补录时长请控制在 6 小时内");
    if (date === todayKey && end.getTime() > Date.now()) return toast("结束时间不能晚于现在");
    if (count < 1 || count > 200) return toast("胎动次数请填 1–200 次");
    const session = S.addManualSession({ date, startTime, endTime, count, position: String(fd.get("position") || ""), note: String(fd.get("note") || "").trim() });
    closeSheet(); ui.todayFetalDate = session.date; ui.fetalStatsDate = session.date;
    render({ resetScroll: false });
    toast(`已补录到 ${U.formatMD(session.date)}，并计入统计`);
  }

  function handleVisitSubmit(form) {
    const fd = new FormData(form);
    const doctorNote = String(fd.get("doctorNote") || "").trim();
    const metrics = String(fd.get("metrics") || "").trim();
    if (!doctorNote && !metrics) return toast("至少写一句医生原话或关键指标");
    const file = form.querySelector("#reportPhoto");
    const photoName = file && file.files && file.files[0] ? file.files[0].name : "";
    const apptId = form.dataset.appt || "";
    const visitDate = String(fd.get("visitDate") || "");
    if (!apptId && visitDate && visitDate > U.dateKey(new Date())) return toast("产检日期不能晚于今天");
    S.saveVisit(apptId, {
      date: visitDate || undefined, doctorNote, metrics,
      nextDate: String(fd.get("nextDate") || ""), nextTime: String(fd.get("nextTime") || "08:30"),
      nextItems: String(fd.get("nextItems") || "").trim(), photoName,
    });
    closeSheet(true); S.setRecordsTab("visit"); ui.activeTab = "records"; render({ resetScroll: true });
    toast("产检记录已保存，下一次产检已更新");
  }

  function handleBabySubmit(form) {
    const kind = form.dataset.kind;
    const fd = new FormData(form);
    const num = (key) => { const n = Number(fd.get(key)); return Number.isFinite(n) ? n : 0; };
    const note = String(fd.get("note") || "").trim();
    if (kind === "feed") {
      const method = String(fd.get("method") || "亲喂");
      const milk = String(fd.get("milk") || "").trim();
      if (method === "亲喂") {
        const minutes = Math.round(num("minutes"));
        if (minutes < 1) return toast("请填写亲喂时长");
        S.addNewbornEvent("feed", { method, side: String(fd.get("side") || "双侧"), minutes, amount: null, note });
      } else if (method === "瓶喂") {
        const amount = Math.round(num("amount"));
        if (amount < 5) return toast("请填写瓶喂奶量");
        S.addNewbornEvent("feed", { method, amount, milk, side: "", minutes: null, note: [milk, note].filter(Boolean).join(" · ") });
      } else {
        S.addNewbornEvent("feed", { method, amount: Math.round(num("amount")), minutes: Math.round(num("minutes")) || null, side: "", note });
      }
      closeSheet(); render({ resetScroll: false }); return toast("喂养记录已保存，交接卡已更新");
    }
    if (kind === "sleep") {
      const mode = String(fd.get("mode") || "已经睡了");
      const sleepKind = String(fd.get("kind") || "小睡");
      const now = new Date();
      if (mode === "正在睡") {
        S.addNewbornEvent("sleep", { kind: sleepKind, at: U.localDT(now), ongoing: true, minutes: 0, note });
        closeSheet(); render({ resetScroll: false }); return toast("已开始记录睡眠，醒了回首页点“醒了”");
      }
      const minutes = Math.round(num("minutes"));
      if (minutes < 1) return toast("请填写睡眠时长");
      S.addNewbornEvent("sleep", { kind: sleepKind, at: U.localDT(U.addMinutes(now, -minutes)), endAt: U.localDT(now), minutes, ongoing: false, note });
      closeSheet(); render({ resetScroll: false }); return toast("睡眠记录已保存");
    }
    if (kind === "diaper") {
      S.addNewbornEvent("diaper", { kind: String(fd.get("kind") || "湿"), note });
      closeSheet(); render({ resetScroll: false }); return toast("尿布记录已保存，交接卡已更新");
    }
    const value = Number(fd.get("value"));
    if (!Number.isFinite(value) || value < 34 || value > 43) return toast("请填写有效体温（34–43℃）");
    S.addNewbornEvent("temp", { value, note });
    closeSheet(); render({ resetScroll: false });
    toast(value >= 38 ? "体温已记录；3 月龄以下 ≥38℃ 请尽快就医" : "体温记录已保存");
  }

  function handleProfileSubmit(form) {
    if (!canManageLocal()) return toast("仅妈妈或家庭管理员可编辑档案");
    const fd = new FormData(form);
    const dueDate = String(fd.get("dueDate") || "").trim();
    if (!dueDate) return toast("请填写预产期");
    const checkupDate = String(fd.get("checkupDate") || "").trim();
    S.updateProfile({
      motherName: String(fd.get("motherName") || "").trim() || "妈妈",
      fatherName: String(fd.get("fatherName") || "").trim() || "爸爸",
      babyName: String(fd.get("babyName") || "").trim() || "宝宝",
      dueDate, babyBirthDate: String(fd.get("babyBirthDate") || "").trim() || S.get().profile.babyBirthDate,
      hospital: String(fd.get("hospital") || "").trim() || "医院",
      nextCheckup: { date: checkupDate, time: String(fd.get("checkupTime") || "08:30"), items: String(fd.get("checkupItems") || "").trim(), place: String(fd.get("checkupPlace") || "").trim() || String(fd.get("hospital") || "").trim() || "医院" },
    });
    closeSheet(); render({ resetScroll: false }); toast("孕期档案已保存");
  }

  function periodTextOf(s) {
    if ((Number(s.durationSec) || 0) < 60) return `${U.formatTimeSec(s.startedAt)} – ${U.formatTimeSec(s.endedAt)}`;
    return `${U.formatTime(s.startedAt)} – ${U.formatTime(s.endedAt)}`;
  }

  function handleDeleteSession(id) {
    const s = S.getSession(id);
    if (!s) return;
    openDialog({
      title: "删除这条胎动记录？", message: `${U.formatMD(s.date)} ${periodTextOf(s)} · ${s.count} 次胎动。删除后统计会同步更新，无法恢复。`, dismissible: true,
      actions: [
        { label: "先不删", kind: "primary", onClick: () => {} },
        { label: "删除记录", kind: "text danger", onClick: () => { S.deleteSession(id); closeSheet(true); render({ resetScroll: false }); toast("记录已删除"); } },
      ],
    });
  }

  function handleReset() {
    if (JS.sync && JS.sync.isBound()) return toast("当前已绑定云端家庭，不能恢复演示数据；如需重来，请先在“我的 → 账号与同步”退出登录并解除本机绑定");
    openDialog({
      title: "恢复演示数据？", message: "当前本地新增或修改的记录会被清空，恢复到初始演示状态。建议先用“导出 JSON”留底。", dismissible: true,
      actions: [
        { label: "取消", kind: "primary", onClick: () => {} },
        { label: "恢复演示数据", kind: "text danger", onClick: () => {
          S.reset(); closeSheet(true); ui.activeTab = "today"; ui.viewRole = "dad"; ui.prepPosition = "左侧卧";
          ui.fetalStatsDate = U.dateKey(new Date()); hideSessionLayer(); render({ resetScroll: true }); toast("已恢复演示数据");
        } },
      ],
    });
  }

  /* ---------- 账号 / 同步操作 ---------- */
  function cloudBound() { return !!(JS.sync && JS.sync.isBound()); }
  function cloudFriendly(err) { return JS.api && JS.api.friendlyError ? JS.api.friendlyError(err) : ((err && err.message) || "操作失败，请稍后重试"); }

  function setSubmitBusy(form, busy, busyText) {
    const btn = form ? form.querySelector('button[type="submit"]') : null;
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.label) btn.dataset.label = btn.textContent;
      btn.disabled = true;
      btn.textContent = busyText || "处理中…";
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
    }
  }

  async function openCloudInviteFlow() {
    if (!JS.sync) return;
    if (!JS.sync.isBound()) { openSheet(V.inviteSheet(S.get(), ui)); return; }
    let failed = false;
    try { await JS.sync.refreshFamily(); } catch (err) { failed = true; }
    openSheet(V.cloudInviteSheet(S.get(), ui));
    if (failed) toast("当前离线：显示上次同步的成员与邀请码，联网后再刷新");
  }

  async function runSyncNow() {
    if (!JS.sync) return;
    const res = await JS.sync.syncNow({ manual: true });
    if (!res) return;
    if (res.status === "conflict") {
      if (res.message) toast(res.message);
      render({ resetScroll: false });
      openSheet(V.conflictSheet(S.get(), ui));
      return;
    }
    if (res.message) toast(res.message);
    if (ui.sheetOpen && els.sheetLayer.querySelector(".account-sheet")) {
      render({ resetScroll: false });
      refreshSheet(V.accountSheet(S.get(), ui));
    } else if (!ui.sheetOpen) {
      render({ resetScroll: false });
    }
  }

  function askLogout() {
    if (!JS.sync) return;
    openDialog({
      title: "退出登录？",
      message: "退出后会停止自动同步，本机数据会保留。下次登录同一账号时，可以继续合并本机未上传的修改；如果换账号登录，会再询问是否用新账号的家庭覆盖本机。",
      dismissible: true,
      actions: [
        { label: "继续使用", kind: "primary", onClick: () => {} },
        { label: "退出登录", kind: "text danger", onClick: () => {
          JS.sync.logout();
          closeSheet(true);
          window.location.replace("login.html?reason=logout");
        } },
      ],
    });
  }

  async function runEnterExistingFamily() {
    try {
      const res = await JS.sync.enterExistingFamily();
      closeSheet(true);
      ui.activeTab = "today";
      ui.viewRole = JS.sync.getUiRole();
      render({ resetScroll: true });
      toast(res.message || "已进入家庭");
    } catch (err) {
      toast(err && err.message ? err.message : cloudFriendly(err));
      if (JS.sync.getMembership() && !JS.sync.isBound() && ui.sheetOpen && els.sheetLayer.querySelector(".account-sheet")) {
        refreshSheet(V.enterFamilySheet(S.get(), ui));
      } else if (!JS.sync.getMembership()) {
        closeSheet(true); render({ resetScroll: false });
      }
    }
  }

  function confirmEnterExistingFamily() {
    const sync = JS.sync; if (!sync || !sync.getMembership()) return;
    const mem = sync.getMembership();
    openDialog({
      title: `用云端数据替换本机并进入「${mem.familyName}」？`,
      message: "这台设备上当前的本机记录会被云端家庭数据替换；如果本机有想保留的内容，请先取消并导出备份。",
      dismissible: true,
      actions: [
        { label: "取消", kind: "primary", onClick: () => {} },
        { label: "替换并进入", kind: "text danger", onClick: () => { runEnterExistingFamily(); } },
      ],
    });
  }

  async function handleCreateFamilySubmit(form) {
    if (form.dataset.busy === "1") return;
    form.dataset.busy = "1"; setSubmitBusy(form, true, "创建中…");
    try {
      const fd = new FormData(form);
      const name = String(fd.get("name") || "").trim();
      const displayName = String(fd.get("displayName") || "").trim();
      const identity = String(fd.get("identity") || "");
      if (!name) throw new Error("请填写家庭名称");
      if (!displayName) throw new Error("请填写你在家庭里的称呼");
      if (["mom", "dad"].indexOf(identity) < 0) throw new Error("请选择你在家庭里的身份：妈妈或爸爸");
      if (identity === "dad") {
        const user = JS.sync.getUser() || {};
        const st = S.get();
        const autoName = String(user.name || "").trim();
        if ((st.profile.motherName === autoName || st.profile.motherName === "妈妈") && (!st.profile.fatherName || st.profile.fatherName === "爸爸")) {
          S.updateProfile({ fatherName: displayName || autoName || "爸爸", motherName: "妈妈" });
        }
      }
      const res = await JS.sync.createFamily({ name: name, displayName: displayName, identity: identity });
      closeSheet(true);
      ui.activeTab = "today";
      ui.viewRole = JS.sync.getUiRole();
      render({ resetScroll: true });
      toast(res.message || "家庭已创建并绑定");
    } catch (err) {
      toast(err && err.message ? err.message : cloudFriendly(err));
      setSubmitBusy(form, false);
    } finally { delete form.dataset.busy; }
  }

  async function handleJoinFamilySubmit(form) {
    if (form.dataset.busy === "1") return;
    form.dataset.busy = "1"; setSubmitBusy(form, true, "加入中…");
    try {
      const fd = new FormData(form);
      const code = String(fd.get("code") || "").trim().toUpperCase();
      const displayName = String(fd.get("displayName") || "").trim();
      if (code.length < 6) throw new Error("请输入完整的 8 位邀请码");
      if (!displayName) throw new Error("请填写你在家庭里的称呼");
      const res = await JS.sync.joinFamily({ code: code, displayName: displayName });
      closeSheet(true);
      ui.activeTab = "today";
      ui.viewRole = JS.sync.getUiRole();
      render({ resetScroll: true });
      toast(res.message || "已加入家庭");
    } catch (err) {
      if (err && err.code === "already_in_family") {
        toast(err.message);
        await JS.sync.revalidate();
        if (JS.sync.getMembership()) { replaceSheet(V.enterFamilySheet(S.get(), ui)); return; }
      }
      toast(err && err.message ? err.message : cloudFriendly(err));
      setSubmitBusy(form, false);
    } finally { delete form.dataset.busy; }
  }

  async function handleConflictSubmit(form) {
    if (!JS.sync) return;
    const pending = JS.sync.getPendingConflict();
    if (!pending) { closeSheet(true); render({ resetScroll: false }); return; }
    const choices = {};
    pending.conflicts.forEach((c, i) => {
      const checked = form.querySelector('input[name="cf-' + i + '"]:checked');
      choices[c.path] = checked && checked.value === "local" ? "local" : "remote";
    });
    setSubmitBusy(form, true, "合并中…");
    const res = await JS.sync.resolveConflicts(choices);
    if (res.status === "synced") {
      closeSheet(true);
      render({ resetScroll: false });
      toast(res.message || "冲突已处理并同步");
      return;
    }
    if (res.status === "conflict") {
      render({ resetScroll: false });
      refreshSheet(V.conflictSheet(S.get(), ui));
      toast(res.message || "有新的冲突需要确认");
      return;
    }
    setSubmitBusy(form, false);
    toast(res.message || "暂时无法同步，选择已保留在本页，请稍后再试");
  }

  async function handleCloudInviteSubmit(form) {
    if (!JS.sync) return;
    if (form.dataset.busy === "1") return;
    form.dataset.busy = "1"; setSubmitBusy(form, true, "生成中…");
    try {
      const fd = new FormData(form);
      const role = String(fd.get("role") || "co-caregiver");
      const hours = Number(fd.get("hours") || 168);
      const note = String(fd.get("note") || "").trim();
      const res = await JS.sync.createInvite({ role: role, hours: hours, note: note });
      render({ resetScroll: false });
      refreshSheet(V.cloudInviteSheet(S.get(), ui));
      if (res && res.invite) toast("邀请码已生成：" + res.invite.code + "（一次有效，仅给信任的家人）");
    } catch (err) {
      toast(cloudFriendly(err));
      setSubmitBusy(form, false);
    } finally { delete form.dataset.busy; }
  }

  async function reloadAdminUsers() {
    const res = await JS.sync.adminListUsers();
    ui.adminUsers = res.users || [];
    ui.adminError = "";
    return res;
  }

  async function openAdminFlow() {
    if (!JS.sync || !JS.sync.isAdmin()) return toast("仅超级管理员可查看");
    ui.adminUsers = null; ui.adminError = ""; ui.adminTab = ui.adminTab || "pending";
    openSheet(V.adminSheet(S.get(), ui));
    try {
      await reloadAdminUsers();
      if (ui.sheetOpen && els.sheetLayer.querySelector(".admin-sheet")) refreshSheet(V.adminSheet(S.get(), ui));
      render({ resetScroll: false });
    } catch (err) {
      ui.adminError = cloudFriendly(err); ui.adminUsers = [];
      if (ui.sheetOpen && els.sheetLayer.querySelector(".admin-sheet")) refreshSheet(V.adminSheet(S.get(), ui));
      toast(ui.adminError);
    }
  }

  async function refreshAdminAfterAction() {
    try { await reloadAdminUsers(); } catch (err) { ui.adminError = cloudFriendly(err); }
    render({ resetScroll: false });
    if (ui.sheetOpen && els.sheetLayer.querySelector(".admin-sheet")) refreshSheet(V.adminSheet(S.get(), ui));
  }

  async function runSwitchIdentity(target, oldDisplay) {
    const sync = JS.sync; if (!sync) return;
    try {
      const user = sync.getUser() || {};
      const res = await sync.switchIdentity(target);
      const cur = S.get();
      const autoName = String(user.name || "").trim();
      if (target === "dad" && (cur.profile.motherName === oldDisplay || cur.profile.motherName === autoName || cur.profile.motherName === "妈妈") && (!cur.profile.fatherName || cur.profile.fatherName === "爸爸")) {
        S.updateProfile({ fatherName: oldDisplay || autoName || "爸爸", motherName: "妈妈" });
      } else if (target === "mom" && (cur.profile.fatherName === oldDisplay || cur.profile.fatherName === autoName) && (cur.profile.motherName === "妈妈" || !cur.profile.motherName)) {
        S.updateProfile({ motherName: oldDisplay || autoName || "妈妈", fatherName: "爸爸" });
      }
      closeSheet(true);
      ui.viewRole = sync.getUiRole();
      render({ resetScroll: false });
      toast(res.message || "身份已切换");
    } catch (err) {
      toast(err && err.message ? err.message : cloudFriendly(err));
    }
  }

  function askSwitchIdentity(target) {
    const sync = JS.sync;
    if (!sync || !sync.isManager()) return toast("仅家庭管理员可以切换自己的身份");
    const oldDisplay = (sync.getMembership() || {}).displayName || "";
    if (target === "dad") {
      openDialog({
        title: "切换为爸爸身份？",
        message: "切换后界面与身份变为爸爸（共同照护者），仍保留家庭管理员权限。孕期与照护记录和妈妈保持一致，仍可查看与记录；如果家里还没有妈妈账号，可稍后邀请妈妈加入。",
        dismissible: true,
        actions: [
          { label: "取消", kind: "primary", onClick: () => {} },
          { label: "切换为爸爸", kind: "ghost", onClick: () => { runSwitchIdentity("dad", oldDisplay); } },
        ],
      });
    } else if (target === "mom") {
      openDialog({
        title: "切换为妈妈身份？",
        message: "切换后你将成为妈妈（数据所有者），可查看与维护全部家庭记录；每个家庭最多一位妈妈，如果已经有其他妈妈账号将无法切换。",
        dismissible: true,
        actions: [
          { label: "取消", kind: "primary", onClick: () => {} },
          { label: "切换为妈妈", kind: "ghost", onClick: () => { runSwitchIdentity("mom", oldDisplay); } },
        ],
      });
    }
  }

  /* ---------- 点击事件 ---------- */
  function handleClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "close-sheet") {
      const wasOpen = ui.sheetOpen;
      closeSheet();
      if (wasOpen) render({ resetScroll: false });
      return;
    }
    if (action === "dialog-dismiss") {
      if (ui.dialog && ui.dialog.dismissible !== false) { const d = ui.dialog.onDismiss; closeDialog(); if (d) d(); }
      return;
    }
    if (action === "dialog-choice") {
      const idx = Number(el.dataset.index);
      const act = ui.dialog && ui.dialog.actions ? ui.dialog.actions[idx] : null;
      if (!act) return;
      closeDialog();
      if (act.onClick) act.onClick();
      return;
    }
    if (!guard(action)) return;

    if (action === "switch-tab") { closeSheet(true); return switchTab(el.dataset.tab); }
    if (action === "open-records") { if (ui.sheetOpen) closeSheet(true); return openRecords(el.dataset.tab); }
    if (action === "set-records-tab") { S.setRecordsTab(el.dataset.tab); return render({ resetScroll: true, enter: true }); }
    if (action === "toggle-theme") { S.toggleTheme(); return render({ resetScroll: false }); }
    if (action === "open-delivery") { if (ui.sheetOpen) closeSheet(true); return openRecords("delivery"); }
    if (action === "water-step") {
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const now = new Date();
      const log = S.getNutritionLog(now) || { water: 0, meals: {}, note: "" };
      const delta = Number(el.dataset.waterStep) || 0;
      const next = Math.min(20, Math.max(0, (Number(log.water) || 0) + delta));
      S.saveNutritionLog({ water: next, meals: log.meals || {}, note: log.note || "" });
      const input = document.getElementById("waterInput");
      const display = document.getElementById("waterDisplay");
      if (input) input.value = String(next);
      if (display) display.textContent = String(next);
      return;
    }

    if (action === "set-view-role") {
      if (JS.sync && JS.sync.isBound()) return toast("已绑定家庭账号：身份与权限由家庭角色决定，不能切换演示视角");
      const role = el.dataset.role;
      if (["dad", "mom", "viewer"].includes(role)) { ui.viewRole = role; render({ resetScroll: false }); toast(`已切换为${role === "dad" ? "爸爸（共同照护者）" : role === "mom" ? "妈妈（数据所有者）" : "祖辈（只读）"}视角`); }
      return;
    }

    if (action === "set-stage") {
      if (JS.sync && JS.sync.isBound()) return toast("已绑定家庭账号：阶段由家庭档案决定；宝宝出生请用“宝宝出生了”，不能切换演示阶段");
      const stage = el.dataset.stage;
      if (S.get().activeSession) return toast("先结束或放弃进行中的胎动记录，再切换阶段");
      closeSheet(true); S.setStage(stage);
      if (el.dataset.return) ui.activeTab = el.dataset.return;
      render({ resetScroll: true });
      toast(stage === "newborn" ? "已切换到新生儿阶段（演示视图）" : "已切换到孕期阶段（演示视图）");
      return;
    }
    if (action === "reset-demo") return handleReset();

    if (action === "open-quick") { openSheet(V.quickSheet(S.get(), ui)); return; }
    if (action === "open-notices") { openSheet(V.noticesSheet(S.get(), ui)); return; }
    if (action === "open-nutrition") { openSheet(V.nutritionSheet(S.get(), ui)); return; }
    if (action === "open-photos") {
      const sheet = V.photosSheet ? V.photosSheet(S.get(), ui) : null;
      if (!sheet) return;
      if (ui.sheetOpen) closeSheet(true);
      openSheet(sheet);
      return;
    }
    if (action === "reset-photo") {
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改封面");
      const ok = S.clearPhoto(el.dataset.slot || "");
      render({ resetScroll: false });
      if (ui.sheetOpen && V.photosSheet) refreshSheet(V.photosSheet(S.get(), ui));
      return toast(ok ? "已恢复默认图片" : "当前已经是默认图片");
    }
    if (action === "open-meal") { openMealSheet(el.dataset.meal); return; }
    if (action === "close-meal") { openSheet(V.nutritionSheet(S.get(), ui)); return; }
    if (action === "meal-food-toggle") { toggleMealFood(el.dataset.id); refreshSheet(V.mealSheet(S.get(), ui)); return; }
    if (action === "meal-qty") { stepMealFood(el.dataset.id, Number(el.dataset.delta) || 0); refreshSheet(V.mealSheet(S.get(), ui)); return; }
    if (action === "delete-meal") {
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const id = el.dataset.id || ui.mealEditId;
      if (!id) return;
      const ok = S.deleteMealLog(id);
      render({ resetScroll: false });
      openSheet(V.nutritionSheet(S.get(), ui));
      return toast(ok ? "这一餐的记录已删除" : "没有找到这条记录");
    }
    if (action === "open-med-plan-form") {
      const plan = el.dataset.id ? S.getMedPlan(el.dataset.id) : null;
      openSheet(V.medPlanForm(S.get(), plan));
      return;
    }
    if (action === "toggle-med-taken") {
      const taken = S.toggleMedTaken(el.dataset.id, new Date());
      render({ resetScroll: false });
      refreshSheet(V.nutritionSheet(S.get(), ui));
      toast(taken ? "已打卡" : "已取消打卡");
      return;
    }
    if (action === "delete-med-plan") {
      const plan = S.getMedPlan(el.dataset.id);
      if (!plan) return;
      openDialog({
        title: `删除“${plan.title}”这条提醒？`, message: "删除后，对应的每日打卡记录也会一起清除，无法恢复。", dismissible: true,
        actions: [
          { label: "先不删", kind: "primary", onClick: () => {} },
          { label: "删除提醒", kind: "text danger", onClick: () => { S.deleteMedPlan(plan.id); render({ resetScroll: false }); replaceSheet(V.nutritionSheet(S.get(), ui)); toast("提醒已删除"); } },
        ],
      });
      return;
    }
    if (action === "open-symptoms") { openSheet(V.symptomsSheet(S.get(), ui)); return; }
    if (action === "delete-symptom") {
      const id = el.dataset.id;
      openDialog({
        title: "删除这条症状记录？", message: "删除后无法恢复，统计与最近症状会同步更新。", dismissible: true,
        actions: [
          { label: "先不删", kind: "primary", onClick: () => {} },
          { label: "删除记录", kind: "text danger", onClick: () => { S.deleteSymptom(id); render({ resetScroll: false }); refreshSheet(V.symptomsSheet(S.get(), ui)); toast("症状记录已删除"); } },
        ],
      });
      return;
    }
    if (action === "open-mood") { openSheet(V.moodSheet(S.get(), ui)); return; }
    if (action === "open-breathing") { openSheet(V.breathingSheet()); return; }
    if (action === "toggle-breath") { if (ui.breathRunning) stopBreath(true); else startBreath(); return; }
    if (action === "open-growth") { openSheet(V.growthSheet(S.get(), ui)); return; }
    if (action === "open-growth-form") { openSheet(V.growthFormSheet(S.get())); return; }
    if (action === "set-growth-metric") { ui.growthMetric = el.dataset.metric || "weight"; refreshSheet(V.growthSheet(S.get(), ui)); return; }
    if (action === "delete-growth") {
      const id = el.dataset.id;
      openDialog({
        title: "删除这天的测量记录？", message: "删除后曲线会重新计算，无法恢复。", dismissible: true,
        actions: [
          { label: "先不删", kind: "primary", onClick: () => {} },
          { label: "删除记录", kind: "text danger", onClick: () => { S.deleteGrowth(id); render({ resetScroll: false }); refreshSheet(V.growthSheet(S.get(), ui)); toast("测量记录已删除"); } },
        ],
      });
      return;
    }
    if (action === "open-milestones") { openSheet(V.milestonesSheet(S.get(), ui)); return; }
    if (action === "toggle-milestone") {
      const item = S.toggleMilestone(el.dataset.id);
      if (!item) return;
      render({ resetScroll: false });
      refreshSheet(V.milestonesSheet(S.get(), ui));
      toast(item.done ? `已记录：${item.title}` : "已取消这条记录");
      return;
    }
    if (action === "open-newborn-history") { openSheet(V.newbornHistorySheet(S.get())); return; }
    if (action === "open-birth") { openSheet(V.birthSheet()); return; }
    if (action === "open-appointment-form") { openSheet(V.appointmentFormSheet(S.get())); return; }
    if (action === "start-flow" || action === "open-fetal-flow") { if (ui.sheetOpen) closeSheet(true); return startFlow(); }
    if (action === "open-fetal-prep") return openPrep();
    if (action === "start-session") {
      const posInput = document.querySelector('#sessionLayer input[name="prepPosition"]:checked');
      const position = (posInput && posInput.value) || ui.prepPosition || "左侧卧";
      ui.prepPosition = position; ui.hourAlerted = false;
      if (!S.startActiveSession(position)) return toast("当前是新生儿阶段，胎动计时在孕期使用");
      ui.summaryId = null; ui.sessionView = "active"; renderSessionView(); startTicker(); updateActiveUI(); vibrate(12);
      return;
    }
    if (action === "tap-fetal") return tapFetal();
    if (action === "undo-tap") { S.undoActiveTap(); updateActiveUI(); return; }
    if (action === "pause-session") return pauseSession();
    if (action === "resume-session") return resumeSession();
    if (action === "finish-session") return finishActiveFlow();
    if (action === "request-exit-session") return requestExitActive();
    if (action === "close-session") { hideSessionLayer(); render({ resetScroll: false }); return; }
    if (action === "finish-summary" || action === "save-and-close-session") return finishSummary();
    if (action === "summary-go-stats") return summaryGoStats();
    if (action === "restart-session") return restartSession();

    if (action === "open-fetal-stats") { ui.fetalStatsDate = ui.fetalStatsDate || U.dateKey(new Date()); openSheet(V.fetalStatsSheet(S.get(), ui)); return; }
    if (action === "select-fetal-date") { ui.fetalStatsDate = el.dataset.date; openSheet(V.fetalStatsSheet(S.get(), ui)); return; }
    if (action === "open-all-fetal") { openSheet(V.allFetalSheet(S.get())); return; }
    if (action === "open-manual-session") return openManual(el.dataset.date);
    if (action === "open-session-detail") { const s = S.getSession(el.dataset.id); return openSheet(V.sessionDetailSheet(s)); }
    if (action === "delete-session") return handleDeleteSession(el.dataset.id);

    if (action === "open-contraction") { openContractionSheet(); return; }
    if (action === "tap-contraction") {
      const res = S.addContractionTap(ui.contractionIntensity || "中");
      ui.contractionLastTapId = res.item.id;
      vibrate([10, 30, 10]);
      refreshSheet(V.contractionSheet(ui));
      startContractionTicker();
      toast(res.gapSec == null ? "已记录第一次宫缩" : `已记录 · 距上次 ${V.formatGapSec(res.gapSec)}`);
      return;
    }
    if (action === "set-contraction-intensity") {
      const lvl = ["轻", "中", "强"].includes(el.dataset.intensity) ? el.dataset.intensity : "中";
      ui.contractionIntensity = lvl;
      if (ui.contractionLastTapId && S.getContractions().some((c) => c.id === ui.contractionLastTapId)) {
        S.updateContractionIntensity(ui.contractionLastTapId, lvl);
        refreshSheet(V.contractionSheet(ui));
        toast("这次强度已改为：" + lvl);
      } else {
        refreshSheet(V.contractionSheet(ui));
      }
      return;
    }
    if (action === "undo-contraction") {
      if (ui.contractionLastTapId) {
        S.deleteContraction(ui.contractionLastTapId);
        ui.contractionLastTapId = null;
        refreshSheet(V.contractionSheet(ui));
        startContractionTicker();
        toast("已撤销刚才的宫缩记录");
      }
      return;
    }
    if (action === "open-vitals") { if (ui.sheetOpen) closeSheet(true); openSheet(V.vitalsSheet()); return; }
    if (action === "open-next-visit") {
      const appt = S.getUpcomingAppointments()[0];
      if (!appt) return toast("暂无待产检，可在“记录 → 产检”直接记录一次");
      if (ui.sheetOpen) closeSheet(true);
      return openSheet(V.visitPrep(S.get(), appt));
    }
    if (action === "open-visit") {
      const state = S.get();
      const appt = state.appointments.find((a) => a.id === el.dataset.id) || S.getUpcomingAppointments()[0];
      return openSheet(V.visitPrep(state, appt));
    }
    if (action === "open-visit-form") {
      const state = S.get();
      const appt = state.appointments.find((a) => a.id === el.dataset.id);
      return replaceSheet(V.visitForm(state, appt));
    }
    if (action === "open-manual-visit") return openSheet(V.visitForm(S.get(), null));
    if (action === "open-visit-detail") return openSheet(V.visitDetail(S.getVisit(el.dataset.id)));
    if (action === "delete-visit") {
      const visit = S.getVisit(el.dataset.id);
      if (!visit) return;
      openDialog({
        title: "删除这次产检记录？", message: `${U.formatMD(visit.date)} 的产检记录会被删除，无法恢复；已更新的下一次预约不会被撤销。`, dismissible: true,
        actions: [
          { label: "先不删", kind: "primary", onClick: () => {} },
          { label: "删除记录", kind: "text danger", onClick: () => { S.deleteVisit(visit.id); closeSheet(true); render({ resetScroll: false }); toast("产检记录已删除"); } },
        ],
      });
      return;
    }
    if (action === "toggle-bag") { S.toggleBag(el.dataset.id); render({ resetScroll: false }); return; }
    if (action === "toggle-today") { const role = ui.viewRole === "mom" ? "mom" : "dad"; S.toggleRoleTodayTask(role, S.get().stage, el.dataset.id); render({ resetScroll: false }); return; }
    if (action === "toggle-task") { S.toggleTask(S.get().stage, el.dataset.id); render({ resetScroll: false }); return; }

    if (action === "open-baby-form") { if (ui.sheetOpen) closeSheet(true); return openSheet(V.babyFormSheet(el.dataset.kind)); }
    if (action === "end-sleep") {
      const ev = S.endSleep(el.dataset.id);
      render({ resetScroll: false });
      if (ui.sheetOpen && els.sheetLayer.querySelector(".notice-list")) refreshSheet(V.noticesSheet(S.get(), ui));
      return toast(ev ? `睡眠已结束，共 ${U.formatDuration(ev.minutes)}` : "没有进行中的睡眠记录");
    }

    if (action === "open-handoff") return openSheet(V.handoffForm(S.get()));
    if (action === "take-over") { S.takeOver(); render({ resetScroll: false }); return toast("已接手当前班次，交接卡已更新"); }

    if (action === "open-vaccines") { openSheet(V.vaccinesSheet(S.get(), ui)); return; }
    if (action === "set-vaccine-filter") { ui.vaccineFilter = el.dataset.filter || "upcoming"; refreshSheet(V.vaccinesSheet(S.get(), ui)); return; }
    if (action === "open-vaccine-form") {
      const item = el.dataset.id ? S.getVaccine(el.dataset.id) : null;
      openSheet(V.vaccineFormSheet(S.get(), item));
      return;
    }
    if (action === "mark-vaccine") {
      const done = S.toggleVaccine(el.dataset.id);
      if (!done) return;
      render({ resetScroll: false }); refreshSheet(V.vaccinesSheet(S.get(), ui)); return toast("已标记完成，时间线已更新");
    }
    if (action === "undo-vaccine") {
      const item = S.getVaccine(el.dataset.id);
      if (!item) return;
      openDialog({
        title: "撤销这项“已完成”？", message: `“${item.title}”会回到待办列表，并从宝宝时间线移除对应的完成记录。`, dismissible: true,
        actions: [
          { label: "保持完成", kind: "primary", onClick: () => {} },
          { label: "撤销完成", kind: "text danger", onClick: () => { S.unmarkVaccine(item.id); render({ resetScroll: false }); refreshSheet(V.vaccinesSheet(S.get(), ui)); toast("已撤销完成，项目回到待办"); } },
        ],
      });
      return;
    }
    if (action === "delete-vaccine") {
      const item = S.getVaccine(el.dataset.id);
      if (!item) return;
      if (item.done) return toast("已完成的项目会保留在记录中，请先撤销完成");
      openDialog({
        title: `删除“${item.title}”？`, message: "删除后不再提醒，也无法恢复。", dismissible: true,
        actions: [
          { label: "先不删", kind: "primary", onClick: () => {} },
          { label: "删除计划", kind: "text danger", onClick: () => { S.deleteVaccine(item.id); render({ resetScroll: false }); replaceSheet(V.vaccinesSheet(S.get(), ui)); toast("计划已删除"); } },
        ],
      });
      return;
    }

    if (action === "open-knowledge") return openSheet(V.knowledgeSheet(el.dataset.card || ""));
    if (action === "open-reminder") return openSheet(V.reminderSheet(S.get()));
    if (action === "open-notifications") return openSheet(V.notificationsSheet(S.get()));
    if (action === "open-account") { openSheet(V.accountSheet(S.get(), ui)); return; }
    if (action === "switch-identity") { askSwitchIdentity(el.dataset.identity === "mom" ? "mom" : "dad"); return; }
    if (action === "open-bind") { ensureCleanLocalForBind(); render({ resetScroll: false }); openSheet(V.bindSheet(S.get(), ui)); return; }
    if (action === "open-admin") { openAdminFlow(); return; }
    if (action === "set-admin-tab") { ui.adminTab = el.dataset.tab || "pending"; refreshSheet(V.adminSheet(S.get(), ui)); return; }
    if (action === "admin-approve") {
      if (!JS.sync || !JS.sync.isAdmin()) return toast("仅超级管理员可操作");
      const target = (ui.adminUsers || []).find((u) => u.id === el.dataset.id);
      if (!target) return;
      (async function () {
        try {
          await JS.sync.adminApproveUser(target.id);
          toast("已批准：" + (target.name || target.email) + "，对方现在可以登录了");
          await refreshAdminAfterAction();
        } catch (err) { toast(cloudFriendly(err)); }
      })();
      return;
    }
    if (action === "admin-revoke") {
      if (!JS.sync || !JS.sync.isAdmin()) return toast("仅超级管理员可操作");
      const target = (ui.adminUsers || []).find((u) => u.id === el.dataset.id);
      if (!target) return;
      openDialog({
        title: `停用“${target.name || target.email}”？`,
        message: "停用后对方将无法登录，已登录的设备会在下次同步时被退出；账号和家庭数据保留，之后可在这里恢复访问。",
        dismissible: true,
        actions: [
          { label: "先不停用", kind: "primary", onClick: () => {} },
          { label: "停用账号", kind: "text danger", onClick: () => {
            (async function () {
              try { await JS.sync.adminRevokeUser(target.id); toast("已停用该账号"); await refreshAdminAfterAction(); }
              catch (err) { toast(cloudFriendly(err)); }
            })();
          } },
        ],
      });
      return;
    }
    if (action === "admin-reject") {
      if (!JS.sync || !JS.sync.isAdmin()) return toast("仅超级管理员可操作");
      const target = (ui.adminUsers || []).find((u) => u.id === el.dataset.id);
      if (!target) return;
      openDialog({
        title: `拒绝并删除“${target.name || target.email}”的申请？`,
        message: "删除后该邮箱可以重新提交申请，无法恢复。",
        dismissible: true,
        actions: [
          { label: "先不删除", kind: "primary", onClick: () => {} },
          { label: "拒绝并删除", kind: "text danger", onClick: () => {
            (async function () {
              try { await JS.sync.adminRejectUser(target.id); toast("已拒绝并删除申请"); await refreshAdminAfterAction(); }
              catch (err) { toast(cloudFriendly(err)); }
            })();
          } },
        ],
      });
      return;
    }
    if (action === "open-enter-family") { openSheet(V.enterFamilySheet(S.get(), ui)); return; }
    if (action === "open-conflict") { openSheet(V.conflictSheet(S.get(), ui)); return; }
    if (action === "sync-now") { runSyncNow(); return; }
    if (action === "logout-account") { askLogout(); return; }
    if (action === "enter-existing-family") { confirmEnterExistingFamily(); return; }
    if (action === "copy-invite-code") { copyText(el.dataset.code || "").then((ok) => toast(ok ? "邀请码已复制，请发给信任的家人" : "复制失败，请长按邀请码手动复制")); return; }
    if (action === "open-data") { openSheet(V.dataSheet()); return; }
    if (action === "open-start-fresh") {
      if (cloudBound()) return toast("当前已绑定云端家庭，不能新建家庭覆盖云端数据；请先在账号页退出登录");
      openSheet(V.startFreshSheet());
      return;
    }
    if (action === "open-privacy") { openSheet(V.privacySheet()); return; }
    if (action === "open-about") { openSheet(V.aboutSheet()); return; }
    if (action === "open-profile-edit") { openSheet(V.profileSheet(S.get())); return; }

    if (action === "invite-family") {
      if (cloudBound()) { openCloudInviteFlow(); return; }
      openSheet(V.inviteSheet(S.get(), ui));
      return;
    }
    if (action === "cloud-remove-member") {
      if (!JS.sync) return;
      const member = JS.sync.getMembers().find((m) => m.id === el.dataset.id);
      if (!member) return;
      openDialog({
        title: `移除家庭成员“${member.displayName || "成员"}”？`,
        message: "移除后对方会失去这个家庭的同步权限，无法再拉取新记录；本机上的最近数据不会被远程删除。如需再次加入，需要重新生成邀请码。",
        dismissible: true,
        actions: [
          { label: "先不移除", kind: "primary", onClick: () => {} },
          { label: "移除成员", kind: "text danger", onClick: async () => {
            try {
              await JS.sync.removeMember(member.id);
              render({ resetScroll: false });
              refreshSheet(V.cloudInviteSheet(S.get(), ui));
              toast("已移除家庭成员");
            } catch (err) { toast(cloudFriendly(err)); }
          } },
        ],
      });
      return;
    }
    if (action === "cloud-revoke-invite") {
      if (!JS.sync) return;
      openDialog({
        title: "作废这个邀请码？",
        message: "作废后这个邀请码不能再用于加入家庭，对方将看到“邀请码已失效”。",
        dismissible: true,
        actions: [
          { label: "保留", kind: "primary", onClick: () => {} },
          { label: "作废邀请码", kind: "text danger", onClick: async () => {
            try {
              await JS.sync.revokeInvite(el.dataset.id);
              refreshSheet(V.cloudInviteSheet(S.get(), ui));
              toast("邀请码已作废");
            } catch (err) { toast(cloudFriendly(err)); }
          } },
        ],
      });
      return;
    }
    if (action === "remove-member") {
      const member = S.get().family.find((f) => f.id === el.dataset.id);
      if (!member) return;
      openDialog({
        title: `移除“${member.name}”？`, message: "移除后这位成员不再出现在本地家庭名单里；已有记录会保留。", dismissible: true,
        actions: [
          { label: "先不移除", kind: "primary", onClick: () => {} },
          { label: "移除成员", kind: "text danger", onClick: () => { S.removeFamilyMember(member.id); render({ resetScroll: false }); refreshSheet(V.inviteSheet(S.get(), ui)); toast("已移除家庭成员"); } },
        ],
      });
      return;
    }
    if (action === "copy-invite") {
      copyText("我在用「接手」记录孕产和宝宝照护，想邀请你加入我们的家庭空间，一起分担照护。").then((ok) => toast(ok ? "邀请说明已复制；多设备加入将在接入服务后生效" : "复制失败，请手动长按选择文本"));
      return;
    }
    if (action === "copy-support") {
      copyText(S.getSupportText(new Date())).then((ok) => toast(ok ? "支持提示已复制，可以发给爸爸" : "复制失败，请手动长按选择文本"));
      return;
    }
    if (action === "export-data") { if (downloadJSON()) return; return toast("已导出 JSON 备份，请妥善保管"); }
  }

  /* ---------- 表单提交 ---------- */
  function handleSubmit(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const id = form.id;
    if (id === "familyCreateForm") { e.preventDefault(); handleCreateFamilySubmit(form); return; }
    if (id === "familyJoinForm") { e.preventDefault(); handleJoinFamilySubmit(form); return; }
    if (id === "conflictForm") { e.preventDefault(); handleConflictSubmit(form); return; }
    if (id === "cloudInviteForm") {
      e.preventDefault();
      if (!JS.sync || !JS.sync.isManager()) return toast("仅家庭管理员或妈妈可以生成邀请码");
      handleCloudInviteSubmit(form);
      return;
    }
    if (ui.viewRole === "viewer") { e.preventDefault(); return toast("当前为祖辈视角：只读，不能保存"); }

    if (id === "manualForm") { e.preventDefault(); return handleManualSubmit(form); }
    if (id === "visitForm") { e.preventDefault(); return handleVisitSubmit(form); }
    if (id === "babyForm") { e.preventDefault(); return handleBabySubmit(form); }
    if (id === "profileForm") { e.preventDefault(); return handleProfileSubmit(form); }

    if (id === "mealForm") {
      e.preventDefault();
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const items = mealItemsForSave();
      if (!items.length) return toast("先点选至少一样食物");
      const fd = new FormData(form);
      const note = String(fd.get("note") || ui.mealNote || "").trim();
      const meal = ui.mealMeal || "breakfast";
      const label = { breakfast: "早餐", lunch: "午餐", dinner: "晚餐", snack: "加餐" }[meal] || "这一餐";
      const saved = S.saveMealLog({ id: ui.mealEditId || "", meal, items, note });
      if (!saved) return toast("保存失败，请再试一次");
      ui.mealEditId = saved.id;
      render({ resetScroll: false });
      openSheet(V.nutritionSheet(S.get(), ui));
      return toast(`${label}已记录 · 约 ${saved.kcal} 千卡`);
    }
    if (id === "nutritionForm") {
      e.preventDefault();
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const fd = new FormData(form);
      const meals = { breakfast: false, lunch: false, dinner: false, snack: false };
      form.querySelectorAll('input[name="meal"]:checked').forEach((input) => { meals[input.value] = true; });
      const water = Math.min(20, Math.max(0, Math.round(Number(fd.get("water")) || 0)));
      S.saveNutritionLog({ water, meals, note: String(fd.get("note") || "") });
      render({ resetScroll: false });
      refreshSheet(V.nutritionSheet(S.get(), ui));
      return toast("今日营养记录已保存");
    }
    if (id === "medPlanForm") {
      e.preventDefault();
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const fd = new FormData(form);
      const planId = form.dataset.id || "";
      const title = String(fd.get("title") || "").trim();
      const time = String(fd.get("time") || "");
      if (!title) return toast("请填写提醒名称");
      if (!/^\d{2}:\d{2}$/.test(time)) return toast("请选择提醒时间");
      const saved = S.saveMedPlan({
        stage: form.dataset.stage, title, time, timing: String(fd.get("timing") || ""),
        doseText: String(fd.get("doseText") || ""), note: String(fd.get("note") || ""),
        enabled: form.elements.enabled ? !!form.elements.enabled.checked : true,
      }, planId);
      if (!saved) return toast("保存失败，请检查名称和时间");
      render({ resetScroll: false });
      openSheet(V.nutritionSheet(S.get(), ui));
      return toast(planId ? "提醒已更新" : "提醒已添加");
    }
    if (id === "symptomForm") {
      e.preventDefault();
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const fd = new FormData(form);
      const symptom = String(fd.get("symptom") || "").trim();
      const date = String(fd.get("date") || "");
      const time = String(fd.get("time") || "");
      const today = U.dateKey(new Date());
      if (!symptom) return toast("请选择最主要的不适");
      if (!date || date > today) return toast("请选择不晚于今天的日期");
      if (!/^\d{2}:\d{2}$/.test(time)) return toast("请填写记录时间");
      const severity = ["轻", "中", "重"].includes(String(fd.get("severity"))) ? String(fd.get("severity")) : "轻";
      S.addSymptom({ date, time, symptom, severity, note: String(fd.get("note") || "") });
      render({ resetScroll: false });
      refreshSheet(V.symptomsSheet(S.get(), ui));
      return toast("症状记录已保存");
    }
    if (id === "prenatalMoodForm") {
      e.preventDefault();
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const fd = new FormData(form);
      const sleepRaw = String(fd.get("sleepHours") || "").trim();
      const sleep = Number(sleepRaw);
      if (!sleepRaw || !Number.isFinite(sleep) || sleep < 0 || sleep > 24) return toast("睡眠时长请填 0–24 小时");
      const mood = String(fd.get("mood") || "平稳");
      S.savePrenatalMood({ mood, sleepHours: sleep, note: String(fd.get("note") || ""), shared: true });
      render({ resetScroll: false });
      if (form.closest("#sheetLayer")) refreshSheet(V.moodSheet(S.get(), ui));
      return toast(mood === "低落" || mood === "焦虑" || mood === "易怒" ? "已保存。谢谢愿意说出来，支持提示已更新。" : "今日心情已保存");
    }
    if (id === "growthForm") {
      e.preventDefault();
      const fd = new FormData(form);
      const date = String(fd.get("date") || "");
      const today = U.dateKey(new Date());
      const birth = S.get().profile.babyBirthDate;
      if (!date) return toast("请选择测量日期");
      if (date > today) return toast("测量日期不能晚于今天");
      if (birth && date < birth) return toast("测量日期不能早于宝宝出生日期");
      const readNum = (key) => { const raw = String(fd.get(key) || "").trim(); return raw ? Number(raw) : null; };
      const w = readNum("weightKg"), l = readNum("lengthCm"), h = readNum("headCm");
      if ([w, l, h].some((x) => x != null && !Number.isFinite(x))) return toast("测量数值格式不正确");
      if (w == null && l == null && h == null) return toast("体重、身长、头围至少填一项");
      if (w != null && (w < 1.5 || w > 20)) return toast("体重请填 1.5–20 kg");
      if (l != null && (l < 30 || l > 90)) return toast("身长请填 30–90 cm");
      if (h != null && (h < 20 || h > 55)) return toast("头围请填 20–55 cm");
      S.saveGrowth({ date, weightKg: w, lengthCm: l, headCm: h, note: String(fd.get("note") || "") });
      render({ resetScroll: false });
      replaceSheet(V.growthSheet(S.get(), ui));
      return toast("成长记录已保存");
    }
    if (id === "vaccineForm") {
      e.preventDefault();
      const fd = new FormData(form);
      const itemId = form.dataset.id || "";
      const title = String(fd.get("title") || "").trim();
      const due = String(fd.get("due") || "");
      if (!title) return toast("请填写疫苗或体检名称");
      if (!due) return toast("请选择日期");
      const saved = S.saveVaccine({
        kind: fd.get("kind") === "checkup" ? "checkup" : "vaccine", title, due,
        place: String(fd.get("place") || ""), note: String(fd.get("note") || ""),
      }, itemId);
      if (!saved) return toast("保存失败，请检查名称和日期");
      render({ resetScroll: false });
      replaceSheet(V.vaccinesSheet(S.get(), ui));
      return toast(itemId ? "计划已更新" : "计划已添加");
    }
    if (id === "appointmentForm") {
      e.preventDefault();
      const fd = new FormData(form);
      const date = String(fd.get("date") || "");
      const time = String(fd.get("time") || "");
      const items = String(fd.get("items") || "").trim();
      const today = U.dateKey(new Date());
      if (!date) return toast("请选择产检日期");
      if (date < today) return toast("产检预约日期不能早于今天");
      if (!/^\d{2}:\d{2}$/.test(time)) return toast("请选择产检时间");
      if (!items) return toast("请填写检查项目");
      S.addAppointment({ date, time, items, hospital: String(fd.get("hospital") || "").trim() });
      S.setRecordsTab("visit");
      closeSheet(true);
      ui.activeTab = "records";
      render({ resetScroll: true });
      return toast("产检预约已添加，已更新下一次产检");
    }
    if (id === "birthForm") {
      e.preventDefault();
      const fd = new FormData(form);
      const date = String(fd.get("date") || "");
      const today = U.dateKey(new Date());
      if (!date) return toast("请选择宝宝出生日期");
      if (date > today) return toast("出生日期不能晚于今天");
      const weightRaw = String(fd.get("weightG") || "").trim();
      const heightRaw = String(fd.get("heightCm") || "").trim();
      const weightG = weightRaw ? Number(weightRaw) : null;
      const heightCm = heightRaw ? Number(heightRaw) : null;
      if (weightG != null && (!Number.isFinite(weightG) || weightG < 500 || weightG > 7000)) return toast("出生体重请填 500–7000 g，或留空");
      if (heightCm != null && (!Number.isFinite(heightCm) || heightCm < 30 || heightCm > 65)) return toast("出生身长请填 30–65 cm，或留空");
      S.completeBirth({
        date, time: String(fd.get("time") || ""), hospital: String(fd.get("hospital") || ""),
        delivery: ["顺产", "剖宫产", "其他"].includes(String(fd.get("delivery"))) ? String(fd.get("delivery")) : "顺产",
        weightG, heightCm,
      });
      closeSheet(true);
      ui.activeTab = "today";
      render({ resetScroll: true });
      return toast("已记录出生信息，进入新生儿阶段");
    }
    if (id === "startFreshForm") {
      e.preventDefault();
      const fd = new FormData(form);
      const stage = fd.get("stage") === "newborn" ? "newborn" : "pregnancy";
      const today = U.dateKey(new Date());
      const dueDate = String(fd.get("dueDate") || "");
      const birthDate = String(fd.get("babyBirthDate") || "");
      if (stage === "pregnancy" && !dueDate) return toast("请填写预产期");
      if (stage === "newborn") {
        if (!birthDate) return toast("请填写宝宝出生日期");
        if (birthDate > today) return toast("出生日期不能晚于今天");
      }
      const payload = {
        stage, dueDate, babyBirthDate: birthDate,
        motherName: String(fd.get("motherName") || "").trim(), fatherName: String(fd.get("fatherName") || "").trim(),
        babyName: String(fd.get("babyName") || "").trim(), hospital: String(fd.get("hospital") || "").trim(),
      };
      openDialog({
        title: "创建新家庭并清空当前数据？",
        message: "当前设备上的全部记录会被清空，且无法恢复。请确认已经导出备份，或先取消。",
        dismissible: true,
        actions: [
          { label: "取消", kind: "primary", onClick: () => {} },
          { label: "清空并创建", kind: "text danger", onClick: () => {
            S.startFresh(payload);
            closeSheet(true);
            ui.activeTab = "today";
            ui.fetalStatsDate = U.dateKey(new Date());
            ui.growthMetric = "weight";
            ui.vaccineFilter = "upcoming";
            render({ resetScroll: true });
            toast("已创建你的家庭，开始记录吧");
          } },
        ],
      });
      return;
    }
    if (id === "memberForm") {
      e.preventDefault();
      if (ui.viewRole !== "mom" && !isLocalMode()) return toast("仅妈妈（数据所有者）可管理家庭成员");
      const fd = new FormData(form);
      const name = String(fd.get("name") || "").trim();
      const roleKey = String(fd.get("roleKey") || "viewer");
      if (!name) return toast("请填写成员称呼");
      if (!["co-caregiver", "viewer", "temporary"].includes(roleKey)) return toast("请选择成员角色");
      if (S.get().family.some((f) => f.name === name)) return toast("已经有同名成员，换个称呼试试");
      const member = S.addFamilyMember({ name, roleKey });
      if (!member) return toast("添加失败，请检查称呼");
      render({ resetScroll: false });
      refreshSheet(V.inviteSheet(S.get(), ui));
      return toast(`已添加家庭成员：${name}`);
    }

    if (id === "vitalsForm") {
      e.preventDefault(); const fd = new FormData(form);
      const weight = Number(fd.get("weight")); const sys = Math.round(Number(fd.get("systolic"))); const dia = Math.round(Number(fd.get("diastolic")));
      if (!Number.isFinite(weight) || weight <= 0) return toast("请填写体重");
      if (!Number.isFinite(sys) || !Number.isFinite(dia) || sys < 60 || dia < 40 || sys <= dia) return toast("请填写有效的血压");
      S.addVitals({ weight, systolic: sys, diastolic: dia, note: String(fd.get("note") || "") });
      render({ resetScroll: false }); refreshSheet(V.vitalsSheet()); return toast("体重/血压记录已保存");
    }
    if (id === "handoffForm") {
      e.preventDefault(); const state = S.get(); const to = state.handoff.current === "爸爸" ? "妈妈" : "爸爸"; const fd = new FormData(form);
      S.confirmHandoff({ to, momStatus: String(fd.get("momStatus") || "").trim(), note: String(fd.get("note") || "").trim(), todo: String(fd.get("todo") || "").trim() });
      closeSheet(); render({ resetScroll: false }); return toast(`已交接给${to}，当前照护人已切换`);
    }
    if (id === "momLogForm") {
      e.preventDefault();
      if (!canRecordHealth()) return toast("当前身份为只读，不能修改记录");
      const fd = new FormData(form);
      S.saveMomLog({ mood: String(fd.get("mood") || "平稳"), pain: String(fd.get("pain") || "无"), lochia: String(fd.get("lochia") || "正常"), sleepHours: Number(fd.get("sleepHours") || 0), note: String(fd.get("note") || ""), shared: true });
      render({ resetScroll: false });
      const mood = String(fd.get("mood") || "平稳");
      return toast(mood === "低落" || mood === "焦虑" ? "已保存。谢谢愿意说出来，支持提示已更新。" : "今日打卡已保存");
    }
    if (id === "sessionNoteForm") { e.preventDefault(); S.updateSessionNote(form.dataset.id, form.elements.note.value); closeSheet(); render({ resetScroll: false }); return toast("备注已保存"); }
    if (id === "taskForm") {
      e.preventDefault(); const text = String(new FormData(form).get("text") || "").trim(); if (!text) return toast("写一件小事再添加");
      S.addTask(S.get().stage, text); render({ resetScroll: false }); return toast("已加入家庭待办");
    }
    if (id === "notifyForm") {
      e.preventDefault();
      S.updateSettings({ notifyHandoff: !!form.elements.notifyHandoff.checked, notifyAlert: !!form.elements.notifyAlert.checked, notifyDigest: !!form.elements.notifyDigest.checked });
      closeSheet(); render({ resetScroll: false }); return toast("通知设置已保存");
    }
    if (id === "reminderForm") {
      e.preventDefault();
      if (!canManageLocal()) return toast("仅妈妈或家庭管理员可调整家庭提醒");
      S.setReminder(!!form.elements.reminderEnabled.checked, String(form.elements.reminderTime.value || "20:30"));
      closeSheet(); render({ resetScroll: false });
      return toast(S.get().settings.reminderEnabled ? `已保存：每天 ${S.get().settings.reminderTime} 提醒` : "已关闭胎动提醒");
    }
  }

  function handleChange(e) {
    const target = e.target;
    if (target && target.dataset && target.dataset.photoInput) { handlePhotoUpload(target); return; }
    if (target.name === "prepPosition") ui.prepPosition = target.value;
    if (target.closest("#babyForm")) syncConditions(target.closest("#babyForm"));
    if (target.id === "reportPhoto") {
      const label = document.getElementById("reportPhotoName");
      if (label) { const f = target.files && target.files[0]; label.textContent = f ? `已选择：${f.name}（只记录文件名）` : "不上传、不保存图片，只把文件名写进记录"; }
    }
    if (target.id === "importFile") {
      if (cloudBound()) { target.value = ""; return toast("当前已绑定云端家庭，导入本地备份会覆盖云端记录，已停用；请先退出登录或联系妈妈"); }
      const file = target.files && target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          S.importJSON(String(reader.result || ""));
          closeSheet(true);
          ui.activeTab = "today";
          ui.fetalStatsDate = U.dateKey(new Date());
          ui.growthMetric = "weight";
          ui.vaccineFilter = "upcoming";
          render({ resetScroll: true });
          toast("备份已导入，数据已恢复");
        } catch (err) {
          toast("导入失败：" + (err && err.message ? err.message : "文件格式不正确"));
        }
      };
      reader.onerror = () => toast("读取备份文件失败，请重试");
      reader.readAsText(file);
      target.value = "";
    }
  }

  function handleKeydown(e) {
    if (e.key === "Escape") {
      if (els.dialogLayer.classList.contains("is-open")) { if (ui.dialog && ui.dialog.dismissible !== false) { const d = ui.dialog.onDismiss; closeDialog(); if (d) d(); } return; }
      if (ui.sheetOpen) { closeSheet(); return; }
      if (ui.sessionOpen) { if (ui.sessionView === "active") requestExitActive(); else if (ui.sessionView === "summary") finishSummary(); else { hideSessionLayer(); render({ resetScroll: false }); } }
      return;
    }
    if (ui.sessionView === "active" && (e.code === "Space" || e.key === "Enter")) {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "BUTTON" || tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault(); tapFetal();
    }
  }

  /* ---------- 安卓返回键：先关最上层界面，再回首页，最后才退到后台 ---------- */
  function androidBack() {
    try {
      if (els.dialogLayer && els.dialogLayer.classList.contains("is-open")) {
        if (ui.dialog && ui.dialog.dismissible !== false) { const d = ui.dialog.onDismiss; closeDialog(); if (d) d(); }
        return true;
      }
      if (ui.sheetOpen) { closeSheet(); return true; }
      if (ui.sessionOpen) {
        if (ui.sessionView === "active") requestExitActive();
        else if (ui.sessionView === "summary") finishSummary();
        else { hideSessionLayer(); render({ resetScroll: false }); }
        return true;
      }
      if (ui.activeTab !== "today") { ui.activeTab = "today"; render({ resetScroll: true, enter: true }); return true; }
    } catch (err) { /* ignore */ }
    return false;
  }

  function handleVisibility() { if (!document.hidden && ui.sessionView === "active") updateActiveUI(); }

  /* ---------- 云同步状态事件 ---------- */
  let lastSyncSig = "";
  let lastRenderedState = "";

  function syncSignature() {
    const sync = JS.sync; if (!sync) return "";
    const st = sync.getStatus(); const meta = sync.getMetaView();
    return [st.kind, st.text, st.pending ? 1 : 0, st.count || 0, meta.familyRev, meta.error || "", sync.isBound() ? 1 : 0].join("|");
  }

  function handleSyncEvent(ev) {
    const sync = JS.sync; if (!sync) return;
    const detail = (ev && ev.detail) || {};
    if (detail.authExpired) {
      window.location.replace("login.html?reason=" + encodeURIComponent(detail.reason || "expired"));
      return;
    }
    if (!JS.api.getSession()) {
      window.location.replace("login.html");
      return;
    }
    let roleChanged = false;
    if (sync.isBound()) {
      const r = sync.getUiRole();
      if (ui.viewRole !== r) { ui.viewRole = r; roleChanged = true; }
    }
    if (ui.sessionOpen) return;
    if (ui.sheetOpen) return;
    const stateChanged = JSON.stringify(S.get()) !== lastRenderedState;
    const sig = syncSignature();
    const statusChanged = sig !== lastSyncSig;
    if (!roleChanged && !stateChanged) {
      // 心跳/状态刷新只更新“我的”页的同步状态，不整页重建；其它页面保持静止，避免闪屏与打断操作
      if (!statusChanged || ui.activeTab !== "me") return;
      render({ resetScroll: false });
      return;
    }
    const ae = document.activeElement;
    const tag = ae && ae.tagName;
    const typing = !!(ae && (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") && !ae.disabled);
    if (typing && !roleChanged) return;
    render({ resetScroll: false });
  }

  function bindSyncEvents() {
    window.addEventListener("jieshou:sync", handleSyncEvent);
    document.addEventListener("focusout", function () {
      window.setTimeout(function () {
        if (ui.sheetOpen || ui.sessionOpen) return;
        const sig = syncSignature();
        if (sig && sig !== lastSyncSig) { lastSyncSig = sig; render({ resetScroll: false }); }
      }, 20);
    });
  }

  function ensureCleanLocalForBind() {
    const s = S.get();
    if (s.demoSeed === false) return;
    const user = (JS.sync && JS.sync.getUser()) || {};
    S.startFresh({ stage: "pregnancy", motherName: (user.name || "妈妈").trim() || "妈妈", fatherName: "爸爸", babyName: "宝宝", dueDate: "", babyBirthDate: "" });
  }

  function handleAfterAuth() {
    const sync = JS.sync; if (!sync) return;
    let after = false;
    try {
      after = window.sessionStorage.getItem("jieshou_after_auth") === "1";
      window.sessionStorage.removeItem("jieshou_after_auth");
    } catch (err) { /* ignore */ }
    if (!JS.api.getSession()) { if (after) window.location.replace("login.html"); return; }
    if (sync.isBound() && ui.viewRole !== sync.getUiRole()) {
      ui.viewRole = sync.getUiRole();
      render({ resetScroll: false });
    }
    if (!after) return;
    if (sync.isBound()) { toast("欢迎回来"); return; }
    if (ui.sessionOpen) return;
    if (sync.getMembership()) { openSheet(V.enterFamilySheet(S.get(), ui)); return; }
    ensureCleanLocalForBind();
    render({ resetScroll: false });
    openSheet(V.bindSheet(S.get(), ui));
  }

  function bind() {
    document.addEventListener("click", handleClick);
    document.addEventListener("submit", handleSubmit);
    document.addEventListener("input", function (e) {
      const t = e.target;
      if (t && t.id === "mealNote") ui.mealNote = t.value;
    });
    document.addEventListener("change", handleChange);
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("visibilitychange", handleVisibility);
  }

  function applyLocalCopy() {
    try {
      const note = document.querySelector(".stage-copy .stage-note");
      if (note) note.textContent = "本机离线版：记录只保存在这台设备，不上传任何服务器。可在「我的」切换妈妈 / 爸爸 / 祖辈视角，换设备前请先导出备份。";
      const foot = document.querySelector(".stage-copy .stage-foot");
      if (foot) foot.textContent = "本机数据不加密 · 换手机或卸载前请先导出备份";
    } catch (err) { /* ignore */ }
  }

  function init() {
    cache();
    if (isLocalMode()) {
      S.init(); bind(); bindSyncEvents();
      applyLocalCopy();
      ui.fetalStatsDate = U.dateKey(new Date());
      render({ resetScroll: true, enter: true });
      if (S.get().activeSession && S.get().activeSession.autoPaused) {
        window.setTimeout(() => toast("上次胎动记录已自动暂停，可在首页继续或结束"), 500);
      }
      return;
    }
    if (!JS.api || !JS.api.getSession()) { window.location.replace("login.html"); return; }
    S.init(); bind(); bindSyncEvents();
    ui.fetalStatsDate = U.dateKey(new Date());
    render({ resetScroll: true, enter: true });
    if (S.get().activeSession && S.get().activeSession.autoPaused) {
      window.setTimeout(() => toast("上次胎动记录已自动暂停，可在首页继续或结束"), 500);
    }
    if (JS.sync) {
      JS.sync.init().then(handleAfterAuth).catch(function () { /* sync init is resilient */ });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  JS.app = { render, toast, openFetalFlow, startFlow, openSheet, closeSheet, openDialog, closeDialog, androidBack };
})();
