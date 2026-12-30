const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
// Offline games ship as self-contained documents.
config.resolver.assetExts.push('html')
module.exports = config
