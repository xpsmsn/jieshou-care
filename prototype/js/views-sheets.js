/* =========================================================
   接手 · 视图层（基础弹层 + 胎动全屏流程）
   产检 / 宫缩 / 体重血压 / 补录 / 新生儿 / 交接 / 提醒 / 数据 / 关于
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const U = JS.util;
  const S = JS.store;
  const V = JS.views;
  const icon = V.icon;
  const pill = V.pill;
  const chipRadio = V.chipRadio;
  const esc = U.esc;

  function periodText(session) { return V.periodText(session); }
  function durationShort(sec) { return V.durationShort(sec); }
  function durationExact(sec) { return V.durationExact(sec); }
  function fmtRate(rate) { return V.fmtRate(rate); }
  function compareText(compare, latest, baseline) { return V.compareText(compare, latest, baseline); }
  function sessionCardHTML(session, showDate) { return V.sessionCardHTML(session, showDate); }

  /* ================= 胎动全屏流程 ================= */
  function sessionTop(title, sub, closeAction, closeLabel) {
    return `<div class="session-top"><button class="icon-btn" type="button" data-action="${closeAction || "close-session"}" aria-label="${closeLabel || "返回"}">${icon("x")}</button><div class="session-top-copy"><strong>${esc(title)}</strong><span>${esc(sub || "")}</span></div><span style="width:42px;height:42px;flex:0 0 auto" aria-hidden="true"></span></div>`;
  }

  function sessionPrep(state, ui) {
    const last = S.getLastSession();
    const position = (ui && ui.prepPosition) || (last && last.position) || "左侧卧";
    return `<div class="session-page" data-view="prep">
      ${sessionTop("数胎动", "准备开始", "close-session", "关闭")}
      <div class="session-body">
        <div class="prep-intro"><h2>找个安静的时刻，<br>开始数胎动。</h2><p>开始后计时自动走。每感受到一次胎动，点一下「记录一次」；结束时会自动统计次数、时长和时段，并保存到历史记录。</p></div>
        <div class="section"><div class="section-head"><div><h2>开始前</h2><p>3 个小准备，让记录更顺。</p></div></div><div class="prep-list">
          <div class="prep-item"><span class="prep-num">1</span><p><b>先排空膀胱</b>，找一个能坐或躺 1 小时的地方。</p></div>
          <div class="prep-item"><span class="prep-num">2</span><p><b>选个舒服的姿势</b>：左侧卧、半卧或靠坐都可以，不用平躺硬撑。</p></div>
          <div class="prep-item"><span class="prep-num">3</span><p><b>专注感受胎动</b>：连续动几下一般算一次，打嗝不算；具体按产检医生教你的方法。</p></div>
        </div></div>
        <div class="section"><div class="field"><span class="field-label">这次想用什么姿势</span><div class="chip-group">${["左侧卧", "半卧", "坐位", "右侧卧"].map((x) => chipRadio("prepPosition", x, position === x)).join("")}</div></div></div>
        ${last ? `<div class="section"><div class="last-session">${icon("clock")}<div><strong>上一次：${U.relativeDay(last.date, new Date())} ${periodText(last)}</strong><span>${last.count} 次胎动 · ${durationShort(last.durationSec)}${last.position ? " · " + esc(last.position) : ""}</span></div></div></div>` : ""}
        <div class="tip-card" style="margin-top:14px">${icon("info")}<p><b>建议时长：</b>很多医院会建议每次数 1 小时；具体以你的产检医生要求为准。满 1 小时会提醒你，可以继续，也可以结束保存。</p></div>
      </div>
      <div class="session-foot"><button class="btn btn--lg btn--full" type="button" data-action="start-session">${icon("play")} 开始记录</button></div>
    </div>`;
  }

  function sessionActive(active, nowArg) {
    const now = nowArg || new Date();
    const ms = S.activeElapsedMs(active, now);
    const running = !!active.running;
    const overHour = ms >= 3600 * 1000;
    return `<div class="session-page" data-view="active">
      ${sessionTop("正在数胎动", `${active.position || "左侧卧"} · 开始于 ${U.formatTime(active.startedAt)}`, "request-exit-session", "结束或返回")}
      <div class="session-body">
        <div class="active-head"><span class="status-pill ${running ? "" : "is-paused"}" id="sessionStatus">${running ? "计时中" : "已暂停"}</span><div class="timer-display" id="sessionTimer" aria-live="off">${U.formatClock(ms)}</div><div class="timer-caption" id="sessionCaption">${running ? "计时自动进行中，可随时暂停" : "已暂停，计时不会继续"}</div></div>
        <div class="tap-zone"><div class="tap-count-row"><strong id="sessionCount">${active.count}</strong><span>次胎动</span></div>
          <button class="tap-btn ${running ? "" : "is-paused"}" id="tapBtn" type="button" data-action="tap-fetal" aria-label="感受到一次胎动，记录一次">${icon("baby")}<strong>${running ? "记录一次" : "已暂停"}</strong><small>${running ? "感受到一次胎动，点一下" : "先点下方“继续记录”"}</small></button>
          <div class="tap-hint" id="tapHint">${running ? "连续动几下一般算一次；打嗝不算。" : "已暂停：先继续计时，再记录胎动。"}</div>
        </div>
        <div class="session-banner" id="sessionBanner" ${overHour ? "" : "hidden"}>已满 1 小时，可以结束并保存；也可以继续记录。</div>
        <div class="session-controls"><button class="ctrl-btn" id="undoBtn" type="button" data-action="undo-tap" ${active.count ? "" : "disabled"}>${icon("undo")} 撤销上一次</button><button class="ctrl-btn ctrl-btn--primary" id="pauseBtn" type="button" data-action="${running ? "pause-session" : "resume-session"}">${icon(running ? "pause" : "play")} ${running ? "暂停" : "继续记录"}</button></div>
        <div class="session-tip"><b>不确定要不要继续？</b> 满 1 小时后可以结束保存；如果宝宝动得和平时明显不一样，别等，直接联系产检医院。</div>
      </div>
      <div class="session-foot"><button class="btn btn--lg btn--full" type="button" data-action="finish-session">${icon("check")} 结束并保存</button></div>
    </div>`;
  }

  function sessionSummary(session) {
    const now = new Date();
    const rate = S.sessionRate(session);
    const compare = S.getCompare(session, now);
    const baseline = S.getBaseline(now);
    return `<div class="session-page" data-view="summary">
      ${sessionTop("本次记录", "已自动保存", "save-and-close-session", "完成并返回")}
      <div class="session-body">
        <div class="summary-hero"><span class="summary-check">${icon("check")}</span><h2>已保存到历史记录</h2><div class="summary-big"><strong>${session.count}</strong><span>次胎动</span></div><div class="summary-period">${U.formatMD(session.date)} · ${periodText(session)}</div></div>
        <div class="summary-grid">
          <div class="summary-cell"><span>持续时间</span><strong>${durationExact(session.durationSec)}</strong><em>有效计时，不含暂停</em></div>
          <div class="summary-cell"><span>平均每小时</span><strong>${fmtRate(rate)}</strong><em>${rate == null ? "不足 20 分钟，不折算" : "按时长折算"}</em></div>
          <div class="summary-cell"><span>姿势</span><strong>${esc(session.position || "未记录")}</strong><em>${session.source === "manual" ? "补录记录" : "本次选择"}</em></div>
          <div class="summary-cell"><span>暂停时长</span><strong>${session.pausedSec > 0 ? durationShort(session.pausedSec) : "无暂停"}</strong><em>暂停不计入有效时长</em></div>
        </div>
        <div class="summary-compare">${icon("sparkles")}<div>${esc(compareText(compare, session, baseline))}</div></div>
        <div class="field summary-note"><label for="summaryNote">给这次记录加个备注（可选）</label><textarea id="summaryNote" maxlength="120" placeholder="例如：晚饭后，宝宝动得比较连续">${esc(session.note || "")}</textarea></div>
        <button class="text-link" type="button" data-action="summary-go-stats" style="margin-top:4px">查看胎动统计${icon("chevron-right")}</button>
        <p class="form-note" style="margin-top:8px">App 只负责记录和汇总，不判断宝宝是否安全。如果胎动明显减少或消失，请立即联系产检医院。</p>
      </div>
      <div class="session-foot"><button class="btn btn--ghost" type="button" data-action="restart-session">再数一次</button><button class="btn" type="button" data-action="finish-summary">完成</button></div>
    </div>`;
  }

  /* ================= 快速记录 ================= */
  function quickSheet(state, ui) {
    const isPreg = state.stage === "pregnancy";
    const canHealth = !!ui && (ui.viewRole === "mom" || ui.viewRole === "dad");
    const items = isPreg
      ? [
          { action: "start-flow", icon: "footsteps", title: "胎动计时", sub: "开始记录 / 继续上次", tone: "primary" },
          { action: "open-contraction", icon: "clock", title: "宫缩记录", sub: "宫缩来了点一下 · 自动算间隔", tone: "warn" },
          { action: "open-vitals", icon: "heart", title: "体重 / 血压", sub: "孕期自测记录", tone: "accent" },
          { action: "open-next-visit", icon: "calendar", title: "产检准备包", sub: "带什么 / 问什么 / 开始记录", tone: "blue" },
          { action: "open-delivery", icon: "check", title: "待产包", sub: "查看清单与就医提示", tone: "primary" },
          ...(canHealth ? [
            { action: "open-nutrition", icon: "leaf", title: "营养与用药", sub: "饮水 / 饮食 / 用药提醒", tone: "primary" },
            { action: "open-symptoms", icon: "activity", title: "症状记录", sub: "记录不适，复诊时给医生看", tone: "warn" },
            { action: "open-mood", icon: "heart", title: "孕期心情", sub: "30 秒打个卡", tone: "accent" },
          ] : []),
        ]
      : [
          { action: "open-baby-form", kind: "feed", icon: "utensils", title: "喂养", sub: "亲喂 / 瓶喂 / 泵奶", tone: "accent" },
          { action: "open-baby-form", kind: "sleep", icon: "bed", title: "睡眠", sub: "已经睡了 / 正在睡", tone: "blue" },
          { action: "open-baby-form", kind: "diaper", icon: "droplet", title: "尿布", sub: "湿 / 脏 / 混合", tone: "primary" },
          { action: "open-baby-form", kind: "temp", icon: "thermometer", title: "体温", sub: "腋温 / 耳温", tone: "warn" },
          { action: "open-growth-form", icon: "chart", title: "成长记录", sub: "体重 / 身长 / 头围", tone: "primary" },
          { action: "open-vaccines", icon: "shield", title: "疫苗与体检", sub: "下一针 / 下次儿保", tone: "blue" },
        ];
    return {
      kicker: "快速记录",
      title: "现在要记什么？",
      subtitle: isPreg ? "先记最需要的；健康计划可以在“记录 → 孕期”里慢慢填。" : "照护记录、成长测量和疫苗体检都在这里。",
      body: `<div class="list-plain">${items.map((it) => `<button class="menu-row" style="width:100%;padding:12px;border-radius:16px;background:var(--surface-soft);border:1px solid var(--line)" type="button" data-action="${it.action}" ${it.kind ? `data-kind="${it.kind}"` : ""}><span class="menu-icon tone-${it.tone}">${icon(it.icon)}</span><span class="menu-main"><span class="menu-title">${it.title}</span><span class="menu-sub">${it.sub}</span></span>${icon("chevron-right", "icon--sm")}</button>`).join("")}</div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">取消</button>`,
    };
  }

  function vitalsSheet() {
    const l = S.getLatestVitals();
    const history = S.getVitalsHistory().slice(0, 5);
    const rows = history.map((v) => `<div class="row-card"><span class="row-icon tone-accent">${icon("heart")}</span><div class="row-main"><div class="row-title">${v.systolic}/${v.diastolic} mmHg · ${v.weight} kg</div><div class="row-sub">${esc(U.formatMDWeek(v.date))} ${esc(U.formatTime(v.at))}${v.note ? " · " + esc(v.note) : ""}</div></div></div>`).join("");
    return {
      kicker: "孕期记录",
      title: "记录体重 / 血压",
      subtitle: "只做记录与趋势，不判断或替代产检",
      body: `<form id="vitalsForm" class="form" autocomplete="off">
          <div class="field"><label for="vWeight">体重</label><div class="input-suffix"><input id="vWeight" name="weight" type="number" step="0.1" min="30" max="200" value="${l ? l.weight : 64.2}" inputmode="decimal"><span>kg</span></div></div>
          <div class="field-row"><div class="field"><label for="vSys">收缩压（高压）</label><div class="input-suffix"><input id="vSys" name="systolic" type="number" min="60" max="220" value="${l ? l.systolic : 112}" inputmode="numeric"><span>mmHg</span></div></div><div class="field"><label for="vDia">舒张压（低压）</label><div class="input-suffix"><input id="vDia" name="diastolic" type="number" min="40" max="140" value="${l ? l.diastolic : 72}" inputmode="numeric"><span>mmHg</span></div></div></div>
          <div class="field"><label for="vNote">备注（可选）</label><input id="vNote" name="note" type="text" maxlength="60" placeholder="例如：晨起排尿后 / 散步后"></div>
          <div class="tip-card">${icon("info")}<p><b>只做记录和趋势。</b> 血压持续偏高（如 ≥140/90 mmHg）或伴头痛、眼花、胸闷、上腹不适，请及时联系产科；不自行判断或调药。</p></div>
        </form>
        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>最近记录</h3><p>复诊时可以给医生看趋势</p></div></div>
          ${rows ? `<div class="list-plain">${rows}</div>` : `<div class="card card--soft"><p class="sheet-hint">还没有体重血压记录，记下第一次后就会出现在这里。</p></div>`}
        </section>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">关闭</button><button class="btn" type="submit" form="vitalsForm">保存记录</button>`,
    };
  }

  /* ================= 产检 ================= */
  function visitPrep(state, appt) {
    const now = new Date();
    if (!appt) {
      return {
        kicker: "产检陪诊", title: "还没有安排产检",
        body: `<div class="empty"><span class="empty-icon">${icon("calendar")}</span><h3>暂无待产检</h3><p>可以在“记录 → 产检 → 直接记录一次产检”里补录，或者在“我的 → 编辑档案”填上下一次产检。</p></div>`,
        footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
      };
    }
    const list = appt.prep && appt.prep.length ? appt.prep : ["医保卡 / 就诊卡", "母子健康手册", "上次检查报告", "问题清单", "充电宝 + 水杯"];
    // 当前视角来自 app.js 暴露的 JS.ui（单一数据源）；本函数签名里没有 ui，不能直接引用局部变量。
    const canEdit = !!(JS.ui && (JS.ui.viewRole === "mom" || JS.ui.viewRole === "dad"));
    return {
      kicker: `产检陪诊 · ${U.relativeDay(appt.date, now)}`,
      title: `${S.getPregnancyInfo(U.toDate(appt.date)).weeks} 周 + ${S.getPregnancyInfo(U.toDate(appt.date)).days} 天 产检准备包`,
      body: `${JS.views.photoBand ? JS.views.photoBand(state, "visit", "产检准备", "带齐资料，问清想问的", canEdit) : ""}<div class="card card--soft" style="border-radius:18px"><div class="handoff-mini-top"><div><span class="eyebrow">${U.formatMDWeek(U.toDate(appt.date))} · ${esc(appt.time)}</span><h3 style="margin-top:3px;font-size:15px">${esc(appt.hospital)}</h3></div>${pill(U.relativeDay(appt.date, now), "accent")}</div><div class="visit-meta">${pill(appt.items, "primary")}</div></div>
        <div class="sheet-section"><div class="sheet-section-title">前一晚，装进一个袋子 ${pill("照着装", "primary")}</div><div class="card" style="padding:4px 14px">${list.map((x) => `<div class="bag-row"><span class="check is-done">${icon("check")}</span><span class="bag-text">${esc(x)}</span></div>`).join("")}</div></div>
        <div class="sheet-section"><div class="sheet-section-title">进诊室，照着问这 ${(appt.questions || []).length || 3} 个问题</div><div class="list-plain">${(appt.questions && appt.questions.length ? appt.questions : ["目前胎位和顺产条件怎么样？", "什么情况需要马上来医院？", "下次产检什么时候、要空腹吗？"]).map((q, i) => `<div class="row-card"><span class="row-icon tone-accent">${i + 1}</span><div class="row-main"><div class="row-title" style="font-weight:700">${esc(q)}</div></div></div>`).join("")}</div><p class="sheet-hint" style="margin-top:8px">不会问？直接把手机屏幕给医生看，或者照着念。</p></div>
        <div class="sheet-section"><div class="alert-card alert-card--good">${icon("info")}<div><strong>陪诊分工</strong><p>妈妈坐着等；爸爸负责排队、缴费、取报告；进诊室后爸爸记“医生原话 + 下次预约”，出来一起核对。</p></div></div></div>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">稍后再说</button><button class="btn" type="button" data-action="open-visit-form" data-id="${appt.id}">开始记录</button>`,
    };
  }

  function visitForm(state, appt) {
    const isManual = !appt;
    const title = isManual ? "直接记录一次产检" : "把医生的话记下来";
    return {
      kicker: "产检记录",
      title,
      body: `<form id="visitForm" data-appt="${appt ? appt.id : ""}" class="form" autocomplete="off">
          ${isManual ? `<div class="field"><label for="visitDate">产检日期</label><input id="visitDate" name="visitDate" type="date" value="${U.dateKey(new Date())}" max="${U.dateKey(new Date())}"></div>` : `<div class="card card--soft" style="border-radius:15px;padding:11px 12px"><div class="form-note" style="margin:0"><b style="color:var(--ink)">${S.getPregnancyInfo(U.toDate(appt.date)).weeks} 周 + ${S.getPregnancyInfo(U.toDate(appt.date)).days} 天 产检</b> · ${U.formatMD(U.toDate(appt.date))} ${esc(appt.time)} · ${esc(appt.hospital)}</div></div>`}
          <div class="field"><label for="visitMetrics">关键指标（可照报告填）</label><input id="visitMetrics" name="metrics" type="text" maxlength="120" placeholder="血压 112/72 · 体重 64.2 kg · 胎心 142"></div>
          <div class="field"><label for="visitNote">医生原话 / 医嘱</label><textarea id="visitNote" name="doctorNote" maxlength="300" placeholder="例如：胎心监护反应型；继续数胎动；下次复查血常规……"></textarea></div>
          <div class="field-row"><div class="field"><label for="nextDate">下次产检日期（可选）</label><input id="nextDate" name="nextDate" type="date" value=""></div><div class="field"><label for="nextTime">时间</label><input id="nextTime" name="nextTime" type="time" value="08:30"></div></div>
          <div class="field"><label for="nextItems">下次产检项目（可选）</label><input id="nextItems" name="nextItems" type="text" maxlength="60" placeholder="例如：B 超 · 胎心监护"></div>
          <label class="file-drop" for="reportPhoto" style="display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:14px;border:1px dashed var(--line-strong);background:var(--surface-soft);cursor:pointer">${icon("calendar")}<div><strong style="display:block;font-size:12px">添加报告照片（只记文件名）</strong><span id="reportPhotoName" style="display:block;margin-top:2px;font-size: 12px;color:var(--muted)">不上传、不保存图片，只把文件名写进记录</span></div><input id="reportPhoto" name="reportPhoto" type="file" accept="image/*" style="position:absolute;opacity:0;width:1px;height:1px"></label>
          <p class="form-note">保存后会自动更新“下一次产检”和记录时间线。需要留底时，也可以把报告拍照放在手机相册里。</p>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="${isManual ? "close-sheet" : "open-visit"}" ${appt ? `data-id="${appt.id}"` : ""}>返回</button><button class="btn" type="submit" form="visitForm">保存产检记录</button>`,
    };
  }

  function visitDetail(visit) {
    if (!visit) return { kicker: "产检记录", title: "记录不存在", body: `<p class="sheet-hint">这条记录可能已被重置。</p>`, footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>` };
    return {
      kicker: "产检记录",
      title: `${U.formatMDWeek(visit.date)} 产检`,
      body: `<div class="card card--soft" style="border-radius:18px"><span class="eyebrow">${esc(visit.time)}${visit.photoName ? " · 报告：" + esc(visit.photoName) : ""}</span><div class="visit-note" style="margin-top:10px"><b>医生原话：</b>${esc(visit.doctorNote || "未填写")}</div>${visit.metrics ? `<div class="visit-meta">${pill(visit.metrics, "blue")}</div>` : ""}${visit.nextDate ? `<div class="visit-meta">${pill(`下次：${U.formatMD(visit.nextDate)}`, "accent")}</div>` : ""}</div><p class="sheet-hint" style="margin-top:12px">下次复诊时，可以直接照着这条记录和医生沟通。</p>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">关闭</button><button class="btn btn--danger" type="button" data-action="delete-visit" data-id="${visit.id}">${icon("trash")} 删除</button>`,
    };
  }

  /* ================= 胎动补录 / 详情 / 统计 ================= */
  function manualSheet(defaultDate) {
    const todayKey = U.dateKey(new Date());
    const date = defaultDate && defaultDate <= todayKey ? defaultDate : todayKey;
    return {
      kicker: "忘了计时？", title: "补录一次胎动", subtitle: "补录会标记为「补录」，同样进入历史与统计。",
      body: `<form id="manualForm" class="form" autocomplete="off">
          <div class="field-row"><div class="field"><label for="manualDate">日期</label><input id="manualDate" name="date" type="date" max="${todayKey}" value="${date}" required></div><div class="field"><label for="manualCount">胎动次数</label><div class="input-suffix"><input id="manualCount" name="count" type="number" min="1" max="200" value="6" inputmode="numeric" required><span>次</span></div></div></div>
          <div class="field-row"><div class="field"><label for="manualStart">开始时间</label><input id="manualStart" name="startTime" type="time" value="09:00" required></div><div class="field"><label for="manualEnd">结束时间</label><input id="manualEnd" name="endTime" type="time" value="10:00" required></div></div>
          <div class="field"><span class="field-label">当时的姿势（可选）</span><div class="chip-group">${["左侧卧", "半卧", "坐位", "右侧卧", "记不清"].map((x) => chipRadio("position", x, x === "左侧卧")).join("")}</div></div>
          <div class="field"><label for="manualNote">备注（可选）</label><textarea id="manualNote" name="note" maxlength="120" placeholder="例如：早饭时宝宝一直动，忘了点开始"></textarea></div>
          <div class="tip-card">${icon("info")}<p><b>时长不足 20 分钟</b>的补录不会折算“每小时次数”；请尽量按实际起止时间填写。</p></div>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="manualForm">保存补录</button>`,
    };
  }

  function rhythmHTML(session) {
    const offsets = (session.tapOffsets || []).filter((x) => Number.isFinite(Number(x)));
    if (!offsets.length) return `<p class="sheet-hint">补录记录没有保存每一次点击的时间点；计时记录会显示胎动在这一次里的分布。</p>`;
    const dur = Math.max(60, Number(session.durationSec) || 60);
    const buckets = dur > 3600 ? 12 : 6;
    const counts = new Array(buckets).fill(0);
    offsets.forEach((sec) => { counts[Math.min(buckets - 1, Math.floor((Number(sec) / dur) * buckets))] += 1; });
    const max = Math.max(1, ...counts);
    return `<div class="rhythm" role="img" aria-label="胎动在本次记录中的时间分布">${counts.map((c, i) => { const pct = c > 0 ? Math.max(14, Math.round((c / max) * 100)) : 8; const mins = Math.round((dur / 60) * (i / buckets)); return `<div class="rhythm-col"><div class="rhythm-bar ${c ? "" : "is-empty"}" style="height:${pct}%"></div><span>${mins}′</span></div>`; }).join("")}</div>`;
  }

  function sessionDetailSheet(session) {
    if (!session) return { kicker: "记录详情", title: "记录不存在", body: `<p class="sheet-hint">这条记录可能已被删除或重置。</p>`, footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>` };
    const rate = S.sessionRate(session);
    return {
      kicker: "胎动记录详情",
      title: `${U.formatMD(session.date)} 胎动记录`,
      subtitle: `${periodText(session)} · ${session.source === "manual" ? "补录" : "计时"}`,
      body: `<div class="summary-hero" style="padding:15px 14px"><div class="summary-big" style="margin-top:0"><strong>${session.count}</strong><span>次胎动</span></div><div class="summary-period">${esc(periodText(session))} · ${durationExact(session.durationSec)}</div></div>
        <div class="summary-grid"><div class="summary-cell"><span>平均每小时</span><strong>${fmtRate(rate)}</strong><em>${rate == null ? "不足 20 分钟，不折算" : "按时长折算"}</em></div><div class="summary-cell"><span>姿势</span><strong>${esc(session.position || "未记录")}</strong><em>${session.source === "manual" ? "补录" : "计时记录"}</em></div><div class="summary-cell"><span>暂停时长</span><strong>${session.pausedSec > 0 ? durationShort(session.pausedSec) : "无暂停"}</strong><em>不计入有效时长</em></div><div class="summary-cell"><span>记录日期</span><strong>${U.formatMD(session.date)}</strong><em>${U.weekdayCN(session.date)}</em></div></div>
        <div class="sheet-section"><div class="sheet-section-title">胎动在这一次里的分布</div>${rhythmHTML(session)}</div>
        <form id="sessionNoteForm" data-id="${session.id}" class="form" style="margin-top:14px" autocomplete="off"><div class="field"><label for="sessionNote">备注</label><textarea id="sessionNote" name="note" maxlength="120" placeholder="给这次记录加个备注（可选）">${esc(session.note || "")}</textarea></div><button class="btn btn--soft btn--sm" type="submit">保存备注</button></form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">关闭</button><button class="btn btn--danger" type="button" data-action="delete-session" data-id="${session.id}">${icon("trash")} 删除记录</button>`,
    };
  }

  function fetalStatsSheet(state, ui) {
    const now = new Date();
    const week = S.getWeekStats(now);
    const chart = S.getLast7Days(now);
    const baseline = S.getBaseline(now);
    let selected = ui.fetalStatsDate || U.dateKey(now);
    let selDay = chart.days.find((d) => d.date === selected);
    if (!selDay) { selDay = chart.days[chart.days.length - 1]; selected = selDay.date; }
    const latest = S.getLastSession();
    const compare = S.getCompare(latest, now);
    return {
      kicker: "胎动统计", title: "历史胎动与你的平时水平", full: true,
      body: `${state.activeSession ? `<div class="tip-card">${icon("clock")}<p><b>有一次胎动记录正在进行中。</b> 结束后会自动计入统计；现在只包含已完成记录。</p></div>` : ""}
        <div class="card" style="margin-top:${state.activeSession ? "10px" : "0"}"><div class="stat-grid"><div class="stat-cell"><span>近7天记录</span><strong>${week.sessionCount}<small>次</small></strong></div><div class="stat-cell"><span>胎动总次数</span><strong>${week.totalCount}<small>次</small></strong></div><div class="stat-cell"><span>平均每小时</span><strong>${week.avgPerHour == null ? "—" : week.avgPerHour.toFixed(1)}<small>${week.avgPerHour == null ? "" : "次"}</small></strong></div></div><p class="baseline-note" style="margin-top:9px">“平均每小时”只统计时长 ≥20 分钟的记录。</p></div>
        <div class="section"><div class="baseline-card"><div class="baseline-head"><h3>${icon("sparkles")} 你的平时水平</h3>${pill("只和自己比", "primary")}</div><div class="baseline-value"><strong>${baseline.available && baseline.perHour != null ? baseline.perHour.toFixed(1) : "—"}</strong><span>${baseline.available && baseline.perHour != null ? `次/小时 · 近7天（不含今天）${baseline.sessionCount} 次有效记录` : `已有 ${baseline.sessionCount} 次有效记录，再需 ${baseline.need} 次`}</span></div><p class="baseline-text">${compareText(compare, latest, baseline)}</p><p class="baseline-note">只与你自己的记录比较，不判断胎儿安危。胎动明显减少或消失，请立即联系产检医院。</p></div></div>
        <div class="section"><div class="chart-card"><div class="chart-head"><h3>近 7 天胎动次数</h3><span>点柱子切换日期</span></div><div class="bars">${chart.days.map((d) => { const pct = d.totalCount > 0 ? Math.max(10, Math.round((d.totalCount / chart.max) * 100)) : 0; return `<button class="bar-col ${d.date === selected ? "is-selected" : ""} ${d.isToday ? "is-today" : ""}" type="button" data-action="select-fetal-date" data-date="${d.date}" aria-label="${U.formatMD(d.date)}，${d.totalCount} 次胎动"><span class="bar-val">${d.totalCount || "–"}</span><span class="bar-track"><span class="bar-fill ${d.totalCount > 0 ? "has-data" : "is-empty"}" style="height:${d.totalCount > 0 ? pct + "%" : "4px"}"></span></span><span class="bar-day">${d.weekday}<b>${d.dayNum}</b></span></button>`; }).join("")}</div></div></div>
        <div class="section"><div class="section-head"><div><h2>${U.formatMDWeek(selDay.date)}</h2><p>${selDay.sessions.length ? `${selDay.sessions.length} 次记录 · 共 ${selDay.sessions.reduce((s, x) => s + x.count, 0)} 次胎动` : "这一天没有记录"}</p></div><button class="text-link" type="button" data-action="open-all-fetal">全部${icon("chevron-right")}</button></div>${selDay.sessions.length ? selDay.sessions.map((s) => sessionCardHTML(s, false)).join("") : `<div class="empty" style="padding:20px 16px"><span class="empty-icon">${icon("calendar")}</span><h3>这一天没有记录</h3><p>如果记得当时的情况，可以补录到这一天。</p><button class="btn btn--soft btn--sm" type="button" data-action="open-manual-session" data-date="${selected}">补录这一天</button></div>`}</div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function allFetalSheet(state) {
    const groups = S.getAllHistoryGroups();
    return {
      kicker: "全部胎动记录", title: `共 ${state.sessions.length} 次胎动记录`, subtitle: "按日期从近到远排列；点任意一条看详情。", full: true,
      body: groups.length ? groups.map((g) => `<div class="sheet-section"><div class="sheet-section-title"><span>${U.formatMDWeek(g.date)}</span><span>${g.sessions.length} 次记录 · 共 ${g.sessions.reduce((s, x) => s + x.count, 0)} 次胎动</span></div>${g.sessions.map((s) => sessionCardHTML(s, false)).join("")}</div>`).join("") : `<div class="empty"><span class="empty-icon">${icon("baby")}</span><h3>还没有胎动记录</h3><p>回首页或记录页，点“开始记录”完成第一次。</p></div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* ================= 新生儿快速表单 ================= */
  function babyFormSheet(kind) {
    const configs = {
      feed: { kicker: "新生儿照护", title: "记喂养", submit: "保存喂养记录" },
      sleep: { kicker: "新生儿照护", title: "记睡眠", submit: "保存睡眠记录" },
      diaper: { kicker: "新生儿照护", title: "记尿布", submit: "保存尿布记录" },
      temp: { kicker: "新生儿照护", title: "记体温", submit: "保存体温记录" },
    };
    const cfg = configs[kind] || configs.feed;
    let body = "";
    if (kind === "feed") {
      body = `<div class="field"><span class="field-label">喂养方式</span><div class="chip-group">${["亲喂", "瓶喂", "泵奶"].map((x) => chipRadio("method", x, x === "亲喂")).join("")}</div></div>
        <div class="field" data-when="method=亲喂"><span class="field-label">哪一侧</span><div class="chip-group">${["左侧", "右侧", "双侧"].map((x) => chipRadio("side", x, x === "双侧")).join("")}</div><div class="field" style="margin-top:8px"><label for="feedMin">亲喂时长</label><div class="input-suffix"><input id="feedMin" name="minutes" type="number" min="1" max="120" value="15" inputmode="numeric"><span>分钟</span></div></div></div>
        <div class="field" data-when="method=瓶喂" hidden><div class="field-row"><div class="field"><label for="bottleMl">奶量</label><div class="input-suffix"><input id="bottleMl" name="amount" type="number" min="5" max="300" value="90" inputmode="numeric"><span>ml</span></div></div><div class="field"><span class="field-label">奶的类型</span><div class="chip-group">${["母乳", "配方奶"].map((x) => chipRadio("milk", x, x === "母乳")).join("")}</div></div></div></div>
        <div class="field" data-when="method=泵奶" hidden><div class="field-row"><div class="field"><label for="pumpMl">泵出奶量</label><div class="input-suffix"><input id="pumpMl" name="amount" type="number" min="5" max="500" value="120" inputmode="numeric"><span>ml</span></div></div><div class="field"><label for="pumpMin">时长</label><div class="input-suffix"><input id="pumpMin" name="minutes" type="number" min="1" max="90" value="15" inputmode="numeric"><span>分钟</span></div></div></div></div>
        <div class="field"><label for="feedNote">备注（可选）</label><input id="feedNote" name="note" type="text" maxlength="60" placeholder="例如：拍嗝后安静入睡"></div>`;
    } else if (kind === "sleep") {
      body = `<div class="field"><span class="field-label">记录方式</span><div class="chip-group">${["已经睡了", "正在睡"].map((x) => chipRadio("mode", x, x === "已经睡了")).join("")}</div></div>
        <div class="field"><span class="field-label">睡眠类型</span><div class="chip-group">${["小睡", "夜睡"].map((x) => chipRadio("kind", x, x === "夜睡")).join("")}</div></div>
        <div class="field" data-when="mode=已经睡了"><label for="sleepMin">睡了多久</label><div class="input-suffix"><input id="sleepMin" name="minutes" type="number" min="1" max="720" value="60" inputmode="numeric"><span>分钟</span></div></div>
        <div class="alert-card alert-card--blue" data-when="mode=正在睡" hidden>${icon("bed")}<div><strong>保存后首页显示“宝宝正在睡”</strong><p>宝宝醒了，回首页点“醒了”结束睡眠，自动计算时长并更新交接卡。</p></div></div>
        <div class="field"><label for="sleepNote">备注（可选）</label><input id="sleepNote" name="note" type="text" maxlength="60" placeholder="例如：抱着哄了 10 分钟"></div>`;
    } else if (kind === "diaper") {
      body = `<div class="field"><span class="field-label">这次是什么</span><div class="chip-group">${["湿", "脏", "混合"].map((x) => chipRadio("kind", x, x === "湿")).join("")}</div></div><div class="field"><label for="diaperNote">备注（可选）</label><input id="diaperNote" name="note" type="text" maxlength="60" placeholder="例如：量不多 / 有点稀"></div><p class="form-note">如果宝宝超过 6–8 小时没有湿尿布、吃奶明显变差或精神差，请咨询医生。</p>`;
    } else {
      body = `<div class="field"><label for="tempVal">体温</label><div class="input-suffix"><input id="tempVal" name="value" type="number" step="0.1" min="34" max="43" value="36.8" inputmode="decimal"><span>℃</span></div></div><div class="field"><label for="tempNote">备注（可选）</label><input id="tempNote" name="note" type="text" maxlength="60" placeholder="例如：耳温 / 腋温"></div><div class="alert-card alert-card--danger">${icon("alert")}<div><strong>这些情况及时就医</strong><p>3 月龄以下宝宝体温 ≥38℃、精神差、吃奶明显减少、呼吸急促或口唇发青，请尽快就医。</p></div></div>`;
    }
    return {
      kicker: cfg.kicker, title: cfg.title,
      body: `<form id="babyForm" data-kind="${kind}" class="form" autocomplete="off">${body}</form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="babyForm">${cfg.submit}</button>`,
    };
  }

  /* ================= 交接卡 ================= */
  function handoffForm(state) {
    const h = state.handoff;
    const to = h.current === "爸爸" ? "妈妈" : "爸爸";
    return {
      kicker: "照护交接", title: `把这一班，交给${to}`,
      body: `<form id="handoffForm" class="form" autocomplete="off">
          <div class="alert-card alert-card--good">${icon("users")}<div><strong>确认后，当前照护人切换为：${to}</strong><p>交接卡会自动带上最新的喂养、尿布、睡眠和本页填写的注意事项。</p></div></div>
          <div class="field"><label for="handoffMom">妈妈现在的状态</label><input id="handoffMom" name="momStatus" type="text" maxlength="40" value="${esc(h.momStatus || "")}" placeholder="例如：已睡 1 小时 40 分"></div>
          <div class="field"><label for="handoffNote">注意事项（显示在交接卡上）</label><textarea id="handoffNote" name="note" maxlength="160" placeholder="例如：拍嗝后右侧卧 10 分钟；夜里尽量别叫醒她">${esc(h.note || "")}</textarea></div>
          <div class="field"><label for="handoffTodo">下一班待办</label><textarea id="handoffTodo" name="todo" maxlength="120" placeholder="例如：02:50 喂一次；03:10 换尿布">${esc(h.todo || "")}</textarea></div>
          <p class="form-note">妈妈的情绪/恢复明细默认只给她自己看；这里的“妈妈状态”请只填写她同意共享的内容。</p>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="handoffForm">确认并交给${to}</button>`,
    };
  }

  /* ================= 知识 / 提醒 / 数据 / 隐私 / 关于 / 档案 / 通知 ================= */
  function knowledgeSheet(cardId) {
    return {
      kicker: "场景卡", title: "现在用得上", subtitle: "12 张 1–2 分钟能读完的小卡片", full: true,
      body: `<div class="kb-disclaimer">科普卡只帮助您做下一步行动，不替代医生面诊。紧急情况请立即拨打 120 或去急诊。当前科普文案为产品示例，上线前需由产科/儿科/心理/药学顾问逐条审核并标注来源与日期。</div>${JS.knowledgeCards.map((c) => `<details class="kb-card" ${cardId === c.id ? "open" : ""}><summary><div><h3>${esc(c.title)}</h3><p>${esc(c.tag)} · ${esc(c.time)} · ${esc(c.summary)}</p></div>${icon("chevron-right", "icon--sm")}</summary><div class="kb-body">${c.body}</div></details>`).join("")}`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function reminderSheet(state) {
    const s = state.settings;
    return {
      kicker: "胎动提醒", title: "每天固定时段提醒我", subtitle: "固定的时间，更容易和平时比较。",
      body: `<form id="reminderForm" class="form"><div class="card" style="padding:2px 14px"><div class="switch-list"><label class="switch-row"><span class="switch-copy"><strong>每天提醒</strong><span>到点提醒你开始数胎动（本地版只保存设置）</span></span><span class="switch"><input type="checkbox" name="reminderEnabled" ${s.reminderEnabled ? "checked" : ""}><i></i></span></label></div></div><div class="field"><label for="reminderTime">提醒时间</label><input id="reminderTime" name="reminderTime" type="time" value="${esc(s.reminderTime || "20:30")}"></div><div class="tip-card">${icon("info")}<p><b>本地版不会发送系统通知。</b> 接入通知服务 / 套壳为安卓应用后，会按这里的时间通过系统通知提醒；届时需要通知权限，并处理勿扰模式、电池优化导致提醒不响的情况。</p></div></form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="reminderForm">保存设置</button>`,
    };
  }

  function notificationsSheet(state) {
    const s = state.settings;
    const row = (key, title, sub) => `<label class="switch-row"><span class="switch-copy"><strong>${title}</strong><span>${sub}</span></span><span class="switch"><input type="checkbox" name="${key}" ${s[key] ? "checked" : ""}><i></i></span></label>`;
    return {
      kicker: "通知与提醒", title: "只推该推的",
      body: `<form id="notifyForm" class="form"><div class="card" style="padding:2px 14px"><div class="switch-list">${row("notifyHandoff", "交接卡更新", "对方接手 / 交接卡被查看时提醒")}${row("notifyAlert", "照护提醒", "体温、喂养间隔等你设定的提醒")}${row("notifyDigest", "每日 / 每周摘要", "早间三件事、晚间摘要、家庭周报")}</div></div><div class="alert-card alert-card--warn">${icon("bell")}<div><strong>这些不推</strong><p>每一条喂养/尿布记录、营销、课程促销、社区热门、家人点赞。夜里 22:30–07:00 只保留交接和紧急事项。</p></div></div><p class="form-note">本地版只保存开关偏好，不发送系统通知；接入通知服务后按这些开关推送。</p></form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="notifyForm">保存设置</button>`,
    };
  }

  function dataSheet() {
    const bound = !!(JS.sync && JS.sync.isBound());
    if (bound) {
      return {
        kicker: "数据与备份", title: "记录是你的，随时带走",
        body: `<div class="alert-card alert-card--good">${icon("shield")}<div><strong>已绑定家庭云同步</strong><p>记录会同时保存在本机并同步到家庭云端。清理浏览器站点数据前，仍建议先导出 JSON 备份；备份文件包含全部家庭记录，请妥善保管，不要发到公开群。</p></div></div>
          <div class="list-plain" style="margin-top:12px"><button class="btn btn--soft btn--full" type="button" data-action="export-data">${icon("download")} 导出全部记录（JSON）</button></div>
          <div class="alert-card alert-card--warn" style="margin-top:12px">${icon("lock")}<div><strong>已停用：导入备份 / 恢复演示数据 / 新建家庭</strong><p>绑定云端家庭期间执行这些操作会用本机内容覆盖云端记录或清空本机，容易误伤家人数据。如确需重来，请先在“我的 → 账号与同步”退出登录，再决定是否解绑本机。</p></div></div>
          <p class="sheet-hint" style="margin-top:12px">当前账号与家庭：${esc((JS.sync.getMembership() && JS.sync.getMembership().familyName) || "已绑定")} · 数据导出、删除与账号数据权利入口保持不变。</p>`,
        footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
      };
    }
    return {
      kicker: "数据与备份", title: "记录是你的，随时带走",
      body: `<div class="alert-card alert-card--good">${icon("shield")}<div><strong>数据保存在这台设备的浏览器里</strong><p>本地版不会上传服务器；清理浏览器站点数据、换设备或换浏览器前，请先导出备份。导出文件包含家庭档案与全部记录，请妥善保管，不要发到公开群。</p></div></div><div class="list-plain" style="margin-top:12px"><button class="btn btn--soft btn--full" type="button" data-action="export-data">${icon("download")} 导出全部记录（JSON）</button><label class="btn btn--soft btn--full file-btn" for="importFile">${icon("upload")} 导入备份文件<input id="importFile" type="file" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px"></label><button class="btn btn--danger btn--full" type="button" data-action="reset-demo">${icon("reset")} 恢复演示数据</button><button class="btn btn--ghost btn--full" type="button" data-action="open-start-fresh">${icon("plus")} 新建我的家庭（清空当前数据）</button></div><p class="sheet-hint" style="margin-top:12px">导入会覆盖当前设备上的本地记录，建议先导出当前数据留底。网页版自托管并登录绑定家庭后，可开启多设备同步；本机离线版不联网。</p>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function privacySheet() {
    return {
      kicker: "隐私与安全", title: "妈妈是数据所有者",
      body: `<div class="alert-card alert-card--good">${icon("lock")}<div><strong>本地完整版 · 无账号 · 无广告 · 无第三方 SDK</strong><p>不采集定位、通讯录、设备标识，不向服务器发送数据；所有记录只保存在本机浏览器。浏览器本地存储不加密，请不要在公共设备上记录敏感信息。</p></div></div><div class="list-plain" style="margin-top:12px"><div class="row-card"><span class="row-icon tone-primary">${icon("user")}</span><div class="row-main"><div class="row-title">角色与权限</div><div class="row-sub">妈妈（所有者）可管理家庭成员、编辑档案、查看自己的营养/用药/症状与心情明细；爸爸（共同照护者）可记录照护、管理家庭待办和导出；祖辈（只读）只看交接摘要、里程碑与宝宝照护公开记录；月嫂（临时）仅宝宝照护记录。</div></div></div><div class="row-card"><span class="row-icon tone-blue">${icon("eye")}</span><div class="row-main"><div class="row-title">敏感健康数据默认私有</div><div class="row-sub">营养、饮水、用药、症状与情绪记录默认只给妈妈自己看；是否把心情摘要共享给爸爸由她决定，可随时在打卡时关闭。</div></div></div><div class="row-card"><span class="row-icon tone-warn">${icon("lock")}</span><div class="row-main"><div class="row-title">本地版的权限边界</div><div class="row-sub">本机没有登录账号，角色切换只用于体验不同身份与检查界面权限，不能替代服务端鉴权；接入账号与多设备同步后，需要字段级权限、传输与存储加密、应用锁、隐私政策、删除/导出流程和敏感个人信息保护影响评估。</div></div></div></div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function aboutSheet() {
    return {
      kicker: "关于", title: "接手 · 家庭照护操作台",
      body: `<p class="sheet-hint" style="font-size:12.5px">孕产到 0–3 个月家庭照护操作台（本地完整版）。4 个 Tab：今天 / 记录 / 协作 / 我的；覆盖孕期健康与胎动、产检闭环、临产与待产包、营养用药、症状、情绪支持、新生儿喂养/睡眠/尿布/体温、成长曲线与里程碑、疫苗/体检、照护交接与家庭协作。</p><div class="alert-card alert-card--danger" style="margin-top:12px">${icon("alert")}<div><strong>不构成医疗建议</strong><p>本应用不提供诊断、处方、剂量或用药调整建议，不能替代产检、胎心监护、儿保和急诊。胎动明显减少或消失、破水、出血、规律宫缩、剧烈腹痛、头痛眼花、胸闷、情绪危机等情况，请立即联系产检医院、拨打 120 或前往急诊。</p></div></div><p class="sheet-hint" style="margin-top:12px">当前为手机优先 Web 前端，页面结构、样式、数据层、交互层彼此分离，可直接本地运行，也可作为后续套壳或接入服务的基线。科普文案与提醒规则上线前需由专业人员逐条审核。</p>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function profileSheet(state) {
    const p = state.profile;
    const c = p.nextCheckup || {};
    return {
      kicker: "孕期档案", title: "编辑档案与产检", full: true,
      body: `<form id="profileForm" class="form" autocomplete="off"><div class="field-row"><div class="field"><label for="pfMother">妈妈称呼</label><input id="pfMother" name="motherName" type="text" maxlength="12" value="${esc(p.motherName)}"></div><div class="field"><label for="pfFather">爸爸称呼</label><input id="pfFather" name="fatherName" type="text" maxlength="12" value="${esc(p.fatherName)}"></div></div><div class="field"><label for="pfBaby">宝宝小名</label><input id="pfBaby" name="babyName" type="text" maxlength="12" value="${esc(p.babyName)}"></div><div class="field-row"><div class="field"><label for="pfDue">预产期</label><input id="pfDue" name="dueDate" type="date" value="${esc(p.dueDate)}"></div><div class="field"><label for="pfBirth">宝宝出生日期</label><input id="pfBirth" name="babyBirthDate" type="date" value="${esc(p.babyBirthDate)}"></div></div><div class="field"><label for="pfHospital">产检 / 分娩医院</label><input id="pfHospital" name="hospital" type="text" maxlength="40" value="${esc(p.hospital)}"></div><div class="section-head" style="margin:4px 0 0"><div><h2 style="font-size:14px">下一次产检</h2><p>首页和产检页会显示这张卡片。</p></div></div><div class="field-row"><div class="field"><label for="pfCheckupDate">日期</label><input id="pfCheckupDate" name="checkupDate" type="date" value="${esc(c.date || "")}"></div><div class="field"><label for="pfCheckupTime">时间</label><input id="pfCheckupTime" name="checkupTime" type="time" value="${esc(c.time || "08:30")}"></div></div><div class="field"><label for="pfCheckupItems">检查项目</label><input id="pfCheckupItems" name="checkupItems" type="text" maxlength="60" value="${esc(c.items || "")}" placeholder="例如：胎心监护 · 尿常规"></div><div class="field"><label for="pfCheckupPlace">地点</label><input id="pfCheckupPlace" name="checkupPlace" type="text" maxlength="50" value="${esc(c.place || p.hospital)}"></div><p class="form-note">孕周会根据预产期自动计算；修改后首页和记录页会立即更新。${JS.LOCAL_MODE ? "本机模式下妈妈与爸爸都可编辑档案。" : "仅妈妈（数据所有者）可编辑。"}</p></form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="profileForm">保存档案</button>`,
    };
  }

  Object.assign(JS.views, {
    quickSheet, vitalsSheet,
    visitPrep, visitForm, visitDetail,
    manualSheet, sessionDetailSheet, fetalStatsSheet, allFetalSheet,
    babyFormSheet, handoffForm,
    knowledgeSheet, reminderSheet, notificationsSheet, dataSheet, privacySheet, aboutSheet, profileSheet,
    sessionPrep, sessionActive, sessionSummary,
  });
})();
