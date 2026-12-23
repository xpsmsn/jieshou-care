/**
 * 接手 · PocketBase 同步接口公共库（CommonJS）
 * 被 jieshou.pb.js 的各路由通过 require(__hooks + "/jieshou_lib.js") 共享。
 * PocketBase 0.43 的每个 handler 运行在隔离 VM 中，不能依赖闭包或文件内全局函数。
 */

// 不内置任何默认超管邮箱：部署时用环境变量 JIESHOU_SUPERADMIN_EMAILS 配置（逗号分隔可配多个）。
// 未配置时没有任何账号拥有超管权限，注册的普通账号都会停在“待批准”，请先配置再首次注册。
var DEFAULT_SUPERADMIN_EMAILS = "";

function superAdminEmails() {
  var raw = DEFAULT_SUPERADMIN_EMAILS;
  try {
    var envVal = $os.getenv("JIESHOU_SUPERADMIN_EMAILS");
    if (envVal) raw = envVal;
  } catch (err) { /* 使用默认超管邮箱 */ }
  return String(raw).split(",").map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return !!x; });
}

function isSuperAdminEmail(email) {
  var e = String(email || "").trim().toLowerCase();
  if (!e) return false;
  return superAdminEmails().indexOf(e) >= 0;
}

function isSuperAdminUser(user) {
  return !!(user && isSuperAdminEmail(user.email));
}

function userDto(rec) {
  return {
    id: String(rec.id),
    name: String(rec.getString("name") || ""),
    email: String(rec.getString("email") || ""),
    approved: rec.getBool("verified"),
    approvedAt: String(rec.getString("approved_at") || ""),
    created: String(rec.getString("created") || ""),
    isAdmin: isSuperAdminEmail(rec.getString("email")),
  };
}

var ROLE_LABEL = {
  owner: "妈妈（数据所有者）",
  "co-caregiver": "爸爸（共同照护者）",
  viewer: "祖辈（只读）",
  temporary: "月嫂（临时照护）",
};

var MEMBER_COLORS = {
  owner: "accent",
  "co-caregiver": "green",
  viewer: "blue",
  temporary: "purple",
};

function nowIso() { return new Date().toISOString(); }

function text(value) {
  return value === undefined || value === null ? "" : String(value);
}

function clean(value, max) {
  var s = text(value).trim();
  return s.length > max ? s.slice(0, max) : s;
}

function plain(value) {
  if (value === undefined || value === null) return null;
  try { return JSON.parse(JSON.stringify(value)); } catch (err) { return null; }
}

function clone(value) {
  var p = plain(value);
  return p === null ? null : p;
}

function bodyOf(e) {
  var info = e.requestInfo();
  var raw = info && info.body ? info.body : {};
  var out = {};
  try {
    var keys = Object.keys(raw);
    for (var i = 0; i < keys.length; i++) out[keys[i]] = raw[keys[i]];
  } catch (err) { /* ignore */ }
  return out;
}

function queryOf(e) {
  var info = e.requestInfo();
  var q = info && info.query ? info.query : {};
  return {
    get: function (key) {
      var v;
      try { v = q[key]; } catch (err) { v = undefined; }
      if (v === undefined && q && typeof q.get === "function") {
        try { v = q.get(key); } catch (err2) { v = undefined; }
      }
      if (Array.isArray(v)) return v[0];
      return v === undefined || v === null ? "" : String(v);
    },
  };
}

function userOf(e) {
  var a = e.auth;
  if (!a) return null;
  var email = "";
  try { email = String(a.email()); } catch (err) { email = String(a.getString("email")); }
  return { id: String(a.id), email: email, name: String(a.getString("name") || "") };
}

function fail(e, status, code, message) {
  return e.json(status, { code: code, message: message });
}

function handleError(e, label, err) {
  var msg = err && err.stack ? err.stack : String(err);
  try { console.log("[jieshou] " + label + ": " + msg); } catch (logErr) { /* ignore */ }
  return e.json(500, { code: "server_error", message: "服务暂时不可用，请稍后重试" });
}

function findMembership(userId) {
  try {
    return $app.findFirstRecordByFilter("family_members", "user = {:user}", { user: userId });
  } catch (err) { return null; }
}

