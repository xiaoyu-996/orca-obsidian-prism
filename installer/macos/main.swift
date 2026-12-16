import Cocoa
import CryptoKit
import Foundation

// Obsidian Prism for Orca — Native macOS Universal Installer & Uninstaller (GPL-3.0-only)
// Community Port: https://github.com/xiaoyu-996/orca-obsidian-prism
// Upstream:       https://github.com/RMvdesi/obsidian-prism (GPL-3.0-only)
// Host Target:    https://github.com/stablyai/orca (MIT)

enum InstallerI18n {
    static var forcedLang: String?

    static var isZh: Bool {
        if let f = forcedLang, !f.isEmpty {
            return f.lowercased().hasPrefix("zh")
        }
        let first = Locale.preferredLanguages.first ?? "en"
        return first.lowercased().hasPrefix("zh")
    }

    static func tr(_ zh: String, _ en: String) -> String {
        return isZh ? zh : en
    }
}

final class InstallerOptions {
    var uninstall = false
    var silent = false
    var statusOnly = false
    var showHelp = false
    var approvePlugin = false
    var noShortcuts = false
    var skipOrcaCli = false
    var purgeData = false
    var createLauncherApp = true
    var installDir: String?
    var prismDir: String?
    var lang: String?
    var outFile: String?
}

struct OrcaHostInfo {
    var appPath: String?
    var binaryPath: String?
    var cliPath: String?
    var version: String?
    var isRunning = false
    var cdpPort: Int?
}

struct OperationResult {
    var ok = true
    var mode = "install"
    var headline = ""
    var detail = ""
    var installDir = ""
    var pluginDir = ""
    var prismDir = ""
    var launcherAppPath: String?
    var orcaApp: String?
    var orcaVersion: String?
    var orcaRunning = false
    var cdpPort: Int?
    var patchedShortcuts = 0
    var restoredShortcuts = 0
    var configPreserved = true
    var orcaPluginStatus = "skipped"
    var approvalFingerprint: String?
    var rerunApproveCommand: String?
    var warnings: [String] = []
}

enum InstallerCore {
    static let cdpOptInSwitch = "--remote-debugging-port=0"
    static let defaultPluginKey = "local.obsidian-prism"
    static let patchedRecordFile = ".orca-patched-shortcuts.json"
    static let macWrapperName = "Launch-Orca-Prism.command"
    static let launcherBundleName = "Orca Prism.app"
    static let launcherMarkerRel = "Contents/Resources/.orca-prism-managed-launcher"

    static func defaultInstallDir() -> String {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        return (home as NSString).appendingPathComponent("Library/Application Support/orca-obsidian-prism")
    }

    static func defaultPrismDir() -> String {
        if let envHome = ProcessInfo.processInfo.environment["ORCA_PRISM_HOME"], !envHome.isEmpty {
            return URL(fileURLWithPath: envHome).standardizedFileURL.path
        }
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        return (home as NSString).appendingPathComponent(".orca-prism")
    }

    static func pluginSubDir(_ installDir: String) -> String {
        return (installDir as NSString).appendingPathComponent("packages/orca-plugin-prism")
    }

    static func defaultLauncherAppPath() -> String {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        return (home as NSString).appendingPathComponent("Applications/\(launcherBundleName)")
    }

    static func sha256File(_ path: String) -> String? {
        guard FileManager.default.fileExists(atPath: path),
              let data = try? Data(contentsOf: URL(fileURLWithPath: path)) else { return nil }
        let digest = SHA256.hash(data: data)
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    static func isSymlink(_ path: String) -> Bool {
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: path),
              let type = attrs[.type] as? FileAttributeType else { return false }
        return type == .typeSymbolicLink
    }

    static func assertNoSymlinkChain(_ dirPath: String) throws {
        var cur = URL(fileURLWithPath: dirPath).path
        while !cur.isEmpty && cur != "/" {
            if FileManager.default.fileExists(atPath: cur) && isSymlink(cur) {
                throw NSError(domain: "OrcaObsidianPrism", code: 2, userInfo: [
                    NSLocalizedDescriptionKey: "Refusing symbolic link in install directory chain: \(cur)"
                ])
            }
            let parent = (cur as NSString).deletingLastPathComponent
            if parent == cur { break }
            cur = parent
        }
    }

    static func runProcess(_ executable: String, _ arguments: [String], timeoutSec: Double = 60.0) -> (status: Int32, stdout: String, stderr: String) {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: executable)
        proc.arguments = arguments
        let outPipe = Pipe()
        let errPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = errPipe

        var outData = Data()
        var errData = Data()
        let group = DispatchGroup()
        group.enter()
        DispatchQueue.global().async {
            outData = outPipe.fileHandleForReading.readDataToEndOfFile()
            group.leave()
        }
        group.enter()
        DispatchQueue.global().async {
            errData = errPipe.fileHandleForReading.readDataToEndOfFile()
            group.leave()
        }

        do {
            try proc.run()
        } catch {
            return (-1, "", error.localizedDescription)
        }

        let deadline = Date().addingTimeInterval(timeoutSec)
        while proc.isRunning && Date() < deadline {
            Thread.sleep(forTimeInterval: 0.05)
        }
        if proc.isRunning {
            proc.terminate()
        }
        proc.waitUntilExit()
        _ = group.wait(timeout: .now() + 2.0)

