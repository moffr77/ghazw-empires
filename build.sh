#!/bin/bash
# Build غزو الأمم from a clean clone, with no arguments.
#
#   the web game (index.html, js/, css/, flags/) goes into the shell's
#   assets/www, the shell in android/ is rebuilt with apktool, and the APK lands
#   in dist/. The version comes from VERSION.
#
# The shell and the flags used to exist only inside the published APK, which is
# why a clean clone could not produce the app at all.
#
# Signing is optional: SIGNING_B64 (CI secret, JSON bundle) or KEYSTORE + KS_PASS
# + KEY_ALIAS signs it; without either the same APK comes out unsigned.
set -euo pipefail
cd "$(dirname "$0")"

V=$(tr -d ' \n\r\t' < VERSION)
CODE=$(printf '%s' "$V" | awk -F. '{printf "%d", ($1*10000)+($2*100)+($3+0)}')
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
BT=$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1); BT=${BT%/}
[ -n "${BT:-}" ] || { echo "no build-tools: set ANDROID_HOME" >&2; exit 1; }
[ -f "${APKTOOL:-/tmp/apktool.jar}" ] || { echo "no apktool: set APKTOOL to the jar" >&2; exit 1; }
APKTOOL=${APKTOOL:-/tmp/apktool.jar}

echo "[1/4] the web game into the shell"
rm -rf android/assets/www build dist && mkdir -p android/assets/www build dist
cp index.html android/assets/www/
cp -r js css web/flags web/img android/assets/www/
test -f android/assets/www/js/app.js
test -f android/assets/www/flags/eg.png || echo "note: no eg.png in the flags"

echo "[2/4] version into the shell"
python3 - "$V" "$CODE" <<'PY'
import re, sys
v, code = sys.argv[1], sys.argv[2]
p = 'android/apktool.yml'
s = open(p).read()
s, n1 = re.subn(r'versionCode:\s*\d+', 'versionCode: %s' % code, s, count=1)
s, n2 = re.subn(r'versionName:\s*\S+', 'versionName: %s' % v, s, count=1)
if n1 != 1 or n2 != 1:
    sys.exit('android/apktool.yml: expected one versionCode and one versionName')
open(p, 'w').write(s)
print('shell version %s (%s)' % (v, code))
PY

echo "[3/4] apktool build + align"
java -jar "$APKTOOL" b android -o build/unsigned.apk
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk

echo "[4/4] sign"
APK="dist/Ghazw-Empires-$V.apk"
if [ -n "${SIGNING_B64:-}" ]; then
  case "$SIGNING_B64" in
    \{*) printf '%s' "$SIGNING_B64" > build/signing.bin ;;
    *) printf '%s' "$SIGNING_B64" | base64 -d > build/signing.bin ;;
  esac
  if python3 tools/read-signing.py build/signing.bin; then
    KS=build/ks.jks; KSPASS=file:build/kspass; KPASS=file:build/keypass; ALIAS=$(cat build/alias)
  elif [ -n "${KS_PASS:-}" ] && [ -n "${KEY_ALIAS:-}" ]; then
    mv build/signing.bin build/ks.jks
    KS=build/ks.jks; KSPASS="pass:${KS_PASS}"; KPASS="pass:${KEY_PASS:-$KS_PASS}"; ALIAS=${KEY_ALIAS}
  else
    echo "SIGNING_B64 holds a keystore but no password came with it: building unsigned" >&2
    KS=""
  fi
elif [ -n "${KEYSTORE:-}" ]; then
  KS=$KEYSTORE; KSPASS="pass:${KS_PASS:?set KS_PASS}"; KPASS="pass:${KEY_PASS:-$KS_PASS}"; ALIAS=${KEY_ALIAS:?set KEY_ALIAS}
else
  KS=""
fi
if [ -n "$KS" ]; then
  "$BT/apksigner" sign --ks "$KS" --ks-pass "$KSPASS" --key-pass "$KPASS" --ks-key-alias "$ALIAS" \
    --min-sdk-version 23 --v1-signing-enabled=true --v2-signing-enabled=true --v3-signing-enabled=true \
    --out "$APK" build/aligned.apk
  "$BT/apksigner" verify --print-certs "$APK" | head -3
else
  echo "no keystore in the environment: the same APK, unsigned"
  cp build/aligned.apk "$APK"
fi
N=$(unzip -l "$APK" | grep -c 'assets/www/')
echo "the APK carries $N files under assets/www"
# the published 1.7 APK carries 477 files under assets/www (flags, images, the
# game); below 460 the app is missing something it needs to open
[ "$N" -ge 460 ] || { echo "the APK does not carry the game ($N files)" >&2; exit 1; }
ls -l "$APK"
sha256sum "$APK" | tee dist/SHA256SUMS
