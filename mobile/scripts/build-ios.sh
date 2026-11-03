#!/bin/sh
# Builds and installs countersign on a connected iPhone or iPad.
#
#   npm run device -- <device id>        (list ids with: xcrun devicectl list devices)
set -e

DEVICE="$1"
TEAM="${TEAM:-9M889Y6W88}" # Daniel Asaboro (Personal Team)
cd "$(dirname "$0")/.."

case "$PWD" in
  *" "*) echo "React Native's iOS build breaks on paths with spaces: $PWD" && exit 1 ;;
esac

if [ -z "$DEVICE" ]; then
  xcrun devicectl list devices
  echo "\nusage: npm run device -- <device id>"
  exit 1
fi

npm run bundle
npm run link:ios
CI=1 npx expo prebuild -p ios --no-install

export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 # CocoaPods needs a UTF-8 locale
(cd ios && pod install)

xcodebuild -workspace ios/countersign.xcworkspace -scheme countersign -configuration Release \
  -destination "id=$DEVICE" -derivedDataPath ios/build \
  DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration -quiet build

xcrun devicectl device install app --device "$DEVICE" ios/build/Build/Products/Release-iphoneos/countersign.app
xcrun devicectl device process launch --device "$DEVICE" com.danielasaboro.countersign