function findFamily(familyId) {
  try { return $app.findRecordById("families", familyId); } catch (err) { return null; }
}

function findInviteByCode(code) {
  try {
    return $app.findFirstRecordByFilter("family_invites", "code = {:code}", { code: code });
  } catch (err) { return null; }
}

function findInviteById(id) {
  try { return $app.findRecordById("family_invites", id); } catch (err) { return null; }
}

function findMemberById(id) {
  try { return $app.findRecordById("family_members", id); } catch (err) { return null; }
}

function snapshotOf(rec) {
  var v = null;
  try { v = rec.get("snapshot"); } catch (err) { v = null; }
  if (!v) return {};
  if (typeof v === "string") {
    try { return JSON.parse(v); } catch (err) { return {}; }
  }
  var p = plain(v);
  return p && typeof p === "object" ? p : {};
}

function familyDto(fam) {
  return {
    id: String(fam.id),
    name: String(fam.getString("name")),
    rev: fam.getInt("rev"),
    updatedAt: String(fam.getString("rev_at") || ""),
  };
}

/**
 * 家庭成员有两类信息：
 * - identity 身份：mom（妈妈/数据所有者）| dad（爸爸）| viewer（祖辈）| helper（月嫂）
 * - is_owner 家庭管理员：可邀请/移除成员；创建者自动为管理员，即使身份是爸爸
 * 旧数据没有这两个字段时按 role 兼容推断。数据权限始终看身份，不看家庭管理员标记。
 */
function memberIdentity(rec) {
  var v = "";
  try { v = String(rec.getString("identity") || ""); } catch (err) { v = ""; }
  if (v === "mom" || v === "dad" || v === "viewer" || v === "helper") return v;
  var role = String(rec.getString("role"));
  if (role === "owner") return "mom";
  if (role === "co-caregiver") return "dad";
  if (role === "viewer") return "viewer";
  return "helper";
}

function dataRoleOf(rec) {
  var id = memberIdentity(rec);
  if (id === "mom") return "owner";
  if (id === "dad") return "co-caregiver";
  if (id === "viewer") return "viewer";
  return "temporary";
}

function isFamilyOwner(rec) {
  if (!rec) return false;
  try { if (String(rec.getString("role")) === "owner") return true; } catch (err) { /* ignore */ }
  try { return !!rec.getBool("is_owner"); } catch (err) { return false; }
}

function roleLabelOf(role, isOwner) {
  var label = ROLE_LABEL[role] || role;
  if (isOwner && role === "co-caregiver") label += " · 家庭管理员";
  return label;
}

function memberDto(rec) {
  var role = dataRoleOf(rec);
  var owner = isFamilyOwner(rec);
  return {
    id: String(rec.id),
    userId: String(rec.getString("user")),
    displayName: String(rec.getString("display_name") || "家庭成员"),
    role: role,
    roleLabel: roleLabelOf(role, owner),
    identity: memberIdentity(rec),
    isOwner: owner,
    joinedAt: String(rec.getString("joined_at") || ""),
  };
}

function membershipDto(member, fam) {
  var role = dataRoleOf(member);
  var owner = isFamilyOwner(member);
  return {
    memberId: String(member.id),
    familyId: String(fam.id),
    familyName: String(fam.getString("name")),
    role: role,
    roleLabel: roleLabelOf(role, owner),
    identity: memberIdentity(member),
    isOwner: owner,
    displayName: String(member.getString("display_name") || ""),
    joinedAt: String(member.getString("joined_at") || ""),
  };
}

function listMembers(familyId) {
  var list = [];
  try {
    var recs = $app.findRecordsByFilter("family_members", "family = {:family}", "joined_at", 200, 0, { family: familyId });
    for (var i = 0; i < recs.length; i++) list.push(memberDto(recs[i]));
  } catch (err) { /* none */ }
  return list;
}

function inviteDto(rec) {
  var role = String(rec.getString("role"));
  return {
    id: String(rec.id),
    code: String(rec.getString("code")),
    role: role,
    roleLabel: ROLE_LABEL[role] || role,
    status: String(rec.getString("status") || "active"),
    expiresAt: String(rec.getString("expires_at") || ""),
    note: String(rec.getString("note") || ""),
    createdAt: String(rec.getString("created") || ""),
  };
}

