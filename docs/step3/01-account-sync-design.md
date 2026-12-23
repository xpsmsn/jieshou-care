# 账号体系与多设备同步设计 · Step 3-A

> 版本：v1.0｜日期：2026-12-19  
> 范围：在“接手 · 完整前端应用”v1.0（本地数据）之上，接入真实账号、家庭身份绑定与多设备同步；不破坏原有本地功能。  
> 服务端：自托管 PocketBase 0.43.3（示例地址 `https://your-server.example`；容器只绑定回环 `127.0.0.1:18090`，由反向代理或内网隧道提供 HTTPS）。  
> 实现入口：前端 `prototype/login.html`、`prototype/js/{api,sync,login,views-account}.js`；后端 `backend/pocketbase/pb_hooks/jieshou.pb.js` + `jieshou_lib.js`；集合初始化 `backend/pocketbase/setup_collections.py`。  
> **2026-12-19 后续变更（优先阅读）**：增加超级管理员审批，超管邮箱由环境变量 `JIESHOU_SUPERADMIN_EMAILS` 配置（示例 `admin@example.com`）；注册改为“申请使用→超管批准后方可登录”，主应用需登录才能进入，演示切换卡与页面技术说明已精简。注册/登录接口、`users` 集合规则、页面与验收以 `02-internal-approval.md` 为准；本文其余同步、合并、字段权限规则继续有效。

---

## 1. 产出范围

### 1.1 本次已实现

| 能力 | 说明 |
|---|---|
| 注册 / 登录 | 邮箱 + 密码注册（称呼必填、密码至少 8 位），注册成功自动登录；独立 `login.html` |
| 会话保持 | token + 用户信息保存在本机 `localStorage`，刷新/重开页面自动恢复；过期前 5 分钟自动用 `/auth-refresh` 续期；请求 401 时自动续期重试一次 |
| 登录身份绑定 | 登录后若账号尚未绑定家庭：自动弹出“绑定家庭身份”入口，可“创建家庭并上传本机数据”或“输入 8 位邀请码加入” |
| 账号与本地数据关联 | 首次创建家庭：把本机当前记录作为家庭初始快照上传（创建者为妈妈/数据所有者）；加入家庭：用云端按角色脱敏后的数据替换本机；已有家庭账号在新设备登录：先确认，再用云端数据替换本机并进入 |
| 邀请与成员管理 | 妈妈生成一次性 8 位邀请码（角色：共同照护者/祖辈只读，1 小时–30 天有效）；查看/作废邀请码；查看成员、移除成员（不可移除所有者） |
| 数据同步 | 本机有改动约 0.9 秒后自动上行；每 15 秒轮询云端版本、切回页面/恢复联网时自动核对；我的页“立即同步”；服务端乐观锁 `baseRev` |
| 冲突处理 | 409 版本冲突时前端做三方合并（base/last synced、local、remote）；仅同一字段双方改成不同值或删改相撞才列为冲突，冲突不自动覆盖，进入冲突页逐项选择“用云端/用本机”后再合并上传 |
| 同步状态展示 | 我的页“账号与多设备同步”卡片 + 账号中心 + 各弹层：本地模式、待绑定、待进入、已同步、有修改待同步、同步中、离线、待处理冲突、同步失败、只读同步 |
| 权限与隐私 | 服务端强制：妈妈 owner 可写全部；爸爸 co-caregiver 可写照护/产检/交接/待办/通知偏好/出生与下次产检，但看不到也改不了妈妈营养、饮水、用药、症状、未共享心情与产后恢复；祖辈 viewer 只读；临时月嫂 temporary 仅宝宝照护与成长字段 |
| 兼容原有功能 | 未登录时全部原有本地功能照常使用；旧 `jieshou_mvp_v3` 与 `jieshou_app_v4` 本地数据继续可读；原有胎动、产检、新生儿、交接、妈妈、成长、疫苗、导出导入等回归通过 |

### 1.2 本次不做 / 明确边界

- 不做邮箱验证码、找回/重置密码、邮箱换绑、MFA、第三方登录（PocketBase 配置未接 SMTP）。
- 不做退出家庭/解散家庭/转让所有权；成员被移除后需重新用新邀请码加入。
- 不暴露“临时月嫂”邀请入口（角色与后端字段级限制已预留，前端暂不提供邀请 UI）。
- 不做服务端全量字段级加密或 E2EE；快照由 PocketBase 存在你自己的服务器上，传输走 HTTPS；网络边界由部署者自行控制（反向代理 / 内网 VPN）。
- 不做实时推送（WebSocket/SSE）；当前为自动上行 + 15 秒轮询 + 事件触发（切回页面/联网/手动）。
- 不做本地浏览器数据加密；公共设备请退出登录并清理站点数据。
- 前端与 PocketBase 同源部署（例如把静态文件放进 `pb_public`），或单独静态托管并用 `?api=` 指定接口；`login.html` 与 `index.html` 需同源 HTTP(S)（已实测 `http://` 与 Edge `file://` 均能共享登录态）。

