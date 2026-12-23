# 权限、数据与埋点（Permissions / Data / Events）· Step 2-D

> 版本：v0.1｜日期：2026-12-19｜对应原型：`prototype/` v0.3（localStorage key `jieshou_mvp_v3`，version 3）  
> 说明：本文是 Step 3 技术方案（表结构/API/鉴权）的直接输入；原型只在单机模拟权限，正式版权限必须服务端强制。

---

## 1. 角色与权限矩阵

### 1.1 角色定义

| 角色 | roleKey | 说明 |
|---|---|---|
| 妈妈 | `owner` | 数据所有者；家庭管理员；情绪/恢复明细默认只给她自己看；可逐条控制是否共享给爸爸 |
| 爸爸/伴侣 | `co-caregiver` | 共同照护者；主操作者；可记录、交接、任务、导出；不可编辑档案/邀请/改家庭提醒 |
| 祖辈 | `viewer` | 只读；可看今日摘要、记录、交接摘要、知识卡；不可写/导出/重置 |
| 月嫂/临时照护者 | `temporary` | 仅宝宝照护记录 + 交接卡；权限可过期；操作留痕（MVP 仅成员列表展示，不做独立视角） |

### 1.2 功能权限矩阵

| 能力 | 妈妈 owner | 爸爸 co-caregiver | 祖辈 viewer | 月嫂 temporary（规划） |
|---|---|---|---|---|
| 查看今天/记录/协作（共享范围） | ✅ | ✅ | ✅（只读） | 仅宝宝照护 + 交接卡 |
| 胎动计时/补录/详情/统计 | ✅ | ✅ | 仅查看 | ❌ |
| 宫缩/体重血压记录 | ✅ | ✅ | ❌ | ❌ |
| 产检准备包/记录/详情 | ✅ | ✅ | 仅查看（不能提交表单） | ❌ |
| 待产包勾选 | ✅ | ✅ | ❌ | ❌ |
| 新生儿喂养/睡眠/尿布/体温 | ✅ | ✅ | ❌ | ✅ |
| 交接卡查看/确认/我接手 | ✅ | ✅ | 仅查看交接摘要（不能确认/接手） | ✅（限照护记录范围） |
| 家庭待办新增/勾选 | ✅ | ✅ | ❌ | 可查看交接待办（规划） |
| 家庭成员邀请/移除/改权限 | ✅ | ❌ | ❌ | ❌ |
| 编辑孕期档案/下一次产检 | ✅ | ❌ | ❌ | ❌ |
| 胎动提醒/家庭提醒设置 | ✅ | ❌ | ❌ | ❌ |
| 通知策略设置 | ✅ | ✅ | ❌ | ❌ |
| 妈妈恢复/情绪打卡 | ✅（本人） | ❌（只读已共享摘要） | ❌（只读已共享摘要） | ❌ |
| 妈妈打卡“共享给爸爸”开关 | ✅（逐条） | ❌ | ❌ | ❌ |
| 复制支持提示 | ✅ | ✅ | ✅（仅复制，不写） | ❌ |
| 疫苗/复查完成打卡 | ✅ | ✅ | ❌ | ❌ |
| 导出 JSON | ✅ | ✅ | ❌ | ❌ |
| 恢复演示数据（原型控制） | ✅ | ✅ | ❌ | ❌ |
| 切换主题/查看知识卡/隐私/关于 | ✅ | ✅ | ✅ | ✅ |
| 切换阶段（原型演示） | ✅ | ✅ | ❌ | ❌ |

### 1.3 原型实现方式（只做 UI 拦截，不等于正式鉴权）

- `ui.viewRole`（`dad|mom|viewer`）不写入 state，仅用于原型视角预览；默认 `dad`。
- `app.js` 中 `VIEWER_BLOCKED`：祖辈写操作集合 → Toast“当前为祖辈视角：只读，不能修改”；FAB 隐藏。
- `OWNER_ONLY`：`open-profile-edit`、`invite-family`、`open-reminder` → 爸爸点击 Toast“仅妈妈（数据所有者）可操作”。
- 表单提交再兜底：`ui.viewRole==='viewer'` 一律拦截；`momLogForm`/`profileForm`/`reminderForm` 仅 `mom`。
- 妈妈页：只有妈妈渲染可编辑表单；爸爸/祖辈只渲染 shared=true 的摘要与已共享列表。
- **正式版必须服务端强制**：每个读/写 API 校验成员角色、数据归属、共享字段；不能依赖前端隐藏按钮。

