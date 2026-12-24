// Everything personal comes from the environment (see README.md): nothing identifying is in git.
import type { ExpoConfig } from "expo/config"

const bundleId = process.env.THREADWRANGLER_BUNDLE_ID ?? "com.example.threadwrangler"
const projectId = process.env.EAS_PROJECT_ID
const owner = process.env.EAS_OWNER
// Expo Go only asks for updates published for its SDK. Real builds take only updates that fit
// their native code, so the two never receive each other's.
const forExpoGo = process.env.THREADWRANGLER_EXPO_GO === "1"

const config: ExpoConfig = {
  // The name under the icon. The slug stays "workstreams": Expo ties it to the project id and it
  // cannot be changed.
  name: "Threadwrangler",
  slug: "workstreams",
  ...(owner ? { owner } : {}),
  version: "0.1.0",
  scheme: "threadwrangler",
  platforms: ["ios"],
  orientation: "default",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  runtimeVersion: { policy: forExpoGo ? "sdkVersion" : "fingerprint" },
  ...(projectId ? { updates: { url: `https://u.expo.dev/${projectId}` } } : {}),
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: true,
    infoPlist: {
      NSMicrophoneUsageDescription: "Records voice replies.",
      NSCameraUsageDescription: "Takes photos to attach to replies.",
      // Only the system's TLS: no export compliance question at each TestFlight upload.
      ITSAppUsesNonExemptEncryption: false,
      // https only, apart from the local development server.
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
    },
  },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-sqlite",
    "@react-native-community/datetimepicker",
    [
      "expo-image-picker",
      {
        photosPermission: "Attaches pictures to your messages.",
        cameraPermission: "Takes photos to attach to replies.",
      },
    ],
    [
      "expo-audio",
      {
        microphonePermission: "Records voice replies.",
        enableBackgroundPlayback: false,
        enableBackgroundRecording: false,
      },
    ],
    ["expo-secure-store", { faceIDPermission: false }],
    "expo-notifications",
  ],
  extra: projectId ? { eas: { projectId } } : {},
}

export default config
