# 内部准入与超级管理员审批 · Step 3-B

> 日期：2026-12-19｜状态：已实现并自测  
> 背景：应用面向家庭内部使用，采用**申请制 + 超级管理员审批**：家人提交申请，由超管批准后才能登录，避免被外人随意注册使用；同时把不需要出现在页面上的说明、技术细节、演示入口与开发信息移除。超管邮箱通过环境变量 `JIESHOU_SUPERADMIN_EMAILS` 配置（下文示例为 `admin@example.com`）。  
> 本文覆盖/修订 `01-account-sync-design.md` 的注册登录、登录页、我的页、账号与冲突页文案；其余同步/合并/权限规则继续沿用 01。

---

## 1. 产出范围

| 能力 | 实现 |
|---|---|
| 访问门槛 | `index.html` 在 `<head>` 即检查登录态：没登录直接跳 `login.html`；`app.js` 启动再次校验。未登录看不到主界面，也不再提供“本地模式 / 演示身份”入口 |
| 申请制注册 | 登录页“申请使用”提交称呼/邮箱/密码 → 创建未批准账号（`verified=false`、`approved_at=""`）→ 不自动登录，显示“申请已提交，等待管理员批准”页 |
| 登录校验 | 只有 `verified=true` 能登录。未批准 → `pending_approval`（“注册已提交，请等待管理员批准后再登录”）；已批准后被停用 → `account_suspended`（“账号已被管理员停用”）；密码错 → `invalid_credentials` |
| 超管账号 | 超管邮箱由环境变量 `JIESHOU_SUPERADMIN_EMAILS` 配置（逗号分隔可多个；下文示例为 `admin@example.com`，默认空、不内置任何邮箱）。该邮箱**首次在登录页“申请使用”注册时自动批准并成为超级管理员**；之后直接用该邮箱+自设密码登录 |
| 超管审批面板 | 超管登录后“我的”出现“内部管理”卡片 → “用户审批”：待批准 / 已批准 / 已停用 三个分组；待批准可“批准”“拒绝”（拒绝=删除未批准账号）；已批准可“停用”（已有会话会在下次请求被拒绝并退回登录页）；已停用可“恢复访问”。超管账号不能被停用或删除 |
| 页面精简 | 登录页去掉营销长文、服务器/PocketBase 地址等说明与“本地模式”链接，改为精简登录卡片；我的页去掉“本地体验·身份与阶段”演示卡、云卡片上的邮箱/云端版本 vN/技术说明；账号中心去掉“账号与本机数据如何关联”“设备与服务器/轮询频率”等说明；冲突/邀请/绑定页压缩为必要信息；不再在页面暴露开发/架构术语 |
| 干净起步 | 登录后未绑定时，若本机仍是演示种子（`demoSeed=true` 或旧版本无标记），先重置为空白家庭档案再进入“加入或创建一个家庭”，避免把演示数据（林晓/周航/小满等）上传成真实家庭记录；原演示数据不再作为入口暴露。`demoSeed` 不同步到云端 |
| 退出/失效 | 退出登录、会话过期、账号被停用都会回到 `login.html` 并带原因提示；本机数据与同步基线保留（同账号恢复后可继续） |
| 直接注册封堵 | `users` 集合改为：`createRule=null`、`updateRule=null`、`listRule=null`、`deleteRule=null`、`viewRule="id = @request.auth.id"`、`authRule="verified = true"`；客户端不能直连创建账号或篡改 `verified`，只能经自定义注册/登录接口 |

## 2. 页面变更

