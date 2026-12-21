// Everything personal comes from the environment (see README.md): nothing identifying is in git.
import type { ExpoConfig } from "expo/config"

const bundleId = process.env.WORKSTREAMS_BUNDLE_ID ?? "com.example.workstreams"
const projectId = process.env.EAS_PROJECT_ID
const owner = process.env.EAS_OWNER

const config: ExpoConfig = {
  name: "Workstreams",
  slug: "workstreams",
  ...(owner ? { owner } : {}),
  version: "0.1.0",
  scheme: "workstreams",
  platforms: ["ios"],
  orientation: "default",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  runtimeVersion: { policy: "fingerprint" },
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
