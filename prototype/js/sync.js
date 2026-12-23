/* =========================================================
   接手 · 同步引擎（账号绑定 / 会话保持 / 增量状态 / 三方合并 / 冲突队列）
   依赖：JS.api（js/api.js）、JS.store、JS.util
   设计要点见 docs/step3/01-account-sync-design.md
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const A = JS.api;
  const S = JS.store;
  const U = JS.util;
  if (!A || !S) return;

  const META_KEY = "jieshou_sync_v1";
  const POLL_MS = 15000;
  const PUSH_DEBOUNCE_MS = 900;

  const ROLE_SHORT = { owner: "妈妈", "co-caregiver": "爸爸", viewer: "祖辈", temporary: "月嫂" };
  const ROLE_DETAIL = {
    owner: "数据所有者 · 全部权限",
    "co-caregiver": "共同照护者 · 可记录 / 导出",
    viewer: "只看交接摘要与里程碑 · 只读",
    temporary: "临时照护者 · 宝宝照护记录",
  };
  const ROLE_TONE = { owner: "accent", "co-caregiver": "green", viewer: "blue", temporary: "purple" };

  let meta = loadMeta();
  let session = null;
  let membership = null;
  let members = [];
  let phase = "local"; // local | unbound | bound | removed
  let networkStatus = "online";
  let syncing = false;
  let applying = false;
  let conflictPending = null; // { rev, remoteState, remoteMembers, conflicts, detectedAt }
  let lastError = null;
  let lastMessage = "";
  let initPromise = null;
  let timersBound = false;
  let pushTimer = null;
  let pollTimer = null;
  let bindingBusy = false;
  let isAdmin = false;
  let cachedInvites = [];

  /* ---------- 基础工具 ---------- */
  function loadMeta() {
    try {
      const raw = window.localStorage.getItem(META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  }

  function saveMeta() {
    try {
      if (meta) window.localStorage.setItem(META_KEY, JSON.stringify(meta));
      else window.localStorage.removeItem(META_KEY);
    } catch (err) { /* ignore */ }
  }

  function clone(v) {
    if (v === undefined) return undefined;
    return v === null ? null : JSON.parse(JSON.stringify(v));
  }

  function isPlainObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  function deepEq(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b) return false;
    if (a === null || b === null) return a === b;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!deepEq(a[i], b[i])) return false;
      return true;
    }
    if (typeof a === "object") {
      const ka = Object.keys(a).filter((k) => a[k] !== undefined).sort();
      const kb = Object.keys(b).filter((k) => b[k] !== undefined).sort();
      if (ka.length !== kb.length) return false;
      for (let i = 0; i < ka.length; i++) {
        if (ka[i] !== kb[i]) return false;
        if (!deepEq(a[ka[i]], b[kb[i]])) return false;
      }
      return true;
    }
    return false;
  }

  function stripLocalOnly(obj) {
    const out = clone(obj) || {};
    delete out.activeSession;
    delete out.theme;
    delete out.family;
    delete out.demoSeed;
    out.version = 4;
    return out;
  }

  function redactLocalSnapshot(copy, role) {
    if (!role || role === "owner") return copy;
    copy.nutritionLogs = [];
    copy.medPlans = [];
    copy.medLogs = [];
    copy.symptoms = [];
    copy.prenatalMoods = (copy.prenatalMoods || []).filter((x) => x && x.shared);
    copy.momLogs = (copy.momLogs || []).filter((x) => x && x.shared);
    return copy;
  }

  function snapshot() {
    const copy = stripLocalOnly(S.get());
    return redactLocalSnapshot(copy, membership && membership.role);
  }

  function canonicalState(remoteState) {
    return stripLocalOnly(remoteState);
  }

  function familyView(list) {
    return (list || []).map((m) => ({
      id: "fam-" + m.id,
      name: m.displayName || "家庭成员",
      role: ROLE_SHORT[m.role] || m.role,
      roleKey: m.role,
      detail: ROLE_DETAIL[m.role] || "",
      tone: ROLE_TONE[m.role] || "green",
    }));
  }

  function applyFamilyView() {
    if (!Array.isArray(members)) return;
    applying = true;
    try { S.setFamilyFromMembers(familyView(members)); } finally { applying = false; }
  }

  function applyServerState(remoteState, memberList) {
    applying = true;
    try {
      S.applyRemoteState(remoteState);
      if (Array.isArray(memberList)) {
        members = memberList;
        S.setFamilyFromMembers(familyView(memberList));
      }
    } finally { applying = false; }
  }

  function membershipFromMeta() {
    if (!meta) return null;
    return {
      memberId: meta.memberId || "",
      familyId: meta.familyId,
      familyName: meta.familyName || "我的家庭",
      role: meta.role,
      roleLabel: ROLE_LABEL_HELPER(meta.role),
      displayName: meta.displayName || "",
      joinedAt: meta.joinedAt || "",
    };
  }

  function ROLE_LABEL_HELPER(role) {
    return { owner: "妈妈（数据所有者）", "co-caregiver": "爸爸（共同照护者）", viewer: "祖辈（只读）", temporary: "月嫂（临时照护）" }[role] || role;
  }

  function isBound() {
    return phase === "bound" && !!membership && !!meta && !!session;
  }

  function isApplying() { return applying; }

  function hasPendingLocalChanges() {
    if (!isBound() || !meta || !meta.baseSnapshot) return false;
    if (membership && membership.role === "viewer") return false;
    try { return !deepEq(snapshot(), meta.baseSnapshot); } catch (err) { return false; }
  }

  function isNetworkErr(err) {
    return !!(err && (err.isNetwork || err.code === "network" || (err.name === "TypeError" && !err.status)));
  }

  function isAuthErr(err) {
    return !!(err && (err.isAuth || err.status === 401 || err.code === "auth_expired" || err.code === "auth_required"));
  }

  /* =========================================================
     三方合并：base = 上次同步快照，local = 本机当前，remote = 云端最新
     规则：
     - 只有一侧改动 → 取改动侧；两侧改成一样 → 取该值
     - 两侧改成不同值 → 记一条冲突；按 choices[path] 或默认 remote 取值
     - 一侧删除、另一侧未改 → 删除；另一侧也改了 → 冲突（可按选择保留或删除）
     - 对象递归合并；带 id 或带 date 的对象数组按主键合并，其余数组整体视为原子值
     ========================================================= */
  function arrayKind(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    if (arr.every((x) => isPlainObject(x) && typeof x.id === "string")) return "id";
    if (arr.every((x) => isPlainObject(x) && typeof x.date === "string" && (x.id === undefined || typeof x.id === "string"))) return "date";
    return null;
  }

  function detectArrayKind(b, l, r) {
    const kinds = [r, l, b].map(arrayKind).filter(Boolean);
    if (!kinds.length) return null;
    const first = kinds[0];
    if (kinds.some((k) => k !== first)) return null;
    if (first === "date") {
      const all = [b, l, r].filter(Array.isArray).flat();
      if (all.some((x) => !isPlainObject(x) || typeof x.date !== "string")) return null;
    }
    return first;
  }

  function merge3(base, local, remote, opts) {
    const choices = (opts && opts.choices) || {};
    const policy = (opts && opts.policy) || "remote";
    const conflicts = [];

    function pick(path, b, l, r) {
      const c = choices[path] === "local" || choices[path] === "remote" ? choices[path] : (choices[path] === undefined ? policy : policy);
      return c === "local" ? clone(l) : clone(r);
    }

    function record(path, b, l, r) {
      conflicts.push({
        path: path,
        base: clone(b === undefined ? null : b),
        local: clone(l === undefined ? null : l),
        remote: clone(r === undefined ? null : r),
      });
    }

    function mergeBothAdded(b, l, r, path) {
      if (deepEq(l, r)) return clone(l);
      if (isPlainObject(l) && isPlainObject(r)) return mergeObject({}, l, r, path);
      const kind = detectArrayKind(undefined, l, r);
      if (kind) return mergeKeyedArray([], l || [], r || [], kind, path);
      record(path, b, l, r);
      return pick(path, b, l, r);
    }

    function mergeKeyedArray(baseArr, localArr, remoteArr, kind, path) {
      const keyField = kind;
      function toMap(arr) {
        const m = new Map();
        (arr || []).forEach((item) => {
          if (isPlainObject(item) && item[keyField] !== undefined) m.set(String(item[keyField]), item);
        });
        return m;
      }
      const bm = toMap(baseArr), lm = toMap(localArr), rm = toMap(remoteArr);
      const keys = [];
      lm.forEach((v, k) => { if (!keys.includes(k)) keys.push(k); });
      rm.forEach((v, k) => { if (!keys.includes(k)) keys.push(k); });
      const out = [];
      keys.forEach((k) => {
        const kp = path + "." + k;
        const inB = bm.has(k), inL = lm.has(k), inR = rm.has(k);
        const bv = bm.get(k), lv = lm.get(k), rv = rm.get(k);
        if (!inB) {
          if (inL && inR) {
            const val = mergeBothAdded(bv, lv, rv, kp);
            if (val !== undefined) out.push(val);
          } else if (inL) out.push(clone(lv));
          else if (inR) out.push(clone(rv));
          return;
        }
        if (inL && inR) {
          const val = mergeValue(bv, lv, rv, kp);
          if (val !== undefined) out.push(val);
          return;
        }
        if (inL && !inR) {
          if (deepEq(lv, bv)) return; // 本地没改，云端删除 → 删除
          record(kp, bv, lv, undefined);
          const c = pick(kp, bv, lv, undefined);
          if (c !== undefined) out.push(clone(c));
          return;
        }
        if (!inL && inR) {
          if (deepEq(rv, bv)) return; // 云端没改，本地删除 → 删除
          record(kp, bv, undefined, rv);
          const c = pick(kp, bv, undefined, rv);
          if (c !== undefined) out.push(clone(c));
          return;
        }
        // both deleted → omit
      });
      return out;
    }

    function mergeValue(b, l, r, path) {
      if (deepEq(l, r)) return clone(l);
      if (deepEq(l, b)) return clone(r);
      if (deepEq(r, b)) return clone(l);
      if (isPlainObject(b) && isPlainObject(l) && isPlainObject(r)) return mergeObject(b, l, r, path);
      if ((b === undefined || b === null) && isPlainObject(l) && isPlainObject(r)) return mergeObject({}, l, r, path);
      const kind = detectArrayKind(b, l, r);
      if (kind) return mergeKeyedArray(Array.isArray(b) ? b : [], Array.isArray(l) ? l : [], Array.isArray(r) ? r : [], kind, path);
      record(path, b, l, r);
      return pick(path, b, l, r);
    }

    function mergeObject(b, l, r, path) {
      const keys = [];
      [b, l, r].forEach((o) => { if (isPlainObject(o)) Object.keys(o).forEach((k) => { if (!keys.includes(k)) keys.push(k); }); });
      const out = {};
      keys.forEach((k) => {
        const kp = path ? path + "." + k : k;
        const inB = isPlainObject(b) && Object.prototype.hasOwnProperty.call(b, k);
        const inL = isPlainObject(l) && Object.prototype.hasOwnProperty.call(l, k);
        const inR = isPlainObject(r) && Object.prototype.hasOwnProperty.call(r, k);
        const bv = inB ? b[k] : undefined, lv = inL ? l[k] : undefined, rv = inR ? r[k] : undefined;
        if (!inB && !inL && !inR) return;
        if (!inB) {
          if (inL && inR) { const val = mergeBothAdded(bv, lv, rv, kp); if (val !== undefined) out[k] = val; }
          else if (inL) out[k] = clone(lv);
          else if (inR) out[k] = clone(rv);
          return;
        }
        if (!inL && !inR) return; // both deleted
        if (inL && !inR) {
          if (deepEq(lv, bv)) return; // remote deleted, local unchanged
          record(kp, bv, lv, undefined);
          const c = pick(kp, bv, lv, undefined);
          if (c !== undefined) out[k] = clone(c);
          return;
        }
        if (!inL && inR) {
          if (deepEq(rv, bv)) return; // local deleted, remote unchanged
          record(kp, bv, undefined, rv);
          const c = pick(kp, bv, undefined, rv);
          if (c !== undefined) out[k] = clone(c);
          return;
        }
        const val = mergeValue(bv, lv, rv, kp);
        if (val !== undefined) out[k] = val;
      });
      return out;
    }

    let merged;
    if (isPlainObject(base) && isPlainObject(local) && isPlainObject(remote)) merged = mergeObject(base, local, remote, "");
    else merged = mergeValue(base, local, remote, "$");
    normalizeMerged(merged);
    return { merged: merged, conflicts: conflicts };
  }

  function sortBy(list, keyFn, dir) {
    if (!Array.isArray(list)) return;
    list.sort((a, b) => {
      const ka = keyFn(a) || "", kb = keyFn(b) || "";
      if (ka === kb) return 0;
      return (ka < kb ? -1 : 1) * (dir === "asc" ? 1 : -1);
    });
  }

  function normalizeMerged(state) {
    if (!isPlainObject(state)) return state;
    sortBy(state.sessions, (s) => s && (s.endedAt || s.startedAt || ""), "desc");
    sortBy(state.newbornEvents, (e) => e && e.at, "desc");
    sortBy(state.visits, (v) => v && ((v.date || "") + (v.time || "")), "desc");
    sortBy(state.appointments, (a) => a && ((a.date || "") + (a.time || "")), "asc");
    sortBy(state.contractions, (c) => c && c.at, "desc");
    sortBy(state.vitals, (v) => v && v.at, "desc");
    sortBy(state.symptoms, (s) => s && s.at, "desc");
    sortBy(state.growths, (g) => g && g.date, "desc");
    sortBy(state.momLogs, (l) => l && l.date, "desc");
    sortBy(state.prenatalMoods, (l) => l && l.date, "desc");
    sortBy(state.nutritionLogs, (l) => l && l.date, "desc");
    sortBy(state.vaccines, (v) => v && v.due, "asc");
    sortBy(state.medPlans, (p) => p && p.time, "asc");
    return state;
  }

  const CONFLICT_LABEL = {
    sessions: "胎动记录", appointments: "产检预约", visits: "产检记录", contractions: "宫缩记录", vitals: "体重血压",
    newbornEvents: "照护记录", handoff: "交接卡", vaccines: "疫苗 / 体检", growths: "成长测量", milestones: "成长里程碑",
    tasks: "家庭待办", todayTasks: "今日清单", profile: "家庭档案", settings: "提醒与通知", medPlans: "用药提醒",
    medLogs: "用药打卡", nutritionLogs: "营养记录", symptoms: "症状记录", prenatalMoods: "孕期心情", momLogs: "产后恢复",
    hospitalBag: "待产包", birthInfo: "出生信息", family: "家庭成员", stage: "家庭阶段", recordsTab: "记录页签",
  };

  const FIELD_LABEL = {
    note: "备注 / 注意事项", text: "文字", done: "完成状态", shared: "共享开关", water: "饮水杯数", count: "次数",
    durationSec: "持续时长", amount: "奶量", minutes: "分钟数", value: "数值", title: "标题", due: "日期",
    place: "地点", mood: "情绪", pain: "疼痛", lochia: "恶露", sleepHours: "睡眠时长", name: "名称", time: "时间",
    timing: "进餐关系", doseText: "剂量说明", enabled: "启用开关", delivery: "分娩方式", weightG: "出生体重",
    heightCm: "出生身长", babyBirthDate: "宝宝出生日期", dueDate: "预产期", motherName: "妈妈称呼",
    fatherName: "爸爸称呼", babyName: "宝宝小名", hospital: "医院", nextCheckup: "下一次产检",
    reminderEnabled: "胎动提醒开关", reminderTime: "胎动提醒时间", notifyHandoff: "交接通知", notifyAlert: "照护提醒",
    notifyDigest: "摘要通知", current: "当前照护人", momStatus: "妈妈状态", todo: "下一班待办", intensity: "强度",
    intervalMin: "间隔分钟", systolic: "收缩压", diastolic: "舒张压", weight: "体重", kind: "类型", method: "喂养方式",
    position: "姿势", severity: "程度", symptom: "症状", pregnancy: "孕期", newborn: "新生儿", profile: "档案",
    id: "", updatedAt: "", createdAt: "", updated_by: "", rev: "", version: "",
  };

  function friendlyPath(path) {
    const parts = String(path || "").split(".");
    const first = parts.shift() || "";
    const label = CONFLICT_LABEL[first] || first || "数据";
    const rest = [];
    parts.forEach((p) => {
      if (!p) return;
      if (/^[a-z]{2,8}-[a-z0-9-]{6,}$/i.test(p) || /^[a-z0-9]{10,}$/i.test(p) && !/[_\u4e00-\u9fa5]/.test(p) && !FIELD_LABEL[p]) return; // 记录 id
      const txt = FIELD_LABEL[p] !== undefined ? FIELD_LABEL[p] : p;
      if (!txt) return;
      if (!rest.includes(txt)) rest.push(txt);
    });
    return label + (rest.length ? " · " + rest.join(" · ") : "");
  }

  function valueText(v) {
    if (v === undefined || v === null) return "（已删除 / 空）";
    if (typeof v === "string") return v.length > 60 ? v.slice(0, 60) + "…" : v;
    if (typeof v === "boolean") return v ? "是 / 已完成" : "否 / 未完成";
    if (typeof v === "number") return String(v);
    if (Array.isArray(v)) return "列表（" + v.length + " 项）";
    try {
      const s = JSON.stringify(v);
      return s.length > 60 ? s.slice(0, 60) + "…" : s;
    } catch (err) { return "（复杂内容）"; }
  }

  function describeConflict(c) {
    return {
      path: c.path,
      label: friendlyPath(c.path),
      localText: valueText(c.local),
      remoteText: valueText(c.remote),
    };
  }

  /* ---------- 状态展示 ---------- */
  function pendingCount() {
    return conflictPending && conflictPending.conflicts ? conflictPending.conflicts.length : 0;
  }

  function getStatus() {
    const auth = session || A.getSession();
    if (!auth || !session) {
      return { kind: "local", text: "本地模式 · 未登录", detail: "数据只保存在这台设备", pending: false };
    }
    if (!isBound()) {
      if (membership) {
        return { kind: "unbound", text: "账号已有家庭 · 待确认进入", detail: "确认后会用云端数据替换本机记录", pending: false, hasMembership: true };
      }
      return { kind: "unbound", text: "已登录 · 还未绑定家庭", detail: "创建家庭并绑定本机数据，或输入邀请码加入", pending: false };
    }
    const pending = hasPendingLocalChanges();
    const conflictCount = pendingCount();
    if (conflictPending) {
      return { kind: "conflict", text: "有 " + conflictCount + " 处冲突待处理", detail: "云端与本机同时修改了同一处，请选择保留哪一版", count: conflictCount, pending: true };
    }
    if (syncing) return { kind: "syncing", text: "正在同步…", detail: "正在与云端核对最新记录", pending: pending };
    if (networkStatus === "offline" || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      return { kind: "offline", text: pending ? "离线 · 修改已保存在本机" : "离线 · 显示上次同步的数据", detail: "联网后会自动同步", pending: pending };
    }
    if (lastError) return { kind: "error", text: "同步失败", detail: lastError, pending: pending };
    if (membership && membership.role === "viewer") {
      return { kind: "synced", text: "只读同步 · 已是最新", detail: "祖辈账号只能查看，不会上传本机修改", pending: false, readonly: true };
    }
    if (meta && meta.lastConflicts && meta.lastConflicts.at && Date.now() - Date.parse(meta.lastConflicts.at) < 10 * 60 * 1000) {
      return { kind: "synced", text: pending ? "有修改待同步" : "已同步 · 上次处理了 " + meta.lastConflicts.count + " 处冲突", detail: "冲突已按你的选择合并", pending: pending };
    }
    return { kind: "synced", text: pending ? "有修改待同步" : "已同步", detail: pending ? "修改会在约 1 秒后上传" : "云端与本机一致", pending: pending };
  }

  function getMetaView() {
    return {
      phase: phase, network: networkStatus, syncing: syncing, pending: hasPendingLocalChanges(),
      familyRev: meta ? meta.familyRev : null, lastSyncAt: meta ? meta.lastSyncAt : "",
      lastConflicts: meta ? meta.lastConflicts || null : null, conflictCount: pendingCount(), error: lastError,
    };
  }

  function getPendingConflict() { return conflictPending; }

  function emit(detail) {
    const st = getStatus();
    try {
      window.dispatchEvent(new CustomEvent("jieshou:sync", { detail: Object.assign({ status: st }, detail || {}) }));
    } catch (err) { /* ignore */ }
    return st;
  }

  /* ---------- 失败处理 ---------- */
  function handleFailure(err) {
    syncing = false;
    if (isNetworkErr(err)) {
      networkStatus = "offline";
      lastError = null;
      emit();
      return { status: "offline", message: "当前离线，修改已保存在本机，联网后会自动同步" };
    }
    if (err && err.status === 403 && err.code === "account_suspended") {
      A.clearSession();
      session = null; membership = null; members = []; isAdmin = false;
      conflictPending = null; phase = "local"; lastError = null;
      emit({ authExpired: true, reason: "suspended" });
      return { status: "suspended", message: "账号已被管理员停用，请联系管理员恢复访问" };
    }
    if (isAuthErr(err)) {
      A.clearSession();
      session = null;
      membership = null;
      isAdmin = false;
      conflictPending = null;
      phase = "local";
      lastError = null;
      emit({ authExpired: true, reason: "expired" });
      return { status: "auth", message: "登录已过期，请重新登录" };
    }
    if (err && err.status === 403 && err.code === "no_membership") {
      membership = null;
      members = [];
      conflictPending = null;
      meta = null;
      saveMeta();
      phase = "unbound";
      lastMessage = "你已不在该家庭中，本机保留最近数据作为本地副本";
      lastError = null;
      emit();
      return { status: "removed", message: lastMessage };
    }
    if (err && err.status === 403 && err.code === "read_only") {
      lastError = "只读成员不能修改家庭数据";
      emit();
      return { status: "readonly", message: lastError };
    }
    lastError = A.friendlyError(err);
    emit();
    return { status: "error", message: lastError };
  }

  /* ---------- 服务端请求 ---------- */
  async function pushRaw(state, baseRev) {
    try {
      const res = await A.request("/api/jieshou/sync", { method: "POST", body: { baseRev: baseRev, state: state } });
      return { ok: true, res: res };
    } catch (err) {
      if (err && err.status === 409 && err.data && err.data.code === "rev_conflict") {
        const c = err.data;
        return { ok: false, conflict: { family: c.family, state: c.state, members: c.members || [], role: c.role } };
      }
      throw err;
    }
  }

  function updateMetaAfterSync(res) {
    if (!res || !res.family) return;
    meta = Object.assign({}, meta || {}, {
      userId: session && session.user ? session.user.id : (meta && meta.userId),
      familyId: res.family.id,
      familyName: res.family.name,
      role: res.role || (meta && meta.role),
      familyRev: res.family.rev,
      updatedAt: res.family.updatedAt || "",
      lastSyncAt: new Date().toISOString(),
      baseSnapshot: canonicalState(res.state),
    });
    if (membership) {
      membership.familyId = res.family.id;
      membership.familyName = res.family.name;
      if (res.role) membership.role = res.role;
      if (res.identity) membership.identity = res.identity;
      if (res.isOwner !== undefined) membership.isOwner = !!res.isOwner;
      membership.roleLabel = ROLE_LABEL_HELPER(membership.role) + (membership.isOwner && membership.role !== "owner" ? " · 家庭管理员" : "");
    }
    saveMeta();
  }

  function setConflictPending(pending) {
    conflictPending = pending;
    if (meta) meta.familyRev = pending.rev;
    // 注意：不把 baseRev 提前改成 pending.rev，否则下次 409 合并基线会错；保持云端旧版本以便重算
    if (meta) meta.familyRev = meta.familyRev;
  }

  /* ---------- 上行 ---------- */
  async function pushCore(opts) {
    const manual = !!(opts && opts.manual);
    if (syncing) return { status: "busy" };
    if (!isBound()) return { status: "unbound", message: membership ? "账号已有家庭，请先确认进入" : "请先绑定家庭" };
    if (conflictPending) { emit(); return { status: "conflict", conflictCount: pendingCount(), message: "请先处理同步冲突" }; }
    if (membership.role === "viewer") return { status: "readonly", message: "只读成员无需上传" };
    syncing = true; lastError = null; emit();
    try {
      let baseRev = meta.familyRev;
      let localSnap = snapshot();
      for (let attempt = 0; attempt < 4; attempt++) {
        const raw = await pushRaw(localSnap, baseRev);
        if (raw.ok) {
          conflictPending = null;
          applyServerState(raw.res.state, raw.res.members);
          updateMetaAfterSync(raw.res);
          networkStatus = "online";
          lastError = null;
          syncing = false;
          emit();
          return { status: "synced", message: manual ? "已同步到云端" : "", rev: raw.res.family.rev };
        }
        const remote = raw.conflict;
        const merged = merge3(meta.baseSnapshot || {}, snapshot(), remote.state, {});
        if (merged.conflicts.length) {
          conflictPending = { rev: remote.family.rev, remoteState: remote.state, remoteMembers: remote.members || [], conflicts: merged.conflicts, detectedAt: new Date().toISOString() };
          networkStatus = "online"; syncing = false; lastError = null; emit();
          return { status: "conflict", conflictCount: merged.conflicts.length, message: "发现 " + merged.conflicts.length + " 处云端与本机同时修改，请处理冲突" };
        }
        baseRev = remote.family.rev;
        localSnap = merged.merged;
      }
      throw new Error("同步重试次数过多，请稍后再试");
    } catch (err) { return handleFailure(err); }
  }

  /* ---------- 下行 ---------- */
  async function pullCore(opts) {
    const manual = !!(opts && opts.manual);
    if (syncing) return { status: "busy" };
    if (!isBound()) return { status: "unbound" };
    if (conflictPending) { if (manual) emit(); return { status: "conflict", conflictCount: pendingCount(), message: "请先处理同步冲突" }; }
    syncing = true; lastError = null; emit();
    try {
      const remote = await A.request("/api/jieshou/sync?rev=" + encodeURIComponent(String(meta.familyRev)));
      networkStatus = "online";
      if (remote.unchanged) {
        meta.lastSyncAt = new Date().toISOString();
        if (Array.isArray(remote.members)) { members = remote.members; applyFamilyView(); }
        saveMeta();
        syncing = false;
        // 版本相同但本机有离线改动（例如退出登录后修改、重新登录恢复绑定）：直接补推
        if (membership.role !== "viewer" && hasPendingLocalChanges() && !conflictPending) {
          return await pushCore({ manual: manual });
        }
        lastError = null; emit();
        return { status: "unchanged", message: manual ? "已是最新" : "", rev: remote.family.rev };
      }
      const role = remote.role || (membership && membership.role);
      const localDirty = role !== "viewer" && hasPendingLocalChanges();
      if (!localDirty) {
        applyServerState(remote.state, remote.members);
        updateMetaAfterSync(remote);
        syncing = false; lastError = null; emit();
        return { status: "synced", message: manual ? "已获取云端最新记录" : "", rev: remote.family.rev };
      }
      // 本机与云端都有改动：先三方合并
      const merged = merge3(meta.baseSnapshot || {}, snapshot(), remote.state, {});
      if (merged.conflicts.length) {
        conflictPending = { rev: remote.family.rev, remoteState: remote.state, remoteMembers: remote.members || [], conflicts: merged.conflicts, detectedAt: new Date().toISOString() };
        syncing = false; emit();
        return { status: "conflict", conflictCount: merged.conflicts.length, message: "发现 " + merged.conflicts.length + " 处云端与本机同时修改，请处理冲突" };
      }
      let raw = await pushRaw(merged.merged, remote.family.rev);
      if (!raw.ok) {
        // 又有人先一步更新了：用新云端再合并一次
        const merged2 = merge3(meta.baseSnapshot || {}, snapshot(), raw.conflict.state, {});
        if (merged2.conflicts.length) {
          conflictPending = { rev: raw.conflict.family.rev, remoteState: raw.conflict.state, remoteMembers: raw.conflict.members || [], conflicts: merged2.conflicts, detectedAt: new Date().toISOString() };
          syncing = false; emit();
          return { status: "conflict", conflictCount: merged2.conflicts.length, message: "发现新的云端修改，请处理冲突" };
        }
        raw = await pushRaw(merged2.merged, raw.conflict.family.rev);
        if (!raw.ok) throw new Error("云端刚刚又有更新，请再同步一次");
      }
      applyServerState(raw.res.state, raw.res.members);
      updateMetaAfterSync(raw.res);
      syncing = false; lastError = null; emit();
      return { status: "synced", message: manual ? "已合并并同步" : "", rev: raw.res.family.rev };
    } catch (err) { return handleFailure(err); }
  }

  /* ---------- 冲突处理 ---------- */
  async function resolveConflicts(choices) {
    if (!conflictPending) return { status: "no_conflict", message: "当前没有待处理的冲突" };
    if (syncing) return { status: "busy" };
    syncing = true; lastError = null; emit();
    try {
      let pending = conflictPending;
      for (let attempt = 0; attempt < 4; attempt++) {
        const merged = merge3(meta.baseSnapshot || {}, snapshot(), pending.remoteState, { choices: choices || {} });
        const unchosen = merged.conflicts.some((c) => !(choices && (choices[c.path] === "local" || choices[c.path] === "remote")));
        if (unchosen) {
          conflictPending = { rev: pending.rev, remoteState: pending.remoteState, remoteMembers: pending.remoteMembers || [], conflicts: merged.conflicts, detectedAt: new Date().toISOString() };
          syncing = false; emit();
          return { status: "conflict", conflictCount: merged.conflicts.length, message: "有新的修改冲突，请再次确认" };
        }
        const raw = await pushRaw(merged.merged, pending.rev);
        if (raw.ok) {
          conflictPending = null;
          const resolvedCount = merged.conflicts.length;
          applyServerState(raw.res.state, raw.res.members);
          updateMetaAfterSync(raw.res);
          meta.lastConflicts = { count: resolvedCount, at: new Date().toISOString() };
          saveMeta();
          networkStatus = "online"; lastError = null; syncing = false; emit();
          return { status: "synced", message: "已按你的选择合并并同步", rev: raw.res.family.rev, resolved: resolvedCount };
        }
        const base = meta.baseSnapshot || {};
        const recomputed = merge3(base, snapshot(), raw.conflict.state, { choices: choices || {} });
        pending = { rev: raw.conflict.family.rev, remoteState: raw.conflict.state, remoteMembers: raw.conflict.members || [], conflicts: recomputed.conflicts, detectedAt: new Date().toISOString() };
      }
      conflictPending = pending;
      syncing = false; emit();
      return { status: "conflict", conflictCount: pending.conflicts.length, message: "云端连续更新，请再次确认冲突" };
    } catch (err) { return handleFailure(err); }
  }

  /* ---------- 对外：同步 / 绑定 / 账号 ---------- */
  function bindTimers() {
    if (timersBound) return;
    timersBound = true;
    window.addEventListener("online", function () {
      networkStatus = "online";
      if (!A.getSession()) return;
      if (isBound()) {
        emit();
        syncNow({ manual: false });
      } else {
        restoreAccount();
      }
    });
    window.addEventListener("offline", function () {
      networkStatus = "offline";
      emit();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) return;
      if (isBound() && !conflictPending && !syncing && !pushTimer) pullCore({ manual: false });
    });
    pollTimer = window.setInterval(function () {
      if (document.hidden || !isBound() || conflictPending || syncing) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      pullCore({ manual: false });
    }, POLL_MS);
  }

  function schedulePush(delay) {
    if (pushTimer) window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(function () {
      pushTimer = null;
      if (!isBound() || conflictPending) return;
      if (syncing) { schedulePush(700); return; }
      if (hasPendingLocalChanges()) pushCore({ manual: false });
      else emit();
    }, delay == null ? PUSH_DEBOUNCE_MS : delay);
  }

  function onLocalChange() {
    if (applying) return;
    if (!isBound() || !meta) return;
    if (membership && membership.role === "viewer") return;
    if (conflictPending) { emit(); return; }
    schedulePush(PUSH_DEBOUNCE_MS);
    emit();
  }

  async function syncNow(opts) {
    const manual = !opts || opts.manual !== false;
    if (!A.getSession()) return { status: "local", message: "请先登录后再同步" };
    session = A.getSession();
    if (!isBound()) {
      if (membership) return { status: "unbound", message: "这个账号已有家庭，请先确认进入", hasMembership: true };
      return { status: "unbound", message: "请先绑定家庭身份" };
    }
    if (conflictPending) {
      emit();
      return { status: "conflict", conflictCount: pendingCount(), message: "请先处理同步冲突" };
    }
    if (syncing) return { status: "busy", message: "正在同步，请稍候" };
    if (networkStatus === "offline" && typeof navigator !== "undefined" && navigator.onLine === false) {
      if (manual) return { status: "offline", message: "当前离线，修改会保存在本机" };
      return { status: "offline" };
    }
    networkStatus = "online";
    if (membership.role === "viewer") return pullCore({ manual: manual });
    if (hasPendingLocalChanges()) return pushCore({ manual: manual });
    return pullCore({ manual: manual });
  }

  async function restoreAccount() {
    meta = loadMeta();
    session = A.getSession();
    networkStatus = (typeof navigator !== "undefined" && navigator.onLine === false) ? "offline" : "online";
    if (!session) {
      phase = "local"; membership = null; members = []; conflictPending = null; isAdmin = false; emit();
      return;
    }
    try {
      await A.ensureFresh();
      session = A.getSession();
      const me = await A.request("/api/jieshou/me");
      if (me.user) { A.updateUser(me.user); session = A.getSession(); }
      isAdmin = !!me.isAdmin;
      membership = me.membership || null;
      networkStatus = "online"; lastError = null;
      if (!membership) { phase = "unbound"; members = []; conflictPending = null; emit(); return; }
      if (meta && session && meta.userId === session.user.id && meta.familyId === membership.familyId) {
        phase = "bound";
        meta.familyName = membership.familyName;
        meta.role = membership.role;
        meta.displayName = membership.displayName || meta.displayName;
        meta.memberId = membership.memberId || meta.memberId;
        saveMeta();
        await pullCore({ manual: false });
      } else {
        phase = "unbound"; members = []; conflictPending = null; emit();
      }
    } catch (err) {
      if (isNetworkErr(err)) {
        networkStatus = "offline"; lastError = null;
        if (session && meta && meta.userId === session.user.id) {
          phase = "bound"; membership = membershipFromMeta(); conflictPending = null; members = [];
        } else {
          phase = session ? "unbound" : "local"; membership = null;
        }
        emit();
      } else if (err && err.status === 403 && err.code === "account_suspended") {
        A.clearSession(); session = null; membership = null; isAdmin = false; phase = "local"; conflictPending = null; members = [];
        emit({ authExpired: true, reason: "suspended" });
      } else if (isAuthErr(err)) {
        A.clearSession(); session = null; membership = null; isAdmin = false; phase = "local"; conflictPending = null; members = [];
        emit({ authExpired: true, reason: "expired" });
      } else {
        lastError = A.friendlyError(err);
        if (session && meta && meta.userId === session.user.id) { phase = "bound"; membership = membershipFromMeta(); }
        else { phase = session ? "unbound" : "local"; membership = null; }
        emit();
      }
    }
  }

  function init() {
    if (initPromise) return initPromise;
    bindTimers();
    initPromise = restoreAccount();
    return initPromise;
  }

  function revalidate() {
    return restoreAccount();
  }

  function applyBindingResult(res) {
    session = A.getSession();
    if (res.user) { A.updateUser(res.user); session = A.getSession(); }
    membership = res.membership || null;
    members = res.members || [];
    phase = "bound";
    conflictPending = null;
    lastError = null;
    lastMessage = "";
    syncing = true; // 让 apply 过程不触发上行
    applying = true;
    try {
      applying = false;
      syncing = false;
      networkStatus = "online";
      meta = {
        userId: session.user.id, familyId: res.family.id, familyName: res.family.name,
        role: res.role, displayName: (membership && membership.displayName) || session.user.name,
        memberId: (membership && membership.memberId) || "", joinedAt: (membership && membership.joinedAt) || "",
        familyRev: res.family.rev, updatedAt: res.family.updatedAt || "", lastSyncAt: new Date().toISOString(),
        baseSnapshot: canonicalState(res.state), lastConflicts: null,
      };
      saveMeta();
      applyServerState(res.state, res.members);
    } finally { applying = false; syncing = false; }
    emit();
  }

  function normalizeBindingError(err) {
    if (isNetworkErr(err)) {
      const e = new Error("无法连接云端，请检查网络或 Tailscale 后再试");
      e.code = "network";
      return e;
    }
    const e = new Error(A.friendlyError(err));
    e.code = err && err.code ? err.code : "";
    e.status = err && err.status ? err.status : 0;
    e.data = err && err.data ? err.data : null;
    return e;
  }

  async function createFamily(payload) {
    if (!A.getSession()) throw new Error("请先登录");
    if (bindingBusy) throw new Error("正在处理，请稍候");
    bindingBusy = true;
    try {
      await A.ensureFresh();
      session = A.getSession();
      const state = snapshotForOwner();
      const identity = payload && payload.identity === "dad" ? "dad" : "mom";
      const res = await A.request("/api/jieshou/family/create", {
        method: "POST",
        body: { name: payload && payload.name ? payload.name : "我们的家", displayName: payload && payload.displayName ? payload.displayName : "", identity: identity, state: state },
      });
      applyBindingResult(res);
      return { status: "synced", message: identity === "dad" ? "家庭已创建，你以爸爸身份成为家庭管理员" : "家庭已创建，本机记录已上传", family: res.family, role: res.role, isOwner: res.isOwner };
    } catch (err) { throw normalizeBindingError(err); }
    finally { bindingBusy = false; }
  }

  function snapshotForOwner() {
    return stripLocalOnly(S.get());
  }

  async function joinFamily(payload) {
    if (!A.getSession()) throw new Error("请先登录");
    if (bindingBusy) throw new Error("正在处理，请稍候");
    if (S.get().activeSession) throw new Error("本机有进行中的胎动计时，请先结束或放弃后再加入家庭");
    bindingBusy = true;
    try {
      await A.ensureFresh();
      const res = await A.request("/api/jieshou/family/join", {
        method: "POST",
        body: { code: (payload && payload.code) || "", displayName: (payload && payload.displayName) || "" },
      });
      applyBindingResult(res);
      return { status: "synced", message: "已加入家庭，已载入云端数据", family: res.family, role: res.role };
    } catch (err) { throw normalizeBindingError(err); }
    finally { bindingBusy = false; }
  }

  async function enterExistingFamily() {
    if (!A.getSession()) throw new Error("请先登录");
    if (!membership) throw new Error("当前账号还没有加入家庭");
    if (bindingBusy) throw new Error("正在处理，请稍候");
    bindingBusy = true;
    syncing = true; emit();
    try {
      await A.ensureFresh();
      session = A.getSession();
      const res = await A.request("/api/jieshou/sync?rev=-1");
      meta = {
        userId: session.user.id, familyId: res.family.id, familyName: res.family.name,
        role: res.role, displayName: membership.displayName || session.user.name,
        memberId: membership.memberId || "", joinedAt: membership.joinedAt || "",
        familyRev: res.family.rev, updatedAt: res.family.updatedAt || "", lastSyncAt: new Date().toISOString(),
        baseSnapshot: canonicalState(res.state), lastConflicts: null,
      };
      membership.role = res.role;
      if (res.identity) membership.identity = res.identity;
      if (res.isOwner !== undefined) membership.isOwner = !!res.isOwner;
      membership.roleLabel = ROLE_LABEL_HELPER(res.role) + (membership.isOwner && res.role !== "owner" ? " · 家庭管理员" : "");
      phase = "bound"; conflictPending = null; lastError = null; lastMessage = "";
      saveMeta();
      applyServerState(res.state, res.members);
      syncing = false; networkStatus = "online"; emit();
      return { status: "synced", message: "已用云端数据替换本机并进入家庭", family: res.family, role: res.role, isOwner: res.isOwner };
    } catch (err) {
      syncing = false;
      if (err && err.status === 403 && err.code === "no_membership") { membership = null; phase = "unbound"; }
      emit();
      throw normalizeBindingError(err);
    } finally { bindingBusy = false; }
  }

  async function switchIdentity(identity) {
    if (!A.getSession()) throw new Error("请先登录");
    if (!isBound()) throw new Error("请先绑定家庭");
    if (bindingBusy) throw new Error("正在处理，请稍候");
    const target = identity === "dad" ? "dad" : identity === "mom" ? "mom" : "";
    if (!target) throw new Error("请选择爸爸或妈妈身份");
    bindingBusy = true;
    syncing = true; emit();
    try {
      await A.ensureFresh();
      const res = await A.request("/api/jieshou/family/switch-identity", { method: "POST", body: { identity: target } });
      applyBindingResult(res);
      return { status: "synced", message: target === "dad" ? "已切换为爸爸身份" : "已切换为妈妈身份", role: res.role, isOwner: res.isOwner };
    } catch (err) {
      syncing = false;
      emit();
      throw normalizeBindingError(err);
    } finally { bindingBusy = false; }
  }

  function logout() {
    if (pushTimer) { window.clearTimeout(pushTimer); pushTimer = null; }
    A.logout();
    session = null; membership = null; members = []; phase = "local"; conflictPending = null;
    isAdmin = false; cachedInvites = [];
    syncing = false; lastError = null; lastMessage = "";
    emit();
  }

  /* ---------- 超级管理员：用户审批 ---------- */
  async function adminListUsers() {
    return await A.request("/api/jieshou/admin/users");
  }
  async function adminApproveUser(userId) {
    return await A.request("/api/jieshou/admin/users/approve", { method: "POST", body: { userId: userId } });
  }
  async function adminRevokeUser(userId) {
    return await A.request("/api/jieshou/admin/users/revoke", { method: "POST", body: { userId: userId } });
  }
  async function adminRejectUser(userId) {
    return await A.request("/api/jieshou/admin/users/reject", { method: "POST", body: { userId: userId } });
  }

  async function refreshFamily() {
    if (!isBound()) return { members: [], invites: [] };
    const membersRes = await A.request("/api/jieshou/members");
    members = membersRes.members || [];
    applyFamilyView();
    let invites = [];
    if (membership && (membership.isOwner || membership.role === "owner")) {
      try { invites = (await A.request("/api/jieshou/invites")).invites || []; } catch (err) { invites = cachedInvites || []; }
    }
    cachedInvites = invites;
    emit();
    return { members: members, invites: cachedInvites };
  }

  async function listInvites() {
    const res = await A.request("/api/jieshou/invites");
    cachedInvites = res.invites || [];
    return cachedInvites;
  }

  function getInvites() {
    return cachedInvites.slice();
  }

  async function createInvite(payload) {
    const res = await A.request("/api/jieshou/invites", { method: "POST", body: payload || {} });
    if (res && Array.isArray(res.invites)) cachedInvites = res.invites;
    return res;
  }

  async function revokeInvite(inviteId) {
    const res = await A.request("/api/jieshou/invites/revoke", { method: "POST", body: { inviteId: inviteId } });
    if (res && Array.isArray(res.invites)) cachedInvites = res.invites;
    return res;
  }

  async function removeMember(memberId) {
    const res = await A.request("/api/jieshou/members/remove", { method: "POST", body: { memberId: memberId } });
    members = res.members || [];
    applyFamilyView();
    emit();
    return res;
  }

  function getUiRole() {
    if (!membership) return "dad";
    if (membership.role === "owner") return "mom";
    if (membership.role === "co-caregiver") return "dad";
    return "viewer";
  }

  async function refreshInviteCode(invite) {
    // 仅用于展示倒计时/无副作用占位；邀请码本身由服务端生成
    return invite;
  }

  JS.sync = {
    META_KEY, POLL_MS, PUSH_DEBOUNCE_MS,
    init: init, revalidate: revalidate, syncNow: syncNow,
    onLocalChange: onLocalChange, isApplying: isApplying,
    getStatus: getStatus, getMetaView: getMetaView, getPendingConflict: getPendingConflict,
    getSession: function () { return session || A.getSession(); }, getUser: function () { return (session || A.getSession()) && (session || A.getSession()).user; },
    getMembership: function () { return membership; }, getMembers: function () { return members; },
    getRole: function () { return membership ? membership.role : ""; }, getUiRole: getUiRole,
    isBound: isBound, isViewer: function () { return !!(membership && membership.role === "viewer"); },
    isAdmin: function () { return !!isAdmin; },
    isManager: function () { return !!(isBound() && membership && (membership.isOwner || membership.role === "owner")); },
    adminListUsers: adminListUsers, adminApproveUser: adminApproveUser, adminRevokeUser: adminRevokeUser, adminRejectUser: adminRejectUser,
    createFamily: createFamily, joinFamily: joinFamily, enterExistingFamily: enterExistingFamily, switchIdentity: switchIdentity, logout: logout,
    refreshFamily: refreshFamily, listInvites: listInvites, getInvites: getInvites, createInvite: createInvite, revokeInvite: revokeInvite, removeMember: removeMember,
    resolveConflicts: resolveConflicts, merge3: merge3, describeConflict: describeConflict, deepEq: deepEq,
    _testing: { snapshot: snapshot, hasPendingLocalChanges: hasPendingLocalChanges, canonicalState: canonicalState },
  };
})();
