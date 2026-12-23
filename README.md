# 接手 · 家庭照护手帖

> 从孕期到宝宝 0–3 个月，一家人共用的家庭照护操作台。  
> **把「我来吧」，变成真的接手。**

MIT 许可 · 安卓离线版 **0 权限 / 不联网** · 纯静态前端（无框架、无构建）· 可选 PocketBase 自托管多设备同步

<p align="center">
  <img src="site/screens/today-pregnancy.jpg" width="200" alt="孕期首页">
  <img src="site/screens/today-newborn.jpg" width="200" alt="新生儿首页">
  <img src="site/screens/records.jpg" width="200" alt="记录页">
  <img src="site/screens/together.jpg" width="200" alt="协作页">
  <img src="site/screens/night-today.jpg" width="200" alt="夜间模式">
</p>

<p align="center"><a href="https://xpsmsn.github.io/jieshou-care/">项目主页</a> · <a href="https://github.com/xpsmsn/jieshou-care/releases/latest">下载安卓离线版</a> · <a href="#自托管多设备同步可选">自托管部署</a></p>

---

## 它是什么

**接手**是一款家庭照护记录与交接工具：孕期健康、产检闭环、临产与待产包、新生儿喂养 / 睡眠 / 尿布 / 体温、成长曲线与疫苗、妈妈产后恢复，以及一家人的交接卡、家庭待办和陪检分工——全部放在一个手机优先、暖白纸感「手帖」界面里。

市面上的 App 大多只服务妈妈一个人，或者只做单点记录。接手把「孕期 → 分娩 → 0–3 个月」串成一条线，重点解决三件小事：

- **夜里记不清**：喂养、睡眠、尿布、体温三步记完，今日摘要自动汇总；
- **交接靠嘴说**：交接卡写清上一班情况、注意事项与待办，「我接手 / 已交接」留痕；
- **爸爸不知道从哪帮起**：给妈妈、给爸爸各自的今日三件小事清单，照着做就是帮忙。

## 两种形态，同一套页面

| | 安卓离线版（推荐自用） | 网页版 + 自托管 PocketBase |
|---|---|---|
| 适合 | 一个家庭在一台手机上共用；或不想折腾服务器的人 | 爸爸、妈妈、祖辈多台设备看同一份记录 |
| 登录 | 不需要 | 申请制账号 + 管理员审批 |
| 数据在哪 | 只保存在这台手机的 WebView 存储 | 你自己的服务器（PocketBase） |
| 联网 | **不联网、不申请任何权限**（APK 约 0.8 MB） | 需要自己配置 HTTPS 与备份 |
| 多设备 | 用「导出 JSON 备份 / 导入备份」搬家 | 自动同步 + 冲突逐项选择 + 角色字段脱敏 |
| 视角 | 「我的」里可切换 妈妈 / 爸爸 / 祖辈 | 按家庭角色（妈妈 / 爸爸 / 祖辈 / 月嫂） |

两者共用 `prototype/` 里的同一套前端：`index.html?local=1` 进入本地离线模式，`login.html` 进入自托管账号版。

## 功能一览

| 模块 | 能做什么 |
|---|---|
| **今天** | 孕期 / 新生儿两套驾驶舱：封面周数或天数、胎动状态卡、快捷四宫格、分角色今日三件小事、下一件大事、最近记录、提醒铃铛 |
| **孕期健康** | 胎动全屏计时（记录一次 / 撤销 / 暂停 / 结束小结 / 7 天统计与个人基线 / 超 6 小时自动暂停）、宫缩单点记录（自动算间隔）、体重血压、症状记录与就医提示、孕期心情打卡、1 分钟呼吸练习 |
| **营养与用药** | 饮水步进、四餐账本（26 种常见食物点选、份量步进、热量 / 蛋白合计）、用药 / 补充剂提醒与每日打卡（只按填写内容提醒，不给剂量建议） |
| **产检与临产** | 产检准备包（带什么 / 问什么 / 谁做什么）→ 记录指标与医生原话 → 下次预约自动更新；三级就医提示、待产包清单、120 入口；宝宝出生登记后自动切到新生儿阶段 |
| **新生儿照护** | 亲喂 / 瓶喂 / 泵奶条件字段、睡眠「正在睡 → 醒了」、尿布、体温（≥38℃ 提示就医）；近 24 小时摘要与全部照护时间线 |
| **成长与疫苗** | 体重 / 身长 / 头围个人趋势曲线；0–3 月龄 8 项里程碑清单；常见疫苗与体检时间表（可完成、撤销、增删改） |
| **家庭协作** | 交接卡（当前照护人 / 我接手 / 已交接 / 留痕）、家庭待办、陪检分工、通知偏好、本地成员管理 |
| **妈妈产后** | 情绪、疼痛、恶露、睡眠打卡；状态变化时给出支持提示与呼吸练习；爸妈共用同一份记录，祖辈只看共享摘要 |
| **我的与数据** | 档案与产检编辑、相册与封面（可换自己的照片）、12 张科普卡、隐私说明、日 / 夜间模式、导出 JSON / 导入备份 / 新建空白家庭 |

