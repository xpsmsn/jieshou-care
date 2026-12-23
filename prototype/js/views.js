/* =========================================================
   接手 · 视图层（4 Tab 主页面）
   v1.0：今天 / 记录 / 协作 / 我的
   新增功能弹层与健康模块在 js/views-extras.js
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const U = JS.util;
  const S = JS.store;
  const esc = U.esc;

  const icon = (name, cls) => `<svg class="icon ${cls || ""}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const pill = (text, tone) => `<span class="pill ${tone ? "pill--" + tone : ""}">${esc(text)}</span>`;

  function chipRadio(name, value, checked, label) {
    return `<label class="chip"><input type="radio" name="${esc(name)}" value="${esc(value)}" ${checked ? "checked" : ""}><span>${esc(label || value)}</span></label>`;
  }

  function periodText(session) {
    if ((Number(session.durationSec) || 0) < 60) return `${U.formatTimeSec(session.startedAt)} – ${U.formatTimeSec(session.endedAt)}`;
    return `${U.formatTime(session.startedAt)} – ${U.formatTime(session.endedAt)}`;
  }
  function durationShort(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s} 秒`;
    return `${Math.round(s / 60)} 分钟`;
  }
  function durationExact(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r ? `${m} 分 ${r} 秒` : `${m} 分钟`;
  }
  function fmtRate(rate) { return rate == null ? "—" : `${rate.toFixed(1)} 次/小时`; }

  function fmtGapSec(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return r ? `${m} 分 ${r} 秒` : `${m} 分钟`;
    const h = Math.floor(m / 60), mm = m % 60;
    return mm ? `${h} 小时 ${mm} 分` : `${h} 小时`;
  }

  /* 宫缩文案：单点记录只有间隔无持续时长；旧记录保留时长与间隔 */
  function contractionSummary(c, older) {
    const parts = [];
    if (c.durationSec) parts.push(`持续 ${c.durationSec} 秒`);
    let gap = null;
    if (c.intervalSec !== undefined && c.intervalSec !== null && Number.isFinite(Number(c.intervalSec))) gap = Math.max(0, Number(c.intervalSec));
    else if (Number(c.intervalMin) > 0) gap = Number(c.intervalMin) * 60;
    else if (older) {
      const d = Math.round((U.toDate(c.at).getTime() - U.toDate(older.at).getTime()) / 1000);
      if (d >= 0) gap = d;
    }
    if (gap !== null) parts.push(`间隔 ${fmtGapSec(gap)}`);
    if (!parts.length) parts.push("首次记录");
    return parts.join(" · ");
  }

  function sessionCardHTML(session, showDate) {
    const rate = S.sessionRate(session);
    const rateText = rate == null ? "时长较短，不折算" : `平均 ${rate.toFixed(1)} 次/小时`;
    const prefix = showDate ? `${U.formatMD(session.date)} · ` : "";
    return `<button class="session-card" type="button" data-action="open-session-detail" data-id="${session.id}">
      <span class="session-time"><strong>${session.count}</strong><span>次胎动</span></span>
      <span class="session-main">
        <span class="session-title-row"><span class="session-title">${prefix}${durationShort(session.durationSec)}</span><span class="next-arrow">${icon("chevron-right")}</span></span>
        <span class="session-sub">${periodText(session)} · ${rateText}</span>
        <span class="session-tags">${session.source === "manual" ? pill("补录", "warn") : pill("计时", "primary")}${session.position ? pill(session.position, "blue") : ""}${session.durationSec < 1200 ? pill("不足 20 分钟", "warn") : ""}</span>
        ${session.note ? `<span class="session-note">${esc(session.note)}</span>` : ""}
      </span>
    </button>`;
  }

  function compareText(compare, latest, baseline) {
    if (!latest) return "开始记录后，这里会告诉你和“平时水平”的关系。";
    if (compare && compare.available) {
      const rate = compare.rate.toFixed(1);
      const base = compare.baselinePerHour.toFixed(1);
      const diff = Math.abs(compare.diff).toFixed(1);
      if (compare.direction === "similar") return `最近一次折合 ${rate} 次/小时，和你的平时水平（${base} 次/小时）接近。`;
      if (compare.direction === "lower") return `最近一次折合 ${rate} 次/小时，比平时水平（${base} 次/小时）低约 ${diff}。如果这次胎动明显少于平时，或你觉得不对劲，请及时联系产检医院。`;
      return `最近一次折合 ${rate} 次/小时，比平时水平（${base} 次/小时）高约 ${diff}。以你自己的规律为准；如有明显异常增多或减少，可咨询医生。`;
    }
    if (compare && compare.reason === "short") return "最近一次记录不足 20 分钟，不折算“每小时次数”；下次尽量记录 1 小时，更容易和平时比较。";
    const need = baseline && baseline.need ? baseline.need : 2;
    return `再完成 ${need} 次 20 分钟以上的有效记录，就能看到你的“平时水平”。`;
  }

  function roleMeta(state, viewRole) {
    if (viewRole === "mom") return { key: "mom", label: "妈妈", long: "妈妈 · 数据所有者", initial: state.profile.motherName.slice(0, 1), tone: "accent" };
    if (viewRole === "viewer") return { key: "viewer", label: "祖辈", long: "祖辈 · 只读", initial: "祖", tone: "blue" };
    return { key: "dad", label: "爸爸", long: "爸爸 · 共同照护者", initial: state.profile.fatherName.slice(0, 1), tone: "primary" };
  }

  /* ---------- 相册封面（方向 E：日光相册） ---------- */
  const PHOTO_DEFAULTS = {
    heroPregnancy: "img/hero-pregnancy.jpg",
    heroNewborn: "img/hero-newborn.jpg",
    visit: "img/visit.jpg",
    nutrition: "img/nutrition.jpg",
  };
  const PHOTO_SLOTS = [
    { key: "heroPregnancy", label: "孕期首页封面", desc: "首页上半屏，默认是窗边孕肚" },
    { key: "heroNewborn", label: "产后首页封面", desc: "宝宝出生后的首页封面" },
    { key: "nutrition", label: "营养与用药头图", desc: "记录一餐 / 营养弹层里的横幅" },
    { key: "visit", label: "产检准备头图", desc: "产检准备包弹层里的横幅" },
  ];
  function photoSrc(state, slot) {
    const custom = state && state.photos && state.photos[slot];
    return custom || PHOTO_DEFAULTS[slot] || "";
  }
  function photoBand(state, slot, title, sub, canEdit) {
    return `<div class="photo-band">
      <img src="${esc(photoSrc(state, slot))}" alt="" loading="lazy">
      <div class="pb-text"><strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}</div>
      ${canEdit ? `<button class="pb-edit" type="button" data-action="open-photos" data-slot="${slot}" aria-label="更换这张照片">${icon("camera")}换图</button>` : ""}
    </div>`;
  }

  /* ---------- 顶栏 / 底部导航 ---------- */
  function topbar(state, activeTab, viewRole) {
    const role = roleMeta(state, viewRole);
    const notices = JS.views.buildNotices ? JS.views.buildNotices(state, viewRole, new Date()) : [];
    const noticeCount = notices.filter((n) => n.action).length;
    const noticeBtn = `<button class="icon-btn notice-btn" type="button" data-action="open-notices" aria-label="提醒中心${noticeCount ? `，${noticeCount} 条待留意` : ""}">${icon("bell")}${noticeCount ? `<span class="notice-dot">${noticeCount > 9 ? "9+" : noticeCount}</span>` : ""}</button>`;
    const themeBtn = `<button class="icon-btn" type="button" data-action="toggle-theme" aria-label="切换日间/夜间模式">${icon(state.theme === "night" ? "sun" : "moon")}</button>`;
    const avatar = `<button class="avatar ${role.key === "dad" ? "avatar--green" : ""}" type="button" data-action="switch-tab" data-tab="me" aria-label="打开我的，当前视角：${role.long}">${esc(role.initial)}</button>`;
    const actions = `<div class="topbar-actions">${noticeBtn}${themeBtn}${avatar}</div>`;
    if (activeTab === "today") {
      return `<div class="brand"><span class="brand-seal" aria-hidden="true">接</span><span class="brand-text"><span class="brand-name">接手</span><span class="brand-sub">家庭照护手帖</span></span></div>
        ${actions}`;
    }
    const copy = {
      records: ["记录", "把碎片，变成一条时间线"],
      together: ["协作", "两个人，一张照护卡"],
      me: ["我的", "档案、视角与数据"],
    }[activeTab] || ["接手", "家庭照护操作台"];
    return `<div class="topbar-title"><h1>${copy[0]}</h1><p>${copy[1]}</p></div>${actions}`;
  }

  function tabbar(activeTab) {
    const tabs = [
      { key: "today", label: "今天", icon: "home" },
      { key: "records", label: "记录", icon: "list" },
      { key: "together", label: "协作", icon: "users" },
      { key: "me", label: "我的", icon: "user" },
    ];
    return tabs.map((t) => `<button class="tab ${activeTab === t.key ? "is-active" : ""}" type="button" data-action="switch-tab" data-tab="${t.key}" aria-current="${activeTab === t.key ? "page" : "false"}"><span class="tab-icon">${icon(t.icon)}</span><span>${t.label}</span></button>`).join("");
  }

  function screen(state, ui) {
    if (ui.activeTab === "records") return recordsView(state, ui);
    if (ui.activeTab === "together") return togetherView(state, ui);
    if (ui.activeTab === "me") return meView(state, ui);
    return todayView(state, ui);
  }

  function viewerBanner(viewRole) {
    if (viewRole !== "viewer") return "";
    return `<div class="tip-card" style="margin-bottom:10px">${icon("eye")}<p><b>当前为祖辈视角（只读）。</b> 可以查看今日摘要、记录与交接卡；新增、修改、交接、导出等操作会被拦截。</p></div>`;
  }

  /* ---------- 通用小部件 ---------- */
  function tasksTodayHTML(state, viewRole) {
    const stage = state.stage;
    const role = viewRole === "mom" ? "mom" : "dad";
    const list = S.getRoleTodayTasks(stage, role);
    const done = list.filter((t) => t.done).length;
    const heading = viewRole === "mom" ? "给妈妈的三件小事" : viewRole === "dad" ? "给爸爸的三件小事" : "今天的三件小事";
    const sub = viewRole === "mom" ? "只列三件，做完就休息；爸爸那份不归你操心。" : viewRole === "dad" ? "你已经在这个家里了，这三件由你接手。" : "当前为只读视角，可以查看家人的今日清单。";
    return `<section class="section tasks-section">
      <div class="section-head"><div><h2>${heading}</h2><p>${sub}</p></div><span class="task-count">${done}/${list.length}</span></div>
      <div class="card task-card"><div class="task-list">${list.map((t, i) => `<div class="task-row ${t.done ? "is-done" : ""}">
        <span class="task-index">0${i + 1}</span>
        <button class="check ${t.done ? "is-done" : ""}" type="button" data-action="toggle-today" data-id="${t.id}" aria-label="${t.done ? "标记为未完成" : "标记为完成"}">${icon("check")}</button>
        <button class="task-text" type="button" data-action="toggle-today" data-id="${t.id}"><span>${esc(t.text)}</span><span class="task-meta">${esc(t.tag)}</span></button>
      </div>`).join("")}</div></div>
    </section>`;
  }

  function nextCheckupCard(state, now) {
    const c = state.profile.nextCheckup;
    if (!c || !c.date) return `<div class="card card--soft"><p class="sheet-hint">还没有设置下一次产检，可在“我的 → 编辑档案”里填写。</p></div>`;
    const d = U.toDate(c.date);
    const ga = S.getPregnancyInfo(d);
    return `<button class="card next-card" type="button" data-action="open-visit">
      <span class="date-block"><span>${d.getMonth() + 1} 月</span><strong>${d.getDate()}</strong></span>
      <span class="next-main"><h3>${esc(U.relativeDay(c.date, now))} ${esc(c.time || "")} · ${ga.weeks} 周 + ${ga.days} 天产检</h3><p>${esc(c.items || "产检")} · ${esc(c.place || state.profile.hospital)}</p></span>
      <span class="next-arrow">${icon("chevron-right")}</span>
    </button>`;
  }

  function nextVaccineCard(state, now) {
    const next = state.vaccines.filter((v) => !v.done).slice().sort((a, b) => (a.due > b.due ? 1 : -1))[0];
    if (!next) return `<div class="card card--soft"><p class="sheet-hint">疫苗与复查都完成了；下一阶段按儿保医生建议安排。</p></div>`;
    const d = U.toDate(next.due);
    const days = U.daysUntil(next.due, now);
    return `<button class="card next-card" type="button" data-action="open-vaccines">
      <span class="date-block"><span>${d.getMonth() + 1} 月</span><strong>${d.getDate()}</strong></span>
      <span class="next-main"><h3>${esc(next.title)}</h3><p>${esc(next.place)}</p><span class="next-meta">${pill(days <= 0 ? "就是今天" : `还有 ${days} 天`, "accent")}${pill(next.kind === "vaccine" ? "疫苗" : "复查", "primary")}</span></span>
      <span class="next-arrow">${icon("chevron-right")}</span>
    </button>`;
  }

  function knowledgeRow(stage) {
    const cardId = stage === "pregnancy" ? "kb-how" : "kb-sleep";
    const card = JS.knowledgeCards.find((c) => c.id === cardId);
    return `<section class="section">
      <div class="section-head"><div><h2>现在用得上</h2><p>1–2 分钟，弄懂一件事。</p></div><button class="text-link" type="button" data-action="open-knowledge">全部${icon("chevron-right")}</button></div>
      <div class="menu-card" style="padding:4px 14px">
        <button class="menu-row" type="button" data-action="open-knowledge" data-card="${cardId}"><span class="menu-icon tone-primary">${icon("book")}</span><span class="menu-main"><span class="menu-title">${esc(card.title)}</span><span class="menu-sub">${esc(card.summary)}</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
      </div>
    </section>`;
  }

  function feedSummary(e, withTime) {
    if (!e) return "还没有记录";
    let detail, short;
    if (e.method === "瓶喂") { short = `瓶喂 ${Number(e.amount) || 0}ml`; detail = `${short}${e.note ? " · " + e.note : ""}`; }
    else if (e.method === "亲喂") { short = `亲喂 · ${e.side || "已记录"}${e.minutes ? " · " + e.minutes + " 分钟" : ""}`; detail = short; }
    else { short = `泵奶 ${Number(e.amount) || 0}ml`; detail = `${short}${e.minutes ? " · " + e.minutes + " 分钟" : ""}`; }
    return withTime ? `${U.formatTime(e.at)} · ${short}` : detail;
  }

  function handoffMiniHTML(state, now) {
    const h = state.handoff;
    const nb = S.getNewbornSummary(now);
    const to = h.current === "爸爸" ? "妈妈" : "爸爸";
    return `<div class="handoff-mini">
      <div class="handoff-mini-top"><h3>${icon("users")} 照护交接卡</h3>${pill("当前：" + h.current, "accent")}</div>
      <div class="handoff-facts">
        <div class="handoff-fact"><span>上次喂养</span><strong>${esc(feedSummary(nb.lastFeed, true))}</strong></div>
        <div class="handoff-fact"><span>上次尿布</span><strong>${esc(nb.lastDiaper ? `${U.formatTime(nb.lastDiaper.at)} · ${nb.lastDiaper.kind}` : "还没有记录")}</strong></div>
      </div>
      <div class="handoff-note">${esc(h.note)}</div>
      <div class="handoff-actions"><button class="btn btn--ghost btn--sm" type="button" data-action="take-over">我接手</button><button class="btn btn--sm" type="button" data-action="open-handoff">交接给${to}</button></div>
    </div>`;
  }

  /* ---------- 今天 ---------- */
  function todayHero(state, now, ui) {
    const isPreg = state.stage === "pregnancy";
    const p = S.getPregnancyInfo(now);
    const b = S.getBabyInfo(now);
    const role = ui && ui.viewRole ? ui.viewRole : "dad";
    const baby = esc(state.profile.babyName || "宝宝");
    const roleLead = isPreg
      ? (role === "mom" ? "这周重点：胎动、产检，还有别把自己累着。" : role === "viewer" ? "你正在查看家人的孕期进度（只读）。" : "这周重点：陪她数胎动、确认产检、把待产包缺的补上。")
      : (role === "mom" ? "今天先顾好自己，能睡就睡；照护的事交给爸爸接一部分。" : role === "viewer" ? "你正在查看宝宝的照护进度（只读）。" : "今天你多接一点：洗瓶、换尿布、哄睡，让她连续睡一会儿。");
    const roleName = role === "mom" ? "妈妈" : role === "viewer" ? "家人" : "爸爸";
    const slot = isPreg ? "heroPregnancy" : "heroNewborn";
    let title, big, unit, progressLabel, progressPct, footRight;
    if (isPreg) {
      title = p.daysLeft >= 0 ? `${baby}，还有 ${p.daysLeft} 天见面` : `${baby} 已到预产期，随时准备出发`;
      big = String(p.weeks); unit = `<span>周</span><i>+</i><span>${p.days}</span><em>天</em>`;
      progressPct = Math.max(0, Math.min(100, Math.round(p.progress)));
      progressLabel = `孕期 ${progressPct}%`; footRight = p.daysLeft >= 0 ? `距预产期 ${p.daysLeft} 天` : `已过预产期 ${Math.abs(p.daysLeft)} 天`;
    } else {
      title = `${baby}，来到第 ${b.ageDays} 天`;
      big = String(b.ageDays); unit = `<span>天</span>`;
      progressPct = Math.min(100, Math.round((b.ageDays / 90) * 100));
      progressLabel = `0–3 个月 · 第 ${b.ageDays} 天`; footRight = `距 42 天复查还有 ${Math.max(0, 42 - b.ageDays)} 天`;
    }
    const canEdit = role === "mom" || role === "dad";
    return `<section class="cover" aria-label="阶段概览">
      <img class="cover-img" src="${esc(photoSrc(state, slot))}" alt="" data-cover-slot="${slot}">
      <div class="cover-inner">
        <div class="cover-top">
          <span class="cover-kicker">${isPreg ? "孕期" : "新生儿"} · ${esc(roleName)}版</span>
          <div class="cover-top-right">
            <span class="cover-date">${esc(U.formatMDWeek(now))}</span>
            ${canEdit ? `<button class="cover-edit" type="button" data-action="open-photos" data-slot="${slot}" aria-label="更换首页封面">${icon("camera")}换封面</button>` : ""}
          </div>
        </div>
        <div class="cover-body">
          <div class="cover-figure"><span class="cover-big">${big}</span><span class="cover-unit">${unit}</span></div>
          <h2 class="cover-title">${title}</h2>
        </div>
      </div>
      <div class="cover-ruler" aria-hidden="true"><i style="width:${progressPct}%"></i></div>
    </section>
    <p class="cover-note"><b>${esc(progressLabel)} · ${esc(footRight)}</b>${esc(roleLead)}</p>`;
  }

  function fetalStatusCard(state, now) {
    const active = state.activeSession;
    if (active) {
      const ms = S.activeElapsedMs(active, now);
      return `<div class="active-banner"><span class="start-icon">${icon(active.running ? "activity" : "pause")}</span><div class="start-copy"><h2>${active.autoPaused ? "上次记录已自动暂停" : "上次胎动记录还没结束"}</h2><p>已记录 ${active.count} 次 · 计时 ${U.formatClock(ms)}${active.running ? "" : " · 已暂停"}</p></div><button class="btn btn--sm" type="button" data-action="start-flow">${active.running ? "继续" : "查看"}</button></div>`;
    }
    const fetal = S.getTodaySummary(now).totalCount;
    const v = S.getLatestVitals();
    if (fetal > 0) {
      return `<div class="status-card status-card--good"><span class="status-icon">${icon("shield")}</span><div class="status-main"><div class="status-title">今天已记胎动</div><div class="status-sub">今天累计 ${fetal} 次${v ? ` · 血压 ${v.systolic}/${v.diastolic}` : ""}</div></div><button class="status-action" type="button" data-action="start-flow">再记一次${icon("chevron-right")}</button></div>`;
    }
    return `<div class="status-card status-card--warn"><span class="status-icon">${icon("activity")}</span><div class="status-main"><div class="status-title">今天还没记胎动</div><div class="status-sub">固定时段数 1 小时，按产检医生要求记录。</div></div><button class="status-action" type="button" data-action="start-flow">开始记录${icon("chevron-right")}</button></div>`;
  }

  function newbornStatusCard(state, now) {
    const nb = S.getNewbornSummary(now);
    if (nb.ongoingSleep) {
      return `<div class="status-card status-card--blue"><span class="status-icon">${icon("bed")}</span><div class="status-main"><div class="status-title">宝宝正在睡</div><div class="status-sub">已睡 ${U.formatDuration(nb.ongoingMinutes)}${nb.lastFeed ? " · 上次喂养 " + U.timeAgo(nb.lastFeed.at, now) : ""}</div></div><button class="status-action" type="button" data-action="end-sleep" data-id="${nb.ongoingSleep.id}">醒了${icon("chevron-right")}</button></div>`;
    }
    if (!nb.lastFeed) return `<div class="status-card status-card--warn"><span class="status-icon">${icon("utensils")}</span><div class="status-main"><div class="status-title">还没有喂养记录</div><div class="status-sub">记下第一顿，交接卡会自动更新。</div></div><button class="status-action" type="button" data-action="open-baby-form" data-kind="feed">记喂养${icon("chevron-right")}</button></div>`;
    const gap = U.minutesSince(nb.lastFeed.at, now);
    const warn = gap > 180;
    return `<div class="status-card ${warn ? "status-card--warn" : "status-card--good"}"><span class="status-icon">${icon(warn ? "clock" : "shield")}</span><div class="status-main"><div class="status-title">${warn ? "距上次喂养较久" : "照护节奏平稳"}</div><div class="status-sub">距上次喂养 ${U.formatDuration(gap)}${nb.lastDiaper ? ` · 上次尿布 ${U.formatTime(nb.lastDiaper.at)} ${nb.lastDiaper.kind}` : ""}</div></div><button class="status-action" type="button" data-action="open-baby-form" data-kind="feed">记喂养${icon("chevron-right")}</button></div>`;
  }

  function quickGrid(stage) {
    const items = stage === "pregnancy"
      ? [
          { action: "start-flow", icon: "footsteps", label: "胎动计时", tone: "primary" },
          { action: "open-contraction", icon: "clock", label: "宫缩", tone: "warn" },
          { action: "open-next-visit", icon: "calendar", label: "产检包", tone: "blue" },
          { action: "open-delivery", icon: "check", label: "待产包", tone: "accent" },
        ]
      : [
          { action: "open-baby-form", kind: "feed", icon: "utensils", label: "喂养", tone: "accent" },
          { action: "open-baby-form", kind: "sleep", icon: "bed", label: "睡眠", tone: "blue" },
          { action: "open-baby-form", kind: "diaper", icon: "droplet", label: "尿布", tone: "primary" },
          { action: "open-baby-form", kind: "temp", icon: "thermometer", label: "体温", tone: "warn" },
        ];
    return `<div class="quick-grid">${items.map((it) => `<button class="quick-btn" type="button" data-action="${it.action}" ${it.kind ? `data-kind="${it.kind}"` : ""}><span class="quick-icon tone-${it.tone}">${icon(it.icon)}</span><span class="quick-label">${it.label}</span></button>`).join("")}</div>`;
  }

  function hubCard(action, attrs, iconName, tone, title, sub) {
    return `<button class="hub-card" type="button" data-action="${action}" ${attrs || ""}><span class="quick-icon tone-${tone}">${icon(iconName)}</span><span class="hub-text"><span class="hub-title">${esc(title)}</span><span class="hub-sub">${esc(sub)}</span></span></button>`;
  }

  function pregnancyHealthHub(state, ui) {
    const now = new Date();
    const canHealth = ui.viewRole === "mom" || ui.viewRole === "dad";
    const med = canHealth ? S.getMedSummary("pregnancy", now) : null;
    const mood = S.getPrenatalMood(now);
    let medSub = "祖辈只读不可用";
    if (canHealth) medSub = med.total ? `用药 ${med.taken}/${med.total} 已打卡` : "添加用药提醒";
    let symSub = "祖辈只读不可用";
    if (canHealth) {
      const sym = S.getSymptoms()[0];
      symSub = sym ? `最近：${sym.symptom}` : "记录不适";
    }
    let moodSub;
    if (canHealth) moodSub = mood ? `已记 · ${mood.mood}` : "今天还没记";
    else moodSub = mood && mood.shared ? `已共享 · ${mood.mood}` : "祖辈只读不可用";
    return `<section class="section">
      <div class="section-head"><div><h2>孕期健康</h2><p>营养、用药、症状和心情，一处记好。</p></div></div>
      <div class="hub-grid hub-grid--3">
        ${hubCard("open-nutrition", "", canHealth ? "leaf" : "lock", canHealth ? "primary" : "blue", "营养与用药", medSub)}
        ${hubCard("open-symptoms", "", canHealth ? "activity" : "lock", canHealth ? "warn" : "blue", "症状记录", symSub)}
        ${hubCard("open-mood", "", "heart", "accent", "孕期心情", moodSub)}
      </div>
    </section>`;
  }

  function newbornGrowthHub(state, ui) {
    const now = new Date();
    const list = S.getGrowths();
    const latest = list[0] || null;
    const stats = S.getMilestoneStats();
    const pending = state.vaccines.filter((v) => !v.done).slice().sort((a, b) => (a.due > b.due ? 1 : -1));
    const vac = pending[0];
    const growthSub = latest && latest.weightKg != null ? `最近 ${latest.weightKg.toFixed(1)} kg` : latest && latest.lengthCm != null ? `身长 ${latest.lengthCm.toFixed(1)} cm` : "记第一次测量";
    const msSub = stats.total ? `${stats.done}/${stats.total} 已观察到` : "记录成长瞬间";
    const vacSub = vac ? (() => { const d = U.daysUntil(vac.due, now); return d < 0 ? `有 1 项已过 ${-d} 天` : d === 0 ? "今天有 1 项待办" : `下一项还有 ${d} 天`; })() : "计划都完成了";
    const canHealth = ui.viewRole === "mom" || ui.viewRole === "dad";
    const log = S.getMomLog(now);
    let momSub;
    if (canHealth) momSub = log ? "今天已打卡" : "今天还没打卡";
    else momSub = "只读支持提示";
    return `<section class="section">
      <div class="section-head"><div><h2>成长与支持</h2><p>成长趋势交给记录，发育评估交给儿保医生。</p></div></div>
      <div class="hub-grid hub-grid--2">
        ${hubCard("open-growth", "", "chart", "primary", "成长曲线", growthSub)}
        ${hubCard("open-milestones", "", "flag", "accent", "成长里程碑", msSub)}
        ${hubCard("open-vaccines", "", "shield", "blue", "疫苗与体检", vacSub)}
        ${hubCard("open-records", 'data-tab="mom"', "heart", "accent", "妈妈支持", momSub)}
      </div>
    </section>`;
  }

  function todayView(state, ui) {
    const now = new Date();
    const isPreg = state.stage === "pregnancy";
    const recent = state.sessions.slice(0, 2);
    const nextEventHtml = isPreg ? nextCheckupCard(state, now) : nextVaccineCard(state, now);
    return `${viewerBanner(ui.viewRole)}
      ${todayHero(state, now, ui)}
      ${isPreg ? fetalStatusCard(state, now) : newbornStatusCard(state, now)}
      ${quickGrid(state.stage)}
      ${tasksTodayHTML(state, ui.viewRole)}
      ${isPreg ? pregnancyHealthHub(state, ui) : newbornGrowthHub(state, ui)}
      <section class="section">
        <div class="section-head"><div><h2>下一件大事</h2><p>${isPreg ? "提前准备，到那天不慌。" : "疫苗与体检，别漏。"}</p></div></div>
        ${nextEventHtml}
      </section>
      ${isPreg
        ? (recent.length ? `<section class="section">
            <div class="section-head"><div><h2>最近胎动</h2><p>每次计时的次数、时长、时段都会保留。</p></div><button class="text-link" type="button" data-action="open-fetal-stats">统计${icon("chevron-right")}</button></div>
            ${recent.map((s) => sessionCardHTML(s, true)).join("")}
            <div class="today-actions"><button class="btn btn--ghost btn--sm" type="button" data-action="open-manual-session">${icon("edit")} 补录</button><button class="btn btn--ghost btn--sm" type="button" data-action="open-fetal-stats">${icon("chart")} 胎动统计</button></div>
          </section>` : "")
        : `<section class="section">
            <div class="section-head"><div><h2>照护交接</h2><p>上一班给下一班，一眼看清。</p></div><button class="text-link" type="button" data-action="open-records" data-tab="baby">全部记录${icon("chevron-right")}</button></div>
            ${handoffMiniHTML(state, now)}
          </section>`}
      ${knowledgeRow(state.stage)}`;
  }

  /* ---------- 记录 ---------- */
  const RECORD_TABS_PREGNANCY = [
    { key: "pregnancy", label: "孕期" },
    { key: "visit", label: "产检" },
    { key: "delivery", label: "分娩" },
  ];
  const RECORD_TABS_NEWBORN = [
    { key: "baby", label: "宝宝" },
    { key: "mom", label: "妈妈" },
    { key: "visit", label: "产检" },
    { key: "delivery", label: "分娩" },
    { key: "pregnancy", label: "孕期" },
  ];

  function recordTabsOf(state) {
    return state.stage === "pregnancy" ? RECORD_TABS_PREGNANCY : RECORD_TABS_NEWBORN;
  }

  function recordsView(state, ui) {
    const tabs = recordTabsOf(state);
    const fallback = state.stage === "pregnancy" ? "pregnancy" : "baby";
    let tab = state.recordsTab || fallback;
    if (!tabs.some((t) => t.key === tab)) tab = fallback;
    let body = "";
    if (tab === "visit") body = visitRecords(state, ui);
    else if (tab === "delivery") body = deliveryRecords(state, ui);
    else if (tab === "baby") body = babyRecords(state, ui);
    else if (tab === "mom") body = momRecords(state, ui);
    else body = pregnancyRecords(state, ui);
    return `${viewerBanner(ui.viewRole)}
      <div class="seg-tabs" role="tablist" aria-label="记录分类">${tabs.map((t) => `<button class="seg-tab ${tab === t.key ? "is-active" : ""}" type="button" role="tab" aria-selected="${tab === t.key}" data-action="set-records-tab" data-tab="${t.key}">${t.label}</button>`).join("")}</div>${body}`;
  }

  function pregnancyRecords(state, ui) {
    const now = new Date();
    const fetal = S.getTodaySummary(now);
    const latestV = S.getLatestVitals();
    const bag = S.getBagStats();
    const recent = state.sessions.slice(0, 2);
    const canHealth = ui.viewRole === "mom" || ui.viewRole === "dad";
    const mood = S.getPrenatalMood(now);
    const med = canHealth ? S.getMedSummary("pregnancy", now) : null;
    const sym = canHealth ? S.getSymptoms()[0] : null;
    const water = canHealth ? (S.getNutritionLog(now) || { water: 0 }).water : 0;
    const healthMenu = `<section class="section">
        <div class="section-head"><div><h2>孕期健康</h2><p>营养用药、症状与心情，复诊前一页回看。</p></div></div>
        <div class="menu-card" style="padding:4px 14px">
          <button class="menu-row" type="button" data-action="open-nutrition"><span class="menu-icon tone-primary">${icon(canHealth ? "leaf" : "lock")}</span><span class="menu-main"><span class="menu-title">营养与用药</span><span class="menu-sub">${canHealth ? (med.total ? `今日用药已打卡 ${med.taken}/${med.total} · 饮水 ${water} 杯` : "添加用药 / 补充剂提醒") : "祖辈只读不可用"}</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
          <button class="menu-row" type="button" data-action="open-symptoms"><span class="menu-icon tone-warn">${icon(canHealth ? "activity" : "lock")}</span><span class="menu-main"><span class="menu-title">症状记录</span><span class="menu-sub">${canHealth ? (sym ? `最近：${U.relativeDay(sym.date, now)} ${esc(sym.symptom)}（${esc(sym.severity)}）` : "记录孕期不适，复诊时给医生看") : "祖辈只读不可用"}</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
          <button class="menu-row" type="button" data-action="open-mood"><span class="menu-icon tone-accent">${icon("heart")}</span><span class="menu-main"><span class="menu-title">孕期心情</span><span class="menu-sub">${canHealth ? (mood ? `今日已记 · ${esc(mood.mood)}` : "今天还没记，30 秒打个卡") : (mood && mood.shared ? `已共享：${esc(mood.mood)}` : "祖辈只读不可用")}</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        </div>
      </section>`;
    const recentContractions = S.getContractions();
    return `<div class="summary-strip">
        <div class="summary-cell"><span>今日胎动</span><strong>${fetal.totalCount}<small>次</small></strong></div>
        <div class="summary-cell"><span>最近血压</span><strong>${latestV ? `${latestV.systolic}/${latestV.diastolic}` : "—"}${latestV ? "<small>mmHg</small>" : ""}</strong></div>
        <div class="summary-cell"><span>待产包</span><strong>${bag.done}<small>/${bag.total} 已备</small></strong></div>
      </div>
      <div class="quick-grid">
        <button class="quick-btn" type="button" data-action="start-flow"><span class="quick-icon tone-primary">${icon("footsteps")}</span><span class="quick-label">胎动计时</span></button>
        <button class="quick-btn" type="button" data-action="open-contraction"><span class="quick-icon tone-warn">${icon("clock")}</span><span class="quick-label">记宫缩</span></button>
        <button class="quick-btn" type="button" data-action="open-vitals"><span class="quick-icon tone-accent">${icon("heart")}</span><span class="quick-label">体重血压</span></button>
        <button class="quick-btn" type="button" data-action="open-fetal-stats"><span class="quick-icon tone-blue">${icon("chart")}</span><span class="quick-label">胎动统计</span></button>
      </div>
      ${healthMenu}
      <section class="section">
        <div class="section-head"><div><h2>最近胎动</h2><p>每次计时的次数、时长、时段都会保留。</p></div><button class="text-link" type="button" data-action="open-fetal-stats">统计${icon("chevron-right")}</button></div>
        ${recent.length ? recent.map((s) => sessionCardHTML(s, true)).join("") : `<div class="card card--soft"><p class="sheet-hint">还没有胎动记录。点上方“胎动计时”开始第一次记录。</p></div>`}
        <div class="today-actions"><button class="btn btn--ghost btn--sm" type="button" data-action="open-fetal-prep">${icon("info")} 先选姿势 / 看提示</button><button class="btn btn--ghost btn--sm" type="button" data-action="open-manual-session">${icon("edit")} 补录</button></div>
      </section>
      <section class="section">
        <div class="section-head"><div><h2>宫缩记录</h2><p>${recentContractions.length ? `最近：${U.relativeDay(recentContractions[0].at, now)} ${U.formatTime(recentContractions[0].at)} · 共 ${recentContractions.length} 次` : "还没有记录"}</p></div><button class="text-link" type="button" data-action="open-contraction">记录一次${icon("chevron-right")}</button></div>
        ${recentContractions.length ? `<div class="list-plain">${recentContractions.slice(0, 2).map((c, i) => `<div class="row-card"><span class="row-icon tone-warn">${icon("clock")}</span><div class="row-main"><div class="row-title">${esc(contractionSummary(c, recentContractions[i + 1]))}</div><div class="row-sub">${esc(c.intensity)}等强度 · ${U.relativeDay(c.at, now)} ${U.formatTime(c.at)}${c.note ? " · " + esc(c.note) : ""}</div></div></div>`).join("")}</div>` : `<div class="card card--soft"><p class="sheet-hint">宫缩来了点一下，自动记下间隔。</p></div>`}
      </section>
      <div class="scope-note"><b>说明：</b>本页记录胎动、宫缩、体重血压与孕期健康信息，只用于和医生沟通，不判断是否安全，也不替代产检。胎动明显减少或消失、破水、出血增多、规律宫缩或持续剧烈腹痛等情况，请立即联系产检医院或拨打 120。</div>`;
  }

  function visitRecords(state, ui) {
    const now = new Date();
    const upcoming = S.getUpcomingAppointments();
    const next = upcoming[0];
    const others = upcoming.slice(1);
    const visits = state.visits.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const otherBox = others.length ? `<div class="list-plain" style="margin-top:8px">${others.map((a) => `<div class="row-card"><span class="row-icon tone-blue">${icon("calendar")}</span><div class="row-main"><div class="row-title">${esc(U.formatMDWeek(a.date))} ${esc(a.time)} · ${esc(a.items)}</div><div class="row-sub">${esc(a.hospital)} · ${esc(U.relativeDay(a.date, now))}</div></div></div>`).join("")}</div>` : "";
    return `${next ? `<button class="card next-card" type="button" data-action="open-visit" data-id="${next.id}">
          <span class="date-block"><span>${U.toDate(next.date).getMonth() + 1} 月</span><strong>${U.toDate(next.date).getDate()}</strong></span>
          <span class="next-main"><h3>${esc(U.relativeDay(next.date, now))} ${esc(next.time)} 产检</h3><p>${esc(next.items)}</p><span class="next-meta">${pill(next.hospital, "primary")}</span></span><span class="next-arrow">${icon("chevron-right")}</span>
        </button>` : `<div class="card card--soft"><p class="sheet-hint">暂无待产检。已经约好下一次的话，点下方“添加产检预约”补上。</p></div>`}
      ${otherBox}
      <div class="today-actions"><button class="btn" type="button" data-action="open-next-visit">${icon("calendar")} 打开产检准备包</button><button class="btn btn--ghost" type="button" data-action="open-manual-visit">${icon("edit")} 直接记录一次产检</button></div>
      <button class="btn btn--ghost btn--full btn--sm" type="button" style="margin-top:8px" data-action="open-appointment-form">＋ 添加产检预约</button>
      <section class="section">
        <div class="section-head"><div><h2>产检记录</h2><p>医生原话、关键指标、下次预约。</p></div>${pill(`${visits.length} 次`, "primary")}</div>
        ${visits.length ? visits.map((v) => `<div class="visit-card">
            <div class="visit-top"><div><h3>${esc(U.formatMDWeek(v.date))} · ${esc(v.time)}</h3><p>${esc(v.nextDate ? "下次：" + U.formatMD(v.nextDate) : "未设下次预约")}</p></div>${pill("已完成", "primary")}</div>
            ${v.metrics ? `<div class="visit-meta">${pill(v.metrics, "blue")}</div>` : ""}
            <div class="visit-note">${esc(v.doctorNote || "未填写医生原话")}${v.photoName ? " · 报告：" + esc(v.photoName) : ""}</div>
            <div class="visit-meta"><button class="text-link" type="button" data-action="open-visit-detail" data-id="${v.id}">查看详情${icon("chevron-right")}</button></div>
          </div>`).join("") : `<div class="card card--soft"><p class="sheet-hint">还没有产检记录。</p></div>`}
      </section>`;
  }

  function deliveryRecords(state, ui) {
    const contract = S.getContractions();
    const bag = S.getBagStats();
    const groups = ["证件", "妈妈", "宝宝", "爸爸"];
    const isNewborn = state.stage === "newborn";
    const b = state.birthInfo;
    const birthCard = isNewborn && b
      ? `<div class="alert-card alert-card--good">${icon("baby")}<div><strong>${esc(state.profile.babyName)} 已出生 · ${esc(U.formatMD(b.date))} ${esc(b.time)}</strong><p>${esc(b.hospital)} · ${esc(b.delivery)}${b.weightG ? ` · ${b.weightG}g` : ""}${b.heightCm ? ` · ${b.heightCm}cm` : ""}</p></div></div>`
      : `<div class="tool-banner"><span class="menu-icon tone-accent">${icon("baby")}</span><span class="menu-main"><span class="menu-title">宝宝已经出生了？</span><span class="menu-sub">记录出生信息，开启照护、成长与疫苗时间表。</span></span><button class="btn btn--soft btn--sm" type="button" data-action="open-birth">去记录</button></div>`;
    return `${birthCard}
      <div class="sheet-section" style="margin-top:10px">
        <div class="alert-card alert-card--danger">${icon("alert")}<div><strong>立即就医 / 联系产房</strong><p>破水（尤其羊水有异味或发绿）；阴道出血多于月经量；胎动明显减少或消失；持续剧烈腹痛、头痛、视物模糊；规律宫缩且医生建议来院。</p></div></div>
        <div class="alert-card alert-card--warn">${icon("clock")}<div><strong>尽快联系医院</strong><p>规律宫缩越来越密；见红并伴规律宫缩；不确定是否破水（记录时间、颜色和量，垫高臀部，尽快联系医院）。</p></div></div>
        <div class="alert-card alert-card--good">${icon("shield")}<div><strong>可以先观察</strong><p>偶发、不规律、休息或换姿势后缓解的假性宫缩。记录宫缩和胎动，有疑虑随时联系医院。</p></div></div>
        <p class="sheet-hint" style="margin-top:8px">常见就医提示，不替代医院面诊；具体以产检医生/医院指引为准。紧急情况拨打 120。</p>
      </div>
      <section class="section">
        <div class="section-head"><div><h2>待产包</h2><p>已备 ${bag.done}/${bag.total}，还差 ${bag.total - bag.done} 件。</p></div><button class="text-link" type="button" data-action="open-bag-reset" style="display:none">重置</button></div>
        <div class="card"><div class="progress-row" style="margin-top:0"><div class="bar bar--accent"><i style="width:${bag.pct}%"></i></div><span>${bag.pct}%</span></div>
          ${groups.map((g) => { const items = state.hospitalBag.filter((b) => b.group === g); if (!items.length) return ""; return `<div class="bag-group"><div class="bag-group-title">${g}</div>${items.map((b) => `<button class="bag-row ${b.done ? "is-done" : ""}" type="button" data-action="toggle-bag" data-id="${b.id}"><span class="check ${b.done ? "is-done" : ""}">${icon("check")}</span><span class="bag-text">${esc(b.text)}</span></button>`).join("")}</div>`; }).join("")}
        </div>
      </section>
      <section class="section">
        <div class="section-head"><div><h2>宫缩记录</h2><p>宫缩来了点一下，自动记下间隔。</p></div><button class="text-link" type="button" data-action="open-contraction">记录一次${icon("chevron-right")}</button></div>
        ${contract.length ? `<div class="list-plain">${contract.slice(0, 3).map((c, i) => `<div class="row-card"><span class="row-icon tone-warn">${icon("clock")}</span><div class="row-main"><div class="row-title">${esc(contractionSummary(c, contract[i + 1]))}</div><div class="row-sub">${esc(c.intensity)}等强度 · ${esc(U.formatMD(c.date))} ${U.formatTime(c.at)}${c.note ? " · " + esc(c.note) : ""}</div></div></div>`).join("")}</div>` : `<div class="card card--soft"><p class="sheet-hint">还没有记录。宫缩时点一下就能记下时间与间隔。</p></div>`}
      </section>
      <div class="row-card" style="margin-top:12px"><span class="row-icon tone-danger">${icon("phone")}</span><div class="row-main"><div class="row-title">紧急联系：120</div><div class="row-sub">${esc(state.profile.hospital)} · 产科病区电话请提前存进手机</div></div><a class="btn btn--soft btn--xs row-action" href="tel:120">拨打</a></div>`;
  }

  function eventRow(e, now) {
    let v = { icon: "info", tone: "blue", title: "记录", detail: e.note || "", time: U.formatTime(e.at) };
    if (e.type === "feed") v = { icon: "utensils", tone: "accent", title: `喂养 · ${e.method}`, detail: feedSummary(e, false), time: U.formatTime(e.at) };
    else if (e.type === "sleep") v = { icon: "bed", tone: "blue", title: `睡眠 · ${e.kind || "睡眠"}`, detail: e.ongoing ? `正在睡 · 已 ${Math.max(0, U.minutesSince(e.at, now))} 分钟` : `${U.formatDuration(e.minutes)}${e.note ? " · " + e.note : ""}`, time: e.endAt ? `${U.formatTime(e.at)} – ${U.formatTime(e.endAt)}` : U.formatTime(e.at) };
    else if (e.type === "diaper") v = { icon: "droplet", tone: "primary", title: `尿布 · ${e.kind}`, detail: e.note || "已记录", time: U.formatTime(e.at) };
    else if (e.type === "temp") v = { icon: "thermometer", tone: "warn", title: `体温 ${e.value}℃`, detail: e.note || "已记录", time: U.formatTime(e.at) };
    else if (e.type === "vaccine") v = { icon: "shield", tone: "primary", title: `接种 · ${e.title}`, detail: e.place || "已完成", time: U.formatTime(e.at) };
    else if (e.type === "checkup") v = { icon: "calendar", tone: "blue", title: `复查 · ${e.title}`, detail: e.place || "已完成", time: U.formatTime(e.at) };
    else if (e.type === "handoff") v = { icon: "users", tone: "accent", title: `交接 · 交给${e.to}`, detail: e.note || "已确认交接", time: U.formatTime(e.at) };
    return `<div class="row-card"><span class="row-icon tone-${v.tone}">${icon(v.icon)}</span><div class="row-main"><div class="row-title">${esc(v.title)}</div><div class="row-sub">${esc(v.detail)}</div></div><span class="tl-time">${esc(v.time)}</span></div>`;
  }

  function babyRecords(state, ui) {
    if (state.stage !== "newborn") {
      return `<div class="empty"><span class="empty-icon">${icon("baby")}</span><h3>宝宝出生后，这里会自动开启</h3><p>喂养、睡眠、尿布、体温、成长曲线、疫苗与儿保记录都会接在孕期档案后面，不用换 App、不用重新建档。</p><button class="btn" type="button" data-action="open-birth">宝宝出生了，开始记录</button><button class="text-link" type="button" data-action="set-stage" data-stage="newborn">先用演示数据预览新生儿页${icon("chevron-right")}</button><span class="sheet-hint">记录出生信息不会清空孕期数据</span></div>`;
    }
    const now = new Date();
    const nb = S.getNewbornSummary(now);
    const from24 = U.addMinutes(now, -24 * 60).getTime();
    const recent = state.newbornEvents.filter((e) => {
      const t = U.toDate(e.at).getTime();
      return t <= now.getTime() && t >= from24;
    }).slice(0, 8);
    const upcoming = state.vaccines.filter((v) => !v.done).slice().sort((a, b) => (a.due > b.due ? 1 : -1)).slice(0, 2);
    return `<div class="summary-strip">
        <div class="summary-cell"><span>喂养 · 近24h</span><strong>${nb.feedCount}<small>次</small></strong></div>
        <div class="summary-cell"><span>睡眠 · 近24h</span><strong>${Math.floor(nb.sleepTotal / 60)}<small>时${nb.sleepTotal % 60}分</small></strong></div>
        <div class="summary-cell"><span>尿布 · 近24h</span><strong>${nb.diaperCount}<small>次</small></strong></div>
      </div>
      <div class="tip-card" style="margin-top:8px">${icon("thermometer")}<p>最近体温：<b>${nb.lastTempValue != null ? nb.lastTempValue + "℃" : "未记录"}</b>${nb.lastTemp ? `（${U.formatTime(nb.lastTemp.at)}）` : ""} · 瓶喂 ${nb.bottleMl}ml · 亲喂 ${nb.breastMinutes} 分 · 湿尿布 ${nb.wetCount} / 脏尿布 ${nb.dirtyCount}</p></div>
      <div class="quick-grid">
        <button class="quick-btn" type="button" data-action="open-baby-form" data-kind="feed"><span class="quick-icon tone-accent">${icon("utensils")}</span><span class="quick-label">喂养</span></button>
        <button class="quick-btn" type="button" data-action="open-baby-form" data-kind="sleep"><span class="quick-icon tone-blue">${icon("bed")}</span><span class="quick-label">睡眠</span></button>
        <button class="quick-btn" type="button" data-action="open-baby-form" data-kind="diaper"><span class="quick-icon tone-primary">${icon("droplet")}</span><span class="quick-label">尿布</span></button>
        <button class="quick-btn" type="button" data-action="open-baby-form" data-kind="temp"><span class="quick-icon tone-warn">${icon("thermometer")}</span><span class="quick-label">体温</span></button>
      </div>
      ${newbornGrowthHub(state, ui)}
      <section class="section">
        <div class="section-head"><div><h2>近 24 小时记录</h2><p>喂养、睡眠、尿布、体温、交接和接种都在这里。</p></div><button class="text-link" type="button" data-action="open-newborn-history">全部${icon("chevron-right")}</button></div>
        <div class="list-plain">${recent.length ? recent.map((e) => eventRow(e, now)).join("") : `<div class="card card--soft"><p class="sheet-hint">近 24 小时还没有照护记录。点上方四宫格记第一笔，或查看全部历史记录。</p></div>`}</div>
      </section>
      <section class="section">
        <div class="section-head"><div><h2>疫苗与体检</h2><p>只做提醒和记录，具体以接种门诊和儿保为准。</p></div><button class="text-link" type="button" data-action="open-vaccines">全部${icon("chevron-right")}</button></div>
        <div class="list-plain">${upcoming.length ? upcoming.map((v) => { const d = U.daysUntil(v.due, now); const dueText = d < 0 ? `已过 ${-d} 天` : d === 0 ? "就是今天" : `还有 ${d} 天`; return `<div class="row-card"><span class="row-icon tone-${v.kind === "vaccine" ? "primary" : "blue"}">${icon(v.kind === "vaccine" ? "shield" : "calendar")}</span><div class="row-main"><div class="row-title">${esc(v.title)}</div><div class="row-sub">${esc(U.formatMD(v.due))} · ${dueText} · ${esc(v.place)}</div></div><button class="btn btn--soft btn--xs row-action" type="button" data-action="open-vaccines">查看</button></div>`; }).join("") : `<div class="card card--soft"><p class="sheet-hint">现在的疫苗与体检计划都完成了；后续按接种门诊和儿保安排。</p></div>`}</div>
      </section>
      <div class="scope-note"><b>说明：</b>成长曲线只展示宝宝自己的测量趋势，不做百分位或达标判断；发育评估请以儿保医生面诊为准。如宝宝吃奶明显变差、精神差、呼吸异常或持续发热，请及时联系儿保 / 儿科。</div>`;
  }

  function momLogFormHTML(state, log) {
    const l = log || { mood: "平稳", pain: "无", lochia: "正常", sleepHours: 5.5, note: "", shared: false };
    return `<form id="momLogForm" class="card form" autocomplete="off">
      <div class="section-head" style="margin-bottom:0"><div><h2 style="font-size:15px">今天感觉怎么样？</h2><p>30 秒打个卡，不用写得很完整。</p></div>${pill(l.date ? "已记录 · 可修改" : "今日未记录", "primary")}</div>
      <div class="field"><span class="field-label">情绪</span><div class="chip-group">${["平稳", "疲惫", "低落", "焦虑"].map((x) => chipRadio("mood", x, l.mood === x)).join("")}</div></div>
      <div class="field"><span class="field-label">疼痛</span><div class="chip-group">${["无", "轻", "中", "重"].map((x) => chipRadio("pain", x, l.pain === x)).join("")}</div></div>
      <div class="field"><span class="field-label">恶露</span><div class="chip-group">${["正常", "偏多", "异常"].map((x) => chipRadio("lochia", x, l.lochia === x)).join("")}</div></div>
      <div class="field"><label for="momSleep">昨晚睡了多久（小时）</label><div class="input-suffix"><input id="momSleep" name="sleepHours" type="number" min="0" max="24" step="0.5" value="${l.sleepHours}"><span>小时</span></div></div>
      <div class="field"><label for="momNote">想记点什么（可选）</label><textarea id="momNote" name="note" maxlength="120" placeholder="例如：今天伤口有点疼 / 情绪有点低落">${esc(l.note || "")}</textarea></div>
      <button class="btn btn--full" type="submit">保存今日打卡</button>
      <p class="form-note">打卡仅家庭成员（爸爸 / 妈妈）可见，方便一起照护；这不是心理诊断。若持续低落/焦虑两周以上，或出现伤害自己或宝宝的想法，请立即联系家人、产科/心理专业人员或拨打 120。</p>
    </form>`;
  }

  function momRecords(state, ui) {
    if (state.stage !== "newborn") {
      return `<div class="section-head" style="margin-top:4px"><div><h2>孕期心情与支持</h2><p>心情有起伏很正常，记下来，也让他知道怎么帮你。</p></div></div>${JS.views.prenatalMoodBody ? JS.views.prenatalMoodBody(state, ui) : ""}`;
    }
    const now = new Date();
    const todayLog = S.getMomLog(U.dateKey(now));
    const canHealth = ui.viewRole === "mom" || ui.viewRole === "dad";
    const visibleLogs = (canHealth ? state.momLogs : state.momLogs.filter((l) => l.shared)).slice(0, 4);
    const support = S.getSupportText(now);
    const sharedSummary = todayLog && todayLog.shared
      ? `<div class="card card--soft" style="border-radius:18px"><div class="handoff-mini-top"><h3 style="font-size:14px;font-weight:800;display:flex;align-items:center;gap:6px">${icon("eye")} 妈妈已共享的今日状态</h3>${pill("只读摘要", "blue")}</div><div class="visit-meta">${pill("情绪：" + todayLog.mood, "accent")}${pill("疼痛：" + todayLog.pain, "primary")}${pill("恶露：" + todayLog.lochia, "blue")}${pill("睡眠：" + todayLog.sleepHours + " 小时", "warn")}</div>${todayLog.note ? `<div class="visit-note">${esc(todayLog.note)}</div>` : ""}<p class="sheet-hint" style="margin-top:8px">祖辈只读摘要；详细打卡由家庭成员查看与维护。</p></div>`
      : `<div class="card card--soft" style="border-radius:18px"><div class="handoff-mini-top"><h3 style="font-size:14px;font-weight:800;display:flex;align-items:center;gap:6px">${icon("lock")} 今天还没有可查看的摘要</h3>${pill("只读摘要", "blue")}</div><p class="sheet-hint" style="margin-top:7px">当前为祖辈只读身份；详细打卡仅家庭成员可见。${state.handoff.momStatus ? `当前交接卡状态：“${esc(state.handoff.momStatus)}”。` : ""}</p></div>`;
    return `${canHealth ? momLogFormHTML(state, todayLog) : sharedSummary}
      <div class="support-card" style="margin-top:12px"><h3>${icon("sparkles")} 支持提示</h3><p>${esc(support)}</p>${ui.viewRole !== "viewer" ? `<button class="btn btn--sm btn--ghost" type="button" data-action="copy-support">复制支持提示</button>` : ""}</div>
      <button class="tool-row" type="button" data-action="open-breathing" style="margin-top:10px"><span class="menu-icon tone-blue">${icon("wind")}</span><span class="menu-main"><span class="menu-title">跟着呼吸 1 分钟</span><span class="menu-sub">情绪紧绷时，先把自己稳住；不替代专业帮助</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
      <section class="section">
        <div class="section-head"><div><h2>${canHealth ? "最近打卡" : "已共享的打卡"}</h2><p>${canHealth ? "爸爸和妈妈都能查看，一起照护。" : "只显示已共享给祖辈的摘要。"}</p></div></div>
        <div class="card">${visibleLogs.length ? `<div class="list-plain">${visibleLogs.map((l) => `<div class="row-card"><span class="row-icon tone-${l.mood === "平稳" ? "primary" : l.mood === "疲惫" ? "warn" : "accent"}">${icon("heart")}</span><div class="row-main"><div class="row-title">情绪：${esc(l.mood)} · 疼痛：${esc(l.pain)}</div><div class="row-sub">恶露 ${esc(l.lochia)} · 睡眠 ${l.sleepHours} 小时${l.note ? " · " + esc(l.note) : ""}${canHealth ? "" : " · 已共享"}</div></div><span class="tl-time">${esc(U.relativeDay(l.date, now))}</span></div>`).join("")}</div>` : `<p class="sheet-hint">${canHealth ? "还没有打卡。" : "还没有可查看的共享打卡。"}</p>`}</div>
      </section>
      <div class="scope-note"><b>说明：</b>恢复与情绪打卡仅家庭成员（爸爸 / 妈妈）可见，祖辈只读摘要；不做评分或诊断。若持续低落/焦虑两周以上，或出现伤害自己或宝宝的想法，请立即告诉家人并联系产科、心理/精神科专业人员；紧急情况拨打 120。</div>`;
  }

  /* ---------- 协作 ---------- */
  function familySection(state, ui) {
    const isMom = ui.viewRole === "mom";
    const canManage = isMom || !!(JS.sync && JS.sync.isManager && JS.sync.isManager());
    return `<section class="section">
      <div class="section-head"><div><h2>家庭成员</h2><p>${canManage ? "你可以邀请和管理家庭成员。" : "家庭管理员与妈妈负责邀请成员。"}</p></div>${canManage ? `<button class="text-link" type="button" data-action="invite-family">邀请 / 管理${icon("chevron-right")}</button>` : pill("仅管理员可管理", "warn")}</div>
      <div class="card"><div class="family-list">${state.family.map((f) => `<div class="family-row"><span class="avatar avatar--sm ${f.tone === "green" ? "avatar--green" : f.tone === "blue" ? "avatar--blue" : ""}">${esc(f.name.slice(0, 1))}</span><div class="family-main"><div class="family-name">${esc(f.name)} ${pill(f.role, f.roleKey === "owner" ? "accent" : "primary")}</div><div class="family-detail">${esc(f.detail)}</div></div></div>`).join("")}</div></div>
    </section>`;
  }

  function tasksSectionHTML(state, ui) {
    const list = state.tasks[state.stage] || [];
    const done = list.filter((t) => t.done).length;
    const canAdd = ui.viewRole !== "viewer";
    return `<section class="section">
      <div class="section-head"><div><h2>家庭待办</h2><p>${done}/${list.length} 已完成 · 做完一件勾一件。</p></div></div>
      <div class="card"><div class="task-list">${list.map((t) => `<div class="task-row ${t.done ? "is-done" : ""}"><button class="check ${t.done ? "is-done" : ""}" type="button" data-action="toggle-task" data-id="${t.id}" aria-label="${t.done ? "标记为未完成" : "标记为完成"}">${icon("check")}</button><button class="task-text" type="button" data-action="toggle-task" data-id="${t.id}"><span>${esc(t.text)}</span><span class="task-meta">${pill("负责：" + t.owner, "primary")}</span></button></div>`).join("")}</div>
        ${canAdd ? `<form id="taskForm" class="task-add" autocomplete="off"><input name="text" type="text" maxlength="60" placeholder="加一件小事，例如：洗奶瓶" aria-label="新增家庭待办"><button class="btn btn--soft btn--sm" type="submit">添加</button></form>` : ""}
      </div>
    </section>`;
  }

  function notifyStrip(state) {
    return `<div class="card card--soft" style="margin-top:14px;display:flex;align-items:center;gap:10px">
      <span class="quick-icon tone-primary">${icon("bell")}</span>
      <div class="status-main"><div class="status-title">只推三件事</div><div class="status-sub">交接 · 异常 · 每日/每周摘要。不逐条推送喂养记录。</div></div>
      <button class="text-link" type="button" data-action="open-notifications">调整</button>
    </div>`;
  }

  function handoffCardHTML(state, now) {
    const h = state.handoff;
    const nb = S.getNewbornSummary(now);
    const to = h.current === "爸爸" ? "妈妈" : "爸爸";
    return `<div class="handoff-card">
      <div class="handoff-head"><div><span class="eyebrow">照护交接卡</span><h2>上一班，给下一班</h2><p>${esc(U.formatTime(h.shiftStart))} 接班 · 自动汇总最新记录</p></div>${pill("当前：" + h.current, "accent")}</div>
      <div class="handoff-grid">
        <div class="handoff-cell"><span>上次喂养</span><strong>${esc(feedSummary(nb.lastFeed, true))}</strong><em>${nb.feedCount} 次 / 近 24h</em></div>
        <div class="handoff-cell"><span>上次尿布</span><strong>${esc(nb.lastDiaper ? `${U.formatTime(nb.lastDiaper.at)} · ${nb.lastDiaper.kind}` : "还没有记录")}</strong><em>近 24h：湿 ${nb.wetCount} · 脏 ${nb.dirtyCount}</em></div>
        <div class="handoff-cell"><span>睡眠</span><strong>${nb.ongoingSleep ? "正在睡 · " + U.formatDuration(nb.ongoingMinutes) : "近 24h " + U.formatDuration(nb.sleepTotal)}</strong><em>${nb.ongoingSleep ? "醒了记得点结束" : "已结束睡眠合计"}</em></div>
        <div class="handoff-cell"><span>妈妈状态</span><strong>${esc(h.momStatus || "未填写")}</strong><em>只共享她同意的内容</em></div>
      </div>
      <div class="handoff-note"><b>注意事项：</b>${esc(h.note || "无")}</div>
      <div class="handoff-todo"><b>下一班待办：</b>${esc(h.todo || "无")}</div>
      <div class="handoff-actions"><button class="btn btn--ghost btn--sm" type="button" data-action="take-over">我接手</button><button class="btn btn--sm" type="button" data-action="open-handoff">生成交接卡 · 交给${to}</button></div>
    </div>`;
  }

  function handoffHistoryHTML(state) {
    const list = state.newbornEvents.filter((e) => e.type === "handoff").slice(0, 3);
    if (!list.length) return "";
    return `<section class="section"><div class="section-head"><div><h2>最近交接</h2><p>确认交接或接手后会自动留痕。</p></div></div><div class="list-plain">${list.map((e) => `<div class="row-card"><span class="row-icon tone-accent">${icon("users")}</span><div class="row-main"><div class="row-title">交给 ${esc(e.to || "下一班")} · ${esc(U.formatMDWeek(e.at))} ${esc(U.formatTime(e.at))}</div><div class="row-sub">${esc(e.note || "已确认交接")}</div></div></div>`).join("")}</div></section>`;
  }

  function togetherView(state, ui) {
    const now = new Date();
    const isPreg = state.stage === "pregnancy";
    let top = "";
    if (isPreg) {
      const appt = S.getUpcomingAppointments()[0];
      const bag = S.getBagStats();
      top = `${appt ? `<button class="card next-card" type="button" data-action="open-visit" data-id="${appt.id}"><span class="date-block"><span>${U.toDate(appt.date).getMonth() + 1} 月</span><strong>${U.toDate(appt.date).getDate()}</strong></span><span class="next-main"><h3>${esc(U.relativeDay(appt.date, now))} 产检 · 陪诊分工</h3><p>${esc(appt.items)}</p><span class="next-meta">${pill(appt.time, "accent")}${pill(appt.hospital, "primary")}</span></span><span class="next-arrow">${icon("chevron-right")}</span></button>` : ""}
        <div class="card" style="margin-top:10px"><div class="section-head" style="margin-bottom:4px"><div><h2 style="font-size:15px">这次陪检，怎么分工</h2><p>别让一个人扛所有事。</p></div>${pill("陪检分工", "accent")}</div><div class="list-plain" style="margin-top:9px"><div class="row-card"><span class="row-icon tone-primary">${icon("user")}</span><div class="row-main"><div class="row-title">爸爸</div><div class="row-sub">提前一天确认预约；带证件、排队缴费、取报告；进诊室记医生原话和下次预约。</div></div></div><div class="row-card"><span class="row-icon tone-accent">${icon("heart")}</span><div class="row-main"><div class="row-title">妈妈</div><div class="row-sub">带好医保卡/母子手册；把最想问的 3 件事写下来；候诊时少走动、能坐就坐。</div></div></div></div><button class="btn btn--soft btn--full btn--sm" type="button" style="margin-top:11px" data-action="open-next-visit">打开产检准备包</button></div>
        <div class="card card--soft" style="margin-top:10px"><div class="handoff-mini-top"><h3 style="font-size:13.5px;font-weight:800;display:flex;align-items:center;gap:6px">${icon("check")} 待产包进度</h3>${pill(`${bag.done}/${bag.total}`, "primary")}</div><div class="progress-row"><div class="bar bar--accent"><i style="width:${bag.pct}%"></i></div><span>${bag.pct}%</span></div><button class="btn btn--ghost btn--full btn--sm" type="button" style="margin-top:10px" data-action="open-delivery">打开待产包</button></div>
        <div class="tip-card" style="margin-top:10px">${icon("lock")}<p><b>交接卡将在宝宝出生后开启。</b> 现在先用“陪检分工 + 待产包”把两个人的事分好。</p></div>`;
    } else {
      top = handoffCardHTML(state, now);
    }
    return `${viewerBanner(ui.viewRole)}${top}${isPreg ? "" : handoffHistoryHTML(state)}${familySection(state, ui)}${tasksSectionHTML(state, ui)}${notifyStrip(state)}`;
  }

  /* ---------- 我的 ---------- */
  function meView(state, ui) {
    const now = new Date();
    const isPreg = state.stage === "pregnancy";
    const p = S.getPregnancyInfo(now);
    const b = S.getBabyInfo(now);
    const role = roleMeta(state, ui.viewRole);
    const isMom = ui.viewRole === "mom";
    const canManageFamily = JS.LOCAL_MODE ? ui.viewRole !== "viewer" : (isMom || !!(JS.sync && JS.sync.isManager && JS.sync.isManager()));
    const cloudCard = JS.views.cloudCardHTML ? JS.views.cloudCardHTML(state, ui) : "";
    const adminCard = JS.views.adminCardHTML ? JS.views.adminCardHTML(state, ui) : "";
    return `<div class="profile-card">
      <div class="profile-top"><div class="profile-avatars"><span class="avatar">${esc(state.profile.motherName.slice(0, 1))}</span><span class="avatar avatar--green">${esc(state.profile.fatherName.slice(0, 1))}</span></div><div class="profile-main"><h2>${esc(state.profile.fatherName)} &amp; ${esc(state.profile.motherName)}</h2><p>${isPreg ? `孕 ${p.weeks} 周 + ${p.days} 天` : `宝宝出生第 ${b.ageDays} 天`} · 已记录 ${state.sessions.length} 次胎动</p></div>${canManageFamily ? `<button class="icon-btn" type="button" data-action="open-profile-edit" aria-label="编辑档案">${icon("edit")}</button>` : pill("仅妈妈或管理员可编辑", "warn")}</div>
      <div class="profile-meta">${pill(isPreg ? `预产期 ${U.formatMD(p.dueDate)}` : `出生 ${U.formatMD(b.birthDate)}`, "accent")}${pill(state.profile.hospital, "primary")}</div>
      <div class="profile-baby">${icon("baby")}<div><strong>${esc(state.profile.babyName)} · ${isPreg ? "在妈妈肚子里" : `第 ${b.ageDays} 天`}</strong><span>${isPreg ? "孕期档案已建立，出生后可延续到新生儿记录" : `下一次产检/复查：${state.profile.nextCheckup && state.profile.nextCheckup.date ? U.formatMD(state.profile.nextCheckup.date) : "未设置"}`}</span></div></div>
    </div>
    ${cloudCard}
    ${adminCard}
    <section class="section"><div class="section-head"><div><h2>设置与工具</h2><p>提醒、数据备份、隐私与科普内容。</p></div></div>
      <div class="menu-card">
        <button class="menu-row" type="button" data-action="open-photos"><span class="menu-icon tone-accent">${icon("camera")}</span><span class="menu-main"><span class="menu-title">相册与封面</span><span class="menu-sub">${Object.keys(state.photos || {}).filter((k) => !!(state.photos || {})[k]).length ? `已用你的 ${Object.keys(state.photos || {}).filter((k) => !!(state.photos || {})[k]).length} 张照片` : "用你们自己的照片替换首页和页头封面"}</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        <button class="menu-row" type="button" data-action="open-knowledge"><span class="menu-icon tone-primary">${icon("book")}</span><span class="menu-main"><span class="menu-title">场景卡 / 知识库</span><span class="menu-sub">12 张：胎动 · 产检 · 临产 · 新生儿 · 营养用药 · 产后 · 情绪</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        <button class="menu-row" type="button" data-action="open-reminder"><span class="menu-icon tone-warn">${icon("bell")}</span><span class="menu-main"><span class="menu-title">胎动提醒</span><span class="menu-sub">${state.settings.reminderEnabled ? `每天 ${esc(state.settings.reminderTime)} 提醒数胎动` : "已关闭"}</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        <button class="menu-row" type="button" data-action="open-data"><span class="menu-icon tone-accent">${icon("download")}</span><span class="menu-main"><span class="menu-title">数据与备份</span><span class="menu-sub">导出备份，妥善保管</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        <button class="menu-row" type="button" data-action="open-privacy"><span class="menu-icon tone-purple">${icon("lock")}</span><span class="menu-main"><span class="menu-title">隐私与安全</span><span class="menu-sub">敏感健康数据默认私有</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        <button class="menu-row" type="button" data-action="toggle-theme"><span class="menu-icon tone-blue">${icon(state.theme === "night" ? "sun" : "moon")}</span><span class="menu-main"><span class="menu-title">${state.theme === "night" ? "切换到日间模式" : "切换到夜间模式"}</span><span class="menu-sub">夜里起来记录时，更低刺激</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
        <button class="menu-row" type="button" data-action="open-about"><span class="menu-icon tone-primary">${icon("info")}</span><span class="menu-main"><span class="menu-title">关于与免责声明</span><span class="menu-sub">不构成医疗建议</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
      </div>
    </section>
    <div class="scope-note">记录仅用于家庭照护协作，不构成医疗建议；紧急情况请拨打 120。</div>`;
  }

  /* ---------- 照片上的白字：按图片最亮像素反算遮罩透明度，保证 ≥4.5:1 ---------- */
  const SCRIM_RGB = [24, 17, 10];
  const TEXT_LUM = 0.955; // #FFF9EF
  const scrimCache = {};
  function relLum(r, g, b) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function minAlphaFor(data) {
    const maxBg = (TEXT_LUM + 0.05) / 4.5 - 0.05;
    let need = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      let lo = 0, hi = 1;
      for (let k = 0; k < 18; k++) {
        const a = (lo + hi) / 2;
        if (relLum(r * (1 - a) + SCRIM_RGB[0] * a, g * (1 - a) + SCRIM_RGB[1] * a, b * (1 - a) + SCRIM_RGB[2] * a) <= maxBg) hi = a; else lo = a;
      }
      if (hi > need) need = hi;
    }
    return need;
  }
  function sampleBox(img, boxW, boxH, night) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) return null;
    const cw = 96, ch = Math.max(8, Math.round((96 * boxH) / boxW));
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const op = getComputedStyle(img).objectPosition || "50% 50%";
    const m = op.match(/([\d.]+)%\s+([\d.]+)%/);
    const px = m ? parseFloat(m[1]) / 100 : 0.5;
    const py = m ? parseFloat(m[2]) / 100 : 0.5;
    const s = Math.max(cw / iw, ch / ih);
    const dw = iw * s, dh = ih * s;
    ctx.fillStyle = "#3C3026";
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, (cw - dw) * px, (ch - dh) * py, dw, dh);
    let data = ctx.getImageData(0, 0, cw, ch).data;
    if (night) {
      const out = new Uint8ClampedArray(data.length);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] * 0.6, g = data[i + 1] * 0.6, b = data[i + 2] * 0.6;
        const l = 0.213 * r + 0.715 * g + 0.072 * b;
        out[i] = l + (r - l) * 0.85;
        out[i + 1] = l + (g - l) * 0.85;
        out[i + 2] = l + (b - l) * 0.85;
        out[i + 3] = 255;
      }
      data = out;
    }
    return data;
  }
  function tunePhotoScrim(root) {
    const scope = root || document;
    const night = document.documentElement.dataset.theme === "night";
    scope.querySelectorAll(".cover, .photo-band").forEach((box) => {
      const img = box.querySelector("img");
      if (!img) return;
      const varName = box.classList.contains("cover") ? "--cover-scrim" : "--band-scrim";
      const apply = () => {
        const key = (img.currentSrc || img.src) + (night ? "|night" : "|day");
        if (scrimCache[key] === undefined) {
          let a = 0.66;
          try {
            const rect = box.getBoundingClientRect();
            const data = sampleBox(img, rect.width || 390, rect.height || 128, night);
            if (data) a = Math.min(0.95, Math.max(0.3, minAlphaFor(data) + 0.02));
          } catch (err) { a = 0.66; }
          scrimCache[key] = a;
        }
        box.style.setProperty(varName, scrimCache[key].toFixed(3));
      };
      if (img.complete && img.naturalWidth) apply();
      else img.addEventListener("load", apply, { once: true });
    });
  }

  JS.views = {
    icon, pill, chipRadio, periodText, durationShort, durationExact, fmtRate, sessionCardHTML, compareText, roleMeta,
    topbar, tabbar, screen, feedSummary, eventRow,
    photoSrc, photoBand, PHOTO_SLOTS, tunePhotoScrim,
  };
})();
