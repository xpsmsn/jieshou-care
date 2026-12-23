/// <reference path="../pb_data/types.d.ts" />
/**
 * 接手 · 账号家庭绑定与多设备同步自定义接口（PocketBase 0.43 JSVM）
 *
 * 重要（PocketBase 0.43 JSVM 约束）：
 * - hooks 文件必须使用 .pb.js 后缀才会被加载；
 * - routerAdd 的 handler 运行在隔离 VM 中，不能使用文件闭包/全局 helper；
 *   所以每个 handler 内部 require(__hooks + "/jieshou_lib.js") 获取共享工具；
 * - 公共库放在同目录 jieshou_lib.js（普通 CommonJS，不会被当成 hook 加载）。
 *
 * 基础认证：PocketBase 内置 users 集合。
 *   POST /api/collections/users/records                 注册
 *   POST /api/collections/users/auth-with-password      登录
 *   POST /api/collections/users/auth-refresh            刷新 token
 * 本文件提供（全部要求 users 登录态，Authorization: <token>）：
 *   GET  /api/jieshou/me
 *   POST /api/jieshou/family/create
 *   POST /api/jieshou/family/join
 *   GET  /api/jieshou/sync?rev=<knownRev>
 *   POST /api/jieshou/sync   { baseRev, state }
 *   GET  /api/jieshou/members
 *   POST /api/jieshou/members/remove { memberId }
 *   GET  /api/jieshou/invites
 *   POST /api/jieshou/invites { role, hours, note }
 *   POST /api/jieshou/invites/revoke { inviteId }
 *
 * 集合 families / family_members / family_invites 的 API Rules 全部为空，客户端不可直连，只能经本文件接口访问。
 */

/* 公共库：同目录 jieshou_lib.js，通过 require(__hooks + "/jieshou_lib.js") 在每个 handler 内加载。 */

/* =========================================================
   GET /api/jieshou/me
   ========================================================= */