function listInvites(familyId) {
  var out = [];
  var now = Date.now();
  try {
    var recs = $app.findRecordsByFilter("family_invites", "family = {:family} && status = \"active\"", "-expires_at", 50, 0, { family: familyId });
    for (var i = 0; i < recs.length; i++) {
      var dto = inviteDto(recs[i]);
      if (dto.expiresAt && Date.parse(dto.expiresAt) <= now) continue;
      out.push(dto);
    }
    out.sort(function (a, b) { return (a.createdAt || "") < (b.createdAt || "") ? 1 : -1; });
  } catch (err) { /* none */ }
  return out;
}

function isExpired(iso) {
  if (!iso) return true;
  var t = Date.parse(iso);
  return !(t > Date.now());
}

function randomCode() {
  var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var out = "";
  for (var i = 0; i < 8; i++) out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  return out;
}

function uniqueCode() {
  for (var i = 0; i < 12; i++) {
    var code = randomCode();
    if (!findInviteByCode(code)) return code;
  }
  return randomCode() + String(Date.now()).slice(-2);
}

/**
 * 非妈妈账号永远看不到妈妈的营养 / 用药 / 症状 / 未共享心情；返回前做字段级脱敏。
 */
// 读取前按数据角色脱敏：妈妈与爸爸（家长）都可查看同一份完整家庭记录；祖辈/临时照护只读摘要与照护字段
function redactForRole(snapshot, role) {
  var out = clone(snapshot) || {};
  delete out.activeSession;
  delete out.family;
  delete out.theme;
  delete out.demoSeed;
  out.version = 4;
  if (role !== "owner" && role !== "co-caregiver") {
    out.nutritionLogs = [];
    out.mealLogs = [];
    out.medPlans = [];
    out.medLogs = [];
    out.symptoms = [];
    out.prenatalMoods = (out.prenatalMoods || []).filter(function (x) { return x && x.shared; });
    out.momLogs = (out.momLogs || []).filter(function (x) { return x && x.shared; });
  }
  return out;
}

/**
 * 写入前的服务端字段级权限：
 * - owner：可写全部（去掉本机字段 activeSession / family / theme）
 * - co-caregiver（爸爸）：与妈妈一致，可读写完整家庭快照（含营养、症状、心情与恢复打卡）
 * - temporary：仅宝宝照护与成长记录
 * - viewer：只读（调用方已拒绝）
 */
function sanitizeIncoming(existing, incoming, role, isOwner) {
  var src = clone(incoming) || {};
  var base = clone(existing) || {};
  delete src.activeSession;
  delete src.family;
  delete src.theme;
  delete src.demoSeed;
  src.version = 4;

  // 妈妈（owner）与爸爸（co-caregiver）同权：都基于完整快照读写；祖辈/临时照护仍受限
  if (role === "owner" || role === "co-caregiver") return src;

  var out = clone(base) || {};
  out.version = 4;
  out.activeSession = undefined;
  out.family = undefined;
  out.theme = undefined;

  var shared = role === "temporary"
    ? ["newbornEvents", "growths", "milestones"]
    : ["stage", "recordsTab", "appointments", "visits", "sessions", "contractions", "vitals", "hospitalBag",
       "birthInfo", "newbornEvents", "handoff", "vaccines", "growths", "milestones", "todayTasks", "tasks"];

  for (var i = 0; i < shared.length; i++) {
    var k = shared[i];
    if (src[k] !== undefined) out[k] = clone(src[k]);
  }

  if (role === "co-caregiver") {
    if (src.profile && typeof src.profile === "object") {
      out.profile = clone(base.profile) || {};
      if (src.profile.babyBirthDate !== undefined) out.profile.babyBirthDate = src.profile.babyBirthDate;
      if (src.profile.nextCheckup !== undefined) out.profile.nextCheckup = clone(src.profile.nextCheckup);
    }
    if (src.settings && typeof src.settings === "object") {
      out.settings = clone(base.settings) || {};
      var notifyKeys = ["notifyHandoff", "notifyAlert", "notifyDigest"];
      for (var n = 0; n < notifyKeys.length; n++) {
        var nk = notifyKeys[n];
        if (src.settings[nk] !== undefined) out.settings[nk] = !!src.settings[nk];
      }
      // 家庭管理员（例如爸爸创建家庭）也可编辑家庭档案与胎动提醒；仍不能读写妈妈私有健康记录
      if (isOwner) {
        if (src.profile && typeof src.profile === "object") out.profile = clone(src.profile);
        if (src.settings.reminderEnabled !== undefined) out.settings.reminderEnabled = !!src.settings.reminderEnabled;
        if (src.settings.reminderTime !== undefined) out.settings.reminderTime = String(src.settings.reminderTime);
      }
    } else if (isOwner && src.profile && typeof src.profile === "object") {
      out.profile = clone(src.profile);
    }
  }
  return out;
}

