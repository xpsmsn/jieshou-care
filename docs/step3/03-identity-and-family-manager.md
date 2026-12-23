# 身份选择与家庭管理员（爸爸也可以是创建者）· Step 3-C

> 日期：2026-12-19｜状态：已实现并自测  
> 背景：超管“章鱼”是爸爸，创建家庭时此前固定成为“妈妈（数据所有者）”，界面显示奇怪；需要允许创建家庭时选择 妈妈 / 爸爸，并让爸爸创建者仍可管理家庭。  
> 本文修订 `02-internal-approval.md` 与 `01-account-sync-design.md` 中的创建家庭、成员角色、邀请与权限规则。

---

## 1. 模型：身份与家庭管理员分开

旧模型把 `family_members.role = "owner"` 同时当作“妈妈 + 家庭唯一管理员”，导致爸爸创建时只能显示妈妈。现改为两层：

| 维度 | 字段 | 取值 | 作用 |
|---|---|---|---|
| 数据身份 | `identity`（新增） | `mom` 妈妈 / `dad` 爸爸 / `viewer` 祖辈 / `helper` 月嫂 | 决定界面视角与数据权限（隐私脱敏、能记录什么） |
| 家庭管理员 | `is_owner`（新增 bool） | true / false | 决定能否邀请/作废邀请码、移除成员、编辑家庭档案、调整胎动提醒 |
| 兼容角色 | `role`（保留） | `owner`（仅妈妈）/ `co-caregiver`（爸爸）/ `viewer` / `temporary` | 兼容旧接口与 DTO：由 identity 推导；爸爸即使 `is_owner=true`，`role` 仍是 `co-caregiver` |
| 展示 | — | — | 爸爸且 `is_owner=true` 时 `roleLabel = "爸爸（共同照护者） · 家庭管理员"`；妈妈始终 `"妈妈（数据所有者）"` |

- **约束**：一个家庭最多一位妈妈（`identity=mom`）——妈妈是唯一可查看/填写营养、用药、症状、未共享心情、产后恢复打卡的身份。
- **创建家庭**：创建者自动 `is_owner=true`（家庭管理员）；身份由用户选择：
  - 选“妈妈 · 数据所有者” → `role=owner, identity=mom, is_owner=true`（与旧行为一致）。
  - 选“爸爸 · 共同照护者” → `role=co-caregiver, identity=dad, is_owner=true`。可邀请/管理家人、编辑档案与提醒，但看不到妈妈私密健康记录；界面为爸爸视角。
- **邀请角色**：`family_invites.role` 增加 `owner`（妈妈）；管理员可为家庭邀请 妈妈 / 爸爸（共同照护者）/ 祖辈只读。妈妈邀请码加入后成为 `role=owner, identity=mom, is_owner=true`。
- **旧数据兼容**：缺失 `identity/is_owner` 的记录按 `role` 推断：`owner→mom/管理员`、`co-caregiver→dad/非管理员`。因此既有“默认成为妈妈”的创建者记录会被识别为“妈妈 + 管理员”，可在账号页一键切换为爸爸，无需改库。
- `families.owner` 仍保存创建者账号 id，但不再作为权限判断依据；权限只看 `is_owner` / `identity`。

## 2. 服务端字段与权限

### 2.1 集合变更（`setup_collections.py` 幂等补齐）

- `family_members` 新增：`identity`（select：mom/dad/viewer/helper，非必填，旧数据空）、`is_owner`（bool，非必填，旧数据 false）。
- `family_invites.role` 取值新增 `owner`（`["owner","co-caregiver","viewer","temporary"]`）。
- 仅 PATCH 字段定义，不重建集合、不删除已有数据；`users` 准入策略不变。

### 2.2 权限判定

- **数据权限看 `identity`（`dataRoleOf`）**：
  - mom → owner：全量快照、可写全部（含营养/用药/症状/心情/恢复）。
  - dad → co-caregiver：读写照护、产检、疫苗、成长、交接、待办、通知；**始终不返回、不接受**营养/用药/症状/未共享心情/未共享恢复打卡。
  - viewer → 只读；helper → 仅照护/成长/里程碑。
- **家庭管理看 `is_owner`**：邀请列表/生成/作废、移除成员、`switch-identity` 都要求 `is_owner`（旧 `role=owner` 也算）。
  - 成员移除：不能移除任何管理员（含爸爸管理员）或妈妈。
  - 管理员爸爸可写 `profile` 全字段与 `settings.reminder*`（`sanitizeIncoming` 增加 `isOwner` 放行），仍不可写妈妈私密数组。
- **一位妈妈**：`switch-identity` 切到妈妈或邀请 `owner` 加入前校验家庭内是否已有其他妈妈；有则 `409 mom_exists`。

## 3. 接口变更

