#!/usr/bin/env bash
# 接手 · 安卓离线包构建脚本
# 把 prototype/ 前端打进 APK 的 assets/www，点击图标即可离线使用（免登录、不联网）。
#
# 需要：Android SDK（platforms/android-33 + build-tools 34.0.0）、JDK 17、python3（向 APK 追加 classes.dex）
# 环境变量：
#   ANDROID_SDK      SDK 目录（默认 ~/Android/Sdk，也可写 D:/Android/Sdk）
#   JAVA_HOME        JDK 目录（默认取 PATH 里的 javac/java）
#   VERSION_NAME     版本名（默认 2.0.0）
#   VERSION_CODE     版本号（默认 2）
#   KEYSTORE_PATH    签名 keystore（可选；不提供则只产出未签名包）
#   KEYSTORE_PASS    签名口令
#   KEY_ALIAS        签名别名（默认 jieshou）
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
SDK="${ANDROID_SDK:-$HOME/Android/Sdk}"
BT="${BUILD_TOOLS:-$SDK/build-tools/34.0.0}"
PLATFORM_JAR="${ANDROID_PLATFORM:-$SDK/platforms/android-33/android.jar}"
VERSION_NAME="${VERSION_NAME:-2.0.0}"
VERSION_CODE="${VERSION_CODE:-2}"

if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/javac" ]; then
  export PATH="$JAVA_HOME/bin:$PATH"
fi
PY="$(command -v python3 || command -v python || true)"
[ -n "$PY" ] || { echo "需要 python3（用于向 APK 追加 classes.dex）" >&2; exit 1; }
[ -f "$BT/aapt2" ] || [ -f "$BT/aapt2.exe" ] || { echo "找不到 aapt2：$BT" >&2; exit 1; }
[ -f "$PLATFORM_JAR" ] || { echo "找不到 android.jar：$PLATFORM_JAR" >&2; exit 1; }

OUT="$HERE/build"
DIST="$HERE/dist"
WWW="$HERE/assets/www"

rm -rf "$OUT" "$WWW"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST" "$WWW"

echo "==> 1/6 打包前端到 android/assets/www"
cp "$ROOT/prototype/index.html" "$ROOT/prototype/login.html" "$WWW/"
cp -r "$ROOT/prototype/css" "$ROOT/prototype/js" "$ROOT/prototype/img" "$WWW/"

echo "==> 2/6 aapt2 编译资源并链接 APK"
"$BT/aapt2" compile --dir "$HERE/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$HERE/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  -A "$HERE/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 23 --target-sdk-version 33 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  --auto-add-overlay

echo "==> 3/6 javac 编译 Java 源码"
# 用相对路径写 sources.txt，兼容 Windows 版 javac（@文件里的 /d/... 路径不被识别）
( cd "$OUT" && find ../java gen -name '*.java' > sources.txt \
  && javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM_JAR" -d classes @sources.txt )

echo "==> 4/6 d8 生成 classes.dex"
if [ -f "$BT/lib/d8.jar" ]; then
  ( cd "$OUT" && java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --lib "$PLATFORM_JAR" --min-api 23 --output dex $(find classes -name '*.class') )
else
  ( cd "$OUT" && "$BT/d8" --lib "$PLATFORM_JAR" --min-api 23 --output dex $(find classes -name '*.class') )
fi

echo "==> 5/6 把 classes.dex 放进 APK 并 zipalign"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
"$PY" - "$OUT/unsigned.apk" "$OUT/dex/classes.dex" <<'PYEOF'
import sys, zipfile
apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, "a", zipfile.ZIP_DEFLATED) as z:
    z.write(dex, "classes.dex")
PYEOF
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "==> 6/6 签名"
if [ -n "${KEYSTORE_PATH:-}" ] && [ -n "${KEYSTORE_PASS:-}" ]; then
  APK="$DIST/Jieshou-Android-v$VERSION_NAME.apk"
  SIGN_TOOL=()
  if [ -f "$BT/apksigner" ]; then SIGN_TOOL=("$BT/apksigner"); else SIGN_TOOL=(java -jar "$BT/lib/apksigner.jar"); fi
  "${SIGN_TOOL[@]}" sign \
    --ks "$KEYSTORE_PATH" --ks-key-alias "${KEY_ALIAS:-jieshou}" \
    --ks-pass "env:KEYSTORE_PASS" --key-pass "env:KEYSTORE_PASS" \
    --out "$APK" "$OUT/aligned.apk"
  "${SIGN_TOOL[@]}" verify --verbose "$APK" | head -8
  echo "已生成签名安装包：$APK"
else
  APK="$DIST/Jieshou-Android-v$VERSION_NAME-unsigned.apk"
  cp "$OUT/aligned.apk" "$APK"
  echo "未提供 KEYSTORE_PATH / KEYSTORE_PASS，只输出未签名包：$APK"
fi
ls -la "$APK"
