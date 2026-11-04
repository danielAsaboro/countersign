// The screens share lib/collate.js and lib/geo.js with the peer, which live one
// folder up, so Metro has to watch that folder too
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
config.watchFolders = [path.resolve(__dirname, '../lib')]
module.exports = config