| 页面 / 模块 | 变更 |
|---|---|
| `prototype/login.html` + `css/auth.css` + `js/login.js` | 重写为内部精简页：品牌头 + “仅限成员”标签；登录 / 申请使用 两个 Tab；申请提交后显示“申请已提交”等待页；已登录时显示会话条（返回应用 / 退出当前账号）；按 `?reason=expired|suspended|logout` 显示提示；移除服务器地址高级设置和长篇说明 |
| `prototype/index.html` | 顶部内联脚本：没有 `jieshou_auth_v1` token 立即 `location.replace("login.html")`；页面仍加载同一套业务脚本 |
| `prototype/js/app.js` | 初始化校验登录；`handleAfterAuth` 在未绑定时先 `ensureCleanLocalForBind()` 重置演示数据；`askLogout` 退出后跳 `login.html?reason=logout`；`handleSyncEvent` 收到 `authExpired` 按 `reason` 跳登录页；新增 `open-admin / set-admin-tab / admin-approve / admin-revoke / admin-reject` 动作 |
| `prototype/js/views.js`（我的页） | 移除本地体验演示卡；云卡片下方仅超级管理员显示“内部管理”卡片；设置项文案精简（不再出现“本地版只保存设置 / 本地完整版”等）；底部说明只保留“记录仅用于家庭照护协作，不构成医疗建议；紧急情况请拨打 120” |
| `prototype/js/views-account.js` | 精简云卡片/账号中心/绑定/进入家庭/冲突/邀请文案；新增 `adminCardHTML` 与 `adminSheet`；`cloudCardHTML` 绑定后只显示家庭名、角色+状态、上次同步、同步/账号按钮（有冲突多一个红色按钮） |
| `prototype/css/cloud.css` | 新增管理员卡片、权限药丸、用户列表行样式 |
| `prototype/js/api.js` | `register → POST /api/jieshou/account/register`；`login → POST /api/jieshou/account/login`；`friendlyError` 覆盖待批准/停用/邮箱已存在/管理员权限等中文提示 |
| `prototype/js/sync.js` | 记录 `isAdmin`（来自 `/api/jieshou/me`）；`account_suspended` 清会话并通知跳转；新增 `isAdmin()`、`adminListUsers/adminApproveUser/adminRevokeUser/adminRejectUser`；快照剥离 `demoSeed` |
| `prototype/js/store.js` + `js/seed.js` | 演示种子 `demoSeed:true`、空白家庭 `demoSeed:false`；`applyRemoteState` 一律置 `demoSeed:false`；修复 `hydrate` 把 `birthInfo:null` 误填回演示出生信息的问题（避免新空白家庭一绑定就显示“待同步”） |

## 3. 数据模型与权限变更

### 3.1 `users`（auth 集合，内部准入）

- 系统字段保持：`id/password/tokenKey/email/emailVisibility/verified/name/avatar/created/updated`。
- 新增普通字段：`approved_at`（text，最长 40）：首次被批准的时间；空=从未批准（用于区分“待批准”与“已停用”）。
- `verified=true` 表示“已批准使用”；由服务端接口写入，客户端不可直接改。
- API Rules：`createRule=null`、`updateRule=null`、`listRule=null`、`deleteRule=null`、`viewRule="id = @request.auth.id"`、`authRule="verified = true"`。
- 超级管理员判定：邮箱小写匹配 `JIESHOU_SUPERADMIN_EMAILS`（逗号分隔可多个；默认空，不内置任何邮箱）。不在数据库另存管理员标记。
- `approved_at` 由 `backend/pocketbase/setup_collections.py` 幂等补齐；该脚本同时把上述 Rules 与 `authRule` 写回 `users`。

### 3.2 状态

| 状态 | `verified` | `approved_at` | 登录 | 自定义接口 | 管理面板分组 |
|---|---|---|---|---|---|
| 待批准 | false | 空 | 403 `pending_approval` | 无 token（本来也无法登录；直连旧 token 也会被 `requireActiveUser` 拒绝） | 待批准 |
| 已批准 | true | 非空 | 允许 | 允许，之后按家庭角色与字段权限 | 已批准 |
| 已停用 | false | 非空 | 403 `account_suspended` | 已有 token 也 403 `account_suspended` | 已停用 |
| 超管 | true（自动） | 非空 | 允许 | 全部 + `/admin/*` | 已批准（标记超级管理员，不可停用/删除） |

## 4. 接口变更

| 方法与路径 | 鉴权 | 请求 | 成功 | 主要错误 |
|---|---|---|---|---|
| `POST /api/jieshou/account/register` | 无 | `{ name, email, password, passwordConfirm }` | 200 `{approved:false,pending:true,isAdmin:false,user:{id,email,name},message}`（普通邮箱）；超管邮箱首次注册 → `approved:true,pending:false,isAdmin:true` | 400 `invalid_name/invalid_email/invalid_password/password_mismatch`；409 `email_exists` |
| `POST /api/jieshou/account/login` | 无 | `{ email, password }` | 200 `{token, record:{id,email,name,isAdmin}}` | 400 `invalid_credentials`；403 `pending_approval` / `account_suspended` |
| `GET /api/jieshou/me` | Bearer | — | 200 `{user, membership, isAdmin}`；未批准/停用 → 403 `account_suspended`（实际先由 `authRule` 401/403，再由自定义接口拒绝） | 401/403 |
| `POST /api/jieshou/family/create`、`/family/join`、`/sync`、`/invites*`、`/members*` | Bearer | 同 01 | 同 01 | 账号未批准/停用 → 403 `account_suspended`（新增检查） |
| `GET /api/jieshou/admin/users` | Bearer + 超管 | — | 200 `{users:[{id,name,email,approved,approvedAt,created,isAdmin}],adminEmail}`（按申请时间倒序） | 403 `admin_only`；未批准/停用 `account_suspended` |
| `POST /api/jieshou/admin/users/approve` | Bearer + 超管 | `{ userId }` | 200 `{ok:true,user}`；若首次批准写入 `approved_at`；可用于恢复停用账号 | 404 `user_not_found`；403 `admin_only` |
| `POST /api/jieshou/admin/users/revoke` | Bearer + 超管 | `{ userId }` | 200 `{ok:true,user}`，`verified=false` | 400 `cannot_revoke_admin`；404 `user_not_found`；403 `admin_only` |
| `POST /api/jieshou/admin/users/reject` | Bearer + 超管 | `{ userId }` | 200 `{ok:true}`，删除未批准账号（或已停用账号） | 400 `must_revoke_first`（仍批准的账号必须先停用）/`cannot_reject_admin`；404；403 |
| `POST /api/collections/users/auth-refresh` | Bearer | — | 仅 `verified=true` 的账号可续期；前端仍用于会话保持 | 401/403 |

