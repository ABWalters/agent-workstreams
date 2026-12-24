// The shared contract and core live in the hub's source, outside this package. Their own imports
// resolve from this app's node_modules, so the app builds with only its own install.
const path = require("node:path")
const { getDefaultConfig } = require("expo/metro-config")

const packages = path.resolve(__dirname, "../../packages")
const config = getDefaultConfig(__dirname)
config.watchFolders = [...(config.watchFolders ?? []), packages]

const shared = (name) => path.join(packages, name, "src/index.ts")
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === "@threadwrangler/contract")
    return { type: "sourceFile", filePath: shared("contract") }
  if (name === "@threadwrangler/core") return { type: "sourceFile", filePath: shared("core") }
  // A diff kept as a file is parsed on screen, as the web page does.
  if (name === "@threadwrangler/pages/code-model") {
    return { type: "sourceFile", filePath: path.join(packages, "pages/src/code-model.ts") }
  }
  const outside = context.originModulePath.startsWith(packages) && !name.startsWith(".")
  const from = outside ? { ...context, originModulePath: __filename } : context
  return from.resolveRequest(from, name, platform)
}

module.exports = config
