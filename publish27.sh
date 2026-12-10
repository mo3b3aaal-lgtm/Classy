#!/bin/bash
# Build and publish Classy 2.7 signed with the stable key.
# Requires: /tmp/classy-key-pass containing the keystore passphrase (mode 600),
#           the GitHub token file, and a built dist/ already copied into android/.
set -euo pipefail
export JAVA_HOME=/downloads/tools/jdk-21.0.13.1+2
export PATH=$JAVA_HOME/bin:$PATH
cd /downloads/classy/android
PASS="$(cat /tmp/classy-key-pass)"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in classy-release.jks.enc -out classy-release.jks -pass pass:"$PASS"
printf 'storeFile=classy-release.jks\nstorePassword=%s\nkeyAlias=classy\nkeyPassword=%s\n' "$PASS" "$PASS" > keystore.properties
echo "sdk.dir=/downloads/tools/android-sdk" > local.properties
./gradlew assembleDebug --no-daemon --console=plain 2>&1 | tail -3
APK=app/build/outputs/apk/debug/app-debug.apk
ls -l "$APK"
sha256sum "$APK"
BT=/downloads/tools/android-sdk/build-tools/35.0.0
"$BT/aapt2" dump badging "$APK" | head -1
"$BT/apksigner" verify --print-certs "$APK" | head -3