| 方法与路径 | 鉴权 | 请求 | 行为 / 响应 |
|---|---|---|---|
| `POST /api/jieshou/family/create` | Bearer（已批准） | 新增 `identity: "mom"\|"dad"`（缺省按 mom 兼容） | 按身份创建创建者成员并设 `is_owner=true`；响应 `role` 为数据角色（爸爸创建返回 `co-caregiver`，`identity:"dad"`、`isOwner:true`、`roleLabel` 含家庭管理员），`state` 按数据角色返回 |
| `POST /api/jieshou/invites` | 管理员 | `role` 允许 `owner/co-caregiver/viewer` | 生成对应身份邀请码；非管理员 403 `owner_only` |
| `POST /api/jieshou/family/join` | Bearer（已批准） | 同前 | `owner` 邀请 → `role=owner, identity=mom, is_owner=true`；`co-caregiver` → dad 非管理员；`viewer` → viewer；`temporary` → helper |
| `POST /api/jieshou/family/switch-identity` **新增** | Bearer + 家庭管理员 | `{ identity: "mom" \| "dad" }` | 本人身份在妈妈/爸爸间切换：`dad` → `role=co-caregiver, identity=dad, is_owner=true`；`mom` → `role=owner, identity=mom, is_owner=true`，但已有其他妈妈时 `409 mom_exists`；其他取值 `400 invalid_identity`。响应结构同创建/加入（含 `user/membership/family/roleLabel/members/state`，状态按新身份脱敏），客户端可直接应用 |
| `GET /api/jieshou/me`、`GET /api/jieshou/members`、同步/邀请/移除响应 | Bearer | — | `membership`/`members[]` 增加 `identity`、`isOwner`；`role` 改为数据角色；`roleLabel` 对爸爸管理员带“· 家庭管理员”；顶层 `role/isOwner/identity` 同步 |

> `user` 返回的 `isAdmin` 仍是平台超管；`isOwner` 是家庭管理员，两者独立（平台超管不一定属于家庭管理员；家庭管理员也不一定是平台超管）。

## 4. 前端页面变更

| 位置 | 变更 |
|---|---|
| 绑定页·创建家庭表单 | 新增必选身份：`妈妈 · 数据所有者` / `爸爸 · 共同照护者`（默认都不选中，未选提交提示“请选择你在家庭里的身份：妈妈或爸爸”）；创建者提示“会成为家庭管理员；即使选择爸爸也能邀请和管理家人，但看不到妈妈的私密健康记录” |
| 创建成功处理 | `sync.createFamily({ identity })`；若选爸爸且本机档案仍是自动生成的“本人=妈妈/对方=爸爸”，自动改为爸爸=本人称呼、妈妈=妈妈，再随快照提交（不再出现“章鱼是妈妈”） |
| 我的·编辑档案 | 显示条件与提交校验由“仅妈妈”改为“妈妈 **或家庭管理员**”；爸爸管理员可编辑家庭档案与胎动提醒 |
| 协作·家庭成员 | “邀请 / 管理”按钮由“仅妈妈或家庭管理员”显示；普通爸爸仍只读提示 |
| 云端邀请页 | 身份选项改为 妈妈 · 数据所有者 / 爸爸 · 共同照护者 / 祖辈 · 只读；默认选中家中缺少的角色（无妈妈默认妈妈，否则默认爸爸）；成员行对管理员/妈妈不显示移除按钮，显示“管理员” |
| 账号中心 | 新增“我在家庭里的身份”块：显示当前身份（爸爸管理员含“· 家庭管理员”），管理员可点 **切换为爸爸 / 切换为妈妈**；二次确认说明隐私影响；成功后关闭弹层、切换 `ui.viewRole`、更新云端并刷新 |
| 云同步卡片 | 角色文案带 `· 家庭管理员`；其余不变 |
| 账号与权限提示 | 管理员操作 toast 改为“仅妈妈或家庭管理员可操作”；爸爸管理员仍不能写妈妈私密健康/心情，需切换为妈妈或邀请妈妈账号 |

## 5. 关键流程

### 5.1 爸爸创建家庭

1. 爸爸账号登录（已批准）→ 未绑定 → “加入或创建一个家庭”。
2. 填家庭名、本人称呼，选择身份 **爸爸 · 共同照护者** → `POST /family/create {identity:"dad"}`。
3. 服务端创建家庭与成员：`role=co-caregiver, identity=dad, is_owner=true`；响应 `uiRole=dad`、`roleLabel="爸爸（共同照护者） · 家庭管理员"`。
4. 客户端应用响应（界面即爸爸视角，不显示妈妈专属营养/症状/心情入口），本机档案自动改为“爸爸=章鱼、妈妈=妈妈”；创建者仍可在“协作”邀请家人、在账号页切换身份。
5. 邀请妈妈：生成“妈妈 · 数据所有者”邀请码 → 妈妈账号注册/登录后加入 → `role=owner, identity=mom, is_owner=true`；妈妈可见并填写自己的私密健康记录，爸爸拉取时这些字段仍为空。

### 5.2 已有“默认妈妈”创建者改回爸爸

