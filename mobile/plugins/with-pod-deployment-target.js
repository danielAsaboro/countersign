// Xcode 27 refuses pod targets that still declare iOS 9 (SDWebImage's resource bundle does).
// Raise any pod target below iOS 15.1 after `pod install`; leave higher ones alone.
const { withDangerousMod } = require('expo/config-plugins')
const fs = require('fs')
const path = require('path')

const MARK = '# countersign: pod deployment target'

module.exports = (config) =>
  withDangerousMod(config, [
    'ios',
    (config) => {
      const file = path.join(config.modRequest.platformProjectRoot, 'Podfile')
      let podfile = fs.readFileSync(file, 'utf8')
      if (!podfile.includes(MARK)) {
        podfile = podfile.replace(
          /post_install do \|installer\|\n/,
          `post_install do |installer|
    ${MARK}
    installer.pods_project.targets.each do |t|
      t.build_configurations.each do |c|
        target = c.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1' if target.nil? || target.to_f < 15.1
      end
    end
`
        )
        fs.writeFileSync(file, podfile)
      }
      return config
    }
  ])
