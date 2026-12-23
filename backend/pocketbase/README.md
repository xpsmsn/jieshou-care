# 接手 · PocketBase 服务端（账号 / 审批 / 家庭 / 多设备同步）

> 可选组件：安卓离线版不需要服务端；部署它才能让爸爸、妈妈、祖辈的多台设备同步同一份家庭记录。
> 运行环境：PocketBase 0.43.3（示例镜像 `ghcr.io/muchobien/pocketbase:latest`）+ 反向代理或内网穿透提供 HTTPS。

## 目录

| 文件 | 作用 |
|---|---|
| `docker-compose.yaml` | 部署示例：只绑定 `127.0.0.1:18090:8090`，挂载 `pb_hooks / pb_public / pb_data / pb_migrations` |
| `.env.example` | 环境变量模板（复制为 `.env` 后修改；`.env` 不提交） |
| `setup_collections.py` | 幂等创建业务集合 `families / family_members / family_invites`（已存在则跳过），不打印密码 |
| `pb_hooks/jieshou.pb.js` | 自定义路由 `/api/jieshou/*`（**必须 `.pb.js` 后缀才会被加载**） |
| `pb_hooks/jieshou_lib.js` | 公共工具：角色脱敏/清洗、成员与邀请查询等（CommonJS） |

## 快速开始（Docker）

```bash
cd backend/pocketbase
cp .env.example .env
# 编辑 .env：
#   JIESHOU_SUPERADMIN_EMAILS=你的超管邮箱（必填，否则没人能审批）
#   ENCRYPTION=<随机长字符串>
#   PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD（PocketBase 自带超管，用于建集合）
docker compose up -d

# 1) 在 http://127.0.0.1:18090/_/ 创建 PocketBase 超级管理员（邮箱与口令同 .env 里的 PB_ADMIN_*）

# 2) 初始化业务集合
python3 setup_collections.py --env-file .env --url http://127.0.0.1:18090
# 输出应包含：+ 已创建：families / family_members / family_invites，users：createRule='' passwordAuth=True

# 3) 把前端静态文件放进同源目录（PocketBase 会在站点根路径托管 pb_public）
mkdir -p pb_public
cp -r ../../prototype/{index.html,login.html,css,js,img} pb_public/
```

- 通过 HTTPS 访问站点根路径即可：页面与 `/api` 同源，前端会自动使用当前域名作为接口地址（非 localhost 的 http(s) 站点）。
- 也可单独托管前端，用 `?api=https://你的接口地址` 或 `localStorage.jieshou_api_base` 指定接口。
- **首次注册**：用 `JIESHOU_SUPERADMIN_EMAILS` 里的邮箱在登录页「申请使用」注册并自设密码 → 自动批准为超级管理员；之后用它在「我的 → 内部管理 → 用户审批」批准家人。

> 本机开发示例：`cd prototype && python -m http.server 4173 --bind 127.0.0.1`，打开 `http://127.0.0.1:4173/?api=http://127.0.0.1:18090`。

## 认证与内部准入

- 前端不走 PocketBase 内置注册/登录。`users` 集合规则改为 `createRule/updateRule/listRule/deleteRule = null`、`viewRule = "id = @request.auth.id"`、`authRule = "verified = true"`，并新增 `approved_at` 字段。
- 自定义认证接口（无需登录态）：
  - `POST /api/jieshou/account/register` `{name,email,password,passwordConfirm}` → 普通邮箱 `{approved:false,pending:true,...}`；超管邮箱首次注册 `{approved:true,isAdmin:true,...}`。
  - `POST /api/jieshou/account/login` `{email,password}` → `{token,record:{id,email,name,isAdmin}}`；未批准 `403 pending_approval`；停用 `403 account_suspended`。
- 超管接口（Bearer + 超管邮箱）：`GET /api/jieshou/admin/users`、`POST /api/jieshou/admin/users/approve|revoke|reject`（`{userId}`）。业务接口统一经 `requireActiveUser` / `requireMember` 校验，未批准或已停用账号返回 403。
- 超级管理员判定：邮箱小写匹配 `JIESHOU_SUPERADMIN_EMAILS`（逗号分隔可多个）；默认空，**部署前必须配置**。更换超管改 `.env` 后重启容器。

