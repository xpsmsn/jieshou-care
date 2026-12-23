# Step 3 · 真实账号、内部审批与多设备同步（已实现）

> 日期：2026-12-19  
> 状态：账号注册/登录、**内部申请与超管审批（超管邮箱由 `JIESHOU_SUPERADMIN_EMAILS` 配置，示例 `admin@example.com`）**、访问门槛、页面精简、会话保持、账号与本机数据关联、多设备同步、冲突处理、同步状态展示 **已实现并完成自测**。

## 交付物

| 目录 / 文件 | 内容 |
|---|---|
| `docs/step3/01-account-sync-design.md` | 账号/家庭/同步基础设计：页面、接口、数据模型、关键流程、冲突规则、权限边界与验收结果 |
| `docs/step3/02-internal-approval.md` | **内部准入改造（优先阅读）**：超管与审批模型、访问门槛、登录/管理接口、页面精简、干净起步、验收结果 |
| `docs/step3/03-identity-and-family-manager.md` | **身份选择与家庭管理员**：创建家庭可选妈妈/爸爸；爸爸创建者=家庭管理员但不看妈妈私密；`identity/is_owner` 字段、邀请妈妈、身份切换接口与页面、旧数据兼容与验收 |
| `prototype/login.html`、`prototype/css/auth.css`、`prototype/js/login.js` | 内部精简登录 / 申请使用页（申请后等待批准；登录页不再展示技术说明） |
| `prototype/js/api.js` | 账号客户端：登录/申请、会话存储、自动续期、统一请求与中文错误提示 |
| `prototype/js/sync.js` | 同步引擎：状态机、账号恢复、绑定/进入家庭、推送/拉取/轮询、三方合并、冲突队列、管理员接口封装 |
| `prototype/js/views-account.js`、`prototype/css/cloud.css` | 云同步卡片、账号中心、绑定身份、进入已有家庭、冲突处理、云端邀请；**超级管理员“内部管理/用户审批”卡片与面板** |
| `prototype/js/store.js`、`prototype/js/seed.js`、`prototype/js/views.js`、`prototype/js/views-sheets.js`、`prototype/js/app.js`、`prototype/index.html` | 演示种子标记与清理、云端状态应用、我的页精简、访问门槛跳转、审批动作、退出/停用跳转 |
| `backend/pocketbase/pb_hooks/jieshou.pb.js`、`jieshou_lib.js` | PocketBase 0.43 自定义接口：注册申请/登录校验、超管用户审批、家庭创建/加入、成员与邀请、同步读写（乐观锁 + 字段级权限/脱敏） |
| `backend/pocketbase/setup_collections.py`、`docker-compose.yaml`、`.env.example` | 集合初始化（含 `users` 准入策略与 `approved_at` 字段）与自托管部署示例配置 |
| `backend/pocketbase/README.md` | 部署、验证、超级管理员配置、排障与已知坑 |

## 快速体验

1. 起静态服务：`cd prototype && python -m http.server 4173 --bind 127.0.0.1`，打开 `http://127.0.0.1:4173/`（未登录会跳到 `login.html`）。
2. **所有者首次注册**：先在 `.env` 的 `JIESHOU_SUPERADMIN_EMAILS` 配好超管邮箱并部署后端；登录页切“申请使用”，用该邮箱注册并设置密码 → 自动批准为超级管理员并登录 → 创建家庭。
3. **审批他人**：成员在登录页“申请使用”注册 → 超管在“我的 → 内部管理 → 用户审批 → 待批准”点“批准” → 成员即可登录；可随时“停用/恢复”。
4. **家庭协作**：妈妈在“协作 → 邀请 / 管理”生成一次性邀请码 → 家人登录后输入邀请码加入。

> 自托管时把前端静态文件放进 PocketBase 的 `pb_public`（同源）或单独托管并用 `?api=` 指定后端；后端只绑回环 `127.0.0.1:18090`，由 HTTPS 反向代理或内网隧道对外。另见 `backend/pocketbase/README.md`。

## 验收入口

- 内部准入/审批：`docs/step3/02-internal-approval.md` §6
- 同步/冲突/权限：`docs/step3/01-account-sync-design.md` §8
- 前端功能说明与自测：`prototype/README.md`
