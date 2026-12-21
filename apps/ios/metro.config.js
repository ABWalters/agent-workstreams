// The bridge contract and the id rule live in the hub's source, outside this package.
const path = require("node:path")
const { getDefaultConfig } = require("expo/metro-config")

const config = getDefaultConfig(__dirname)
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, "../../src/shared"),
  path.resolve(__dirname, "../../src/store"),
]

module.exports = config