---

## 2. 页面与交互变更清单

### 2.1 新增页面

| 页面 | 路径 | 功能 |
|---|---|---|
| 登录 / 注册页 | `prototype/login.html`（`css/auth.css` + `js/login.js`） | 登录/注册 Tab；已登录时显示当前账号与退出当前账号；服务器地址高级设置；返回应用/先以本地模式使用；登录成功写 `sessionStorage.jieshou_after_auth=1` 并跳回 `index.html` |

### 2.2 修改页面与入口

| 页面 / 模块 | 文件 | 新增 / 修改内容 |
|---|---|---|
| 我的（云端卡片） | `js/views.js`（`meView` 嵌入 `cloudCardHTML`） | 档案卡下新增“账号与多设备同步”卡片：未登录显示“登录 / 注册”；已登录未绑定显示“绑定家庭身份”；账号已有家庭但本机未进入显示“进入已有家庭”；已绑定显示家庭名、角色、状态、上次同步、云端版本、“立即同步/处理冲突/账号”；已绑定时隐藏“本地体验·身份与阶段”演示卡；已绑定时禁止本地切换演示视角/阶段 |
| 账号中心（Sheet） | `js/views-account.js` `accountSheet` | 账号信息、会话说明、当前家庭与角色、同步状态/时间/版本/上次冲突、账号与本机数据如何关联、设备与服务器、退出登录（保留本机数据） |
| 身份绑定（Sheet） | `js/views-account.js` `bindSheet` | 两个表单：创建家庭并绑定本机数据（家庭名、称呼）；加入已有家庭（8 位邀请码、称呼）；展示本机当前记录摘要与两种操作的数据流向差异；账号已有家庭时自动切到“进入已有家庭” |
| 进入已有家庭（Sheet） | `js/views-account.js` `enterFamilySheet` | 显示家庭、角色、将被替换的本机数据摘要与风险提示；“用云端数据替换本机并进入”（二次确认）；退出登录 |
| 冲突处理（Sheet） | `js/views-account.js` `conflictSheet` | 列出每处冲突：中文标签 + 字段路径 + 云端版本与本机版本；逐项单选“用云端/用本机”（默认云端）；提交“按选择合并并同步”；无冲突时兜底提示 |
| 云端邀请与成员（Sheet） | `js/views-account.js` `cloudInviteSheet`（`views-extras.js` `inviteSheet` 在已绑定时自动切换） | 家庭成员列表（移除成员二次确认）；生成邀请码（角色、有效期、备注）；有效邀请码列表（复制、作废二次确认）；离线提示 |
| 数据与备份（Sheet） | `js/views-sheets.js` `dataSheet` | 已绑定云端时仍可导出；停用导入/恢复演示数据/新建家庭，并解释避免覆盖云端；未绑定时保持原有本地操作 |
| 协作 / 提示 | `js/views.js`、`js/sync.js` | 成员列表由云端成员派生后写回本机展示；“我的”底部说明随绑定状态切换 |
| 应用入口 | `prototype/index.html` | 引入 `css/cloud.css`、`js/api.js`、`js/sync.js`、`js/views-account.js`；新增 `i-cloud` 图标 |
| 交互层 | `js/app.js` | 新动作：`open-account/open-bind/open-enter-family/open-conflict/sync-now/logout-account/enter-existing-family/copy-invite-code/cloud-remove-member/cloud-revoke-invite`；新表单：`familyCreateForm/familyJoinForm/conflictForm/cloudInviteForm`；同步事件监听（只在非输入态且无弹层时刷新 UI，避免打断输入）；登录后自动打开绑定/进入入口；已绑定时拦截 reset-demo/start-fresh/import/演示切换 |
| 数据层 | `js/store.js` | `save()` 通知同步引擎 `onLocalChange`；新增 `applyRemoteState`（静默应用云端数据，保留本地主题与进行中胎动计时）与 `setFamilyFromMembers`（静默写成员展示列表） |

### 2.3 同步引擎与客户端

| 文件 | 职责 |
|---|---|
| `js/api.js` | 服务器地址（`localStorage.jieshou_api_base`，默认空同源自动推断，支持 `?api=`）；登录态 `jieshou_auth_v1` 读写；`register/login/refresh/ensureFresh`；统一请求、401 自动续期并重试一次、错误转中文提示 |
| `js/sync.js` | 同步状态机；初始恢复账号与绑定；创建/加入/进入已有家庭；推送、拉取、轮询、在线/离线/可见性事件；三方合并 `merge3`；冲突队列与按选择解决；邀请/成员 API 包装；向 UI 派发 `jieshou:sync` 事件 |