> 首次打开带有一份**虚构演示数据**（林晓 / 周航 / 小满一家）。在「我的 → 数据与备份 → 新建我的家庭」即可清空，开始记录你们自己的。

## 角色与边界

| 角色 | 能做什么 | 边界 |
|---|---|---|
| **妈妈** | 查看与记录全部内容；管理家庭成员、档案与提醒 | 每家庭最多一位妈妈（自托管版） |
| **爸爸** | 与妈妈同权：查看、记录、导出；作为创建者时保留家庭管理权 | 不再只是「打下手」 |
| **祖辈** | 查看宝宝照护记录、交接摘要与里程碑 | 只读；营养 / 用药 / 症状 / 心情明细不下发 |
| **月嫂**（预留） | 仅宝宝照护记录 | 不接触妈妈健康数据 |

- **离线版**：没有账号与云端鉴权，视角切换只影响界面文案与按钮；记录都在同一台设备上。
- **自托管版**：服务端强制鉴权，按家庭角色做字段级脱敏；冲突不自动覆盖，进入冲突页逐项选择。
- **医疗边界**：本应用不提供诊断、处方、剂量或停药建议，不能替代产检、胎心监护、儿保与急诊。胎动明显减少或消失、破水、出血、规律宫缩、剧烈腹痛、头痛眼花、胸闷、情绪危机等情况，请立即联系产检医院、拨打 120 或前往急诊。

## 快速开始

### 1）直接用安卓离线版

