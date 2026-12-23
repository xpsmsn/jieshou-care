/* =========================================================
   接手 · 数据层（本地完整版 v4）
   胎动会话 / 产检 / 临产 / 新生儿 / 交接 / 妈妈 / 营养用药 / 症状 / 成长 / 疫苗
   接后端时优先只替换这一层
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const U = JS.util;
  const STORAGE_KEY = "jieshou_app_v4";
  const LEGACY_KEY = "jieshou_mvp_v3";
  const VERSION = 4;

  let state = null;

  function readRaw() {
    try {
      let raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) raw = window.localStorage.getItem(LEGACY_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      return false;
    }
  }

  function save() {
    const ok = persist();
    if (ok && JS.sync && typeof JS.sync.onLocalChange === "function") {
      try { JS.sync.onLocalChange(); } catch (err) { /* ignore */ }
    }
    return ok;
  }

  /* 云端数据写入本地：不触发上行同步，保留本机的主题与进行中的胎动计时 */
  function applyRemoteState(remoteState) {
    const cur = get();
    const next = Object.assign({}, remoteState || {}, {
      version: VERSION,
      theme: cur.theme || "light",
      activeSession: cur.activeSession || null,
      family: cur.family || null,
    });
    const hydrated = hydrate(next);
    hydrated.theme = cur.theme || "light";
    hydrated.activeSession = cur.activeSession || null;
    hydrated.demoSeed = false;
    if (Array.isArray(cur.family)) hydrated.family = cur.family;
    state = hydrated;
    persist();
    return state;
  }

  function setFamilyFromMembers(list) {
    if (!Array.isArray(list)) return;
    get().family = list;
    persist();
  }

  function asList(saved, base) {
    return Array.isArray(saved) ? saved : base;
  }

  function hydrate(saved) {
    const base = JS.seed.createSeed();
    if (!saved || typeof saved !== "object") return base;
    const ver = Number(saved.version) || 0;

    let vaccines = base.vaccines;
    if (Array.isArray(saved.vaccines) && saved.vaccines.length) {
      if (ver >= VERSION) vaccines = saved.vaccines;
      else {
        // v3 → v4：旧版只有 3 条示例，按标题迁移打卡状态，时间表换成完整版本
        vaccines = base.vaccines.map((v) => {
          const old = saved.vaccines.find((x) => x && x.title === v.title);
          if (!old) return v;
          return Object.assign({}, v, { done: !!old.done, doneAt: old.doneAt || "" });
        });
      }
    }

    const st = Object.assign({}, base, saved, {
      version: VERSION,
      profile: Object.assign({}, base.profile, saved.profile || {}, {
        nextCheckup: Object.assign({}, base.profile.nextCheckup, (saved.profile && saved.profile.nextCheckup) || {}),
      }),
      settings: Object.assign({}, base.settings, saved.settings || {}),
      photos: Object.assign({}, base.photos || {}, saved.photos || {}),
      family: asList(saved.family, base.family),
      appointments: asList(saved.appointments, base.appointments),
      visits: asList(saved.visits, base.visits),
      sessions: asList(saved.sessions, base.sessions),
      contractions: asList(saved.contractions, base.contractions),
      vitals: asList(saved.vitals, base.vitals),
      hospitalBag: asList(saved.hospitalBag, base.hospitalBag),
      newbornEvents: asList(saved.newbornEvents, base.newbornEvents),
      handoff: Object.assign({}, base.handoff, saved.handoff || {}),
      momLogs: asList(saved.momLogs, base.momLogs),
      vaccines,
      medPlans: asList(saved.medPlans, base.medPlans),
      medLogs: asList(saved.medLogs, base.medLogs),
      nutritionLogs: asList(saved.nutritionLogs, base.nutritionLogs),
      mealLogs: asList(saved.mealLogs, base.mealLogs),
      symptoms: asList(saved.symptoms, base.symptoms),
      prenatalMoods: asList(saved.prenatalMoods, base.prenatalMoods),
      growths: asList(saved.growths, base.growths),
      milestones: asList(saved.milestones, base.milestones),
      todayTasks: Object.assign({}, base.todayTasks, saved.todayTasks || {}),
      todayTasksByRole: (function () {
        const src = saved.todayTasksByRole && typeof saved.todayTasksByRole === "object" ? saved.todayTasksByRole : {};
        const pick = (role) => {
          const def = base.todayTasksByRole[role];
          const cur = src[role] || {};
          return { pregnancy: Array.isArray(cur.pregnancy) && cur.pregnancy.length ? cur.pregnancy : def.pregnancy, newborn: Array.isArray(cur.newborn) && cur.newborn.length ? cur.newborn : def.newborn };
        };
        return { mom: pick("mom"), dad: pick("dad") };
      })(),
      tasks: Object.assign({}, base.tasks, saved.tasks || {}),
      birthInfo: saved.birthInfo !== undefined ? saved.birthInfo : base.birthInfo,
      activeSession: saved.activeSession || null,
    });
    if (!["pregnancy", "newborn"].includes(st.stage)) st.stage = base.stage;
    if (!["light", "night"].includes(st.theme)) st.theme = "light";
    if (!st.todayTasks.pregnancy) st.todayTasks.pregnancy = base.todayTasks.pregnancy;
    if (!st.todayTasks.newborn) st.todayTasks.newborn = base.todayTasks.newborn;
    if (!st.tasks.pregnancy) st.tasks.pregnancy = base.tasks.pregnancy;
    if (!st.tasks.newborn) st.tasks.newborn = base.tasks.newborn;
    return st;
  }

  /* ---------- 相册封面（自定义图片，压缩后随家庭快照同步） ---------- */
  const PHOTO_SLOTS = ["heroPregnancy", "heroNewborn", "records", "visit", "together", "nutrition"];

  function getPhoto(slot) {
    if (!PHOTO_SLOTS.includes(slot)) return "";
    return (get().photos || {})[slot] || "";
  }

  function setPhoto(slot, dataUrl) {
    if (!PHOTO_SLOTS.includes(slot)) return "";
    const s = get();
    s.photos = Object.assign({}, s.photos || {});
    s.photos[slot] = String(dataUrl || "");
    save();
    return s.photos[slot];
  }

  function clearPhoto(slot) {
    if (!PHOTO_SLOTS.includes(slot)) return false;
    const s = get();
    if (!s.photos || !s.photos[slot]) return false;
    s.photos = Object.assign({}, s.photos);
    delete s.photos[slot];
    save();
    return true;
  }

  function activeElapsedMs(active, nowArg) {
    if (!active) return 0;
    const now = nowArg || new Date();
    const base = Number(active.accumulatedMs) || 0;
    if (!active.running || !active.runningSince) return Math.max(0, base);
    return base + Math.max(0, now.getTime() - U.parseDT(active.runningSince).getTime());
  }

  function sortSessionsDesc(list) {
    return list.sort((a, b) => (a.endedAt < b.endedAt ? 1 : a.endedAt > b.endedAt ? -1 : 0));
  }

  function sortNewbornDesc(list) {
    return list.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  }

  function init() {
    const saved = readRaw();
    state = hydrate(saved);
    if (saved && (Number(saved.version) || 0) < VERSION) save();
    if (!saved) save();
    if (state.activeSession && state.activeSession.running) {
      const elapsed = activeElapsedMs(state.activeSession, new Date());
      const SIX = 6 * 3600 * 1000;
      if (elapsed > SIX) {
        state.activeSession.accumulatedMs = SIX;
        state.activeSession.running = false;
        state.activeSession.runningSince = null;
        state.activeSession.autoPaused = true;
        save();
      }
    }
    return state;
  }

  function get() {
    if (!state) init();
    return state;
  }

  function reset() {
    state = JS.seed.createSeed();
    save();
    return state;
  }

  function startFresh(data) {
    state = JS.seed.createBlank(data);
    save();
    return state;
  }

  /* ---------- 基础 / 档案 / 阶段 ---------- */
  function setTheme(theme) {
    get().theme = theme === "night" ? "night" : "light";
    save();
    return get().theme;
  }

  function toggleTheme() {
    return setTheme(get().theme === "night" ? "light" : "night");
  }

  function setStage(stage) {
    if (stage !== "pregnancy" && stage !== "newborn") return;
    const s = get();
    s.stage = stage;
    s.recordsTab = stage === "pregnancy" ? "pregnancy" : "baby";
    save();
  }

  function setRecordsTab(tab) {
    get().recordsTab = tab;
    save();
  }

  function updateProfile(patch) {
    const s = get();
    const next = Object.assign({}, patch || {});
    if (next.nextCheckup) next.nextCheckup = Object.assign({}, s.profile.nextCheckup, next.nextCheckup);
    s.profile = Object.assign({}, s.profile, next);
    save();
    return s.profile;
  }

  function setReminder(enabled, time) {
    const s = get();
    s.settings.reminderEnabled = !!enabled;
    if (time && /^\d{2}:\d{2}$/.test(time)) s.settings.reminderTime = time;
    save();
    return s.settings;
  }

  function updateSettings(next) {
    const s = get();
    s.settings = Object.assign({}, s.settings, next || {});
    save();
    return s.settings;
  }

  function getPregnancyInfo(nowArg) {
    const now = nowArg || new Date();
    const due = U.toDate(get().profile.dueDate);
    const today = U.startOfDay(now);
    const daysLeft = U.diffDays(due, today);
    const gaDays = U.clamp(280 - daysLeft, 0, 320);
    return {
      dueDate: due, daysLeft, gaDays, weeks: Math.floor(gaDays / 7), days: gaDays % 7,
      label: `${Math.floor(gaDays / 7)} 周 + ${gaDays % 7} 天`,
      progress: U.clamp((gaDays / 280) * 100, 0, 100),
    };
  }

  function getBabyInfo(nowArg) {
    const now = nowArg || new Date();
    const birth = U.toDate(get().profile.babyBirthDate);
    const ageDays = Math.max(1, U.diffDays(now, birth) + 1);
    return { birthDate: birth, ageDays, ageWeeks: Math.floor((ageDays - 1) / 7), label: `第 ${ageDays} 天` };
  }

  /* ---------- 今日 / 家庭待办 ---------- */
  function toggleTodayTask(stage, id) {
    const item = (get().todayTasks[stage] || []).find((x) => x.id === id);
    if (item) item.done = !item.done;
    save();
  }

  function getRoleTodayTasks(stage, role) {
    const r = role === "mom" ? "mom" : "dad";
    const all = get().todayTasksByRole || {};
    const list = ((all[r] || {})[stage]) || [];
    return Array.isArray(list) ? list : [];
  }

  function toggleRoleTodayTask(role, stage, id) {
    const r = role === "mom" ? "mom" : "dad";
    const s = get();
    if (!s.todayTasksByRole) s.todayTasksByRole = {};
    if (!s.todayTasksByRole[r]) s.todayTasksByRole[r] = {};
    const list = s.todayTasksByRole[r][stage] || [];
    const item = list.find((x) => x.id === id);
    if (item) item.done = !item.done;
    save();
  }

  function toggleTask(stage, id) {
    const item = (get().tasks[stage] || []).find((x) => x.id === id);
    if (item) item.done = !item.done;
    save();
  }

  function addTask(stage, text) {
    const clean = String(text || "").trim();
    if (!clean) return null;
    if (!get().tasks[stage]) get().tasks[stage] = [];
    const item = { id: U.uid("task"), text: clean, owner: "爸爸", done: false };
    get().tasks[stage].push(item);
    save();
    return item;
  }

  /* ---------- 胎动会话（沿用 v0.2 状态机） ---------- */
  function startActiveSession(position) {
    const s = get();
    if (s.activeSession) return s.activeSession;
    if (s.stage !== "pregnancy") return null;
    const now = new Date();
    s.activeSession = {
      id: U.uid("sess"), date: U.dateKey(now), startedAt: U.localDT(now),
      accumulatedMs: 0, runningSince: U.localDT(now), running: true,
      count: 0, tapOffsets: [], position: position || "左侧卧", note: "", autoPaused: false,
    };
    save();
    return s.activeSession;
  }

  function tapActiveSession() {
    const s = get();
    if (!s.activeSession || !s.activeSession.running) return null;
    const now = new Date();
    const sec = Math.max(0, Math.round(activeElapsedMs(s.activeSession, now) / 1000));
    s.activeSession.count = (Number(s.activeSession.count) || 0) + 1;
    s.activeSession.tapOffsets = (s.activeSession.tapOffsets || []).concat(sec);
    save();
    return s.activeSession;
  }

  function undoActiveTap() {
    const s = get();
    if (!s.activeSession || !s.activeSession.count) return s.activeSession;
    s.activeSession.count -= 1;
    s.activeSession.tapOffsets = (s.activeSession.tapOffsets || []).slice(0, s.activeSession.count);
    save();
    return s.activeSession;
  }

  function pauseActiveSession() {
    const s = get();
    if (!s.activeSession || !s.activeSession.running) return s.activeSession;
    s.activeSession.accumulatedMs = activeElapsedMs(s.activeSession, new Date());
    s.activeSession.running = false;
    s.activeSession.runningSince = null;
    save();
    return s.activeSession;
  }

  function resumeActiveSession() {
    const s = get();
    if (!s.activeSession || s.activeSession.running) return s.activeSession;
    s.activeSession.running = true;
    s.activeSession.runningSince = U.localDT(new Date());
    s.activeSession.autoPaused = false;
    save();
    return s.activeSession;
  }

  function finishActiveSession() {
    const s = get();
    if (!s.activeSession) return null;
    const a = s.activeSession;
    const now = new Date();
    const activeMs = activeElapsedMs(a, now);
    const durationSec = Math.max(1, Math.round(activeMs / 1000));
    const wallSec = Math.max(0, Math.round((now.getTime() - U.parseDT(a.startedAt).getTime()) / 1000));
    const session = {
      id: a.id, date: a.date || U.dateKey(a.startedAt), startedAt: a.startedAt, endedAt: U.localDT(now),
      durationSec, pausedSec: Math.max(0, wallSec - durationSec), count: Math.max(0, Number(a.count) || 0),
      tapOffsets: (a.tapOffsets || []).map((t) => Math.min(durationSec, Math.max(0, Number(t) || 0))),
      source: "timer", position: a.position || "左侧卧", note: a.note || "",
      createdAt: U.localDT(now), updatedAt: U.localDT(now),
    };
    s.sessions.unshift(session);
    sortSessionsDesc(s.sessions);
    s.activeSession = null;
    save();
    return session;
  }

  function discardActiveSession() {
    get().activeSession = null;
    save();
  }

  function combineDateTime(dateStr, timeStr) {
    const [y, m, d] = String(dateStr).split("-").map(Number);
    const [hh, mm] = String(timeStr || "00:00").split(":").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  }

  function addManualSession(data) {
    const s = get();
    const start = combineDateTime(data.date, data.startTime);
    const end = combineDateTime(data.date, data.endTime);
    const durationSec = Math.max(1, Math.round((end.getTime() - start.getTime()) / 1000));
    const now = new Date();
    const session = {
      id: U.uid("sess"), date: data.date, startedAt: U.localDT(start), endedAt: U.localDT(end),
      durationSec, pausedSec: 0, count: Math.max(1, U.int(data.count, 1)), tapOffsets: [],
      source: "manual", position: data.position || "", note: String(data.note || "").trim(),
      createdAt: U.localDT(now), updatedAt: U.localDT(now),
    };
    s.sessions.unshift(session);
    sortSessionsDesc(s.sessions);
    save();
    return session;
  }

  function updateSessionNote(id, note) {
    const item = get().sessions.find((x) => x.id === id);
    if (!item) return null;
    item.note = String(note || "").trim();
    item.updatedAt = U.localDT(new Date());
    save();
    return item;
  }

  function deleteSession(id) {
    const s = get();
    const before = s.sessions.length;
    s.sessions = s.sessions.filter((x) => x.id !== id);
    save();
    return s.sessions.length !== before;
  }

  function getSession(id) { return get().sessions.find((x) => x.id === id) || null; }
  function getLastSession() { return get().sessions[0] || null; }

  function getSessionsByDate(dateKey) {
    return get().sessions.filter((x) => x.date === dateKey).slice().sort((a, b) => (a.endedAt < b.endedAt ? 1 : -1));
  }

  function getTodaySessions(nowArg) { return getSessionsByDate(U.dateKey(nowArg || new Date())); }

  function summarize(sessions) {
    const list = sessions || [];
    return {
      sessionCount: list.length,
      totalCount: list.reduce((sum, x) => sum + (Number(x.count) || 0), 0),
      totalSec: list.reduce((sum, x) => sum + (Number(x.durationSec) || 0), 0),
    };
  }

  function getTodaySummary(nowArg) {
    const now = nowArg || new Date();
    const sessions = getTodaySessions(now);
    return Object.assign(summarize(sessions), { sessions, latest: sessions[0] || null });
  }

  function sessionRate(session) {
    if (!session) return null;
    const sec = Number(session.durationSec) || 0;
    if (sec < 20 * 60) return null;
    return (Number(session.count) || 0) / (sec / 3600);
  }

  function getBaseline(nowArg) {
    const now = nowArg || new Date();
    const today = U.startOfDay(now);
    const from = U.addDays(today, -7);
    const to = U.addDays(today, -1);
    const records = get().sessions.filter((x) => {
      const d = U.toDate(x.date);
      return d >= from && d <= to && (Number(x.durationSec) || 0) >= 20 * 60;
    });
    if (records.length < 2) {
      return { available: false, sessionCount: records.length, need: Math.max(0, 2 - records.length), perHour: null, totalCount: 0, totalSec: 0 };
    }
    const totalCount = records.reduce((sum, x) => sum + (Number(x.count) || 0), 0);
    const totalSec = records.reduce((sum, x) => sum + (Number(x.durationSec) || 0), 0);
    return { available: true, sessionCount: records.length, need: 0, perHour: totalSec > 0 ? totalCount / (totalSec / 3600) : null, totalCount, totalSec };
  }

  function getCompare(session, nowArg) {
    const base = getBaseline(nowArg);
    const rate = sessionRate(session);
    if (!base.available || rate == null) return { available: false, reason: !base.available ? "baseline" : "short" };
    const diff = rate - base.perHour;
    const tolerance = Math.max(1, base.perHour * 0.2);
    const direction = Math.abs(diff) <= tolerance ? "similar" : diff < 0 ? "lower" : "higher";
    return { available: true, rate, baselinePerHour: base.perHour, diff, direction };
  }

  function getWeekStats(nowArg) {
    const now = nowArg || new Date();
    const today = U.startOfDay(now);
    const from = U.addDays(today, -6);
    const list = get().sessions.filter((x) => U.toDate(x.date) >= from && U.toDate(x.date) <= today);
    const sum = summarize(list);
    const valid = list.filter((x) => (Number(x.durationSec) || 0) >= 20 * 60);
    const validSec = valid.reduce((s, x) => s + (Number(x.durationSec) || 0), 0);
    return Object.assign(sum, { avgPerHour: validSec > 0 ? sum.totalCount / (validSec / 3600) : null, validCount: valid.length });
  }

  function getLast7Days(nowArg) {
    const now = nowArg || new Date();
    const today = U.startOfDay(now);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = U.addDays(today, -i);
      const key = U.dateKey(d);
      const sessions = getSessionsByDate(key);
      const s = summarize(sessions);
      days.push({
        date: key, dayNum: d.getDate(), month: d.getMonth() + 1, weekday: U.weekdayShort(d), isToday: i === 0,
        sessionCount: s.sessionCount, totalCount: s.totalCount, totalSec: s.totalSec, sessions,
      });
    }
    const max = Math.max(1, ...days.map((d) => d.totalCount));
    return { days, max };
  }

  function getAllHistoryGroups() {
    const groups = [];
    const map = new Map();
    get().sessions.forEach((x) => {
      if (!map.has(x.date)) { map.set(x.date, []); groups.push(x.date); }
      map.get(x.date).push(x);
    });
    return groups.sort((a, b) => (a < b ? 1 : -1)).map((date) => ({
      date, sessions: map.get(date).slice().sort((a, b) => (a.endedAt < b.endedAt ? 1 : -1)),
    }));
  }

  /* ---------- 宫缩 / 体重血压 ---------- */
  function addContraction(data) {
    const now = new Date();
    const item = {
      id: U.uid("con"), date: U.dateKey(now), at: U.localDT(now),
      durationSec: Math.max(5, U.int(data.durationSec, 30)),
      intervalMin: Math.max(1, U.int(data.intervalMin, 8)),
      intensity: data.intensity || "轻", note: String(data.note || "").trim(),
    };
    get().contractions.unshift(item);
    save();
    return item;
  }

  function getContractions() {
    return get().contractions.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  /* 宫缩单点记录：宫缩来时点一下，立刻按当前时刻保存，并自动与上一次宫缩对上间隔 */
  function addContractionTap(intensity) {
    const s = get();
    const now = new Date();
    const prev = getContractions()[0] || null;
    const prevAt = prev ? U.toDate(prev.at) : null;
    const gapSec = prevAt ? Math.max(0, Math.round((now.getTime() - prevAt.getTime()) / 1000)) : null;
    const level = ["轻", "中", "强"].includes(intensity) ? intensity : "中";
    const item = {
      id: U.uid("con"), date: U.dateKey(now), at: U.localDT(now),
      intensity: level, source: "tap", durationSec: null,
      intervalSec: gapSec, intervalMin: gapSec == null ? 0 : Math.max(1, Math.round(gapSec / 60)),
      note: "",
    };
    s.contractions.unshift(item);
    save();
    return { item: item, gapSec: gapSec, prev: prev };
  }

  function updateContractionIntensity(id, intensity) {
    const item = get().contractions.find((c) => c.id === id);
    if (!item || !["轻", "中", "强"].includes(intensity)) return null;
    item.intensity = intensity;
    save();
    return item;
  }

  function deleteContraction(id) {
    const s = get();
    const before = s.contractions.length;
    s.contractions = s.contractions.filter((c) => c.id !== id);
    save();
    return s.contractions.length !== before;
  }

  function getContractionPace(nowArg) {
    const now = nowArg || new Date();
    const from = U.addMinutes(now, -60).getTime();
    const list = getContractions();
    const inHour = list.filter((c) => {
      const t = U.toDate(c.at).getTime();
      return t <= now.getTime() && t >= from;
    });
    const chrono = inHour.slice().sort((a, b) => (a.at < b.at ? -1 : 1));
    let sum = 0, n = 0;
    for (let i = 1; i < chrono.length; i++) {
      const cur = chrono[i];
      let d = null;
      if (cur.intervalSec !== undefined && cur.intervalSec !== null && Number.isFinite(Number(cur.intervalSec))) d = Math.max(0, Number(cur.intervalSec));
      else {
        const calc = Math.round((U.toDate(cur.at).getTime() - U.toDate(chrono[i - 1].at).getTime()) / 1000);
        if (calc >= 0) d = calc;
      }
      if (d !== null) { sum += d; n++; }
    }
    return { hourCount: inHour.length, avgGapSec: n ? sum / n : null, total: list.length };
  }

  /* ---------- 饮食记录（按餐点选食物，自动汇总热量/蛋白） ---------- */
  function getMealLogs(date) {
    const key = keyOf(date || new Date());
    return (get().mealLogs || []).filter((l) => l && l.date === key).slice().sort((a, b) => (a.at < b.at ? -1 : 1));
  }

  function getMealLogByMeal(meal, date) {
    return getMealLogs(date).find((l) => l.meal === meal) || null;
  }

  function saveMealLog(data) {
    const s = get();
    if (!Array.isArray(s.mealLogs)) s.mealLogs = [];
    const now = new Date();
    const key = U.dateKey(now);
    const meal = ["breakfast", "lunch", "dinner", "snack"].includes(data && data.meal) ? data.meal : "breakfast";
    const rawItems = Array.isArray(data && data.items) ? data.items : [];
    const items = rawItems.filter((x) => x && x.name && Number(x.qty) > 0).map((x) => {
      const qty = U.clamp(Math.round(Number(x.qty) || 1), 1, 20);
      return {
        id: x.id || U.uid("food"), name: String(x.name).slice(0, 20), portion: String(x.portion || "1 份").slice(0, 12),
        qty, kcal: Math.max(0, Math.round((Number(x.kcal) || 0) * qty)), protein: Math.max(0, Number(((Number(x.protein) || 0) * qty).toFixed(1))),
      };
    });
    if (!items.length) return null;
    const next = {
      id: data.id || "", date: key, meal,
      at: U.localDT(now),
      items,
      kcal: items.reduce((a, x) => a + x.kcal, 0),
      protein: Number(items.reduce((a, x) => a + Number(x.protein || 0), 0).toFixed(1)),
      note: String((data && data.note) || "").trim(),
      source: data && data.source ? String(data.source) : "quick",
    };
    let existing = next.id ? s.mealLogs.find((l) => l.id === next.id) : null;
    if (!existing) existing = s.mealLogs.find((l) => l.date === key && l.meal === meal);
    if (existing) {
      next.id = existing.id;
      Object.assign(existing, next);
    } else {
      next.id = U.uid("meal");
      s.mealLogs.push(next);
    }
    save();
    const saved = s.mealLogs.find((l) => (next.id && l.id === next.id) || (l.date === key && l.meal === meal));
    return saved || null;
  }

  function deleteMealLog(id) {
    const s = get();
    const before = (s.mealLogs || []).length;
    s.mealLogs = (s.mealLogs || []).filter((l) => l.id !== id);
    save();
    return s.mealLogs.length !== before;
  }

  function getDayNutritionSummary(date) {
    const logs = getMealLogs(date);
    return {
      count: logs.length,
      kcal: logs.reduce((a, l) => a + (Number(l.kcal) || 0), 0),
      protein: Number(logs.reduce((a, l) => a + (Number(l.protein) || 0), 0).toFixed(1)),
      meals: logs.reduce((m, l) => { m[l.meal] = l; return m; }, {}),
    };
  }

  function addVitals(data) {
    const now = new Date();
    const item = {
      id: U.uid("vit"), date: U.dateKey(now), at: U.localDT(now),
      weight: Number(data.weight) || 0, systolic: U.int(data.systolic, 0), diastolic: U.int(data.diastolic, 0),
      note: String(data.note || "").trim(),
    };
    get().vitals.unshift(item);
    save();
    return item;
  }

  function getVitalsHistory() {
    return get().vitals.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  function getLatestVitals() {
    return getVitalsHistory()[0] || null;
  }

  /* ---------- 产检 ---------- */
  function getUpcomingAppointments() {
    return get().appointments.filter((a) => !a.done).slice().sort((a, b) => (a.date + a.time > b.date + b.time ? 1 : -1));
  }

  function addAppointment(data) {
    const s = get();
    const date = String(data.date || "").trim();
    const time = /^\d{2}:\d{2}$/.test(String(data.time || "")) ? String(data.time) : "08:30";
    const items = String(data.items || "").trim() || "产检（项目待补充）";
    const hospital = String(data.hospital || "").trim() || s.profile.hospital || "医院";
    if (!date) return null;
    const appt = {
      id: U.uid("appt"), date, time, items, hospital,
      prep: ["医保卡 / 就诊卡", "母子健康手册", "上次检查报告", "问题清单"],
      questions: [], done: false,
    };
    s.appointments.push(appt);
    s.appointments.sort((a, b) => (a.date + a.time > b.date + b.time ? 1 : -1));
    save();
    return appt;
  }

  function saveVisit(apptId, data) {
    const s = get();
    const appt = s.appointments.find((a) => a.id === apptId);
    if (appt) appt.done = true;
    const now = new Date();
    const visit = {
      id: U.uid("visit"), date: data.date || (appt ? appt.date : U.dateKey(now)), time: data.time || (appt ? appt.time : U.formatTime(now)),
      doctorNote: String(data.doctorNote || "").trim(), metrics: String(data.metrics || "").trim(),
      nextDate: data.nextDate || "", photoName: data.photoName || "", createdAt: U.localDT(now),
    };
    s.visits.unshift(visit);
    s.visits.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    if (visit.nextDate) {
      const existing = s.appointments.find((a) => a.date === visit.nextDate && !a.done);
      if (!existing) {
        s.appointments.push({
          id: U.uid("appt"), date: visit.nextDate, time: data.nextTime || "08:30",
          items: String(data.nextItems || "产检（项目待补充）").trim() || "产检（项目待补充）",
          hospital: (appt && appt.hospital) || s.profile.hospital,
          prep: ["医保卡 / 就诊卡", "母子健康手册", "上次检查报告", "问题清单"], questions: [], done: false,
        });
        s.appointments.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
      } else if (data.nextTime) {
        existing.time = data.nextTime;
      }
      s.profile.nextCheckup = Object.assign({}, s.profile.nextCheckup, {
        date: visit.nextDate, time: data.nextTime || (existing && existing.time) || "08:30",
        items: String(data.nextItems || (existing && existing.items) || "产检").trim(),
        place: String((appt && appt.hospital) || s.profile.hospital || "医院"),
      });
    }
    save();
    return visit;
  }

  function getVisit(id) { return get().visits.find((v) => v.id === id) || null; }

  function deleteVisit(id) {
    const s = get();
    const before = s.visits.length;
    s.visits = s.visits.filter((v) => v.id !== id);
    save();
    return s.visits.length !== before;
  }

  /* ---------- 待产包 / 出生信息 ---------- */
  function toggleBag(id) {
    const item = get().hospitalBag.find((b) => b.id === id);
    if (item) item.done = !item.done;
    save();
  }

  function getBagStats() {
    const list = get().hospitalBag;
    const done = list.filter((b) => b.done).length;
    return { total: list.length, done, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
  }

  function completeBirth(data) {
    const s = get();
    const now = new Date();
    const todayKey = U.dateKey(now);
    const date = data.date && data.date <= todayKey ? data.date : todayKey;
    const time = /^\d{2}:\d{2}$/.test(String(data.time || "")) ? String(data.time) : U.formatTime(now);
    const weightG = U.int(data.weightG, 0);
    const heightCm = Number(data.heightCm) || 0;
    s.stage = "newborn";
    s.recordsTab = "baby";
    s.profile.babyBirthDate = date;
    s.birthInfo = {
      date, time, hospital: String(data.hospital || s.profile.hospital || "医院").trim(),
      delivery: String(data.delivery || "顺产"), weightG: weightG || null, heightCm: heightCm || null,
    };
    const customVaccines = s.vaccines.filter((v) => !v.system);
    s.vaccines = JS.seed.defaultVaccines(date, { birthDone: false }).concat(customVaccines);
    s.vaccines.sort((a, b) => (a.due > b.due ? 1 : -1));
    s.newbornEvents = [];
    s.growths = [];
    s.milestones = (s.milestones || []).map((m) => Object.assign({}, m, { done: false, doneAt: "", note: "" }));
    s.momLogs = [];
    s.handoff = { current: "爸爸", shiftStart: U.localDT(now), momStatus: "", note: "", todo: "" };
    save();
    return s.birthInfo;
  }

  /* ---------- 新生儿照护 ---------- */
  function addNewbornEvent(type, payload) {
    const s = get();
    const ev = Object.assign({ id: U.uid("nb"), type, at: U.localDT(new Date()) }, payload || {});
    s.newbornEvents.unshift(ev);
    sortNewbornDesc(s.newbornEvents);
    save();
    return ev;
  }

  function deleteNewbornEvent(id) {
    const s = get();
    const before = s.newbornEvents.length;
    s.newbornEvents = s.newbornEvents.filter((e) => e.id !== id);
    save();
    return s.newbornEvents.length !== before;
  }

  function endSleep(id) {
    const s = get();
    const ev = s.newbornEvents.find((x) => x.id === id);
    if (!ev || !ev.ongoing) return null;
    const now = new Date();
    ev.endAt = U.localDT(now);
    ev.minutes = Math.max(1, Math.round((now.getTime() - U.parseDT(ev.at).getTime()) / 60000));
    ev.ongoing = false;
    save();
    return ev;
  }

  function getNewbornSummary(nowArg) {
    const now = nowArg || new Date();
    const list = get().newbornEvents.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
    const from = U.addMinutes(now, -24 * 60);
    const inWindow = (e) => { const t = U.toDate(e.at); return t <= now && t >= from; };
    const feeds = list.filter((e) => e.type === "feed" && inWindow(e));
    const diapers = list.filter((e) => e.type === "diaper" && inWindow(e));
    const sleeps = list.filter((e) => e.type === "sleep" && inWindow(e));
    const temps = list.filter((e) => e.type === "temp" && inWindow(e));
    const lastFeed = list.find((e) => e.type === "feed") || null;
    const lastDiaper = list.find((e) => e.type === "diaper") || null;
    const lastTemp = list.find((e) => e.type === "temp") || null;
    const ongoingSleep = list.find((e) => e.type === "sleep" && e.ongoing) || null;
    const sleepClosedMinutes = sleeps.filter((e) => !e.ongoing).reduce((sum, e) => sum + (Number(e.minutes) || 0), 0);
    const ongoingMinutes = ongoingSleep ? Math.max(0, Math.round((now.getTime() - U.toDate(ongoingSleep.at).getTime()) / 60000)) : 0;
    return {
      windowFeeds: feeds, windowDiapers: diapers, windowSleeps: sleeps, windowTemps: temps,
      feedCount: feeds.length, bottleMl: feeds.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
      breastMinutes: feeds.filter((e) => e.method === "亲喂").reduce((sum, e) => sum + (Number(e.minutes) || 0), 0),
      diaperCount: diapers.length, wetCount: diapers.filter((e) => e.kind === "湿").length,
      dirtyCount: diapers.filter((e) => e.kind === "脏").length,
      mixedCount: diapers.filter((e) => e.kind === "混合").length,
      sleepTotal: sleepClosedMinutes + ongoingMinutes, sleepClosedMinutes,
      lastFeed, lastDiaper, lastTemp, lastTempValue: lastTemp ? lastTemp.value : null,
      ongoingSleep, ongoingMinutes,
    };
  }

  /* ---------- 交接卡 ---------- */
  function updateHandoff(patch) {
    get().handoff = Object.assign({}, get().handoff, patch || {});
    save();
    return get().handoff;
  }

  function takeOver() {
    const s = get();
    const now = new Date();
    s.handoff = Object.assign({}, s.handoff, { current: "爸爸", shiftStart: U.localDT(now) });
    s.newbornEvents.unshift({ id: U.uid("nb-handoff"), type: "handoff", to: "爸爸", at: U.localDT(now), note: "爸爸接手当前班次" });
    sortNewbornDesc(s.newbornEvents);
    save();
    return s.handoff;
  }

  function confirmHandoff(patch) {
    const s = get();
    const next = String(patch.to || (s.handoff.current === "爸爸" ? "妈妈" : "爸爸"));
    const now = new Date();
    s.handoff = Object.assign({}, s.handoff, patch || {}, { current: next, shiftStart: U.localDT(now) });
    delete s.handoff.to;
    s.newbornEvents.unshift({
      id: U.uid("nb-handoff"), type: "handoff", to: next, at: U.localDT(now),
      note: String(patch.note || "").trim() || "已确认交接",
    });
    sortNewbornDesc(s.newbornEvents);
    save();
    return s.handoff;
  }

  /* ---------- 妈妈恢复 / 情绪 ---------- */
  function getMomLog(date) {
    return get().momLogs.find((l) => l.date === (date || U.dateKey(new Date()))) || null;
  }

  function saveMomLog(data) {
    const s = get();
    const date = U.dateKey(new Date());
    let log = s.momLogs.find((l) => l.date === date);
    const next = {
      date, mood: data.mood || "平稳", pain: data.pain || "无", lochia: data.lochia || "正常",
      sleepHours: U.clamp(Number(data.sleepHours) || 0, 0, 24), note: String(data.note || "").trim(), shared: !!data.shared,
    };
    if (log) Object.assign(log, next);
    else s.momLogs.unshift(next);
    s.momLogs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    save();
    return next;
  }

  function getPrenatalSupportText() {
    const log = getPrenatalMood();
    if (!log) return "她今天还没有记心情。可以先问一句“今天我能替你做什么”，今晚把家务、跑腿或准备工作接过去，让她少操一点心。";
    if (log.mood === "低落" || log.mood === "焦虑" || log.mood === "易怒") {
      return "她今天分享的心情不太好。先听她说，不急着讲道理，也不要说“别想太多”；今晚主动接过一件具体的家务或准备工作，陪她一起想想是否需要联系产科或心理专业人员。";
    }
    if (log.mood === "疲惫") return "她今天很累。今晚尽量让她早一点休息：家务、跑腿或需要久站的事你来做，睡前把明天要用的东西先准备好。";
    if (log.mood === "开心") return "她今天状态不错。问问她“今天有什么开心的事”，一起记住它；也别忘了把明天的安排对一遍。";
    return "她今天心情比较平稳。今晚把一件具体的事接过来，比如做饭、洗碗或准备产检资料，让她轻松一点。";
  }

  function getSupportText(nowArg) {
    if (get().stage === "pregnancy") return getPrenatalSupportText(nowArg);
    const log = getMomLog(U.dateKey(nowArg || new Date()));
    const handoff = get().handoff;
    if (!log) {
      return handoff && handoff.momStatus
        ? `今天还没有打卡记录。先从“今晚我接手 2 小时，让她连续睡一觉”做起；交接卡写着“${handoff.momStatus}”，动作轻一点，有情况再问她。`
        : "今晚我接手 2 小时，让她连续睡一觉。喂奶、换尿布、哄睡我来，有情况再叫她。";
    }
    if (log.mood === "低落" || log.mood === "焦虑") {
      return "先听她说，不急着讲道理；今晚我负责安抚、换尿布和哄睡，让她睡一会儿。如果这种状态持续两周或影响到生活，陪她联系产科 / 心理专业人员。";
    }
    if (log.pain === "中" || log.pain === "重") {
      return "先帮她调整姿势、把需要的东西拿到手边，提醒她按医嘱处理并按时复查；今晚我负责换尿布和哄睡，让她少起身。";
    }
    if (log.mood === "疲惫") return "她今天很累。今晚我接手 2 小时：喂奶、换尿布、哄睡我来，别叫醒她。有情况再一起商量。";
    return "今晚我接手 2 小时，让她连续睡一觉。喂奶、换尿布、哄睡我来，有情况再叫她。";
  }

  /* ---------- 疫苗 / 复查 ---------- */
  function saveVaccine(data, id) {
    const s = get();
    const kind = data.kind === "checkup" ? "checkup" : "vaccine";
    const title = String(data.title || "").trim();
    const due = String(data.due || "").trim();
    if (!title || !due) return null;
    const place = String(data.place || "").trim() || (kind === "checkup" ? "儿保 / 复查门诊" : "社区卫生服务中心 · 预防接种门诊");
    const note = String(data.note || "").trim();
    if (id) {
      const item = s.vaccines.find((v) => v.id === id);
      if (!item) return null;
      Object.assign(item, { kind, title, due, place, note });
      s.vaccines.sort((a, b) => (a.due > b.due ? 1 : -1));
      save();
      return item;
    }
    const item = { id: U.uid("vac"), system: false, kind, title, due, place, note, done: false, doneAt: "" };
    s.vaccines.push(item);
    s.vaccines.sort((a, b) => (a.due > b.due ? 1 : -1));
    save();
    return item;
  }

  function getVaccine(id) { return get().vaccines.find((v) => v.id === id) || null; }

  function deleteVaccine(id) {
    const s = get();
    const item = s.vaccines.find((v) => v.id === id);
    if (!item || item.done) return false;
    s.vaccines = s.vaccines.filter((v) => v.id !== id);
    save();
    return true;
  }

  function toggleVaccine(id) {
    const s = get();
    const item = s.vaccines.find((v) => v.id === id);
    if (!item || item.done) return null;
    const now = new Date();
    item.done = true;
    item.doneAt = U.localDT(now);
    s.newbornEvents.unshift({
      id: U.uid("nb-vac"), type: item.kind, vaccineId: item.id, title: item.title, place: item.place, at: U.localDT(now), note: item.note || "",
    });
    sortNewbornDesc(s.newbornEvents);
    save();
    return item;
  }

  function unmarkVaccine(id) {
    const s = get();
    const item = s.vaccines.find((v) => v.id === id);
    if (!item || !item.done) return null;
    item.done = false;
    item.doneAt = "";
    s.newbornEvents = s.newbornEvents.filter((e) => !(e.type === item.kind && e.vaccineId === item.id));
    save();
    return item;
  }

  /* ---------- 营养 / 用药 / 症状 / 孕期心情 ---------- */
  function keyOf(date) {
    if (!date) return U.dateKey(new Date());
    return typeof date === "string" ? date : U.dateKey(date);
  }

  function getNutritionLog(date) {
    return get().nutritionLogs.find((l) => l.date === keyOf(date)) || null;
  }

  function saveNutritionLog(data, date) {
    const s = get();
    const key = keyOf(date || (data && data.date));
    const meals = {
      breakfast: !!(data && data.meals && data.meals.breakfast),
      lunch: !!(data && data.meals && data.meals.lunch),
      dinner: !!(data && data.meals && data.meals.dinner),
      snack: !!(data && data.meals && data.meals.snack),
    };
    const next = {
      date: key, water: U.clamp(U.int(data && data.water, 0), 0, 20), meals,
      note: String((data && data.note) || "").trim(), updatedAt: U.localDT(new Date()),
    };
    const idx = s.nutritionLogs.findIndex((l) => l.date === key);
    if (idx >= 0) Object.assign(s.nutritionLogs[idx], next);
    else s.nutritionLogs.unshift(next);
    s.nutritionLogs.sort((a, b) => (a.date < b.date ? 1 : -1));
    save();
    return next;
  }

  function getMedPlans(stage) {
    const st = stage || get().stage;
    return get().medPlans.filter((p) => p.stage === st).slice().sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
  }

  function getMedPlan(id) { return get().medPlans.find((p) => p.id === id) || null; }

  function isMedTaken(planId, date) {
    const key = keyOf(date);
    return get().medLogs.some((l) => l.planId === planId && l.date === key);
  }

  function toggleMedTaken(planId, date) {
    const s = get();
    const key = keyOf(date);
    const plan = s.medPlans.find((p) => p.id === planId);
    if (!plan) return false;
    const idx = s.medLogs.findIndex((l) => l.planId === planId && l.date === key);
    if (idx >= 0) { s.medLogs.splice(idx, 1); save(); return false; }
    s.medLogs.push({ id: U.uid("medlog"), date: key, planId, takenAt: U.formatTime(new Date()) });
    save();
    return true;
  }

  function getMedSummary(stage, date) {
    const key = keyOf(date);
    const plans = getMedPlans(stage).filter((p) => p.enabled !== false);
    const taken = plans.filter((p) => isMedTaken(p.id, key)).length;
    const nextUntaken = plans.find((p) => !isMedTaken(p.id, key)) || null;
    return { total: plans.length, taken, remaining: plans.length - taken, nextUntaken };
  }

  function saveMedPlan(data, id) {
    const s = get();
    const stage = data.stage === "newborn" || data.stage === "pregnancy" ? data.stage : (s.stage || "pregnancy");
    const patch = {
      stage,
      title: String(data.title || "").trim(),
      doseText: String(data.doseText || "").trim(),
      time: /^\d{2}:\d{2}$/.test(String(data.time || "")) ? String(data.time) : "08:00",
      timing: String(data.timing || "").trim(),
      enabled: data.enabled !== false,
      note: String(data.note || "").trim(),
    };
    if (!patch.title) return null;
    if (id) {
      const item = s.medPlans.find((p) => p.id === id);
      if (!item) return null;
      Object.assign(item, patch);
      s.medPlans.sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
      save();
      return item;
    }
    const item = Object.assign({ id: U.uid("med"), createdAt: U.localDT(new Date()) }, patch);
    s.medPlans.push(item);
    s.medPlans.sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
    save();
    return item;
  }

  function deleteMedPlan(id) {
    const s = get();
    const before = s.medPlans.length;
    s.medPlans = s.medPlans.filter((p) => p.id !== id);
    s.medLogs = s.medLogs.filter((l) => l.planId !== id);
    save();
    return s.medPlans.length !== before;
  }

  function getSymptoms() {
    return get().symptoms.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  function addSymptom(data) {
    const s = get();
    const now = new Date();
    const todayKey = U.dateKey(now);
    const date = data.date && data.date <= todayKey ? data.date : todayKey;
    const time = /^\d{2}:\d{2}$/.test(String(data.time || "")) ? String(data.time) : U.formatTime(now);
    const at = `${date}T${time}:00`;
    const item = {
      id: U.uid("sym"), date, at,
      symptom: String(data.symptom || "其他").trim() || "其他",
      severity: ["轻", "中", "重"].includes(data.severity) ? data.severity : "轻",
      note: String(data.note || "").trim(), createdAt: U.localDT(now),
    };
    s.symptoms.unshift(item);
    s.symptoms.sort((a, b) => (a.at < b.at ? 1 : -1));
    save();
    return item;
  }

  function deleteSymptom(id) {
    const s = get();
    const before = s.symptoms.length;
    s.symptoms = s.symptoms.filter((x) => x.id !== id);
    save();
    return s.symptoms.length !== before;
  }

  function getPrenatalMood(date) {
    return get().prenatalMoods.find((l) => l.date === keyOf(date)) || null;
  }

  function savePrenatalMood(data, date) {
    const s = get();
    const key = keyOf(date || (data && data.date));
    const next = {
      date: key, mood: String((data && data.mood) || "平稳"),
      sleepHours: U.clamp(Number(data && data.sleepHours) || 0, 0, 24),
      note: String((data && data.note) || "").trim(), shared: !!(data && data.shared),
      updatedAt: U.localDT(new Date()),
    };
    const idx = s.prenatalMoods.findIndex((l) => l.date === key);
    if (idx >= 0) Object.assign(s.prenatalMoods[idx], next);
    else s.prenatalMoods.push(next);
    s.prenatalMoods.sort((a, b) => (a.date < b.date ? 1 : -1));
    save();
    return next;
  }

  /* ---------- 成长 / 里程碑 ---------- */
  function getGrowths() {
    return get().growths.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function saveGrowth(data) {
    const s = get();
    const now = new Date();
    const todayKey = U.dateKey(now);
    const birthKey = s.profile.babyBirthDate;
    const date = data.date && data.date <= todayKey && data.date >= birthKey ? data.date : todayKey;
    const ageDays = Math.max(1, U.diffDays(U.toDate(date), U.toDate(birthKey)) + 1);
    const num = (v) => {
      if (v === "" || v == null) return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const item = {
      id: U.uid("gr"), date, ageDays, weightKg: num(data.weightKg), lengthCm: num(data.lengthCm),
      headCm: num(data.headCm), note: String(data.note || "").trim(), createdAt: U.localDT(now),
    };
    const idx = s.growths.findIndex((g) => g.date === date);
    if (idx >= 0) { item.id = s.growths[idx].id; s.growths[idx] = item; }
    else s.growths.push(item);
    s.growths.sort((a, b) => (a.date < b.date ? 1 : -1));
    save();
    return item;
  }

  function deleteGrowth(id) {
    const s = get();
    const before = s.growths.length;
    s.growths = s.growths.filter((g) => g.id !== id);
    save();
    return s.growths.length !== before;
  }

  function toggleMilestone(id) {
    const s = get();
    const item = s.milestones.find((m) => m.id === id);
    if (!item) return null;
    item.done = !item.done;
    item.doneAt = item.done ? U.dateKey(new Date()) : "";
    save();
    return item;
  }

  function getMilestoneStats() {
    const list = get().milestones;
    return { total: list.length, done: list.filter((m) => m.done).length };
  }

  /* ---------- 家庭成员（本地管理） ---------- */
  function addFamilyMember(data) {
    const s = get();
    const name = String(data.name || "").trim();
    if (!name) return null;
    const map = {
      "co-caregiver": { role: "共同照护者", detail: "可记录照护与家庭待办 · 不可管理妈妈隐私", tone: "green" },
      viewer: { role: "祖辈", detail: "只看交接摘要与里程碑 · 只读", tone: "blue" },
      temporary: { role: "月嫂", detail: "临时照护者 · 仅宝宝照护记录（本地版）", tone: "purple" },
    };
    const roleKey = map[data.roleKey] ? data.roleKey : "viewer";
    const item = { id: U.uid("fam"), name, roleKey, role: map[roleKey].role, detail: map[roleKey].detail, tone: map[roleKey].tone };
    s.family.push(item);
    save();
    return item;
  }

  function removeFamilyMember(id) {
    const s = get();
    const item = s.family.find((f) => f.id === id);
    if (!item || item.roleKey === "owner") return false;
    s.family = s.family.filter((f) => f.id !== id);
    save();
    return true;
  }

  /* ---------- 导出 / 导入 ---------- */
  function exportJSON() {
    return JSON.stringify(get(), null, 2);
  }

  function importJSON(text) {
    let saved;
    try { saved = JSON.parse(String(text || "")); }
    catch (err) { throw new Error("文件不是有效的 JSON"); }
    if (!saved || typeof saved !== "object" || !saved.version) throw new Error("备份文件缺少版本信息");
    if (![3, 4].includes(Number(saved.version))) throw new Error("备份版本不支持");
    if (!saved.profile || !Array.isArray(saved.sessions)) throw new Error("备份内容不完整");
    state = hydrate(saved);
    save();
    return state;
  }

  JS.store = {
    STORAGE_KEY, LEGACY_KEY, VERSION,
    init, get, reset, startFresh, save, applyRemoteState, setFamilyFromMembers, hydrate, importJSON, exportJSON,
    setTheme, toggleTheme, setStage, setRecordsTab, updateProfile, setReminder, updateSettings,
    getPregnancyInfo, getBabyInfo,
    toggleTodayTask, getRoleTodayTasks, toggleRoleTodayTask, toggleTask, addTask,
    PHOTO_SLOTS, getPhoto, setPhoto, clearPhoto,
    startActiveSession, tapActiveSession, undoActiveTap, pauseActiveSession, resumeActiveSession,
    finishActiveSession, discardActiveSession, activeElapsedMs, addManualSession, updateSessionNote,
    deleteSession, getSession, getLastSession, getSessionsByDate, getTodaySessions, getTodaySummary,
    sessionRate, getBaseline, getCompare, getWeekStats, getLast7Days, getAllHistoryGroups,
    addContraction, addContractionTap, updateContractionIntensity, deleteContraction, getContractionPace, getContractions, addVitals, getLatestVitals, getVitalsHistory, getMealLogs, getMealLogByMeal, saveMealLog, deleteMealLog, getDayNutritionSummary,
    getUpcomingAppointments, addAppointment, saveVisit, getVisit, deleteVisit,
    toggleBag, getBagStats, completeBirth,
    addNewbornEvent, deleteNewbornEvent, endSleep, getNewbornSummary,
    updateHandoff, takeOver, confirmHandoff, getMomLog, saveMomLog, getPrenatalSupportText, getSupportText,
    saveVaccine, getVaccine, deleteVaccine, toggleVaccine, unmarkVaccine,
    getNutritionLog, saveNutritionLog, getMedPlans, getMedPlan, isMedTaken, toggleMedTaken, getMedSummary, saveMedPlan, deleteMedPlan,
    getSymptoms, addSymptom, deleteSymptom,
    getPrenatalMood, savePrenatalMood,
    getGrowths, saveGrowth, deleteGrowth, toggleMilestone, getMilestoneStats,
    addFamilyMember, removeFamilyMember,
  };
})();