function syncPayload(fam, member, includeState) {
  var role = dataRoleOf(member);
  var owner = isFamilyOwner(member);
  var out = {
    family: familyDto(fam),
    role: role,
    roleLabel: roleLabelOf(role, owner),
    identity: memberIdentity(member),
    isOwner: owner,
    members: listMembers(String(fam.id)),
  };
  if (includeState) out.state = redactForRole(snapshotOf(fam), role);
  return out;
}

function requireActiveUser(e) {
  var user = userOf(e);
  if (!user) return { error: true, status: 401, code: "unauthorized", message: "请先登录" };
  var ok = false;
  try { ok = e.auth ? e.auth.getBool("verified") : false; } catch (err) { ok = false; }
  if (!ok) return { error: true, status: 403, code: "account_suspended", message: "账号尚未通过管理员批准或已被停用" };
  return { user: user };
}

function requireSuperAdmin(e) {
  var ctx = requireActiveUser(e);
  if (ctx.error) return ctx;
  if (!isSuperAdminEmail(ctx.user.email)) {
    return { error: true, status: 403, code: "admin_only", message: "仅超级管理员可操作" };
  }
  ctx.isAdmin = true;
  return ctx;
}

function requireMember(e) {
  var active = requireActiveUser(e);
  if (active.error) return active;
  var user = active.user;
  var member = findMembership(user.id);
  if (!member) return { error: true, status: 403, code: "no_membership", message: "当前账号还没有绑定家庭" };
  var fam = findFamily(String(member.getString("family")));
  if (!fam) return { error: true, status: 403, code: "no_membership", message: "家庭不存在或已被移除" };
  return {
    user: user, member: member, fam: fam,
    role: dataRoleOf(member), identity: memberIdentity(member), isOwner: isFamilyOwner(member),
  };
}

module.exports = {
  ROLE_LABEL: ROLE_LABEL,
  MEMBER_COLORS: MEMBER_COLORS,
  nowIso: nowIso,
  text: text,
  clean: clean,
  plain: plain,
  clone: clone,
  bodyOf: bodyOf,
  queryOf: queryOf,
  userOf: userOf,
  fail: fail,
  handleError: handleError,
  findMembership: findMembership,
  findFamily: findFamily,
  findInviteByCode: findInviteByCode,
  findInviteById: findInviteById,
  findMemberById: findMemberById,
  snapshotOf: snapshotOf,
  familyDto: familyDto,
  memberDto: memberDto,
  membershipDto: membershipDto,
  listMembers: listMembers,
  inviteDto: inviteDto,
  listInvites: listInvites,
  isExpired: isExpired,
  uniqueCode: uniqueCode,
  redactForRole: redactForRole,
  sanitizeIncoming: sanitizeIncoming,
  syncPayload: syncPayload,
  requireMember: requireMember,
  requireActiveUser: requireActiveUser,
  requireSuperAdmin: requireSuperAdmin,
  isSuperAdminEmail: isSuperAdminEmail,
  isSuperAdminUser: isSuperAdminUser,
  userDto: userDto,
  memberIdentity: memberIdentity,
  dataRoleOf: dataRoleOf,
  isFamilyOwner: isFamilyOwner,
  roleLabelOf: roleLabelOf,
};