到 [Releases](https://github.com/xpsmsn/jieshou-care/releases/latest) 下载 `Jieshou-Android-v2.0.0.apk`（约 0.8 MB，Android 6.0+，**不申请任何权限**）。

1. 安装后打开即是「今天」，无需登录、无需联网；
2. 「我的 → 数据与备份 → 新建我的家庭」清空演示数据，填上预产期或宝宝生日；
3. 「我的」顶部「本机离线版」卡片里切换 妈妈 / 爸爸 / 祖辈 视角；
4. 换手机前点「导出备份」，JSON 会保存到 `Android/data/com.jieshou.family/files/Documents/`；新手机用「导入备份文件」恢复。

### 2）本地运行网页版（离线模式）

```bash
git clone https://github.com/xpsmsn/jieshou-care.git
cd jieshou-care
python -m http.server 4173 --bind 127.0.0.1 --directory prototype
# 浏览器打开 http://127.0.0.1:4173/index.html?local=1
```

也可以直接双击 `prototype/index.html` 后在地址后加 `?local=1`（`file://` 可用；无 ES Module、无构建）。

### 3）自托管多设备同步（可选）

需要 Docker 与一台可跑容器的机器（家里的 NAS / 小主机 / 云服务器）：

```bash
cd backend/pocketbase
cp .env.example .env   # 必填：JIESHOU_SUPERADMIN_EMAILS、ENCRYPTION、PB_ADMIN_EMAIL/PASSWORD
docker compose up -d
python3 setup_collections.py --env-file .env --url http://127.0.0.1:18090
```

然后在 `http://127.0.0.1:18090/_/` 创建 PocketBase 超级管理员，把 `prototype/` 的静态文件放进 `pb_public/`，用 HTTPS 反向代理对外。首次用 `JIESHOU_SUPERADMIN_EMAILS` 里的邮箱在登录页「申请使用」注册即自动成为超管，再在「我的 → 内部管理 → 用户审批」批准家人。

完整步骤、接口、字段权限与踩坑记录见 [`backend/pocketbase/README.md`](backend/pocketbase/README.md)。

### 4）自己构建安卓离线包

需要 Android SDK（`platforms/android-33` + `build-tools/34.0.0`）、JDK 17、Python 3，以及你自己的签名密钥：

```bash
export ANDROID_SDK="$HOME/Android/Sdk" JAVA_HOME="/path/to/jdk-17"
export KEYSTORE_PATH="$PWD/my-release.keystore" KEYSTORE_PASS="***" KEY_ALIAS="jieshou"
bash android/build.sh   # 产物：android/dist/Jieshou-Android-v2.0.0.apk
```

详见 [`android/README.md`](android/README.md)。仓库不包含任何签名密钥。

## 数据与隐私

- **不采集、不追踪**：没有统计 SDK、广告 SDK、第三方脚本，页面不引用外部字体或 CDN，离线可用。
- **数据在你自己手里**：离线版只写本机 `localStorage`（`jieshou_app_v4`，version 4）；自托管版写进你自己的 PocketBase。全部记录可一键导出 JSON。
- **也说实话**：本机存储不加密，公共设备请勿留下敏感记录；自托管版需自己维护 HTTPS、强口令与 `pb_data` 备份，不要把 18090 直接暴露公网。
- **演示数据为虚构**（林晓 / 周航 / 小满），不会上传；正式使用前可清空。

## 目录结构

```text
jieshou-care/
├─ prototype/              # 前端：手机优先 Web App（本地离线模式 + 自托管账号版）
├─ android/                # 安卓离线壳（WebView + 内置 assets/www）与构建脚本
├─ backend/pocketbase/     # 可选服务端：PocketBase hooks / 集合初始化 / compose 示例
├─ site/                   # 项目展示页（GitHub Pages）
├─ docs/
│  ├─ step1/               # 调研评审、PRD v0.1、MVP 范围与优先级
│  ├─ step2/               # 信息架构、关键流程、逐页规格、权限与数据事件
│  └─ step3/               # 账号与同步、准入审批、身份与家庭管理员设计
├─ research/               # 孕产与 0–3 个月照护工具尽调及产品方案
├─ LICENSE                 # MIT
└─ README.md
```

## 文档索引

- 产品调研与方案：[`research/`](research/)
- 产品需求（PRD v0.1）与 MVP 范围：[`docs/step1/`](docs/step1/)
- 信息架构 / 关键流程 / 页面规格 / 权限与数据：[`docs/step2/`](docs/step2/)
- 账号体系与多设备同步：[`docs/step3/01-account-sync-design.md`](docs/step3/01-account-sync-design.md)
- 准入与超级管理员审批：[`docs/step3/02-internal-approval.md`](docs/step3/02-internal-approval.md)
- 身份选择与家庭管理员：[`docs/step3/03-identity-and-family-manager.md`](docs/step3/03-identity-and-family-manager.md)
- 前端结构 / 修改指南 / 边界：[`prototype/README.md`](prototype/README.md)
- 服务端部署与接口：[`backend/pocketbase/README.md`](backend/pocketbase/README.md)
- 安卓离线包构建：[`android/README.md`](android/README.md)

## 已知边界

- 提醒（胎动 / 用药）只保存设置与页面内提示，不发送系统通知或闹钟；不做 PDF 就医摘要、OCR、AI 诊断 / 预测、硬件接入、PWA 离线安装、应用锁。
- 自托管版：同步为约 0.9 秒防抖上行 + 15 秒轮询，不是实时推送；无邮箱验证码 / 找回密码 / 退出家庭 / 转让管理员；不开启全局限流。
- 成长曲线是个人趋势，不含 WHO 百分位或达标判断；疫苗时间表是 0–3 月龄常见程序示例，以接种门诊为准。
- 科普与支持文案正式上线前需由产科 / 儿科 / 心理 / 药学专业人员逐条审核并标注来源日期。

## 贡献

欢迎 Issue 与 Pull Request：报 bug、补文档、分享你家的交接习惯、提交其他语言或地区版本。提交前请确认不包含任何个人健康数据、密钥或服务器地址。

## 许可

- 代码与文档：[MIT](LICENSE) © 2026 Jieshou contributors
- 默认封面照片来自 [Pexels](https://www.pexels.com/license/)（免费商用，逐张作者与链接见 [`prototype/img/CREDITS.md`](prototype/img/CREDITS.md)），可在「我的 → 相册与封面」换成自己的照片
- 本项目不构成医疗建议，详见上文「角色与边界」。
