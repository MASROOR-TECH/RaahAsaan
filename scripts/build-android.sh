#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK directory}"
bt="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/classes" "$out/dex" dist
"$bt/aapt2" compile --dir android/res -o "$out/res.zip"
"$bt/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml -o "$out/base.apk" "$out/res.zip"
src=android/src/pk/raahasaan/mobile/MainActivity.java
if [[ -n "${ECJ_JAR:-}" ]]; then java -jar "$ECJ_JAR" -1.8 -proc:none -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$out/classes" "$src"
else javac -source 8 -target 8 -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$out/classes" "$src"; fi
(cd "$out/classes" && zip -qr "$out/classes.jar" .)
"$bt/d8" --min-api 26 --lib "$platform" --output "$out/dex" "$out/classes.jar"
(cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$bt/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
ks="${RAAH_DEBUG_KEYSTORE:-$HOME/.android/raahasaan-debug.p12}"
if [[ ! -f "$ks" ]]; then mkdir -p "$(dirname "$ks")"; keytool -genkeypair -keystore "$ks" -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 -validity 3650 -dname CN=RaahAsaan-Debug; fi
"$bt/apksigner" sign --ks "$ks" --ks-pass pass:android --out dist/RaahAsaan-debug.apk "$out/aligned.apk"
"$bt/apksigner" verify --verbose dist/RaahAsaan-debug.apk