---

## 3. 数据模型

### 3.1 PocketBase 集合（服务端权威）

> 业务集合 API Rules 全部为空（客户端直连读/写一律 403），只能由 `/api/jieshou/*` 在鉴权后经服务端逻辑访问。`users` 为 PocketBase 内置 auth 集合（含系统字段 `email/password/tokenKey/...` 与普通字段 `name/avatar`），`createRule=""` 允许注册。

| 集合 | 字段 | 说明 |
|---|---|---|
| `users`（auth） | `id`, `email`, `password`(hidden), `tokenKey`(hidden), `name`, `avatar`, `created`, `updated`… | 账号；登录身份字段 `email`；`name` 用于默认成员称呼 |
| `families` | `id`, `name`(text ≤60), `owner`(text, users.id), `snapshot`(text ≤2,000,000，存 JSON 字符串), `rev`(number 整数), `updated_by`(text), `rev_at`(text ISO), `created`, `updated` | 一个家庭一行；`snapshot` 为脱去本机字段后的应用状态 JSON；`rev` 每次成功写入 +1，作为乐观锁版本 |
| `family_members` | `id`, `family`(text=families.id), `user`(text=users.id), `role`(select: `owner/co-caregiver/viewer/temporary`), `display_name`(text ≤30), `joined_at`(text ISO), `created`, `updated` | 账号 ↔ 家庭；唯一索引 `user`（一个账号只能属于一个家庭）；普通索引 `family` |
| `family_invites` | `id`, `family`, `code`(text 6–12, 唯一), `role`(select: `co-caregiver/viewer/temporary`), `created_by`, `expires_at`(text ISO), `used_by`, `used_at`, `status`(select: `active/used/revoked`), `note`(text ≤60), `created`, `updated` | 一次性邀请码；唯一索引 `code`；索引 `family` |

迁移说明：集合通过 `backend/pocketbase/setup_collections.py`（幂等，只创建缺失集合）初始化；PocketBase 自动生成的 `pb_migrations/*.js` 由服务端维护（挂载 `/pb_migrations`），不要在已有库上手工重放旧迁移；重建环境先运行 setup 脚本即可。

### 3.2 家庭快照 `families.snapshot`

- 内容：应用 `localStorage["jieshou_app_v4"]` 的快照（version 4），即 `profile / stage / recordsTab / appointments / visits / sessions / contractions / vitals / hospitalBag / birthInfo / newbornEvents / handoff / momLogs / vaccines / medPlans / medLogs / nutritionLogs / symptoms / prenatalMoods / growths / milestones / todayTasks / tasks / settings`。
- **不同步的本机字段**：`activeSession`（进行中的胎动计时留在发起设备，不跨端拖动）、`theme`（日/夜偏好随设备）、`family`（成员展示列表由云端 `members` 派生）。
- 服务端输出按角色脱敏 `redactForRole`：

| 字段 | owner 妈妈 | co-caregiver 爸爸 | viewer 祖辈 / temporary 月嫂 |
|---|---|---|---|
| 全部照护、产检、疫苗、成长、里程碑、交接、待办、阶段 | 全量 | 读取（按写入规则改写） | 读取（只读） |
| `profile` | 全量 | 读取（写入仅接受 `babyBirthDate`、`nextCheckup`） | 读取 |
| `nutritionLogs` `medPlans` `medLogs` `symptoms` | 全量 | 返回空数组（不可写，服务端保留原值） | 空数组 |
| `prenatalMoods` | 全量 | 仅 `shared === true`（不可写，服务端保留原值） | 仅 shared |
| `momLogs` | 全量 | 仅 `shared === true`（不可写，服务端保留原值） | 仅 shared |
| `settings` | 全量 | 可写 `notifyHandoff/notifyAlert/notifyDigest`；`reminderEnabled/reminderTime` 保留服务端原值 | 读取 |
| `handoff.note` / `todo` / `momStatus`、`newbornEvents` 等 | 可写 | 可写 | 不可写 |

- 服务端写入清洗 `sanitizeIncoming(existing, incoming, role)`：owner 接受快照并去除本机字段；co-caregiver 只接受白名单字段（照护/产检/交接/待办/出生/下次产检/通知偏好）、其余沿用云端原值；temporary 仅接受 `newbornEvents/growths/milestones`；viewer 直接 403 `read_only`。
- 客户端安全边界：非 owner 的本机快照在 `snapshot()` 中也会再脱敏一次；但这只是减少本机残留展示，**真正权限在服务端**。

### 3.3 客户端本地存储

