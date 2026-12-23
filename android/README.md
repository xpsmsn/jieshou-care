# 接手 · 安卓离线版（v2.1.0）

> 把 `prototype/` 前端完整打进 APK 的 WebView 离线壳：**免登录、不联网、不申请任何权限**，数据只保存在手机的 WebView 存储里。

## 产物与规格

- 包名 `com.jieshou.family`，应用名「接手」，versionName 2.1.0（versionCode 6）
- minSdk 23（Android 6.0+），targetSdk 33
- **权限：无**（Manifest 未声明任何权限，包括网络权限；页面全部来自安装包内置 `assets/www`）
- 启动地址：`file:///android_asset/www/index.html?local=1`（本地离线模式，见下文）
- 体积约 0.8 MB（前端 JS/CSS/图片/页面 + 壳）
- 网络行为：无（没有接口地址、没有统计、没有第三方 SDK；点外链会用系统浏览器打开）

## 怎么用（离线版）

1. 应用启动直接进入「今天」，不再出现登录页；首次打开带演示数据（虚构的“林晓 / 周航 / 小满”一家）。
2. 「我的 → 数据与备份 → 新建我的家庭」清空演示数据，填上预产期 / 宝宝生日，开始记录自己的。
3. 「我的 → 本机离线版」卡片里可在 **妈妈 / 爸爸 / 祖辈** 视角间切换（同一台手机一家人共用；视角只影响文案与按钮，不改变数据）。
4. 「导出备份」会把全部记录写成 JSON，保存到应用专属目录：
   `Android/data/com.jieshou.family/files/Documents/jieshou-backup-日期.json`（Toast 会显示完整路径）。
   文件管理器里可能看不到 `Android/data`，可用系统“文件”App 或连电脑查看；换手机时用「导入备份文件」恢复。
5. 清理应用数据或卸载会清空本机记录，操作前先导出备份。

> 与网页版的区别：离线版不包含账号、审批与多设备同步。需要一家人多台设备看同一份记录，请用仓库里的网页版 + 自托管 PocketBase（见 `backend/pocketbase/README.md`）。

## 能力

- 加载内置页面（`WebSettings.setAllowFileAccess(true)` + DOM Storage，启用 JS）
- 导出备份：JS 调用 `window.JieshouAndroid.saveBackupFile(filename, content)`，由原生写入 `getExternalFilesDir(DIRECTORY_DOCUMENTS)` 并返回路径（无需存储权限）
- 导入备份 / 更换封面选图：`onShowFileChooser` 调起系统文件选择器（SAF）
- 外链（http/https/tel/mailto/sms）交给系统处理；应用内 `file:///android_asset/www/` 直接放行
- 返回键：先交给页面处理（关闭弹层 / 对话框、退出胎动全屏、从其它 Tab 回到「今天」），都处理不了才退到后台；页面加载失败时的重试页；奶油色启动页
- 宽屏适配：手机单列 + 折叠屏展开 / 平板（≥680px）两栏首页、居中弹层与悬浮底部导航

## 目录

```text
android/
├─ AndroidManifest.xml
├─ build.sh                     # 一键构建（Git Bash / macOS / Linux）
├─ java/com/jieshou/family/MainActivity.java
├─ res/                         # 图标、主题、字符串
└─ assets/www/                  # 构建时由 build.sh 从 prototype/ 复制生成（不提交）
```

## 自己构建

依赖：Android SDK（`platforms/android-33` + `build-tools/34.0.0`）、JDK 17、Python 3（向 APK 追加 `classes.dex`）。

```bash
# 1) 准备自己的签名密钥（仓库不包含任何 keystore；发布包必须用你自己的密钥签名）
keytool -genkeypair -keystore my-release.keystore -storetype PKCS12 \
  -alias jieshou -keyalg RSA -keysize 2048 -validity 10950 \
  -dname "CN=YourName, O=YourOrg, C=CN"

# 2) 构建（ANDROID_SDK / JAVA_HOME 按本机路径修改）
export ANDROID_SDK="$HOME/Android/Sdk"
export JAVA_HOME="/path/to/jdk-17"
export KEYSTORE_PATH="$PWD/my-release.keystore"
export KEYSTORE_PASS="你的密钥口令"
export KEY_ALIAS="jieshou"
bash android/build.sh
# 产物：android/dist/Jieshou-Android-v2.1.0.apk（未设置 KEYSTORE_* 时输出未签名包）
```

脚本流程：复制 `prototype/` 到 `android/assets/www` → `aapt2 compile/link`（带 `-A assets`）→ `javac -source 8 -target 8` → `d8` → 把 `classes.dex` 追加进 APK → `zipalign -p 4` → `apksigner` 签名并校验 v1/v2/v3。

> 修改 `prototype/` 后重新执行 `build.sh` 即可把新前端打进安装包；页面资源不远程加载，所以每次前端更新都需要重新打包。

## 签名与升级说明

- 仓库里**不包含**任何签名密钥（`.gitignore` 已排除 `*.keystore`、`android/build/`、`android/dist/`）。
- 公开 Release 里的 APK 由项目维护者的开源签名密钥签名（证书主题为 `CN=Jieshou, OU=Jieshou Care, O=Jieshou Open Source, C=CN`，不含个人信息）。
- 相同签名的后续版本可覆盖安装并保留本机记录；不同签名（包括自己构建的包、或更早的 v1.0 远程版）需要先卸载旧版再安装，卸载前请先导出备份。
- 若你自行构建发布，请使用自己的密钥并妥善保管；更换密钥会导致老用户无法覆盖升级。