### 1.4 妈妈数据共享模型

- `momLogs[]` 每条含 `shared: boolean`（默认建议 `false`；原型种子今天/昨天为 `true` 便于演示爸爸已共享视图，历史一条 `false`）。
- 爸爸/祖辈只能读取 `shared=true` 的 `mood/pain/lochia/sleepHours/note`；未共享只能看到 `handoff.momStatus`（由妈妈/交接时填写）。
- 妈妈可随时关闭共享；关闭后爸爸视图中当天卡片回到“未共享”状态，支持提示退回通用/交接卡状态。
- 正式版需“敏感字段单独同意 + 撤回 + 访问记录（谁看过）”。

---

## 2. 数据模型（state，v3）

```json
{
  "version": 3,
  "theme": "light",
  "stage": "pregnancy",
  "recordsTab": "pregnancy",
  "profile": {},
  "family": [],
  "appointments": [],
  "visits": [],
  "sessions": [],
  "activeSession": null,
  "contractions": [],
  "vitals": [],
  "hospitalBag": [],
  "birthInfo": {},
  "newbornEvents": [],
  "handoff": {},
  "momLogs": [],
  "vaccines": [],
  "todayTasks": { "pregnancy": [], "newborn": [] },
  "tasks": { "pregnancy": [], "newborn": [] },
  "settings": {}
}
```

### 2.1 各对象字段

| 对象 | 字段 | 说明 |
|---|---|---|
| `profile` | `motherName/fatherName/babyName/dueDate/babyBirthDate/hospital/nextCheckup{date,time,items,place}` | 日期 YYYY-MM-DD；孕周=280−距预产期天数（clamp 0–320）；日龄=diff(today,birth)+1 |
| `family[]` | `id/name/role/roleKey/detail/tone` | roleKey：owner/co-caregiver/viewer/temporary；tone 仅样式 |
| `appointments[]` | `id/date/time/items/hospital/prep[]/questions[]/done` | 未完成按 `date+time` 升序为“下一次产检”；保存产检后 `done=true` |
| `visits[]` | `id/date/time/doctorNote/metrics/nextDate/photoName/createdAt` | 按 date 倒序；`nextDate` 可空；`photoName` 原型仅文件名 |
| `sessions[]`（胎动） | `id/date/startedAt/endedAt/durationSec/pausedSec/count/tapOffsets[]/source/position/note/createdAt/updatedAt` | 见 §2.2 |
| `activeSession` | `id/date/startedAt/accumulatedMs/runningSince/running/count/tapOffsets[]/position/note/autoPaused` | 进行中胎动；每次开始/点击/撤销/暂停/恢复即写；结束写入 `sessions` 并清空 |
| `contractions[]` | `id/date/at/durationSec/intervalMin/intensity/note` | 按 at 倒序；原型记录表单，正式版复用计时器 |
| `vitals[]` | `id/date/at/weight/systolic/diastolic/note` | 最新一条用于首页/孕期页 |
| `hospitalBag[]` | `id/group/text/done` | group：证件/妈妈/宝宝/爸爸 |
| `birthInfo` | `date/time/weightG/heightCm/delivery/hospital` | 演示数据；正式版由出生登记/用户填写 |
| `newbornEvents[]` | 公共：`id/type/at/note`；按类型：feed `method/amount/side/minutes/milk`；sleep `endAt/kind/minutes/ongoing`；diaper `kind`；temp `value`；vaccine/checkup `title/place`；handoff `to` | 按 at 倒序；近 24h 由 at 在 [now-24h, now] 过滤；`sleep` 进行中 `ongoing=true, endAt=null` |
| `handoff` | `current/shiftStart/momStatus/note/todo` | 确认交接：current 切对方、shiftStart=now、写 handoff 事件；我接手：current=爸爸、写事件 |
| `momLogs[]` | `date/mood/pain/lochia/sleepHours/note/shared` | 每天一条（upsert）；`shared` 控制爸爸可见性 |
| `vaccines[]` | `id/kind/title/due/place/note/done/doneAt` | kind：vaccine/checkup；完成写 `newbornEvents` 并置 done |
| `todayTasks[stage][]` | `id/text/tag/done` | 每条阶段 3 条；可勾选 |
| `tasks[stage][]` | `id/text/owner/done` | 家庭待办；owner 默认爸爸；可添加/勾选 |
| `settings` | `reminderEnabled/reminderTime/notifyHandoff/notifyAlert/notifyDigest` | 原型只保存；不发真实通知 |