| key | 内容 | 说明 |
|---|---|---|
| `jieshou_app_v4` | 应用状态 v4 | 原有本地数据，不变 |
| `jieshou_auth_v1` | `{ token, user:{id,email,name}, expiresAt }` | 登录会话；退出登录仅清除它 |
| `jieshou_api_base` | 服务器基地址 | 默认空：同源部署自动使用当前域名；也可由 `?api=` 或 `localStorage.jieshou_api_base` 覆盖 |
| `jieshou_sync_v1` | 绑定元数据与同步基线 | `{userId,familyId,familyName,role,displayName,memberId,joinedAt,familyRev,updatedAt,lastSyncAt,baseSnapshot,lastConflicts}`；退出登录后保留，用于同账号再次登录续传/合并；`lastConflicts` 记录最近一次已解决冲突数量与时间 |
| `sessionStorage.jieshou_after_auth` | `"1"` | 登录页 → 应用的一次性标记，用于自动弹出绑定/进入家庭入口 |

---

## 4. 接口清单

### 4.1 内置认证接口（PocketBase）

| 方法与路径 | 鉴权 | 请求 | 成功响应 | 常见错误 |
|---|---|---|---|---|
| `POST /api/collections/users/records` | 无 | `{ name, email, password, passwordConfirm, emailVisibility:false }` | 200 `{ id, email, name, ... }` | 400 字段校验（邮箱重复/格式/密码长度） |
| `POST /api/collections/users/auth-with-password` | 无 | `{ identity: email, password }` | 200 `{ token, record }` | 400/401 凭证错误 |
| `POST /api/collections/users/auth-refresh` | `Authorization: <token>` | 无 | 200 `{ token, record }` | 401 会话失效 |

### 4.2 业务自定义接口（全部要求 `Authorization: <users token>`；无 token 返回 401）

成功响应中的 `family` 结构：`{ id, name, rev, updatedAt }`；  
`member` 结构：`{ id, userId, displayName, role, roleLabel, joinedAt }`；  
错误统一 `{ code, message }`（PocketBase 中间件 401 沿用内置 `{status,message,data}`，客户端统一处理）。

| 方法与路径 | 请求 | 成功响应 | 主要错误码 |
|---|---|---|---|
| `GET /api/jieshou/me` | — | `{ user:{id,email,name}, membership: {memberId,familyId,familyName,role,roleLabel,displayName,joinedAt} \| null }` | 401 |
| `POST /api/jieshou/family/create` | `{ name≤40, displayName≤20, state }`；`state` 为当前本机快照（去除本机字段后入库） | `{ user, membership, family, role:"owner", roleLabel, members, state, unchanged:false }` | 400 `missing_state`；409 `already_in_family`；413 `state_too_large`（>1.5MB） |
| `POST /api/jieshou/family/join` | `{ code, displayName≤20 }` | `{ user, membership, family, role, roleLabel, members, state(脱敏), unchanged:false, inviteId }` | 400 `invalid_invite/invite_expired/invite_used/invalid_invite_role`；404 `family_missing`；409 `already_in_family`/`invite_used` |
| `GET /api/jieshou/sync?rev=<knownRev>` | 查询参数可选；`rev` 等于云端当前 rev 时返回轻量结果，否则返回完整状态 | 未变：`{ unchanged:true, family, role, roleLabel, members }`；变化：`{ unchanged:false, family, role, roleLabel, members, state(按角色脱敏) }` | 403 `no_membership`（未加入/已被移除） |
| `POST /api/jieshou/sync` | `{ baseRev, state }` | 200：`{ family, role, roleLabel, members, state(服务端清洗+脱敏后的权威状态), unchanged:false }`；409：`{ code:"rev_conflict", conflict:true, message, family, role, roleLabel, members, state(最新云端，按角色脱敏) }` | 400 `invalid_base_rev/missing_state`；403 `read_only/no_membership`；413 `state_too_large` |
| `GET /api/jieshou/members` | — | `{ family, role, roleLabel, members }` | 403 `no_membership` |
| `POST /api/jieshou/members/remove` | `{ memberId }` | `{ ok:true, members }` | 403 `owner_only`；404 `member_not_found`；400 `cannot_remove_owner` |
| `GET /api/jieshou/invites` | — | `{ invites:[{id,code,role,roleLabel,status,expiresAt,note,createdAt}], family }`（仅有效且未过期） | 403 `owner_only` |
| `POST /api/jieshou/invites` | `{ role:"co-caregiver"\|"viewer", hours=168(1–720), note≤60 }` | `{ invite, invites }` | 400 `invalid_role`；403 `owner_only` |
| `POST /api/jieshou/invites/revoke` | `{ inviteId }` | `{ ok:true, invites }` | 403 `owner_only`；400 `invite_used`；404 `invite_not_found` |