1. 现有记录（如章鱼的家）缺 `identity`，被兼容识别为：`identity=mom, is_owner=true, role=owner`。
2. 打开“我的 → 账号与同步 → 账号（或云卡片‘账号’）”→ “我在家庭里的身份”显示“妈妈（数据所有者）”，点 **切换为爸爸**。
3. 二次确认后 `POST /family/switch-identity {identity:"dad"}`：服务端将成员更新为 `role=co-caregiver, identity=dad, is_owner=true`（家庭数据不删除）。
4. 客户端用响应里的爸爸视角脱敏状态覆盖本机可见状态；若档案仍为自动默认（妈妈=本人称呼、爸爸=爸爸），自动交换为爸爸=本人称呼、妈妈=妈妈并同步。
5. 此后界面为爸爸；营养/症状/心情等私密记录隐藏且不随爸爸同步下发（仍保存在云端，妈妈加入后可见）。如果误切想恢复，在同一位置可切回妈妈（前提是家里没有另一位妈妈）。

### 5.3 身份切换约束

- 仅 `is_owner` 成员可切换自己的身份；普通爸爸/祖辈无入口、接口也 403 `owner_only`。
- 切妈妈：家里必须有且仅有自己一位妈妈；已有其他妈妈 → 409 `mom_exists`。
- 切爸爸：始终允许管理员本人；家庭可以没有妈妈（此时妈妈私密数据暂无人可查看，直到邀请妈妈）。
- 切换后云端 `rev` 不因身份本身变化而改动快照（只有客户端修正档案的推送才产生新 rev）；但客户端会用新身份重新应用脱敏后的云端状态，避免爸爸本地残留妈妈私密内容。

## 6. 验收结果（2026-12-19）

### 6.1 接口（临时测试超管白名单验证结束后已移除；仅清理 `@test.local` 测试账号与测试家庭，保留真实“章鱼的家”）

- [x] 爸爸身份创建家庭 → `role=co-caregiver, identity=dad, isOwner=true, roleLabel="爸爸（共同照护者） · 家庭管理员"`；`/me` 一致。
- [x] 爸爸管理员可创建 `owner`（妈妈）邀请码与 `viewer` 邀请码；妈妈加入后 `role=owner, identity=mom, isOwner=true`。
- [x] 妈妈写入营养/症状 rev2；爸爸管理员拉取 rev 变更仍看不到（空数组），确认数据权限按身份不按管理员。
- [x] 爸爸管理员推送档案（宝宝小名）、提醒时间（21:00）与待办被接受；仍保留妈妈私密记录不被覆盖。
- [x] 已有妈妈时爸爸切妈妈 → 409 `mom_exists`。
- [x] 无妈妈家庭：爸爸切妈妈成功（`role=owner,identity=mom,isOwner=true`）；妈妈切回爸爸成功且保留 `isOwner=true` 与管理员标签。
- [x] 非法身份值 → 400 `invalid_identity`；爸爸管理员可移除 viewer；不能移除管理员账号（400 `cannot_remove_owner`）。

### 6.2 浏览器（Edge 无头 390×844）

- [x] 新审批爸爸账号登录 → 绑定页显示身份选项且默认都未选；不选提交 → toast“请选择你在家庭里的身份：妈妈或爸爸”，未创建家庭。
- [x] 选“爸爸 · 共同照护者”创建 → 绑定成功、`uiRole=dad`、`isOwner=true`、角色标签含“家庭管理员”；档案名自动为“爸爸=章鱼二号、妈妈=妈妈”；我的页出现编辑档案按钮；云卡片显示“爸爸（共同照护者） · 家庭管理员 · 已同步”。
- [x] 协作页对爸爸管理员显示“邀请 / 管理”；邀请页身份选项为 妈妈/爸爸/祖辈，因家中无妈妈默认选中“妈妈 · 数据所有者”；生成邀请码成功。
- [x] 账号页显示“我在家庭里的身份 · 当前：爸爸（共同照护者） · 家庭管理员 / 切换为妈妈”；确认切换后 `uiRole=mom`、`role=owner`、档案名自动交换为“妈妈=章鱼二号、爸爸=爸爸”、状态已同步；再切回爸爸成功并保持管理员。
- [x] 无 JS 页面错误；切身份后页面与数据视图按新身份刷新。

## 7. 边界提醒

- **“妈妈”只有一个**：爸爸管理员不能代替妈妈查看/填写妈妈私密健康记录；需要这类内容时请妈妈账号加入并填写。若长期没有妈妈，可管理员切为妈妈后再切回，或多给管理员一个“妈妈”身份需先无其他妈妈。
- **修改 `displayName`**：目前成员称呼在加入/创建时写入 `family_members.display_name`，没有单独的“改称呼”UI；如需修改可后续补。身份切换时自动交换档案称呼仅针对自动默认值，不覆盖手填的家人称呼。
- **管理员移除**：不能移除管理员或妈妈；如确需转移管理权/退出家庭，尚未做专门流程（可后续补“转让管理员/退出家庭”）。
- **超管≠家庭管理员**：平台超管看“内部管理/用户审批”，不自动获得任何家庭的数据访问；家庭访问仍由家庭身份/角色决定。