### 2.2 胎动会话字段与计算口径（沿用 v0.2，稳定不变）

- `durationSec`：结束时有效毫秒 / 1000 四舍五入，最小 1；暂停不计入。
- `pausedSec = max(0, 墙钟总秒 − durationSec)`。
- `tapOffsets[]`：每次点击时的有效秒（整数，随点击顺序递增）；撤销时 pop；补录为空。
- `source = timer | manual`；`position` 可为空（补录“记不清”）。
- 平均每小时 = `count / (durationSec/3600)`，仅 `durationSec ≥1200` 展示/折算；卡片与详情对 <20 分钟显示“不折算”。
- 个人平时水平 = 近 7 天（不含今天）≥20 分钟记录的加权平均，至少 2 次；对比容差 `max(1, baseline×20%)`，只输出接近/偏低/偏高。
- 日期归属 `date = 开始日期`（跨午夜不拆分）；`date` 与 `startedAt` 的日期一致。
- 超 6 小时未结束：启动时自动暂停，`accumulatedMs` 封顶 6 小时，`autoPaused=true`。

### 2.3 原型种子（演示数据摘要）

- 日期相对今天生成：预产期 +25 天；宝宝出生日 −11 天（第 12 天）；下一次产检 +3 天 08:30；再下一次 +10 天。
- 胎动：今天 1 次（4 次/约 38 分钟/左侧卧）+ 过去 7 天 7 次；产检历史 2 条 + 预约 2 条；待产包 9 项（5 项已备）；宫缩 1 条；体重血压 2 条。
- 新生儿：喂/睡/尿/体温共 9 条近 24h 事件（自动 2-3 次、4-6 小时 2h20m、尿布 3 次 湿2脏1、体温 36.8）；交接卡当前爸爸、妈妈状态“已睡 1 小时 40 分”；妈妈打卡今天/昨天 shared=true、前天 shared=false；疫苗/42 天/2 月龄各 1 条。
- 家庭成员 4 人：林晓（妈妈 owner）、周航（爸爸 co-caregiver）、奶奶（祖辈 viewer）、王阿姨（月嫂 temporary）。

---

## 3. 通知规则

| 类型 | 是否推送 | 说明 |
|---|---|---|
| 产检/疫苗/42 天/复查提醒 | 必推（用户开启） | 提前 1 天 + 当天；具体时间本地化；原型仅保存胎动提醒设置 |
| 交接卡被查看/更新 | 必推 | “对方已接手/交接卡更新”；不群发 |
| 用户设定的异常阈值 | 必推 | 体温/喂养间隔/胎动等；需临床审核阈值；不用恐吓文案 |
| 每日/每周摘要 | 可选 | 早间三件事、晚间摘要、家庭周报 |
| 每一条喂养/尿布/睡眠记录 | **不推** | 仅 App 内时间线/交接卡展示 |
| 营销/课程/社区热门/家人点赞 | **不推** | 无广告、无运营推送 |

**夜间规则**：22:30–07:00 仅交接/用户标记紧急事项；可一键静音到几点；每个成员单独配置。  
**原型状态**：`settings.notify*` + `reminder*` 只保存开关与时间，不发送系统通知；真实实现需 Android 通知渠道/权限/WorkManager/前台服务（Step 3）。

---

## 4. 埋点事件（Step 3 落表）

> 原则：不采集原始健康内容（医生原话、备注、胎动 tapOffsets、情绪明细）；只采集事件类型、耗时、状态、角色、阶段、匿名 ID；可关闭分析；敏感字段不进日志。