实现要点：
- 事务：创建家庭、加入家庭、同步写入均在 `$app.runInTransaction` 中完成；加入时在事务内再次校验邀请码仍为 `active`，避免同一码被并发使用。
- 冲突检测：`POST /sync` 在事务内比较 `baseRev` 与 `family.rev`；不一致时不写入并返回 409 及当时云端最新脱敏状态。
- 扣留与脱敏：除 `syncPayload/GET sync` 外，409 响应也经过 `redactForRole`；任何非 owner 写入的保护字段都以云端原值覆盖，不信任客户端。
- PocketBase 0.43 JSVM 注意：hook 文件必须 `.pb.js`；每个路由 handler 运行在独立 VM，不能使用外层闭包/同文件全局，因此公共库 `jieshou_lib.js` 为 CommonJS，通过 `require(__hooks + "/jieshou_lib.js")` 在 handler 内加载；不要给 `onBootstrap` 注册未调用 `e.next()` 的处理器，否则会阻断启动。

---

## 5. 关键流程

### 5.1 注册与登录

1. 用户在 `login.html` 选择“注册”或“登录”，填写邮箱、密码（注册另需称呼、确认密码）。
2. 注册：`POST users/records` 成功后立即 `POST auth-with-password` 登录；登录：直接 `POST auth-with-password`。
3. `api.js` 保存 `{token,user,expiresAt}` 到 `jieshou_auth_v1`，写 `sessionStorage.jieshou_after_auth=1`，跳转 `index.html`。
4. `app.js` 初始化：先按本地模式渲染；`JS.sync.init()` 恢复会话 → `GET /me`。
   - 未登录：保持本地模式，卡片提示登录。
   - 已登录无家庭：`phase="unbound"`；若来自登录页 `after_auth` 标记存在，自动打开“绑定家庭身份”。
   - 已登录有家庭且本机 `meta` 属于同一 `userId + familyId`：`phase="bound"`，自动拉取同步。
   - 已登录有家庭但本机无匹配 `meta`：`phase="unbound"` 且 `membership` 存在；自动打开“进入已有家庭”（来自登录页）或卡片提示“进入已有家庭”。

### 5.2 创建家庭并绑定本机数据（第一个设备，通常为妈妈）

1. 打开绑定入口 → 填家庭名、称呼 → 提交。
2. 客户端 `snapshot()` 取当前本机状态（去除 `activeSession/theme/family`）。
3. `POST /family/create`：服务端事务创建 `families(rev=1, snapshot)` 与 `family_members(role=owner)`。
4. 响应回来：客户端写 `meta{userId,familyId,role,familyRev:1,baseSnapshot}`；用云端权威 `state` 应用本地；用 `members` 生成本地 `family` 展示列表并切换到妈妈视角。
5. 之后本地任何 `store.save()` 触发约 0.9 秒防抖自动上行。

### 5.3 邀请加入（第二个设备，例如爸爸 / 奶奶）

1. 妈妈在“协作 → 邀请 / 管理”打开云端邀请页；选择角色与有效期，`POST /invites` 生成一次性 8 位码，复制发给家人。
2. 家人新设备打开 `login.html` 登录/注册 → 自动进入“绑定家庭身份” → 在“加入已有家庭”输入邀请码和称呼。
3. `POST /family/join` 服务端事务：校验邀请码有效、未过期、未使用 → 标记 `used/used_by/used_at` → 创建 `family_members(role=邀请角色)` → 返回脱敏 `state` 与 `members`。
4. 客户端写 `meta`、用云端脱敏数据**替换**本机数据，并按角色切换视角（co-caregiver→爸爸视角，viewer→祖辈只读）。
5. 若账号已属于其他/同一家庭：409 `already_in_family`；客户端提示并自动刷新 `/me`，若已有家庭则切到“进入已有家庭”。

### 5.4 已有家庭账号在新设备 / 未绑定设备进入

1. 登录后 `GET /me` 返回 `membership`，但本机 `meta` 缺失或不匹配。
2. 展示“进入家庭”弹层：列出会被替换的本机记录摘要与风险提示。
3. 用户确认（二次对话框）→ 客户端 `GET /sync?rev=-1` 强制取完整云端状态 → 写 `meta{familyRev,baseSnapshot}` → 应用云端数据并进入家庭；角色按服务端 `role` 设定。
4. 若用户拒绝/取消：保持本地数据与本地模式，不建立绑定；之后可从“我的”卡片再次进入。

### 5.5 日常同步