        let outStr = String(data: outData, encoding: .utf8) ?? ""
        let errStr = String(data: errData, encoding: .utf8) ?? ""
        return (proc.terminationStatus, outStr, errStr)
    }

    static func findOnPath(_ name: String) -> String? {
        let pathEnv = ProcessInfo.processInfo.environment["PATH"] ?? "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
        for dir in pathEnv.split(separator: ":") {
            let cand = (String(dir) as NSString).appendingPathComponent(name)
            if FileManager.default.isExecutableFile(atPath: cand) { return cand }
        }
        return nil
    }

    static func detectOrca() -> OrcaHostInfo {
        var info = OrcaHostInfo()
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser.path
        let appCandidates = [
            "/Applications/Orca.app",
            (home as NSString).appendingPathComponent("Applications/Orca.app")
        ]
        for app in appCandidates {
            let macBin = (app as NSString).appendingPathComponent("Contents/MacOS/Orca")
            if fm.fileExists(atPath: macBin) {
                info.appPath = app
                info.binaryPath = macBin
                let plistPath = (app as NSString).appendingPathComponent("Contents/Info.plist")
                if let dict = NSDictionary(contentsOfFile: plistPath),
                   let ver = dict["CFBundleShortVersionString"] as? String {
                    info.version = ver
                }
                break
            }
        }

        let cliCandidates = [
            findOnPath("orca"),
            "/Applications/Orca.app/Contents/Resources/bin/orca",
            (home as NSString).appendingPathComponent("Applications/Orca.app/Contents/Resources/bin/orca"),
            "/opt/homebrew/bin/orca",
            "/usr/local/bin/orca",
            (home as NSString).appendingPathComponent(".local/bin/orca")
        ].compactMap { $0 }

        for c in cliCandidates {
            if fm.isExecutableFile(atPath: c) {
                info.cliPath = c
                break
            }
        }

        let ps = runProcess("/bin/ps", ["-axo", "comm="], timeoutSec: 3.0)
        for line in ps.stdout.split(separator: "\n") {
            let base = (String(line).trimmingCharacters(in: .whitespacesAndNewlines) as NSString).lastPathComponent
            if base == "Orca" {
                info.isRunning = true
                break
            }
        }

        var portFiles: [String] = []
        if let customData = ProcessInfo.processInfo.environment["ORCA_USER_DATA_PATH"], !customData.isEmpty {
            portFiles.append((customData as NSString).appendingPathComponent("DevToolsActivePort"))
        }
        portFiles.append((home as NSString).appendingPathComponent("Library/Application Support/orca/DevToolsActivePort"))
        portFiles.append((home as NSString).appendingPathComponent("Library/Application Support/Orca/DevToolsActivePort"))
        for pf in portFiles {
            if let text = try? String(contentsOfFile: pf, encoding: .utf8),
               let firstLine = text.split(separator: "\n").first,
               let p = Int(firstLine.trimmingCharacters(in: .whitespacesAndNewlines)),
               p > 0 && p < 65536 {
                info.cdpPort = p
                break
            }
        }
        return info
    }

    static func resolveBundledPayloadDir() throws -> String {
        let fm = FileManager.default
        if let resDir = Bundle.main.resourcePath {
            let p = (resDir as NSString).appendingPathComponent("payload")
            if fm.fileExists(atPath: (p as NSString).appendingPathComponent("packages/orca-plugin-prism/orca-plugin.json")) {
                return p
            }
        }
        let exePath = CommandLine.arguments[0]
        let exeDir = (URL(fileURLWithPath: exePath).standardizedFileURL.path as NSString).deletingLastPathComponent
        let siblingPayload = ((exeDir as NSString).deletingLastPathComponent as NSString).appendingPathComponent("Resources/payload")
        if fm.fileExists(atPath: (siblingPayload as NSString).appendingPathComponent("packages/orca-plugin-prism/orca-plugin.json")) {
            return siblingPayload
        }
        throw NSError(domain: "OrcaObsidianPrism", code: 3, userInfo: [
            NSLocalizedDescriptionKey: "Bundled payload directory not found inside application Resources."
        ])
    }

    static func copyTreeAtomically(from srcRoot: String, to dstRoot: String, progress: ((Int, String) -> Void)?) throws {
        try assertNoSymlinkChain(dstRoot)
        let fm = FileManager.default
        try fm.createDirectory(atPath: dstRoot, withIntermediateDirectories: true)
        guard let enumerator = fm.enumerator(atPath: srcRoot) else { return }
        var relFiles: [String] = []
        while let item = enumerator.nextObject() as? String {
            let fullSrc = (srcRoot as NSString).appendingPathComponent(item)
            if isSymlink(fullSrc) { continue }
            var isDir: ObjCBool = false
            if fm.fileExists(atPath: fullSrc, isDirectory: &isDir), !isDir.boolValue {
                relFiles.append(item)
            }
        }
        let total = max(1, relFiles.count)
        for (idx, rel) in relFiles.enumerated() {
            let srcFile = (srcRoot as NSString).appendingPathComponent(rel)
            let dstFile = (dstRoot as NSString).appendingPathComponent(rel)
            let parent = (dstFile as NSString).deletingLastPathComponent
            try fm.createDirectory(atPath: parent, withIntermediateDirectories: true)
            if fm.fileExists(atPath: dstFile) && isSymlink(dstFile) {
                throw NSError(domain: "OrcaObsidianPrism", code: 4, userInfo: [
                    NSLocalizedDescriptionKey: "Refusing to overwrite symlink: \(dstFile)"
                ])
            }
            let tmpFile = "\(dstFile).\(UUID().uuidString).tmp"
            if fm.fileExists(atPath: tmpFile) { try? fm.removeItem(atPath: tmpFile) }
            try fm.copyItem(atPath: srcFile, toPath: tmpFile)
            if rel.hasSuffix(".sh") || rel.contains("/bin/") || rel == "tools/install-orca-plugin.mjs" {
                try? fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: tmpFile)
            }
            if fm.fileExists(atPath: dstFile) { try fm.removeItem(atPath: dstFile) }
            try fm.moveItem(atPath: tmpFile, toPath: dstFile)
            if idx == 0 || idx == total - 1 || idx % 15 == 0 {
                let pct = 15 + Int((Double(idx + 1) * 40.0) / Double(total))
                progress?(pct, InstallerI18n.tr("正在部署组件: ", "Deploying file: ") + rel)
            }
        }
    }

    static func configureMacLaunchers(prismDir: String, orcaApp: String?, createAppBundle: Bool) -> (patched: Int, launcherPath: String?) {
        let fm = FileManager.default
        try? fm.createDirectory(atPath: prismDir, withIntermediateDirectories: true)
        let wrapperPath = (prismDir as NSString).appendingPathComponent(macWrapperName)
        let targetApp = orcaApp ?? "/Applications/Orca.app"
        let script = "#!/bin/sh\nexec open -a \"\(targetApp)\" --args \(cdpOptInSwitch) \"$@\"\n"
        var patched = 0
        if (try? String(contentsOfFile: wrapperPath, encoding: .utf8))?.contains(cdpOptInSwitch) != true {
            try? script.write(toFile: wrapperPath, atomically: true, encoding: .utf8)
            try? fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: wrapperPath)
            patched += 1
        }

        let recordObj: [String: Any] = [
            "updatedAt": Int64(Date().timeIntervalSince1970 * 1000),
            "entries": [["path": wrapperPath, "kind": "mac-wrapper"]]
        ]
        if let jsonData = try? JSONSerialization.data(withJSONObject: recordObj, options: [.prettyPrinted]) {
            let recPath = (prismDir as NSString).appendingPathComponent(patchedRecordFile)
            try? jsonData.write(to: URL(fileURLWithPath: recPath), options: .atomic)
        }

        var createdApp: String?
        if createAppBundle {
            let appDst = defaultLauncherAppPath()
            let marker = (appDst as NSString).appendingPathComponent(launcherMarkerRel)
            if !fm.fileExists(atPath: appDst) || fm.fileExists(atPath: marker) {
                let macosDir = (appDst as NSString).appendingPathComponent("Contents/MacOS")
                let resDir = (appDst as NSString).appendingPathComponent("Contents/Resources")
                try? fm.createDirectory(atPath: macosDir, withIntermediateDirectories: true)
                try? fm.createDirectory(atPath: resDir, withIntermediateDirectories: true)
                let binPath = (macosDir as NSString).appendingPathComponent("OrcaPrismLauncher")
                let launcherSh = "#!/bin/sh\nexec /usr/bin/open -na \"\(targetApp)\" --args \(cdpOptInSwitch) \"$@\"\n"
                try? launcherSh.write(toFile: binPath, atomically: true, encoding: .utf8)
                try? fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: binPath)
                let plist = """
                <?xml version="1.0" encoding="UTF-8"?>
                <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
                <plist version="1.0"><dict>
                  <key>CFBundleDisplayName</key><string>Orca Prism</string>
                  <key>CFBundleExecutable</key><string>OrcaPrismLauncher</string>
                  <key>CFBundleIconFile</key><string>AppIcon</string>
                  <key>CFBundleIdentifier</key><string>io.github.xiaoyu996.orca-obsidian-prism.launcher</string>
                  <key>CFBundleName</key><string>Orca Prism</string>
                  <key>CFBundlePackageType</key><string>APPL</string>
                  <key>CFBundleShortVersionString</key><string>1.1.0</string>
                </dict></plist>
                """
                try? plist.write(toFile: (appDst as NSString).appendingPathComponent("Contents/Info.plist"), atomically: true, encoding: .utf8)
                try? "orca-obsidian-prism\n".write(toFile: marker, atomically: true, encoding: .utf8)
                if let myIcon = Bundle.main.resourcePath.map({ ($0 as NSString).appendingPathComponent("AppIcon.icns") }),
                   fm.fileExists(atPath: myIcon) {
                    let dstIcon = (resDir as NSString).appendingPathComponent("AppIcon.icns")
                    try? fm.removeItem(atPath: dstIcon)
                    try? fm.copyItem(atPath: myIcon, toPath: dstIcon)
                }
                createdApp = appDst
            }
        }
        return (patched, createdApp)
    }

    static func removeMacLaunchers(prismDir: String) -> Int {
        let fm = FileManager.default
        var restored = 0
        let wrapperPath = (prismDir as NSString).appendingPathComponent(macWrapperName)
        if fm.fileExists(atPath: wrapperPath) {
            try? fm.removeItem(atPath: wrapperPath)
            restored += 1
        }
        let recPath = (prismDir as NSString).appendingPathComponent(patchedRecordFile)
        if fm.fileExists(atPath: recPath) { try? fm.removeItem(atPath: recPath) }

        let appDst = defaultLauncherAppPath()
        let marker = (appDst as NSString).appendingPathComponent(launcherMarkerRel)
        if fm.fileExists(atPath: marker) {
            try? fm.removeItem(atPath: appDst)
            restored += 1
        }
        return restored
    }

    static func parseFirstJson(_ text: String) -> [String: Any]? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if let d = trimmed.data(using: .utf8),
           let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            return obj
        }
        if let first = trimmed.firstIndex(of: "{"),
           let last = trimmed.lastIndex(of: "}"),
           first < last,
           let d = String(trimmed[first...last]).data(using: .utf8),
           let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            return obj
        }
        return nil
    }

    static func extractApproval(_ stdout: String, _ stderr: String) -> (code: String?, fingerprint: String?, caps: [String]) {
        var code: String?
        var fp: String?
        var caps: [String] = []
        if let obj = parseFirstJson(stdout) ?? parseFirstJson(stderr) {
            let err = obj["error"] as? [String: Any]
            code = (err?["code"] as? String) ?? (obj["code"] as? String)
            let data = (err?["data"] as? [String: Any]) ?? (obj["data"] as? [String: Any]) ?? (obj["result"] as? [String: Any])
            fp = data?["approvalFingerprint"] as? String
            let grants = (data?["grants"] as? [String: Any]) ?? ((data?["plugin"] as? [String: Any])?["grants"] as? [String: Any])
            if let rawCaps = grants?["capabilities"] as? [[String: Any]] {
                caps = rawCaps.compactMap { $0["kind"] as? String }
            }
        }
        if fp == nil {
            let combined = stdout + "\n" + stderr
            if let regex = try? NSRegularExpression(pattern: "\\b(ap1-[A-Za-z0-9_-]{4,})\\b"),
               let m = regex.firstMatch(in: combined, range: NSRange(combined.startIndex..., in: combined)),
               let r = Range(m.range(at: 1), in: combined) {
                fp = String(combined[r])
            }
        }
        return (code, fp, caps)
    }

    static func runInstall(opts: InstallerOptions, progress: ((Int, String) -> Void)?, approvePrompt: ((String, String, [String]) -> Bool)?) throws -> OperationResult {
        let installDir = URL(fileURLWithPath: opts.installDir ?? defaultInstallDir()).standardizedFileURL.path
        let prismDir = URL(fileURLWithPath: opts.prismDir ?? defaultPrismDir()).standardizedFileURL.path
        let pluginDir = pluginSubDir(installDir)
        let configPath = (prismDir as NSString).appendingPathComponent("config.json")
        let beforeSha = sha256File(configPath)

        progress?(8, InstallerI18n.tr("正在检测本地 Orca 环境...", "Detecting local Orca environment..."))
        let host = detectOrca()
        let payloadSrc = try resolveBundledPayloadDir()
        try copyTreeAtomically(from: payloadSrc, to: installDir, progress: progress)

        var patchedCount = 0
        var launcherApp: String?
        if !opts.noShortcuts {
            progress?(65, InstallerI18n.tr("正在配置 Orca 300Hz 光学启动器...", "Configuring Orca 300Hz optical launcher..."))
            let sc = configureMacLaunchers(prismDir: prismDir, orcaApp: host.appPath, createAppBundle: opts.createLauncherApp && opts.installDir == nil)
            patchedCount = sc.patched
            launcherApp = sc.launcherPath
        }

        let afterSha = sha256File(configPath)
        let preserved = (beforeSha == nil) || (beforeSha == afterSha)
        if !preserved {
            throw NSError(domain: "OrcaObsidianPrism", code: 5, userInfo: [
                NSLocalizedDescriptionKey: "Existing ~/.orca-prism/config.json SHA-256 changed unexpectedly."
            ])
        }

        var res = OperationResult()
        res.mode = "install"
        res.installDir = installDir
        res.pluginDir = pluginDir
        res.prismDir = prismDir
        res.launcherAppPath = launcherApp
        res.orcaApp = host.appPath
        res.orcaVersion = host.version
        res.orcaRunning = host.isRunning
        res.cdpPort = host.cdpPort
        res.patchedShortcuts = patchedCount
        res.configPreserved = preserved

        if !opts.skipOrcaCli {
            if let cli = host.cliPath {
                progress?(82, InstallerI18n.tr("正在向 Orca 注册插件...", "Registering plugin with Orca..."))
                let r1 = runProcess(cli, ["plugin", "install", pluginDir, "--json"])
                if r1.status == 0 {
                    res.orcaPluginStatus = "installed"
                } else {
                    let info = extractApproval(r1.stdout, r1.stderr)
                    if (r1.status == 3 || info.code == "approval_required" || info.code == "approval_stale"),
                       let fp = info.fingerprint {
                        res.approvalFingerprint = fp
                        res.rerunApproveCommand = "orca plugin install \"\(pluginDir)\" --approve \(fp)"
                        var approved = opts.approvePlugin
                        if !approved && !opts.silent, let prompt = approvePrompt {
                            approved = prompt(defaultPluginKey, fp, info.caps)
                        }
                        if approved {
                            progress?(92, InstallerI18n.tr("正在写入指纹授权...", "Applying approval fingerprint..."))
                            let r2 = runProcess(cli, ["plugin", "install", pluginDir, "--approve", fp, "--json"])
                            res.orcaPluginStatus = (r2.status == 0) ? "installed" : "install_failed"
                        } else {
                            res.orcaPluginStatus = "approval_required"
                        }
                    } else {
                        res.orcaPluginStatus = "host_unreachable"
                        res.warnings.append(InstallerI18n.tr(
                            "未连接到运行中的 Orca。组件已部署，打开 Orca 后在 Add plugin -> From a folder... 中选择: \(pluginDir)",
                            "Orca host unreachable. Files deployed; open Orca -> Add plugin -> From a folder... -> \(pluginDir)"))
                    }
                }
            } else {
                res.orcaPluginStatus = "cli_not_found"
                res.warnings.append(InstallerI18n.tr(
                    "未检测到 orca CLI，请在 Orca -> Add plugin -> From a folder... 中选择: \(pluginDir)",
                    "orca CLI not found; add folder in Orca Plugins: \(pluginDir)"))
            }
        }

        progress?(100, InstallerI18n.tr("安装部署完成。", "Installation complete."))
        res.headline = (res.orcaPluginStatus == "installed")
            ? InstallerI18n.tr("安装成功！Obsidian Prism 已注册至 Orca", "Installed! Obsidian Prism Registered in Orca")
            : InstallerI18n.tr("组件已部署完成 · 待在 Orca 中激活", "Files Deployed · Ready to Activate in Orca")
        res.detail = (res.orcaPluginStatus == "installed")
            ? InstallerI18n.tr("已部署插件并生成 ~/Applications/Orca Prism.app 启动器。通过它启动 Orca 即可激活 300Hz 光学引擎。", "Plugin registered and ~/Applications/Orca Prism.app launcher created. Open it to activate 300Hz optics.")
            : InstallerI18n.tr("组件与启动器已就绪。启动 Orca 后加载部署目录或执行授权即可。", "Bundle and launcher are ready. Start Orca to load or approve the plugin.")
        return res
    }

    static func runUninstall(opts: InstallerOptions, progress: ((Int, String) -> Void)?) -> OperationResult {
        let installDir = URL(fileURLWithPath: opts.installDir ?? defaultInstallDir()).standardizedFileURL.path
        let prismDir = URL(fileURLWithPath: opts.prismDir ?? defaultPrismDir()).standardizedFileURL.path
        let host = detectOrca()
        let fm = FileManager.default

        var status = "skipped"
        if !opts.skipOrcaCli, let cli = host.cliPath {
            progress?(20, InstallerI18n.tr("正在从 Orca 注销插件...", "Unregistering plugin from Orca..."))
            let r = runProcess(cli, ["plugin", "uninstall", defaultPluginKey, "--json"], timeoutSec: 30.0)
            status = (r.status == 0) ? "uninstalled" : "not_installed_or_offline"
        }

        if let nodeBin = findOnPath("node") {
            let comp = (installDir as NSString).appendingPathComponent("packages/orca-prism-companion/src/index.mjs")
            if fm.fileExists(atPath: comp) {
                progress?(40, InstallerI18n.tr("正在卸除当前窗口光学层...", "Detaching live optics..."))
                _ = runProcess(nodeBin, [comp, "--teardown"], timeoutSec: 8.0)
            }
        }

        var restored = 0
        if !opts.noShortcuts {
            progress?(65, InstallerI18n.tr("正在移除启动器并还原配置...", "Removing launchers and cleaning state..."))
            restored = removeMacLaunchers(prismDir: prismDir)
        }
        let statePath = (prismDir as NSString).appendingPathComponent("runtime-state.json")
        if fm.fileExists(atPath: statePath) { try? fm.removeItem(atPath: statePath) }
        if opts.purgeData {
            let cfgPath = (prismDir as NSString).appendingPathComponent("config.json")
            if fm.fileExists(atPath: cfgPath) { try? fm.removeItem(atPath: cfgPath) }
        }

        if fm.fileExists(atPath: installDir) && !isSymlink(installDir) {
            progress?(85, InstallerI18n.tr("正在清理安装目录...", "Removing installation directory..."))
            try? fm.removeItem(atPath: installDir)
        }
        progress?(100, InstallerI18n.tr("卸载完成。", "Uninstall complete."))

        var res = OperationResult()
        res.mode = "uninstall"
        res.installDir = installDir
        res.pluginDir = pluginSubDir(installDir)
        res.prismDir = prismDir
        res.restoredShortcuts = restored
        res.orcaPluginStatus = status
        res.headline = InstallerI18n.tr("已卸载 Obsidian Prism for Orca", "Obsidian Prism for Orca Uninstalled")
        res.detail = opts.purgeData
            ? InstallerI18n.tr("已移除插件文件、启动器与 ~/.orca-prism 配置。", "Removed plugin files, launchers, and ~/.orca-prism config.")
            : InstallerI18n.tr("已移除插件文件与启动器（已保留 ~/.orca-prism/config.json）。", "Removed plugin files and launchers (~/.orca-prism/config.json preserved).")
        return res
    }
}