- 内置 `POST /api/collections/users/records` 与 `POST /api/collections/users/auth-with-password` 已不再作为前端入口，且因 `createRule=null` / `authRule` 无法用于注册或未批准登录。
- 统一错误 `{code, message}`；`handleError` 不再回传堆栈。

## 5. 关键流程

### 5.1 首次部署 / 首任超管

1. 确认 `users` 集合已执行新策略（`setup_collections.py`）。
2. 所有者先在 `.env` 配置 `JIESHOU_SUPERADMIN_EMAILS` 并重启服务；打开应用会自动到登录页 → “申请使用” → 使用该邮箱注册并设置只有自己知道的密码。
3. 服务端识别为超管邮箱：`verified=true`、`approved_at=now` → 返回 `approved:true` → 前端自动调用登录 → 回到应用。
4. 首次登录本机无家庭：自动清空演示种子为空白档案 → 弹出“加入或创建一个家庭”（创建者按妈妈/数据所有者角色）。
5. 之后登录页使用该邮箱+密码登录；“我的”页出现“内部管理 → 用户审批”。

> 超管邮箱第一次注册即生效，请所有者在部署后尽快完成首次注册；若担心被抢注，可先临时设置仅自己知道的环境变量 `JIESHOU_SUPERADMIN_EMAILS` 完成注册，再改回正式邮箱。不要把管理后台直接暴露在公网。

### 5.2 普通成员申请与审批

1. 成员打开应用 → 被带到登录页 → “申请使用”填写称呼、邮箱、密码 → `POST /account/register` → 显示“申请已提交”，不创建登录态。
2. 成员尝试登录 → `POST /account/login` 返回 403 `pending_approval` → 登录页提示等待批准。
3. 超管在应用“我的 → 内部管理 → 用户审批 → 待批准”看到申请 → “批准”（`POST /admin/users/approve`）或“拒绝”（删除申请）。
4. 批准后成员用原邮箱密码登录 → 服务端返回 token；首次进入时清空本机演示数据 → 若没有家庭，打开“加入或创建一个家庭”：创建家庭并上传空白初始档案，或输入妈妈发来的 8 位邀请码加入。
5. 审批只控制“能不能使用应用”；家庭数据范围仍由“家庭邀请码角色（妈妈/共同照护者/祖辈只读）”决定，两者独立。

### 5.3 停用 / 恢复

1. 超管在“已批准”列表点“停用” → `verified=false`，保留 `approved_at` 与账号、家庭数据。
2. 该成员下一次任意自定义接口请求（同步轮询最迟 15 秒、或手动同步/操作）返回 403 `account_suspended` → 前端清 session，跳 `login.html?reason=suspended` 并提示“账号已被管理员停用”。
3. 其直接重新登录也会被 `POST /account/login` 以 `account_suspended` 拒绝。
4. 超管在“已停用”列表点“恢复访问” → `verified=true` → 成员可重新登录；本地同步元数据若仍匹配会自动恢复家庭绑定并继续同步。
5. 停用不会移除其家庭角色；如需同时收回家庭数据，请妈妈在“协作 → 邀请/管理”里移除成员。

### 5.4 退出登录 / 过期 / 被停用的页面跳转