- **触发时机**：本机 `store.save()` 后防抖 0.9 秒（`onLocalChange`）；登录恢复/切回可见/恢复联网/手动“立即同步”/每 15 秒轮询。
- **推送（本机有改动）**：`POST /sync {baseRev: meta.familyRev, state: snapshot()}`。
  - 200：用服务端权威 `state` 回写本机（防止越权字段残留）并更新 `baseSnapshot / familyRev / lastSyncAt`。
  - 409：用 `baseSnapshot + 本机当前 + 云端最新` 做三方合并；无冲突则用 `remote.family.rev` 重试；有冲突则保存待处理冲突并停止自动推送，提示去处理。
- **拉取（本机无改动）**：`GET /sync?rev=meta.familyRev`。
  - `unchanged`：轻量返回，更新 `lastSyncAt`；若本机其实有离线改动（如退出登录期间修改），转入推送。
  - 云端有更新且本机无改动：直接应用云端状态；viewer 只做拉取。
  - 双方都有改动：三方合并；无冲突则推送合并结果；有冲突则进入冲突待处理。
- **只读成员**：祖辈不发送 `POST /sync`，只拉取并应用云端；本机不产生待上传修改（UI 操作被拦截；服务端也会 403 `read_only`）。
- **离线**：网络失败/断网时状态 `offline`，本地改动保存在 `jieshou_app_v4`；恢复联网或可见时自动尝试同步；无数据丢失。

### 5.6 冲突处理（同一字段双方同时改动）

1. 推送/拉取遇到 409 或双方都有改动时，进入 `merge3(base, local, remote)`。
2. **自动合并的规则**：
   - 仅一侧改动某字段 → 取改动侧；两侧改成相同值 → 取该值。
   - 对象按 key 递归合并；数组若元素均为带 `id` 的对象 → 按 `id` 合并（新增各自保留；一侧改、另一侧未改 → 取改的一侧；两侧都改且不同 → 冲突）；否则若元素均带 `date`（打卡/营养/孕期心情）→ 按 `date` 合并；其余数组/原始值整体比较。
   - 冲突判定：双方同一路径改成不同值；或一侧删除而另一侧修改。双方都删除/一方删除另一方未改 → 删除，不算冲突。
   - 合并后按应用既有排序规则整理（胎动/照护/宫缩/访视等按时间倒序，预约/疫苗/用药按时间正序），避免主键合并打乱界面顺序。
3. **查看与选择**：出现冲突时**不覆盖本机状态**，不自动上传；状态变为“有 N 处冲突待处理”，我的卡片/账号中心/自动弹出的入口可打开“冲突处理”页。页面逐项展示中文标签 + 路径 + 云端值与本机值；默认选中“用云端版本”；用户可逐项切换为“用本机版本”。
4. **解决**：提交后按 `choices[path]` 生成合并结果，并以 `pending.rev` 为新 `baseRev` 推送；若推送期间云端再次变化导致新冲突，不偷偷套用旧选择，而是更新冲突页并要求再次确认。
5. **记录**：成功后清除待处理冲突，`meta.lastConflicts={count,at}`，状态显示“已同步 · 上次处理了 N 处冲突”（10 分钟内）；`baseSnapshot` 更新为服务端权威状态。
6. **未处理前**：自动轮询/推送暂停，本地继续可编辑；期间若本机又改出新冲突，解决时会重新计算并拦截未选择的新冲突。刷新页面不丢失：由于 `baseRev` 与 `baseSnapshot` 仍是旧基线、本机改动仍在，下一次同步会重新算出并进入冲突队列。

### 5.7 退出登录 / 重新登录

- 退出：`POST` 不需要（本地清 session）；`jieshou_auth_v1` 删除；内存会话清空；同步停止；`meta` 与本机数据保留。界面回到本地模式并重置为默认体验视角。
- 退出期间修改本地数据：不尝试上传；`meta.baseSnapshot` 仍是上次同步基线。
- 同账号重新登录：`GET /me` 返回 membership 且与 `meta` 的 `userId + familyId` 一致 → 自动恢复 `bound`；拉取时发现本机相对基线有改动则自动合并/推送。
- 换账号登录：`meta.userId` 不匹配 → 不自动续用；若新账号有家庭则走“进入已有家庭”（覆盖确认），无家庭则进入“绑定家庭身份”。

### 5.8 会话保持与续期

- 登录成功/续期后 token、用户和过期时间存 `localStorage`；刷新页面 `sync.init()` 调用 `ensureFresh()`：距离过期不足 5 分钟则 `POST auth-refresh` 换新 token；再 `GET /me` 和同步。
- 任意请求返回 401：`api.request` 自动 `refresh` 一次并重试原请求；若续期失败，清 session，同步状态回 `local`，派发 `authExpired` 事件，界面 Toast“登录已过期，请重新登录”，本机数据保留。
- 网络失败不做登出处理，进入离线态；只有服务端明确 401 才失效。

---

## 6. 同步状态机与展示