final class InstallerAppDelegate: NSObject, NSApplicationDelegate {
    private let opts: InstallerOptions
    private var window: NSWindow!
    private var statusHeadline: NSTextField!
    private var statusDetail: NSTextField!
    private var metaLabel: NSTextField!
    private var progressBar: NSProgressIndicator!
    private var logView: NSTextView!
    private var uninstallBtn: NSButton!
    private var openDirBtn: NSButton!
    private var installBtn: NSButton!
    private var launchOrcaBtn: NSButton!
    private var closeBtn: NSButton!

    private var activeInstallDir: String
    private var orcaAppPath: String?
    private var busy = false

    init(opts: InstallerOptions) {
        self.opts = opts
        self.activeInstallDir = URL(fileURLWithPath: opts.installDir ?? InstallerCore.defaultInstallDir()).standardizedFileURL.path
        super.init()
    }

    private static func srgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> NSColor {
        return NSColor(srgbRed: r / 255.0, green: g / 255.0, blue: b / 255.0, alpha: 1.0)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let rect = NSRect(x: 0, y: 0, width: 592, height: 476)
        window = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = InstallerI18n.tr("Obsidian Prism for Orca · 黑曜棱镜安装器", "Obsidian Prism for Orca — Setup")
        window.center()

        guard let content = window.contentView else { return }
        content.wantsLayer = true
        content.layer?.backgroundColor = Self.srgb(244, 247, 251).cgColor

        let header = NSView(frame: NSRect(x: 0, y: 390, width: 592, height: 86))
        header.wantsLayer = true
        header.layer?.backgroundColor = Self.srgb(14, 17, 25).cgColor

        let titleLbl = NSTextField(labelWithString: InstallerI18n.tr("Obsidian Prism for Orca · 黑曜棱镜", "Obsidian Prism for Orca"))
        titleLbl.font = NSFont.boldSystemFont(ofSize: 17)
        titleLbl.textColor = Self.srgb(248, 250, 252)
        titleLbl.frame = NSRect(x: 20, y: 48, width: 550, height: 24)

        let subLbl = NSTextField(labelWithString: InstallerI18n.tr(
            "78-Token 智能动态配色 · 300Hz 零端口 CDP 光学引擎 · 像素萌宠酒馆",
            "78-Token Agent-Aware Palettes · 300Hz Zero-Port CDP Optics · Pixel Mascot Tavern"))
        subLbl.font = NSFont.systemFont(ofSize: 12)
        subLbl.textColor = Self.srgb(96, 165, 250)
        subLbl.frame = NSRect(x: 20, y: 27, width: 550, height: 18)

        let creditLbl = NSTextField(labelWithString: "GPL-3.0-only · Community Port (xiaoyu-996) · Upstream: RMvdesi/obsidian-prism · Host: stablyai/orca")
        creditLbl.font = NSFont.systemFont(ofSize: 10.5)
        creditLbl.textColor = Self.srgb(148, 163, 184)
        creditLbl.frame = NSRect(x: 20, y: 8, width: 552, height: 16)

        header.addSubview(titleLbl)
        header.addSubview(subLbl)
        header.addSubview(creditLbl)
        content.addSubview(header)

        let card = NSView(frame: NSRect(x: 20, y: 258, width: 552, height: 118))
        card.wantsLayer = true
        card.layer?.backgroundColor = NSColor.white.cgColor
        card.layer?.borderWidth = 1
        card.layer?.borderColor = Self.srgb(203, 213, 225).cgColor
        card.layer?.cornerRadius = 6

        statusHeadline = NSTextField(labelWithString: InstallerI18n.tr("正在检测本地 Orca.app 环境...", "Detecting local Orca.app environment..."))
        statusHeadline.font = NSFont.boldSystemFont(ofSize: 14)
        statusHeadline.textColor = Self.srgb(28, 25, 23)
        statusHeadline.frame = NSRect(x: 14, y: 84, width: 524, height: 22)

        statusDetail = NSTextField(wrappingLabelWithString: InstallerI18n.tr("正在执行只读环境预检...", "Running read-only environment pre-check..."))
        statusDetail.font = NSFont.systemFont(ofSize: 12)
        statusDetail.textColor = Self.srgb(87, 83, 78)
        statusDetail.frame = NSRect(x: 14, y: 32, width: 524, height: 46)

        metaLabel = NSTextField(labelWithString: activeInstallDir)
        metaLabel.font = NSFont.systemFont(ofSize: 11)
        metaLabel.textColor = Self.srgb(120, 113, 108)
        metaLabel.lineBreakMode = .byTruncatingMiddle
        metaLabel.frame = NSRect(x: 14, y: 10, width: 524, height: 16)

        card.addSubview(statusHeadline)
        card.addSubview(statusDetail)
        card.addSubview(metaLabel)
        content.addSubview(card)

        progressBar = NSProgressIndicator(frame: NSRect(x: 20, y: 234, width: 552, height: 14))
        progressBar.isIndeterminate = false
        progressBar.minValue = 0
        progressBar.maxValue = 100
        progressBar.doubleValue = 0
        content.addSubview(progressBar)

        let scroll = NSScrollView(frame: NSRect(x: 20, y: 66, width: 552, height: 158))
        scroll.hasVerticalScroller = true
        scroll.borderType = .bezelBorder
        logView = NSTextView(frame: NSRect(x: 0, y: 0, width: 536, height: 158))
        logView.isEditable = false
        logView.font = NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular)
        logView.backgroundColor = Self.srgb(252, 251, 249)
        logView.textColor = Self.srgb(41, 37, 36)
        scroll.documentView = logView
        content.addSubview(scroll)