| 事件名 | 触发时机 | 关键属性（示例） |
|---|---|---|
| `onboarding_completed` | 完成阶段/预产期设置 | stage, role |
| `invite_sent` / `member_joined` | 邀请/接受邀请 | roleKey |
| `today_viewed` | 今天页曝光 | stage, viewRole |
| `quick_sheet_opened` | 打开 FAB | stage |
| `fetal_session_started` | 点击开始记录（从入口） | entry(quick/record/fab/resume), position |
| `fetal_tap` | 每次记录一次（可采样/聚合，不存 offset） | elapsed_sec_bucket |
| `fetal_paused` / `fetal_resumed` | 暂停/继续 | elapsed_sec |
| `fetal_session_completed` | 结束保存 | duration_sec, count, source, position |
| `fetal_session_discarded` | 放弃/0 次丢弃 | elapsed_sec, count |
| `fetal_stats_viewed` | 打开胎动统计 | range=7d |
| `visit_pack_opened` | 打开准备包 | appt_days_until |
| `visit_record_saved` | 保存产检 | has_next_date, has_photo_name, source(appt/manual) |
| `contraction_logged` | 保存宫缩 | duration_sec, interval_min |
| `vitals_logged` | 保存体重血压 | (不记录具体数值，仅 has_weight/has_bp) |
| `feed_logged` | 保存喂养 | method, amount_bucket(len) |
| `sleep_started` / `sleep_ended` | 开始/结束睡眠 | minutes_bucket |
| `diaper_logged` | 保存尿布 | kind |
| `temp_logged` | 保存体温 | value_bucket(正常/偏高/高) |
| `handoff_sheet_opened` | 打开交接卡表单 | current |
| `handoff_confirmed` | 确认交接 | to, shift_minutes |
| `handoff_takeover` | 我接手 | previous |
| `task_added` / `task_completed` | 家庭待办 | stage |
| `mom_checkin_saved` | 妈妈保存打卡 | mood_bucket, pain_bucket, shared |
| `support_copied` | 复制支持提示 | viewRole |
| `vaccine_marked` | 标记疫苗/复查完成 | kind |
| `export_clicked` / `delete_session` | 导出/删除胎动 | — |
| `reset_demo` | 恢复演示数据 | —（仅原型） |

**北极星**：周有效交接家庭数（WHF）= 自然周内 ≥2 个不同成员产生活跃行为（记录/交接/任务）且 ≥1 次 `handoff_confirmed` 的家庭数。  
**护栏**：crash-free、p50 记录耗时、提醒送达、零数据丢失、导出/删除可用、情绪明细未授权访问数=0。

---

## 5. 隐私与合规边界（设计层）

- **数据最小化**：仅收集孕周/日龄、照护记录、交接卡、疫苗/复查、妈妈打卡；不采集通讯录、定位、设备标识（正式版如需统计用匿名 ID）。
- **本地优先**：原型全部 localStorage，无网络请求；正式版本地加密 DB + 可选加密同步；导出/删除免费。
- **敏感信息**：孕产妇健康、儿童信息、情绪数据属敏感个人信息；需单独同意/监护人同意；妈妈打卡逐条共享；访问留痕。
- **医疗安全**：不做诊断/处方/剂量；胎动/宫缩仅记录+就医提示；情绪只做自评+转介；疫苗/产检模板以医院/门诊为准；规则临床审核并版本化。
- **无广告**：不接广告/营销 SDK、不售卖数据、不做营销推送。
- **删除与导出**：导出 JSON 可用；胎动单条可删；重置清空本地数据（二次确认）。
- **上线前待补**：隐私政策、权限说明、DPIA、SDK 清单、App 备案/商店合规、加密存储、应用锁、备份/恢复、真实同步的端到端安全。

---

## 6. G2 需确认的数据/权限点

1. 妈妈打卡默认 `shared=false` 还是允许种子演示为 `true`？正式产品建议默认关闭，由妈妈逐次打开；原型种子今天/昨天为 true 仅便于演示。
2. 爸爸是否可以修改今日待办/通知设置？当前原型：可以；档案/邀请/提醒仅妈妈。
3. 祖辈是否可复制支持提示？当前原型：可以（只读复制），不产生写操作。
4. 月嫂在 MVP 是否仅展示成员/过期说明，不做独立视角？当前原型：是；正式版权限矩阵见 §1.2。
5. 数据字段与 localStorage key 是否作为 Step 3 API/表结构的起点？建议是：Step 3 产出一版正式 schema 与迁移方案。