| 状态 `kind` | 含义 | 卡片文案（例） | 允许操作 |
|---|---|---|---|
| `local` | 未登录 | 本地模式 · 未登录 | 登录/注册（跳 `login.html`） |
| `unbound` | 已登录未绑定 / 账号已有家庭待进入 | 已登录 · 还未绑定家庭 / 账号已有家庭·待确认进入 | 绑定家庭身份 / 进入已有家庭 |
| `syncing` | 正在推送或拉取 | 正在同步… | 等待 |
| `synced` | 已绑定，云端与本机一致；或有本地修改待自动上传（`pending=true`，文案“有修改待同步”） | 已同步 / 有修改待同步 / 只读同步·已是最新 | 立即同步；账号；冲突时“处理冲突” |
| `offline` | 网络断开或请求网络失败 | 离线 · 修改已保存在本机 | 继续本地记录；恢复联网自动重试；立即同步重试 |
| `conflict` | 有未处理冲突 | 有 N 处冲突待处理 | 处理冲突（打开冲突页）；本地仍可编辑 |
| `error` | 非网络/非冲突的同步失败（如 500/413） | 同步失败 + 详情 | 立即同步重试；账号中心看最后错误 |
| 只读 | 角色 `viewer` | 只读同步 · 已是最新 | 只能拉取与查看；无上传、无邀请/成员管理入口 |
| `auth`（动作返回值） | 会话失效 | 登录已过期，请重新登录 | 重新去登录页；本机数据保留 |

- 我的页卡片始终显示当前 kind 的色点药丸、说明、账号邮箱、上次同步时间、云端版本 `vN`；有冲突时按钮变为红色“处理冲突（N）”。
- 账号中心展示：同步状态、说明、上次同步、云端版本、上次解决冲突、待上传标志、服务器地址、轮询频率，以及“退出登录（本机数据保留）”。
- UI 刷新策略：`jieshou:sync` 事件驱动；弹层打开时不刷新底页；输入框聚焦时不重绘（避免打断输入）；状态签名不变不重绘；关闭弹层后底页按最新状态渲染。

---

## 7. 服务端部署与配置（参考）

```yaml
# /opt/pocketbase/docker-compose.yaml（节选）
services:
  pocketbase:
    image: ghcr.io/muchobien/pocketbase:latest
    container_name: pocketbase
    restart: unless-stopped
    env_file: [.env]
    environment: { TZ: Asia/Shanghai, PB_HOST: 0.0.0.0, PB_PORT: 8090 }
    ports: ["127.0.0.1:18090:8090"]
    volumes:
      - ./pb_data:/pb_data
      - ./pb_hooks:/pb_hooks
      - ./pb_migrations:/pb_migrations
    command: ["--migrationsDir=/pb_migrations", "--encryptionEnv", "ENCRYPTION"]
```

- 目录：`/opt/pocketbase/pb_hooks/jieshou.pb.js`、`jieshou_lib.js`；集合初始化脚本 `backend/pocketbase/setup_collections.py`（读取 `.env` 的管理员邮箱/密码，不打印凭据）。
- 对外只通过 HTTPS 反向代理或内网隧道（例如 Tailscale Serve）访问 `https://your-server.example` → `http://127.0.0.1:18090`；不要把 18090 直接暴露到 LAN/公网。
- 健康检查：`GET /api/health`；无 token 访问 `/api/jieshou/*` 必须 401；普通用户直连 `families/family_members/family_invites` 记录接口必须 403。
- 管理员凭据、`.env` 与 `pb_data` 不进版本库；`JIESHOU_SUPERADMIN_EMAILS` 必须在 `.env` 里配置。

---

## 8. 验收要点与自测结果（2026-12-19）

### 8.1 接口与安全（后端脚本）

- [x] 注册、登录、refresh 成功；邮箱重复/密码错误有可读错误。
- [x] `GET /me` 未绑定返回 `membership:null`；创建家庭后返回 owner 与家庭信息。
- [x] 创建家庭返回 rev=1；快照去掉 `activeSession/theme/family`；owner 私有数据完整保留。
- [x] 非 owner 创建邀请/移除成员 → 403 `owner_only`。
- [x] 爸爸用邀请码加入：角色 co-caregiver；返回状态中营养/用药/症状/未共享心情均不出现；`prenatalMoods/momLogs` 仅 shared=true 项。
- [x] 邀请码一次性：二次使用 → 400 `invite_used`；撤销后列表移除；过期校验存在。
- [x] 爸爸推送：待办/胎动/交接/下次产检允许；`nutritionLogs/medPlans/symptoms/prenatalMoods/momLogs` 及妈妈称呼/家庭提醒保持云端原值；成功 rev=2。
- [x] 乐观锁：v3 基础上用旧 baseRev 推送 → 409 `rev_conflict`，返回 rev=3 最新状态；owner 的 409 状态包含完整私有数据，爸爸的 409 状态仍脱敏。
- [x] 已知版本 `?rev=当前` 返回 `unchanged:true`；不同版本返回完整状态。
- [x] 祖辈加入 → viewer；`POST /sync` → 403 `read_only`；`GET /sync` 内容脱敏。
- [x] 移除祖辈后其 `GET /sync` → 403 `no_membership`；不能移除 owner（400 `cannot_remove_owner`）。
- [x] 普通用户/未登录直连 `families`、`family_members`、`family_invites` 记录 API → 403。