        uninstallBtn = NSButton(title: InstallerI18n.tr("卸载并恢复", "Uninstall & Reset"), target: self, action: #selector(onUninstall))
        uninstallBtn.frame = NSRect(x: 20, y: 18, width: 126, height: 32)
        uninstallBtn.isEnabled = false

        openDirBtn = NSButton(title: InstallerI18n.tr("打开目录", "Open Dir"), target: self, action: #selector(onOpenDir))
        openDirBtn.frame = NSRect(x: 154, y: 18, width: 106, height: 32)
        openDirBtn.isEnabled = false

        installBtn = NSButton(title: InstallerI18n.tr("立即安装", "Install Now"), target: self, action: #selector(onInstall))
        installBtn.frame = NSRect(x: 318, y: 18, width: 140, height: 32)
        installBtn.bezelStyle = .rounded
        installBtn.keyEquivalent = "\r"
        installBtn.isEnabled = false

        launchOrcaBtn = NSButton(title: InstallerI18n.tr("启动 Orca", "Launch Orca"), target: self, action: #selector(onLaunchOrca))
        launchOrcaBtn.frame = NSRect(x: 318, y: 18, width: 140, height: 32)
        launchOrcaBtn.isHidden = true

        closeBtn = NSButton(title: InstallerI18n.tr("取消", "Cancel"), target: self, action: #selector(onClose))
        closeBtn.frame = NSRect(x: 466, y: 18, width: 106, height: 32)
        closeBtn.keyEquivalent = "\u{1b}"

        content.addSubview(uninstallBtn)
        content.addSubview(openDirBtn)
        content.addSubview(installBtn)
        content.addSubview(launchOrcaBtn)
        content.addSubview(closeBtn)

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        runPrecheck()
    }

    private func appendLog(_ msg: String) {
        let df = DateFormatter()
        df.dateFormat = "HH:mm:ss"
        let line = "[\(df.string(from: Date()))] \(msg)\n"
        DispatchQueue.main.async {
            self.logView.textStorage?.append(NSAttributedString(string: line, attributes: [
                .font: NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular),
                .foregroundColor: Self.srgb(41, 37, 36)
            ]))
            self.logView.scrollToEndOfDocument(nil)
        }
    }

    private func updateProgress(_ pct: Int, _ msg: String) {
        DispatchQueue.main.async {
            self.progressBar.doubleValue = Double(max(0, min(100, pct)))
        }
        appendLog(msg)
    }

    private func promptApproval(_ pluginKey: String, _ fingerprint: String, _ caps: [String]) -> Bool {
        var result = false
        let block = {
            let alert = NSAlert()
            alert.messageText = InstallerI18n.tr("确认 Orca 插件授权", "Confirm Orca Plugin Approval")
            let capList = caps.isEmpty ? "appearance:write, workspace:read/write, agent:read/launch" : caps.joined(separator: ", ")
            alert.informativeText = InstallerI18n.tr(
                "Orca 需要你授权启用 Trusted-Worker 插件 (\(pluginKey))：\n\n指纹: \(fingerprint)\n权限: \(capList)\n\n是否立即授权并激活？",
                "Orca requires explicit approval to enable \(pluginKey):\n\nFingerprint: \(fingerprint)\nCapabilities: \(capList)\n\nApprove and activate now?")
            alert.addButton(withTitle: InstallerI18n.tr("确认授权", "Approve"))
            alert.addButton(withTitle: InstallerI18n.tr("暂不授权", "Skip"))
            result = (alert.runModal() == .alertFirstButtonReturn)
        }
        if Thread.isMainThread { block() } else { DispatchQueue.main.sync(execute: block) }
        return result
    }

    private func runPrecheck() {
        if opts.uninstall {
            onUninstall()
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let host = InstallerCore.detectOrca()
            let pluginManifest = (InstallerCore.pluginSubDir(self.activeInstallDir) as NSString).appendingPathComponent("orca-plugin.json")
            let installed = FileManager.default.fileExists(atPath: pluginManifest)
            DispatchQueue.main.async {
                self.orcaAppPath = host.appPath
                if installed {
                    self.statusHeadline.stringValue = InstallerI18n.tr("已检测到本地 Obsidian Prism · 请选择操作", "Obsidian Prism Detected · Choose an Action")
                    self.statusDetail.stringValue = InstallerI18n.tr("点击「重新安装 / 升级」可覆盖更新并保留个人配置；点击「卸载并恢复」可干净移除。", "Click 'Reinstall / Update' to update while preserving settings, or 'Uninstall & Reset'.")
                    self.installBtn.title = InstallerI18n.tr("重新安装 / 升级", "Reinstall / Update")
                } else {
                    self.statusHeadline.stringValue = InstallerI18n.tr("准备安装 Obsidian Prism for Orca", "Ready to Install Obsidian Prism for Orca")
                    self.statusDetail.stringValue = InstallerI18n.tr("将部署预构建插件包、创建 Orca Prism 启动器并注册插件（无需 Node.js，零 app.asar 修改）。", "Deploys the pre-built plugin bundle, creates the Orca Prism launcher, and registers with Orca.")
                }
                let summary = host.appPath != nil
                    ? "Orca \(host.version.map { "v\($0)" } ?? "") (\(host.isRunning ? InstallerI18n.tr("运行中", "Running") : InstallerI18n.tr("未运行", "Stopped")))"
                    : InstallerI18n.tr("未检测到 Orca.app（支持预先部署）", "Orca.app not detected (pre-install supported)")
                self.metaLabel.stringValue = "\(summary) | \(self.activeInstallDir)"
                self.appendLog(InstallerI18n.tr("环境只读预检完成。", "Read-only pre-check complete."))
                self.installBtn.isEnabled = true
                self.uninstallBtn.isEnabled = installed
                self.openDirBtn.isEnabled = FileManager.default.fileExists(atPath: self.activeInstallDir)
            }
        }
    }

    @objc private func onInstall() {
        if busy { return }
        busy = true
        setButtons(false)
        statusHeadline.stringValue = InstallerI18n.tr("正在安装 Obsidian Prism for Orca...", "Installing Obsidian Prism for Orca...")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let res = try InstallerCore.runInstall(opts: self.opts, progress: { p, m in self.updateProgress(p, m) }, approvePrompt: { k, f, c in self.promptApproval(k, f, c) })
                DispatchQueue.main.async {
                    self.orcaAppPath = res.orcaApp
                    self.statusHeadline.stringValue = res.headline
                    self.statusHeadline.textColor = Self.srgb(21, 128, 61)
                    self.statusDetail.stringValue = res.detail
                    for w in res.warnings { self.appendLog("[!] \(w)") }
                    self.uninstallBtn.isEnabled = true
                    self.openDirBtn.isEnabled = true
                    let canLaunch = (res.orcaApp != nil) && !res.orcaRunning
                    self.launchOrcaBtn.isHidden = !canLaunch
                    self.launchOrcaBtn.isEnabled = canLaunch
                    self.installBtn.isHidden = canLaunch
                    self.installBtn.isEnabled = !canLaunch
                    self.closeBtn.title = InstallerI18n.tr("完成并关闭", "Done & Close")
                    self.closeBtn.isEnabled = true
                    self.busy = false
                }
            } catch {
                DispatchQueue.main.async {
                    self.statusHeadline.stringValue = InstallerI18n.tr("安装失败", "Installation Failed")
                    self.statusHeadline.textColor = Self.srgb(185, 28, 28)
                    self.statusDetail.stringValue = error.localizedDescription
                    self.appendLog("[X] \(error.localizedDescription)")
                    self.installBtn.isEnabled = true
                    self.closeBtn.isEnabled = true
                    self.busy = false
                }
            }
        }
    }

    @objc private func onUninstall() {
        if busy { return }
        let alert = NSAlert()
        alert.messageText = InstallerI18n.tr("确认卸载", "Confirm Uninstall")
        alert.informativeText = InstallerI18n.tr("确认卸载 Obsidian Prism for Orca 吗？（~/.orca-prism/config.json 将默认保留）", "Uninstall Obsidian Prism for Orca? (~/.orca-prism/config.json will be preserved)")
        alert.addButton(withTitle: InstallerI18n.tr("确认卸载", "Uninstall"))
        alert.addButton(withTitle: InstallerI18n.tr("取消", "Cancel"))
        if alert.runModal() != .alertFirstButtonReturn {
            if opts.uninstall { window.close() }
            return
        }
        busy = true
        setButtons(false)
        DispatchQueue.global(qos: .userInitiated).async {
            let res = InstallerCore.runUninstall(opts: self.opts, progress: { p, m in self.updateProgress(p, m) })
            DispatchQueue.main.async {
                self.statusHeadline.stringValue = res.headline
                self.statusHeadline.textColor = Self.srgb(3, 105, 161)
                self.statusDetail.stringValue = res.detail
                self.installBtn.isHidden = false
                self.installBtn.isEnabled = true
                self.launchOrcaBtn.isHidden = true
                self.closeBtn.title = InstallerI18n.tr("完成并关闭", "Done & Close")
                self.closeBtn.isEnabled = true
                self.busy = false
            }
        }
    }

    @objc private func onOpenDir() {
        if FileManager.default.fileExists(atPath: activeInstallDir) {
            NSWorkspace.shared.open(URL(fileURLWithPath: activeInstallDir))
        }
    }

    @objc private func onLaunchOrca() {
        guard let app = orcaAppPath else { return }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
        p.arguments = ["-na", app, "--args", InstallerCore.cdpOptInSwitch]
        var env = ProcessInfo.processInfo.environment
        env.removeValue(forKey: "ELECTRON_RUN_AS_NODE")
        p.environment = env
        try? p.run()
    }

    @objc private func onClose() {
        if !busy { window.close() }
    }

    private func setButtons(_ en: Bool) {
        uninstallBtn.isEnabled = en
        openDirBtn.isEnabled = en
        installBtn.isEnabled = en
        launchOrcaBtn.isEnabled = en
        closeBtn.isEnabled = en
    }
}

func parseArgs(_ args: [String]) -> InstallerOptions {
    let o = InstallerOptions()
    var i = 1
    while i < args.count {
        let a = args[i]
        if a.hasPrefix("-psn_") { i += 1; continue }
        if a == "--uninstall" { o.uninstall = true }
        else if a == "--silent" || a == "-s" { o.silent = true }
        else if a == "--status" { o.statusOnly = true }
        else if a == "--help" || a == "-h" { o.showHelp = true }
        else if a == "--yes" || a == "-y" || a == "--approve-plugin" { o.approvePlugin = true }
        else if a == "--no-shortcuts" { o.noShortcuts = true }
        else if a == "--skip-orca" { o.skipOrcaCli = true }
        else if a == "--purge-data" { o.purgeData = true }
        else if a == "--no-launcher" { o.createLauncherApp = false }
        else if a == "--install-dir" && i + 1 < args.count { i += 1; o.installDir = args[i] }
        else if a == "--prism-dir" && i + 1 < args.count { i += 1; o.prismDir = args[i] }
        else if a == "--lang" && i + 1 < args.count { i += 1; o.lang = args[i]; InstallerI18n.forcedLang = args[i] }
        else if a == "--out" && i + 1 < args.count { i += 1; o.outFile = args[i] }
        i += 1
    }
    return o
}

func writeJsonOut(_ outFile: String?, _ dict: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: dict, options: [.prettyPrinted]),
          let text = String(data: data, encoding: .utf8) else { return }
    let out = text + "\n"
    if let path = outFile, !path.isEmpty {
        try? out.write(toFile: path, atomically: true, encoding: .utf8)
    } else {
        print(out, terminator: "")
    }
}