routerAdd("GET", "/api/jieshou/me", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var active = L.requireActiveUser(e);
    if (active.error) return L.fail(e, active.status, active.code, active.message);
    var user = active.user;
    var isAdmin = L.isSuperAdminEmail(user.email);
    var member = L.findMembership(user.id);
    if (!member) return e.json(200, { user: user, membership: null, isAdmin: isAdmin });
    var fam = L.findFamily(String(member.getString("family")));
    if (!fam) return e.json(200, { user: user, membership: null, isAdmin: isAdmin });
    return e.json(200, { user: user, membership: L.membershipDto(member, fam), isAdmin: isAdmin });
  } catch (err) { return L.handleError(e, "GET /api/jieshou/me", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   POST /api/jieshou/family/create  { name, displayName, state }
   ========================================================= */
routerAdd("POST", "/api/jieshou/family/create", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var active = L.requireActiveUser(e);
    if (active.error) return L.fail(e, active.status, active.code, active.message);
    var user = active.user;
    var body = L.bodyOf(e);
    if (L.findMembership(user.id)) {
      return L.fail(e, 409, "already_in_family", "此账号已绑定一个家庭，不能重复创建");
    }
    var name = L.clean(body.name, 40) || "我们的家";
    var identity = body.identity === "dad" ? "dad" : "mom";
    var displayName = L.clean(body.displayName, 20) || L.clean(user.name, 20) || (identity === "dad" ? "爸爸" : "妈妈");
    var incoming = L.plain(body.state);
    if (!incoming || typeof incoming !== "object") return L.fail(e, 400, "missing_state", "缺少本机数据");
    var rawSize = JSON.stringify(incoming).length;
    if (rawSize > 1500000) return L.fail(e, 413, "state_too_large", "本机数据过大，请先导出备份后再绑定");

    var cleanState = L.sanitizeIncoming({}, incoming, "owner");
    var out = null;
    $app.runInTransaction(function (txApp) {
      var famCol = txApp.findCollectionByNameOrId("families");
      var fam = new Record(famCol);
      fam.set("name", name);
      fam.set("owner", user.id);
      fam.set("snapshot", JSON.stringify(cleanState));
      fam.set("rev", 1);
      fam.set("updated_by", user.id);
      fam.set("rev_at", L.nowIso());
      txApp.save(fam);

      var memCol = txApp.findCollectionByNameOrId("family_members");
      var mem = new Record(memCol);
      mem.set("family", fam.id);
      mem.set("user", user.id);
      mem.set("role", identity === "dad" ? "co-caregiver" : "owner");
      mem.set("identity", identity);
      mem.set("is_owner", true);
      mem.set("display_name", displayName);
      mem.set("joined_at", L.nowIso());
      txApp.save(mem);
      out = { familyId: String(fam.id), memberId: String(mem.id) };
    });

    var fam2 = L.findFamily(out.familyId);
    var mem2 = L.findMemberById(out.memberId);
    var payload = L.syncPayload(fam2, mem2, true);
    payload.user = user;
    payload.membership = L.membershipDto(mem2, fam2);
    return e.json(200, payload);
  } catch (err) { return L.handleError(e, "POST /api/jieshou/family/create", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   POST /api/jieshou/family/join  { code, displayName }
   ========================================================= */
routerAdd("POST", "/api/jieshou/family/join", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var active = L.requireActiveUser(e);
    if (active.error) return L.fail(e, active.status, active.code, active.message);
    var user = active.user;
    var body = L.bodyOf(e);
    var existing = L.findMembership(user.id);
    if (existing) {
      var oldFam = L.findFamily(String(existing.getString("family")));
      return e.json(409, {
        code: "already_in_family",
        message: "此账号已绑定家庭「" + (oldFam ? String(oldFam.getString("name")) : "") + "」，请在账号页进入已有家庭",
        family: oldFam ? L.familyDto(oldFam) : null,
        role: L.dataRoleOf(existing),
        identity: L.memberIdentity(existing),
        isOwner: L.isFamilyOwner(existing),
      });
    }
    var code = L.text(body.code).trim().toUpperCase().replace(/\s+/g, "");
    if (code.length < 6 || code.length > 12) return L.fail(e, 400, "invalid_invite", "请输入 8 位邀请码");
    var invite = L.findInviteByCode(code);
    if (!invite) return L.fail(e, 400, "invalid_invite", "邀请码不存在，请向家人确认");
    if (String(invite.getString("status")) !== "active") return L.fail(e, 400, "invite_used", "这个邀请码已被使用或已失效");
    if (L.isExpired(String(invite.getString("expires_at") || ""))) return L.fail(e, 400, "invite_expired", "邀请码已过期，请让家人在“协作 → 邀请 / 管理”里重新生成");
    var famId = String(invite.getString("family"));
    var fam = L.findFamily(famId);
    if (!fam) return L.fail(e, 404, "family_missing", "家庭不存在");
    var role = String(invite.getString("role"));
    if (["owner", "co-caregiver", "viewer", "temporary"].indexOf(role) < 0) return L.fail(e, 400, "invalid_invite_role", "邀请码角色无效");
    var displayName = L.clean(body.displayName, 20) || L.clean(user.name, 20) || (role === "viewer" ? "祖辈" : role === "owner" ? "妈妈" : "家人");

    var out = null;
    $app.runInTransaction(function (txApp) {
      var inv = txApp.findRecordById("family_invites", invite.id);
      if (String(inv.getString("status")) !== "active") { out = { err: "invite_used" }; return; }
      inv.set("status", "used");
      inv.set("used_by", user.id);
      inv.set("used_at", L.nowIso());
      txApp.save(inv);

      var memCol = txApp.findCollectionByNameOrId("family_members");
      var mem = new Record(memCol);
      var memberRole = role === "owner" ? "owner" : role === "co-caregiver" ? "co-caregiver" : role === "viewer" ? "viewer" : "temporary";
      var memberIdentity = role === "owner" ? "mom" : role === "co-caregiver" ? "dad" : role === "viewer" ? "viewer" : "helper";
      mem.set("family", famId);
      mem.set("user", user.id);
      mem.set("role", memberRole);
      mem.set("identity", memberIdentity);
      mem.set("is_owner", role === "owner");
      mem.set("display_name", displayName);
      mem.set("joined_at", L.nowIso());
      txApp.save(mem);
      out = { familyId: famId, memberId: String(mem.id), inviteId: String(inv.id) };
    });
    if (out && out.err) return L.fail(e, 409, out.err, "这个邀请码刚刚已被使用，请让家人重新生成");

    var fam2 = L.findFamily(out.familyId);
    var mem2 = L.findMemberById(out.memberId);
    var payload = L.syncPayload(fam2, mem2, true);
    payload.user = user;
    payload.membership = L.membershipDto(mem2, fam2);
    payload.inviteId = out.inviteId;
    return e.json(200, payload);
  } catch (err) { return L.handleError(e, "POST /api/jieshou/family/join", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   GET /api/jieshou/sync?rev=<knownRev>
   ========================================================= */
routerAdd("GET", "/api/jieshou/sync", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    var known = L.queryOf(e).get("rev");
    var fam = ctx.fam;
    var rev = fam.getInt("rev");
    if (known !== "" && String(known) === String(rev)) {
      return e.json(200, {
        unchanged: true,
        family: L.familyDto(fam),
        role: ctx.role,
        roleLabel: L.roleLabelOf(ctx.role, ctx.isOwner),
        identity: ctx.identity,
        isOwner: ctx.isOwner,
        members: L.listMembers(String(fam.id)),
      });
    }
    var payload = L.syncPayload(fam, ctx.member, true);
    payload.unchanged = false;
    return e.json(200, payload);
  } catch (err) { return L.handleError(e, "GET /api/jieshou/sync", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   POST /api/jieshou/sync  { baseRev, state }
   乐观锁：baseRev 必须等于云端当前 rev，否则 409 + 云端最新状态，由客户端三方合并后重试
   ========================================================= */
routerAdd("POST", "/api/jieshou/sync", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    if (ctx.role === "viewer") {
      return L.fail(e, 403, "read_only", "只读成员不能修改家庭数据");
    }
    var body = L.bodyOf(e);
    var incoming = L.plain(body.state);
    if (!incoming || typeof incoming !== "object") return L.fail(e, 400, "missing_state", "缺少同步数据");
    var rawSize = JSON.stringify(incoming).length;
    if (rawSize > 1500000) return L.fail(e, 413, "state_too_large", "同步数据过大（上限约 1.5MB）");
    var baseRev = Number(body.baseRev);
    if (!isFinite(baseRev) || baseRev < 0) return L.fail(e, 400, "invalid_base_rev", "baseRev 参数无效");

    var outcome = null;
    $app.runInTransaction(function (txApp) {
      var f = txApp.findRecordById("families", String(ctx.fam.id));
      var cur = f.getInt("rev");
      if (cur !== Math.floor(baseRev)) {
        outcome = { conflict: true, rev: cur, snapshot: L.snapshotOf(f), revAt: String(f.getString("rev_at") || "") };
        return;
      }
      var existing = L.snapshotOf(f);
      var cleanState = L.sanitizeIncoming(existing, incoming, ctx.role, ctx.isOwner);
      f.set("snapshot", JSON.stringify(cleanState));
      f.set("rev", cur + 1);
      f.set("updated_by", ctx.user.id);
      f.set("rev_at", L.nowIso());
      txApp.save(f);
      outcome = { conflict: false, rev: cur + 1 };
    });

    if (outcome.conflict) {
      return e.json(409, {
        code: "rev_conflict",
        conflict: true,
        message: "云端已有新版本，需要先合并",
        family: { id: String(ctx.fam.id), name: String(ctx.fam.getString("name")), rev: outcome.rev, updatedAt: outcome.revAt },
        role: ctx.role,
        roleLabel: L.roleLabelOf(ctx.role, ctx.isOwner),
        identity: ctx.identity,
        isOwner: ctx.isOwner,
        members: L.listMembers(String(ctx.fam.id)),
        state: L.redactForRole(outcome.snapshot || {}, ctx.role),
      });
    }

    var fam2 = L.findFamily(String(ctx.fam.id));
    var mem2 = L.findMemberById(String(ctx.member.id)) || ctx.member;
    var payload = L.syncPayload(fam2, mem2, true);
    payload.unchanged = false;
    return e.json(200, payload);
  } catch (err) { return L.handleError(e, "POST /api/jieshou/sync", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   GET /api/jieshou/members
   ========================================================= */
routerAdd("GET", "/api/jieshou/members", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    return e.json(200, {
      family: L.familyDto(ctx.fam),
      role: ctx.role,
      roleLabel: L.roleLabelOf(ctx.role, ctx.isOwner),
      identity: ctx.identity,
      isOwner: ctx.isOwner,
      members: L.listMembers(String(ctx.fam.id)),
    });
  } catch (err) { return L.handleError(e, "GET /api/jieshou/members", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   POST /api/jieshou/members/remove  { memberId }
   ========================================================= */
routerAdd("POST", "/api/jieshou/members/remove", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    if (!ctx.isOwner) return L.fail(e, 403, "owner_only", "仅家庭管理员或妈妈可以移除家庭成员");
    var body = L.bodyOf(e);
    var target = L.findMemberById(L.clean(body.memberId, 40));
    if (!target || String(target.getString("family")) !== String(ctx.fam.id)) {
      return L.fail(e, 404, "member_not_found", "成员不存在或不在当前家庭");
    }
    if (L.isFamilyOwner(target) || String(target.getString("role")) === "owner") return L.fail(e, 400, "cannot_remove_owner", "不能移除家庭管理员或妈妈账号");
    $app.delete(target);
    return e.json(200, { ok: true, members: L.listMembers(String(ctx.fam.id)) });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/members/remove", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   GET /api/jieshou/invites
   ========================================================= */
routerAdd("GET", "/api/jieshou/invites", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    if (!ctx.isOwner) return L.fail(e, 403, "owner_only", "仅家庭管理员或妈妈可以查看邀请码");
    return e.json(200, { invites: L.listInvites(String(ctx.fam.id)), family: L.familyDto(ctx.fam) });
  } catch (err) { return L.handleError(e, "GET /api/jieshou/invites", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   POST /api/jieshou/invites  { role: "co-caregiver" | "viewer", hours, note }
   ========================================================= */
routerAdd("POST", "/api/jieshou/invites", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    if (!ctx.isOwner) return L.fail(e, 403, "owner_only", "仅家庭管理员或妈妈可以邀请家庭成员");
    var body = L.bodyOf(e);
    var role = L.text(body.role);
    if (["owner", "co-caregiver", "viewer"].indexOf(role) < 0) return L.fail(e, 400, "invalid_role", "邀请角色只支持妈妈、共同照护者或祖辈只读");
    var hours = Math.round(Number(body.hours) || 168);
    if (!isFinite(hours) || hours < 1) hours = 1;
    if (hours > 720) hours = 720;
    var expiresAt = new Date(Date.now() + hours * 3600000).toISOString();
    var code = L.uniqueCode();
    var col = $app.findCollectionByNameOrId("family_invites");
    var inv = new Record(col);
    inv.set("family", String(ctx.fam.id));
    inv.set("code", code);
    inv.set("role", role);
    inv.set("created_by", ctx.user.id);
    inv.set("expires_at", expiresAt);
    inv.set("status", "active");
    inv.set("note", L.clean(body.note, 60));
    $app.save(inv);
    return e.json(200, { invite: L.inviteDto(inv), invites: L.listInvites(String(ctx.fam.id)) });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/invites", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   POST /api/jieshou/invites/revoke  { inviteId }
   ========================================================= */
routerAdd("POST", "/api/jieshou/invites/revoke", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    if (!ctx.isOwner) return L.fail(e, 403, "owner_only", "仅家庭管理员或妈妈可以作废邀请码");
    var body = L.bodyOf(e);
    var inv = L.findInviteById(L.clean(body.inviteId, 40));
    if (!inv || String(inv.getString("family")) !== String(ctx.fam.id)) return L.fail(e, 404, "invite_not_found", "邀请码不存在");
    if (String(inv.getString("status")) === "used") return L.fail(e, 400, "invite_used", "已使用的邀请码不能作废");
    inv.set("status", "revoked");
    $app.save(inv);
    return e.json(200, { ok: true, invites: L.listInvites(String(ctx.fam.id)) });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/invites/revoke", err); }
}, $apis.requireAuth("users"));

/* =========================================================
   内部准入：注册（需超管批准）/ 登录（校验批准状态）
   超管邮箱由环境变量 JIESHOU_SUPERADMIN_EMAILS 配置（默认空，不内置任何邮箱）
   ========================================================= */
routerAdd("POST", "/api/jieshou/account/register", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var body = L.bodyOf(e);
    var name = L.clean(body.name, 20);
    var email = L.clean(body.email, 120).toLowerCase();
    var pwd = String(body.password || "");
    var pwd2 = body.passwordConfirm === undefined ? pwd : String(body.passwordConfirm);
    if (!name) return L.fail(e, 400, "invalid_name", "请填写你的称呼");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return L.fail(e, 400, "invalid_email", "请输入有效的邮箱地址");
    if (pwd.length < 8) return L.fail(e, 400, "invalid_password", "密码至少 8 位");
    if (pwd !== pwd2) return L.fail(e, 400, "password_mismatch", "两次输入的密码不一致");
    var existing = null;
    try { existing = $app.findAuthRecordByEmail("users", email); } catch (err) { existing = null; }
    if (existing) return L.fail(e, 409, "email_exists", "这个邮箱已经注册过，请直接登录");
    var isAdmin = L.isSuperAdminEmail(email);
    var col = $app.findCollectionByNameOrId("users");
    var rec = new Record(col);
    rec.set("email", email);
    rec.set("emailVisibility", false);
    rec.set("name", name);
    rec.set("verified", isAdmin);
    rec.set("approved_at", isAdmin ? L.nowIso() : "");
    rec.setPassword(pwd);
    $app.save(rec);
    return e.json(200, {
      approved: isAdmin,
      pending: !isAdmin,
      isAdmin: isAdmin,
      user: { id: String(rec.id), email: email, name: name },
      message: isAdmin ? "超级管理员账号已创建并自动通过" : "注册已提交，等待超级管理员批准",
    });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/account/register", err); }
});

routerAdd("POST", "/api/jieshou/account/login", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var body = L.bodyOf(e);
    var email = L.clean(body.email, 120).toLowerCase();
    var pwd = String(body.password || "");
    if (!email || !pwd) return L.fail(e, 400, "invalid_credentials", "请输入邮箱和密码");
    var rec = null;
    try { rec = $app.findAuthRecordByEmail("users", email); } catch (err) { rec = null; }
    if (!rec || !rec.validatePassword(pwd)) return L.fail(e, 400, "invalid_credentials", "邮箱或密码不正确，请重新输入");
    if (!rec.getBool("verified")) {
      if (String(rec.getString("approved_at") || "")) {
        return L.fail(e, 403, "account_suspended", "账号已被管理员停用，请联系管理员恢复访问");
      }
      return L.fail(e, 403, "pending_approval", "注册已提交，请等待管理员批准后再登录");
    }
    var token = rec.newAuthToken();
    return e.json(200, {
      token: String(token),
      record: { id: String(rec.id), email: String(rec.email()), name: String(rec.getString("name") || ""), isAdmin: L.isSuperAdminEmail(rec.getString("email")) },
    });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/account/login", err); }
});

/* =========================================================
   内部管理（仅超级管理员）
   ========================================================= */
routerAdd("GET", "/api/jieshou/admin/users", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireSuperAdmin(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    var recs = $app.findAllRecords("users") || [];
    var users = [];
    for (var i = 0; i < recs.length; i++) users.push(L.userDto(recs[i]));
    users.sort(function (a, b) { return (a.created || "") < (b.created || "") ? 1 : -1; });
    return e.json(200, { users: users, adminEmail: ctx.user.email });
  } catch (err) { return L.handleError(e, "GET /api/jieshou/admin/users", err); }
});

routerAdd("POST", "/api/jieshou/admin/users/approve", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireSuperAdmin(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    var body = L.bodyOf(e);
    var target = null;
    try { target = $app.findRecordById("users", L.clean(body.userId, 40)); } catch (err) { target = null; }
    if (!target) return L.fail(e, 404, "user_not_found", "账号不存在");
    if (!target.getBool("verified")) {
      target.set("verified", true);
      if (!String(target.getString("approved_at") || "")) target.set("approved_at", L.nowIso());
      $app.save(target);
    }
    return e.json(200, { ok: true, user: L.userDto(target) });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/admin/users/approve", err); }
});

routerAdd("POST", "/api/jieshou/admin/users/revoke", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireSuperAdmin(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    var body = L.bodyOf(e);
    var target = null;
    try { target = $app.findRecordById("users", L.clean(body.userId, 40)); } catch (err) { target = null; }
    if (!target) return L.fail(e, 404, "user_not_found", "账号不存在");
    if (L.isSuperAdminEmail(target.getString("email"))) return L.fail(e, 400, "cannot_revoke_admin", "不能停用超级管理员账号");
    if (target.getBool("verified")) {
      target.set("verified", false);
      $app.save(target);
    }
    return e.json(200, { ok: true, user: L.userDto(target) });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/admin/users/revoke", err); }
});

routerAdd("POST", "/api/jieshou/admin/users/reject", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireSuperAdmin(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    var body = L.bodyOf(e);
    var target = null;
    try { target = $app.findRecordById("users", L.clean(body.userId, 40)); } catch (err) { target = null; }
    if (!target) return L.fail(e, 404, "user_not_found", "账号不存在");
    if (L.isSuperAdminEmail(target.getString("email"))) return L.fail(e, 400, "cannot_reject_admin", "不能删除超级管理员账号");
    if (target.getBool("verified")) return L.fail(e, 400, "must_revoke_first", "请先停用该账号，再删除");
    $app.delete(target);
    return e.json(200, { ok: true });
  } catch (err) { return L.handleError(e, "POST /api/jieshou/admin/users/reject", err); }
});

/* =========================================================
   POST /api/jieshou/family/switch-identity  { identity: "mom" | "dad" }
   仅家庭管理员可为自己的家庭身份在妈妈/爸爸间切换；一个家庭最多一位妈妈（数据所有者）
   ========================================================= */
routerAdd("POST", "/api/jieshou/family/switch-identity", function (e) {
  var L = require(__hooks + "/jieshou_lib.js");
  try {
    var ctx = L.requireMember(e);
    if (ctx.error) return L.fail(e, ctx.status, ctx.code, ctx.message);
    if (!ctx.isOwner) return L.fail(e, 403, "owner_only", "仅家庭管理员可以切换自己的身份");
    var body = L.bodyOf(e);
    var target = body.identity === "dad" ? "dad" : body.identity === "mom" ? "mom" : "";
    if (!target) return L.fail(e, 400, "invalid_identity", "请选择爸爸或妈妈身份");
    var out = { ok: false, err: "" };
    $app.runInTransaction(function (txApp) {
      var m = txApp.findRecordById("family_members", String(ctx.member.id));
      if (L.memberIdentity(m) === target) { out.ok = true; return; }
      if (target === "mom") {
        var members = txApp.findRecordsByFilter("family_members", "family = {:family}", "joined_at", 200, 0, { family: String(ctx.fam.id) });
        for (var i = 0; i < members.length; i++) {
          if (String(members[i].id) !== String(m.id) && L.memberIdentity(members[i]) === "mom") {
            out.err = "mom_exists";
            return;
          }
        }
        m.set("role", "owner");
        m.set("identity", "mom");
        m.set("is_owner", true);
      } else {
        m.set("role", "co-caregiver");
        m.set("identity", "dad");
        m.set("is_owner", true);
      }
      txApp.save(m);
      out.ok = true;
    });
    if (out.err === "mom_exists") return L.fail(e, 409, "mom_exists", "家庭里已经有妈妈（数据所有者）了，不能同时有两位妈妈");
    if (!out.ok) return L.fail(e, 500, "switch_failed", "身份切换失败，请稍后重试");
    var fam2 = L.findFamily(String(ctx.fam.id));
    var mem2 = L.findMemberById(String(ctx.member.id));
    var payload = L.syncPayload(fam2, mem2, true);
    payload.user = ctx.user;
    payload.membership = L.membershipDto(mem2, fam2);
    payload.unchanged = false;
    return e.json(200, payload);
  } catch (err) { return L.handleError(e, "POST /api/jieshou/family/switch-identity", err); }
}, $apis.requireAuth("users"));