| 场景 | 结果 |
|---|---|
| 账号中心点“退出登录”并确认 | 清 `jieshou_auth_v1`、保留 `jieshou_app_v4` 与 `jieshou_sync_v1`，`location.replace("login.html?reason=logout")` |
| token 过期且续期失败 | 清 session，跳 `login.html?reason=expired` |
| 账号被停用 | 清 session，跳 `login.html?reason=suspended`；登录页红色提示“账号已被管理员停用，请联系管理员恢复访问” |
| 未登录直接访问 `index.html` | `<head>` 内联脚本立即跳 `login.html`，不渲染主界面 |
| 重新登录同账号 | 若本地同步基线仍在且匹配：恢复绑定、拉取/合并；若本机无绑定而账号已有家庭：确认“进入已有家庭” |

## 6. 验收结果（2026-12-19 自测）

### 6.1 接口（对测试超管 `admin-e2e@test.local` 的临时白名单验证；结束后已还原正式配置并清空全部测试账号）

- [x] 客户端直连 `POST /api/collections/users/records` → 403；`users` 规则生效。
- [x] 普通邮箱注册 → 200 `pending:true`；结果不含 token。
- [x] 待批准登录 → 403 `pending_approval`；内置登录同样被拒（400/403）。
- [x] 白名单超管邮箱注册 → 200 `approved:true,isAdmin:true`，自动登录成功；`/me` 返回 `isAdmin:true`。
- [x] 超管列表看到待批准用户；非超管调用管理列表 → 403 `admin_only`。
- [x] 超管批准 → 200 `approved:true`、写入 `approvedAt`；用户登录成功，`/me.isAdmin=false`。
- [x] 停用 → `approved:false`；已有 token 调用 `/me` → 403 `account_suspended`；重新登录 → 403 `account_suspended`。
- [x] 重复邮箱注册 → 409 `email_exists`；错密码 → 400 `invalid_credentials`。
- [x] 恢复访问后可重新登录；拒绝后删除的待批准账号无法登录；超管不可被停用（400 `cannot_revoke_admin`）。
- [x] 管理接口对未登录/非超管拒绝；普通业务接口对停用账号拒绝。

### 6.2 浏览器端到端（Edge 无头 390×844）

- [x] 未登录打开 `/` → 自动跳 `login.html`；登录页精简版显示正常、无原生水平溢出；登录/申请 Tab、错误提示可用。
- [x] 申请使用 → 显示“申请已提交，等待管理员批准”，未保存登录态；尝试登录显示待批准提示、不跳转。
- [x] 测试超管登录 → 自动清理演示数据并弹出“加入或创建一个家庭”；我的页出现“内部管理”卡片；用户审批 Sheet 待批准/已批准/已停用三类计数正确、行内操作可用。
- [x] 超管批准申请人 → 申请人登录成功 → 绑定页显示“本机当前：还没有记录（仅档案）”（演示种子未上传）→ 创建家庭后本机 `sessions/visits/events=0`、家庭为 `[本人:owner]`、无家庭演示数据、状态已同步；非超管我的页不显示“内部管理”。
- [x] 超管停用该成员 → 成员点击同步后自动跳 `login.html?reason=suspended`，显示停用提示，登录态已清。
- [x] 超管恢复访问 → 成员重新登录自动恢复家庭绑定与同步；退出登录 → 自动跳 `login.html?reason=logout`。
- [x] 两设备同步回归（审批后登录）：妈妈空白建家 → 私有营养/症状同步 rev2 → 生成邀请码 → 爸爸加入（私有字段为空）→ 爸爸加待办 rev3 → 妈妈拉到 → 离线改同一交接备注触发冲突页（标签“交接卡 · 备注 / 注意事项”）→ 选本机版本合并 rev5 → 爸爸同步得到妈妈版本；无 JS 报错。
- [x] 测试用临时超管白名单、测试账号、测试家庭、临时转发与本地静态服务均已清理/关闭；业务集合为空、PocketBase 健康。

## 7. 边界与提醒

- 无邮箱验证：超管首次注册靠“邮箱属于白名单 + 首次注册”生效；请部署后尽快注册。超管邮箱写错或需要换人时，改后端环境变量 `JIESHOU_SUPERADMIN_EMAILS` 并重启容器。
- 无找回密码 / 改密码 / 换邮箱 / MFA；忘记密码当前需要管理员在后台重置（后续补）。
- 停用账号不会删除其家庭数据与成员记录；超管删除仅针对未批准或已停用账号，仍批准成员须先停用。
- 客户端门禁（跳登录页）只是使用体验与防误入；真正的数据保护依赖服务端 `authRule`、每请求 `requireActiveUser`、家庭角色与字段级脱敏。若应用安装包被转发，未批准的人只能看到登录/申请页，无法读取任何云端数据。
- 页面精简去掉了功能/技术说明，完整说明仍在 `docs/step3/` 与本文件；应用内仅保留必要的隐私、医疗免责声明与操作提示。