let opts = parseArgs(CommandLine.arguments)
if opts.showHelp {
    let h = "Obsidian Prism for Orca Setup (macOS Universal, GPL-3.0-only)\nUsage: ObsidianPrismSetup [--silent] [--uninstall] [--status] [--yes] [--no-shortcuts] [--skip-orca] [--purge-data] [--install-dir <dir>] [--prism-dir <dir>] [--out <jsonPath>]\n"
    if let p = opts.outFile { try? h.write(toFile: p, atomically: true, encoding: .utf8) } else { print(h, terminator: "") }
    exit(0)
}
if opts.statusOnly {
    let dir = URL(fileURLWithPath: opts.installDir ?? InstallerCore.defaultInstallDir()).standardizedFileURL.path
    let pluginDir = InstallerCore.pluginSubDir(dir)
    let host = InstallerCore.detectOrca()
    writeJsonOut(opts.outFile, [
        "ok": true,
        "mode": "status",
        "installed": FileManager.default.fileExists(atPath: (pluginDir as NSString).appendingPathComponent("dist/main.mjs")),
        "installDir": dir,
        "pluginDir": pluginDir,
        "orcaApp": host.appPath ?? NSNull(),
        "orcaCli": host.cliPath ?? NSNull(),
        "orcaVersion": host.version ?? NSNull(),
        "orcaRunning": host.isRunning,
        "cdpPort": host.cdpPort ?? NSNull()
    ])
    exit(0)
}
if opts.silent {
    do {
        let res = opts.uninstall
            ? InstallerCore.runUninstall(opts: opts, progress: nil)
            : try InstallerCore.runInstall(opts: opts, progress: nil, approvePrompt: nil)
        writeJsonOut(opts.outFile, [
            "ok": res.ok,
            "mode": res.mode,
            "headline": res.headline,
            "installDir": res.installDir,
            "pluginDir": res.pluginDir,
            "patchedShortcuts": res.patchedShortcuts,
            "restoredShortcuts": res.restoredShortcuts,
            "configPreserved": res.configPreserved,
            "orcaPluginStatus": res.orcaPluginStatus
        ])
        exit(res.ok ? 0 : 1)
    } catch {
        writeJsonOut(opts.outFile, ["ok": false, "error": error.localizedDescription])
        exit(1)
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = InstallerAppDelegate(opts: opts)
app.delegate = delegate
app.run()