### 8.2 浏览器端到端（Edge 无头 390×844 + 1440×1000）

- [x] 未登录：`/` 正常本地使用；我的页显示本地模式云同步卡片；登录页可注册/登录。
- [x] 注册妈妈 → 自动进入“绑定家庭身份” → 创建家庭：`bound=true`、role=owner、uiRole=mom、rev=1、本地成员列表为云端 owner、演示切换卡隐藏。
- [x] 妈妈新增营养饮水/症状 → 自动推送 rev=2。
- [x] 妈妈生成爸爸邀请码并在云端邀请页展示；爸爸注册加入：role=co-caregiver、uiRole=dad、云端数据替换本机、私有字段为空、家庭/成员正确、FAB 正常、无演示切换卡。
- [x] 爸爸新增待办 → 自动推送 rev=3；妈妈“立即同步”后拿到新版本且自己私有数据仍在。
- [x] 冲突：妈妈断网改 `handoff.note`（离线状态保存，pending=true）；爸爸在线改同一字段并推送 rev=4；妈妈恢复网络自动进入冲突（1 处，`handoff.note`）；冲突页展示两版值，选择“用本机版本”合并成功 rev=5；爸爸拉取后得到妈妈版本；状态显示“已同步 · 上次处理了 1 处冲突”。
- [x] 无冲突并发：爸爸离线新增待办 B；妈妈在线新增待办 A 并推送 rev=6；爸爸恢复网络自动三方合并 rev=7，双方最终同时拥有 A、B 两条待办，无冲突。
- [x] 祖辈加入：role=viewer、uiRole=viewer、FAB 隐藏、只读状态提示、只拉取不上传。
- [x] 妈妈移除祖辈；祖辈旧会话再次同步 → 被移出提示、`phase=unbound`、本机数据保留、`jieshou_sync_v1` 清除；再次用该账号登录显示无家庭的绑定入口。
- [x] 会话保持：刷新页面后妈妈/爸爸均自动恢复登录与绑定，rev 与同步状态正确，数据不丢。
- [x] 已有家庭账号在新浏览器（爸爸）登录 → 自动弹出“进入家庭”确认 → 确认后以云端数据替换本机并绑定为爸爸（rev 最新，任务/交接/备注与云端一致，私有字段为空）。
- [x] 退出登录：弹确认框；退出后本地模式、数据保留、不再同步；退出期间新增本机任务；重新登录同账号后自动恢复绑定并补推离线修改（rev 1→2）。
- [x] token 刷新：调用续期后 token 变化且仍登录；随后立即同步成功。
- [x] 已绑定状态的数据页：导出仍可用；导入/恢复演示数据/新建家庭被停用并在文档提示；事件层也拦截。
- [x] 绑定/邀请/冲突等弹层 390×844 无横向溢出；云端邀请列表生成后即时显示、复制/作废可用。
- [x] `file://` 打开 `login.html` 登录可跳转 `index.html` 并共享登录态（Edge 实测；生产仍建议 HTTP(S) 静态托管或套壳内资产）。
- [x] 旧功能回归：本地模式营养/症状/心情/成长/里程碑/疫苗/成员、胎动计时与放弃、产检、新生儿、交接、导出/导入、v3→v4 迁移、空白家庭均通过，无 JS/page error（离线断网与预期 409/403 的网络日志除外）。

### 8.3 已知限制与后续

- 忘记密码、邮箱验证、换绑邮箱、MFA、解散家庭、退出家庭、所有权转让：后续补齐。
- 同步为快照级增量（每次传完整状态 JSON，上限约 1.5MB）；当前演示数据约 25–30KB，记录很多后需要拆表/按实体增量。
- 轮询 15 秒不是实时推送；家庭同时多端高频编辑时冲突可能变多，冲突页会逐项要求确认。
- 应用层限流依赖 PocketBase 设置（当前全局速率限制未启用）；暴露面应限制在内网 / 私网，若扩大访问范围需同步启用限流 / 审计。
- 主密码强度/邮箱真实性未校验；上线公开前需补邮箱验证与密码策略。