## 身份与家庭管理员

- `family_members` 含 `identity`（`mom/dad/viewer/helper`）与 `is_owner`（bool）；`family_invites.role` 支持 `owner`（妈妈）。
- 数据权限：妈妈与爸爸同权（`redactForRole` / `sanitizeIncoming` 对 `owner` 与 `co-caregiver` 都返回完整快照）；祖辈（`viewer`）与临时月嫂（`temporary`）做字段脱敏 / 仅照护白名单（含隐藏 `mealLogs`）；`is_owner=true` 负责邀请/移除成员、编辑档案与家庭提醒；每家庭最多一位妈妈。
- `POST /api/jieshou/family/create` 支持 `identity:"mom"|"dad"`；`POST /api/jieshou/invites` 允许 `role:"owner"`；`POST /api/jieshou/family/switch-identity {identity}` 仅家庭管理员本人可切换爸爸/妈妈（已有其他妈妈返回 409 `mom_exists`）。
- 完整模型、接口、冲突规则与验收见 `docs/step3/01-account-sync-design.md`、`02-internal-approval.md`、`03-identity-and-family-manager.md`。

## 验证

```bash
# 健康检查
curl -sS http://127.0.0.1:18090/api/health
# 未带 token 必须 401
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18090/api/jieshou/me
# 客户端直连注册必须 403（createRule=null）
curl -sS -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:18090/api/collections/users/records \
  -H 'Content-Type: application/json' -d '{"email":"x@test.local","password":"12345678","passwordConfirm":"12345678"}'
# 普通用户 token 直连业务集合也必须 403
curl -sS -o /dev/null -w '%{http_code}\n' -H "Authorization: <user-token>" \
  http://127.0.0.1:18090/api/collections/families/records
```

## 实现约束 / 踩坑记录

- **hook 后缀**：PocketBase 0.43 只加载 `pb_hooks` 下 `.pb.js`，普通 `.js` 不会成为 hook。
- **handler 隔离**：每个 `routerAdd` handler 运行在独立 Goja VM，不能引用文件内其他函数/变量或闭包（会 `ReferenceError: ... is not defined`）；每个 handler 顶部 `var L = require(__hooks + "/jieshou_lib.js")`。
- **不要写未调用 `e.next()` 的 `onBootstrap`**：会阻断启动链（日志 `OnBootstrap hook didn't fail but the app is still not bootstrapped`）。
- **`snapshot` 用 `text` 存 JSON 字符串**：0.43 通过 Record.get 读 `json` 字段会得到字节数组，不利于 JSVM 处理；改为 `text(max=2000000)` 存 `JSON.stringify` 结果。
- **`sort=-created` 在 `family_invites` 上会 400**：改用 `sort=-expires_at` 后在 JS 按 `createdAt` 倒序。
- **错误返回**：`requireMember` 不要直接写响应，应返回错误对象由路由统一 `L.fail(e, ...)`，否则容易输出两段 JSON。
- **事务**：创建家庭、加入家庭、同步写入用 `$app.runInTransaction`；写入时在事务内比较 `baseRev`，不一致返回 409（不写）。
- **未做**：SMTP/找回密码、邮箱验证、限流、一个账号加入多个家庭（`user` 唯一索引）、退出/解散家庭、所有权转让。

## 安全提醒

- **不要把 18090 直接暴露到公网**。需要外网访问时用 HTTPS 反向代理（Caddy / Nginx / 云隧道）或仅 Tailscale 内网可达；PocketBase 管理后台在 `/_/`，请使用强口令并尽量限制其访问来源。
- `.env`、`pb_data/`、任何 keystore 都不要提交到仓库；定期备份 `pb_data` 并确认能恢复。
- 家庭数据属于敏感个人信息：开启 HTTPS、使用强口令、不要把邀请码或登录地址发到公开群。
