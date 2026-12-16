using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace OrcaObsidianPrism.Installer
{
    internal static class InstallerI18n
    {
        private static string _forcedLang;

        public static void SetLang(string lang)
        {
            if (!string.IsNullOrEmpty(lang)) _forcedLang = lang.Trim().ToLowerInvariant();
        }

        public static bool IsZh
        {
            get
            {
                if (!string.IsNullOrEmpty(_forcedLang)) return _forcedLang.StartsWith("zh");
                try
                {
                    string ui = CultureInfo.CurrentUICulture.Name ?? "";
                    return ui.StartsWith("zh", StringComparison.OrdinalIgnoreCase);
                }
                catch { return true; }
            }
        }

        public static string Tr(string zh, string en)
        {
            return IsZh ? zh : en;
        }
    }

    internal sealed class InstallerOptions
    {
        public bool Uninstall;
        public bool Silent;
        public bool StatusOnly;
        public bool ShowHelp;
        public bool ApprovePlugin;
        public bool NoShortcuts;
        public bool SkipOrcaCli;
        public bool PurgeData;
        public bool NoRegistry;
        public string InstallDir;
        public string PrismDir;
        public string Lang;
        public string OutFile;
    }

    internal sealed class OrcaHostInfo
    {
        public string ExePath;
        public string CliPath;
        public string Version;
        public bool IsRunning;
        public int? CdpPort;
    }

    internal sealed class OperationResult
    {
        public bool Ok;
        public string Mode;
        public string Headline;
        public string Detail;
        public string InstallDir;
        public string PluginDir;
        public string PrismDir;
        public string OrcaExe;
        public string OrcaVersion;
        public bool OrcaRunning;
        public int? CdpPort;
        public int PatchedShortcuts;
        public int AlreadyPatchedShortcuts;
        public int RestoredShortcuts;
        public bool ConfigPreserved;
        public string OrcaPluginStatus;
        public string ApprovalFingerprint;
        public string RerunApproveCommand;
        public bool SelfDeleteScheduled;
        public List<string> Warnings = new List<string>();
    }

    internal delegate bool ApprovalPromptCallback(string pluginKey, string fingerprint, List<string> capabilities);

    internal static class InstallerCore
    {
        public const string EmbeddedResourceName = "ORCA_PRISM_PAYLOAD.zip";
        public const string InstalledExeName = "orca-obsidian-prism-setup.exe";
        public const string DefaultPluginKey = "local.obsidian-prism";
        private const string UninstallRegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\OrcaObsidianPrism";
        private const uint MOVEFILE_DELAY_UNTIL_REBOOT = 0x00000004;

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern bool MoveFileExW(string lpExistingFileName, string lpNewFileName, uint dwFlags);

        public static string GetDefaultInstallDir()
        {
            string local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (string.IsNullOrEmpty(local)) local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(local, "orca-obsidian-prism");
        }

        public static string GetDefaultPrismDir()
        {
            string overrideHome = Environment.GetEnvironmentVariable("ORCA_PRISM_HOME");
            if (!string.IsNullOrEmpty(overrideHome)) return Path.GetFullPath(overrideHome);
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            return Path.Combine(home, ".orca-prism");
        }

        public static string GetPluginSubDir(string installDir)
        {
            return Path.Combine(installDir, @"packages\orca-plugin-prism");
        }

        public static string ComputeFileSha256(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                using (SHA256 sha = SHA256.Create())
                {
                    byte[] hash = sha.ComputeHash(File.ReadAllBytes(path));
                    StringBuilder sb = new StringBuilder(hash.Length * 2);
                    for (int i = 0; i < hash.Length; i++) sb.Append(hash[i].ToString("x2"));
                    return sb.ToString();
                }
            }
            catch { return null; }
        }

        public static void AssertSafeDirectoryChain(string dirPath)
        {
            if (string.IsNullOrEmpty(dirPath)) return;
            string cur = Path.GetFullPath(dirPath).TrimEnd('\\', '/');
            string root = Path.GetPathRoot(cur);
            while (!string.IsNullOrEmpty(cur))
            {
                if (Directory.Exists(cur))
                {
                    FileAttributes attr = File.GetAttributes(cur);
                    if ((attr & FileAttributes.ReparsePoint) != 0)
                    {
                        throw new InvalidOperationException("Refusing to operate on symbolic link / reparse point directory: " + cur);
                    }
                }
                if (!string.IsNullOrEmpty(root) && string.Equals(cur + "\\", root, StringComparison.OrdinalIgnoreCase)) break;
                string parent = Path.GetDirectoryName(cur);
                if (string.IsNullOrEmpty(parent) || string.Equals(parent, cur, StringComparison.OrdinalIgnoreCase)) break;
                cur = parent;
            }
        }

        public static OrcaHostInfo DetectOrca()
        {
            OrcaHostInfo info = new OrcaHostInfo();
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string local = Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? Path.Combine(home, @"AppData\Local");
            string appData = Environment.GetEnvironmentVariable("APPDATA") ?? Path.Combine(home, @"AppData\Roaming");
            string progFiles = Environment.GetEnvironmentVariable("ProgramFiles") ?? @"C:\Program Files";

            string[] exeCandidates = new string[]
            {
                Environment.GetEnvironmentVariable("ORCA_BINARY_PATH"),
                Path.Combine(local, @"Programs\orca\Orca.exe"),
                Path.Combine(local, @"Programs\Orca\Orca.exe"),
                Path.Combine(local, @"orca\Orca.exe"),
                Path.Combine(progFiles, @"Orca\Orca.exe")
            };
            for (int i = 0; i < exeCandidates.Length; i++)
            {
                string c = exeCandidates[i];
                if (!string.IsNullOrEmpty(c) && File.Exists(c))
                {
                    info.ExePath = c;
                    try { info.Version = FileVersionInfo.GetVersionInfo(c).FileVersion; } catch { }
                    break;
                }
            }

            string[] cliCandidates = new string[]
            {
                FindOnPath("orca.exe"),
                FindOnPath("orca.cmd"),
                Path.Combine(local, @"Programs\orca\resources\bin\orca.exe"),
                Path.Combine(local, @"Programs\Orca\resources\bin\orca.exe"),
                info.ExePath
            };
            for (int i = 0; i < cliCandidates.Length; i++)
            {
                string c = cliCandidates[i];
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) { info.CliPath = c; break; }
            }

            try
            {
                Process[] procs = Process.GetProcessesByName("Orca");
                info.IsRunning = procs != null && procs.Length > 0;
                if (procs != null)
                {
                    for (int i = 0; i < procs.Length; i++) { try { procs[i].Dispose(); } catch { } }
                }
            }
            catch { }

            string[] portFiles = new string[]
            {
                !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("ORCA_USER_DATA_PATH"))
                    ? Path.Combine(Environment.GetEnvironmentVariable("ORCA_USER_DATA_PATH"), "DevToolsActivePort") : null,
                Path.Combine(appData, @"orca\DevToolsActivePort"),
                Path.Combine(appData, @"Orca\DevToolsActivePort")
            };
            for (int i = 0; i < portFiles.Length; i++)
            {
                string pf = portFiles[i];
                if (!string.IsNullOrEmpty(pf) && File.Exists(pf))
                {
                    try
                    {
                        string[] lines = File.ReadAllLines(pf);
                        int p;
                        if (lines.Length > 0 && int.TryParse(lines[0].Trim(), out p) && p > 0 && p < 65536)
                        {
                            info.CdpPort = p;
                            break;
                        }
                    }
                    catch { }
                }
            }
            return info;
        }

        private static string FindOnPath(string exeName)
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] dirs = pathEnv.Split(new char[] { ';' }, StringSplitOptions.RemoveEmptyEntries);
            for (int i = 0; i < dirs.Length; i++)
            {
                try
                {
                    string cand = Path.Combine(dirs[i].Trim(), exeName);
                    if (File.Exists(cand)) return cand;
                }
                catch { }
            }
            return null;
        }

        private static int RunProcessCapture(string fileName, string arguments, int timeoutMs, out string stdout, out string stderr)
        {
            stdout = "";
            stderr = "";
            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = fileName;
            psi.Arguments = arguments;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            psi.StandardErrorEncoding = Encoding.UTF8;

            using (Process p = new Process())
            {
                p.StartInfo = psi;
                StringBuilder outSb = new StringBuilder();
                StringBuilder errSb = new StringBuilder();
                p.OutputDataReceived += (s, e) => { if (e.Data != null) outSb.AppendLine(e.Data); };
                p.ErrorDataReceived += (s, e) => { if (e.Data != null) errSb.AppendLine(e.Data); };
                p.Start();
                p.BeginOutputReadLine();
                p.BeginErrorReadLine();
                if (!p.WaitForExit(timeoutMs))
                {
                    try { p.Kill(); } catch { }
                    stdout = outSb.ToString();
                    stderr = errSb.ToString();
                    return -1;
                }
                p.WaitForExit();
                stdout = outSb.ToString();
                stderr = errSb.ToString();
                return p.ExitCode;
            }
        }

        private static string QuoteArg(string arg)
        {
            if (string.IsNullOrEmpty(arg)) return "\"\"";
            if (arg.IndexOf(' ') < 0 && arg.IndexOf('"') < 0) return arg;
            return "\"" + arg.Replace("\"", "\\\"") + "\"";
        }

        private static void ExtractEmbeddedPayload(string installDir, Action<int, string> progress)
        {
            AssertSafeDirectoryChain(installDir);
            Directory.CreateDirectory(installDir);
            string normRoot = Path.GetFullPath(installDir).TrimEnd('\\', '/') + Path.DirectorySeparatorChar;

            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream resStream = asm.GetManifestResourceStream(EmbeddedResourceName))
            {
                if (resStream == null)
                {
                    throw new InvalidOperationException("Embedded payload resource ORCA_PRISM_PAYLOAD.zip is missing.");
                }
                using (ZipArchive zip = new ZipArchive(resStream, ZipArchiveMode.Read))
                {
                    int total = Math.Max(1, zip.Entries.Count);
                    int idx = 0;
                    foreach (ZipArchiveEntry entry in zip.Entries)
                    {
                        idx++;
                        if (string.IsNullOrEmpty(entry.Name) && entry.FullName.EndsWith("/")) continue;
                        string rel = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                        string dest = Path.GetFullPath(Path.Combine(installDir, rel));
                        if (!dest.StartsWith(normRoot, StringComparison.OrdinalIgnoreCase))
                        {
                            throw new InvalidOperationException("Refusing unsafe archive entry outside installDir: " + entry.FullName);
                        }
                        using (Stream entryStream = entry.Open())
                        using (MemoryStream ms = new MemoryStream())
                        {
                            entryStream.CopyTo(ms);
                            LnkPatcher.WriteAtomicBytes(dest, ms.ToArray());
                        }
                        if (progress != null && (idx == 1 || idx == total || idx % 15 == 0))
                        {
                            int pct = 15 + (int)Math.Round((idx * 40.0) / total);
                            progress(pct, InstallerI18n.Tr("正在部署组件: ", "Deploying file: ") + entry.FullName);
                        }
                    }
                }
            }
        }

        private static void ExtractApprovalDetails(string stdout, string stderr, out string code, out string fingerprint, out List<string> caps)
        {
            code = null;
            fingerprint = null;
            caps = new List<string>();
            Dictionary<string, object> obj = MiniJson.ParseFirstObject(stdout) ?? MiniJson.ParseFirstObject(stderr);
            if (obj != null)
            {
                Dictionary<string, object> err = obj.ContainsKey("error") ? obj["error"] as Dictionary<string, object> : null;
                if (err != null && err.ContainsKey("code")) code = Convert.ToString(err["code"]);
                Dictionary<string, object> data = null;
                if (err != null && err.ContainsKey("data")) data = err["data"] as Dictionary<string, object>;
                if (data == null && obj.ContainsKey("data")) data = obj["data"] as Dictionary<string, object>;
                if (data == null && obj.ContainsKey("result")) data = obj["result"] as Dictionary<string, object>;
                if (data != null)
                {
                    if (data.ContainsKey("approvalFingerprint") && data["approvalFingerprint"] is string)
                    {
                        fingerprint = (string)data["approvalFingerprint"];
                    }
                    Dictionary<string, object> grants = data.ContainsKey("grants") ? data["grants"] as Dictionary<string, object> : null;
                    if (grants == null && data.ContainsKey("plugin"))
                    {
                        Dictionary<string, object> plug = data["plugin"] as Dictionary<string, object>;
                        if (plug != null && plug.ContainsKey("grants")) grants = plug["grants"] as Dictionary<string, object>;
                    }
                    if (grants != null && grants.ContainsKey("capabilities"))
                    {
                        List<object> rawCaps = grants["capabilities"] as List<object>;
                        if (rawCaps != null)
                        {
                            for (int i = 0; i < rawCaps.Count; i++)
                            {
                                Dictionary<string, object> c = rawCaps[i] as Dictionary<string, object>;
                                if (c != null && c.ContainsKey("kind")) caps.Add(Convert.ToString(c["kind"]));
                                else if (rawCaps[i] is string) caps.Add((string)rawCaps[i]);
                            }
                        }
                    }
                }
            }
            if (string.IsNullOrEmpty(fingerprint))
            {
                Match m = Regex.Match((stdout ?? "") + "\n" + (stderr ?? ""), @"\b(ap1-[A-Za-z0-9_-]{4,})\b");
                if (m.Success) fingerprint = m.Groups[1].Value;
            }
        }

        public static OperationResult RunInstall(InstallerOptions opts, Action<int, string> progress, ApprovalPromptCallback approvePrompt)
        {
            string defaultDir = GetDefaultInstallDir();
            string installDir = Path.GetFullPath(string.IsNullOrEmpty(opts.InstallDir) ? defaultDir : opts.InstallDir);
            string prismDir = Path.GetFullPath(string.IsNullOrEmpty(opts.PrismDir) ? GetDefaultPrismDir() : opts.PrismDir);
            string pluginDir = GetPluginSubDir(installDir);
            string configPath = Path.Combine(prismDir, "config.json");
            string beforeSha = ComputeFileSha256(configPath);

            if (progress != null) progress(8, InstallerI18n.Tr("正在检测本地 Orca 环境与安全边界...", "Detecting local Orca environment and safety boundaries..."));
            OrcaHostInfo host = DetectOrca();

            ExtractEmbeddedPayload(installDir, progress);

            try
            {
                string selfSrc = Assembly.GetExecutingAssembly().Location;
                string selfDst = Path.Combine(installDir, InstalledExeName);
                if (!string.IsNullOrEmpty(selfSrc) && File.Exists(selfSrc) &&
                    !string.Equals(Path.GetFullPath(selfSrc), Path.GetFullPath(selfDst), StringComparison.OrdinalIgnoreCase))
                {
                    File.Copy(selfSrc, selfDst, true);
                }
            }
            catch { }

            if (!opts.NoRegistry && string.Equals(installDir, Path.GetFullPath(defaultDir), StringComparison.OrdinalIgnoreCase))
            {
                WriteUninstallRegistry(installDir);
            }

            ShortcutPatchSummary sc = new ShortcutPatchSummary();
            if (!opts.NoShortcuts)
            {
                if (progress != null) progress(64, InstallerI18n.Tr("正在无损修补 Orca 快捷方式 (--remote-debugging-port=0)...", "Losslessly updating Orca shortcuts (--remote-debugging-port=0)..."));
                sc = LnkPatcher.PatchShortcuts(prismDir, null);
            }

            string afterSha = ComputeFileSha256(configPath);
            bool configPreserved = beforeSha == null || string.Equals(beforeSha, afterSha, StringComparison.OrdinalIgnoreCase);
            if (!configPreserved)
            {
                throw new InvalidOperationException("User ~/.orca-prism/config.json SHA-256 changed unexpectedly during install.");
            }

            OperationResult res = new OperationResult();
            res.Ok = true;
            res.Mode = "install";
            res.InstallDir = installDir;
            res.PluginDir = pluginDir;
            res.PrismDir = prismDir;
            res.OrcaExe = host.ExePath;
            res.OrcaVersion = host.Version;
            res.OrcaRunning = host.IsRunning;
            res.CdpPort = host.CdpPort;
            res.PatchedShortcuts = sc.Patched;
            res.AlreadyPatchedShortcuts = sc.AlreadySet;
            res.ConfigPreserved = configPreserved;
            res.OrcaPluginStatus = "skipped";

            if (!opts.SkipOrcaCli)
            {
                if (string.IsNullOrEmpty(host.CliPath))
                {
                    res.OrcaPluginStatus = "cli_not_found";
                    res.Warnings.Add(InstallerI18n.Tr(
                        "未检测到 orca 命令行工具，请在 Orca -> Add plugin -> From a folder... 中选择: " + pluginDir,
                        "orca CLI not found; in Orca choose Add plugin -> From a folder... -> " + pluginDir));
                }
                else
                {
                    if (progress != null) progress(80, InstallerI18n.Tr("正在向 Orca 校验并注册插件...", "Validating and registering plugin with Orca..."));
                    string outStr, errStr;
                    int code = RunProcessCapture(host.CliPath, "plugin install " + QuoteArg(pluginDir) + " --json", 60000, out outStr, out errStr);
                    if (code == 0)
                    {
                        res.OrcaPluginStatus = "installed";
                    }
                    else
                    {
                        string errCode, fp;
                        List<string> caps;
                        ExtractApprovalDetails(outStr, errStr, out errCode, out fp, out caps);
                        if ((code == 3 || errCode == "approval_required" || errCode == "approval_stale") && !string.IsNullOrEmpty(fp))
                        {
                            res.ApprovalFingerprint = fp;
                            res.RerunApproveCommand = "orca plugin install " + QuoteArg(pluginDir) + " --approve " + fp;
                            bool approved = opts.ApprovePlugin;
                            if (!approved && !opts.Silent && approvePrompt != null)
                            {
                                approved = approvePrompt(DefaultPluginKey, fp, caps);
                            }
                            if (approved)
                            {
                                if (progress != null) progress(90, InstallerI18n.Tr("正在写入插件指纹授权并完成注册...", "Applying approval fingerprint and completing registration..."));
                                string out2, err2;
                                int code2 = RunProcessCapture(host.CliPath, "plugin install " + QuoteArg(pluginDir) + " --approve " + fp + " --json", 60000, out out2, out err2);
                                res.OrcaPluginStatus = (code2 == 0) ? "installed" : "install_failed";
                            }
                            else
                            {
                                res.OrcaPluginStatus = "approval_required";
                            }
                        }
                        else
                        {
                            res.OrcaPluginStatus = "host_unreachable";
                            res.Warnings.Add(InstallerI18n.Tr(
                                "当前未连接到运行中的 Orca 主进程。已部署全部文件，启动 Orca 后可在 Plugins -> From a folder... 中加载: " + pluginDir,
                                "Orca host is not currently reachable. Files are deployed; start Orca and load folder: " + pluginDir));
                        }
                    }
                }
            }

            if (progress != null) progress(100, InstallerI18n.Tr("安装部署流程完成。", "Installation and deployment complete."));

            res.Headline = res.OrcaPluginStatus == "installed"
                ? InstallerI18n.Tr("安装成功！Obsidian Prism 已注册至 Orca", "Installed! Obsidian Prism is registered in Orca")
                : InstallerI18n.Tr("组件已部署完成 · 待在 Orca 中激活", "Files Deployed · Ready to Activate in Orca");

            res.Detail = res.OrcaPluginStatus == "installed"
                ? InstallerI18n.Tr(
                    "已部署插件包并无损修补快捷方式（--remote-debugging-port=0）。请通过快捷方式启动或重启 Orca 以激活 300Hz 光学层。",
                    "Plugin deployed and shortcuts updated (--remote-debugging-port=0). Launch or restart Orca from your shortcut to activate 300Hz optics.")
                : (res.OrcaPluginStatus == "approval_required"
                    ? InstallerI18n.Tr("插件已就绪，等待授权指纹确认: " + res.RerunApproveCommand, "Plugin deployed; run approval command: " + res.RerunApproveCommand)
                    : InstallerI18n.Tr("插件包与快捷方式已配置完成。打开 Orca 后通过 Add plugin -> From a folder... 选择部署目录即可。", "Plugin bundle and shortcuts are ready. Open Orca -> Add plugin -> From a folder... and select the plugin directory."));

            return res;
        }

        public static OperationResult RunUninstall(InstallerOptions opts, Action<int, string> progress)
        {
            string defaultDir = GetDefaultInstallDir();
            string installDir = Path.GetFullPath(string.IsNullOrEmpty(opts.InstallDir) ? defaultDir : opts.InstallDir);
            string prismDir = Path.GetFullPath(string.IsNullOrEmpty(opts.PrismDir) ? GetDefaultPrismDir() : opts.PrismDir);

            AssertSafeDirectoryChain(installDir);
            OrcaHostInfo host = DetectOrca();

            if (progress != null) progress(15, InstallerI18n.Tr("正在从 Orca 注销插件...", "Unregistering plugin from Orca..."));
            string pluginStatus = "skipped";
            if (!opts.SkipOrcaCli && !string.IsNullOrEmpty(host.CliPath))
            {
                string outStr, errStr;
                int code = RunProcessCapture(host.CliPath, "plugin uninstall " + DefaultPluginKey + " --json", 30000, out outStr, out errStr);
                pluginStatus = (code == 0) ? "uninstalled" : "not_installed_or_offline";
            }

            try
            {
                string nodeExe = FindOnPath("node.exe");
                string compScript = Path.Combine(installDir, @"packages\orca-prism-companion\src\index.mjs");
                if (!string.IsNullOrEmpty(nodeExe) && File.Exists(compScript))
                {
                    if (progress != null) progress(35, InstallerI18n.Tr("正在卸除当前窗口的 300Hz 光学层...", "Detaching live 300Hz optics from Orca window..."));
                    string o, e;
                    RunProcessCapture(nodeExe, QuoteArg(compScript) + " --teardown", 8000, out o, out e);
                }
            }
            catch { }

            ShortcutPatchSummary sc = new ShortcutPatchSummary();
            if (!opts.NoShortcuts)
            {
                if (progress != null) progress(55, InstallerI18n.Tr("正在还原 Orca 快捷方式启动参数...", "Restoring original Orca shortcut arguments..."));
                sc = LnkPatcher.RestoreShortcuts(prismDir, null);
            }

            try
            {
                string stateFile = Path.Combine(prismDir, "runtime-state.json");
                if (File.Exists(stateFile)) File.Delete(stateFile);
                if (opts.PurgeData)
                {
                    string cfgFile = Path.Combine(prismDir, "config.json");
                    if (File.Exists(cfgFile)) File.Delete(cfgFile);
                }
            }
            catch { }

            if (!opts.NoRegistry && string.Equals(installDir, Path.GetFullPath(defaultDir), StringComparison.OrdinalIgnoreCase))
            {
                RemoveUninstallRegistry();
            }

            if (progress != null) progress(85, InstallerI18n.Tr("正在清理本地安装目录...", "Cleaning local installation directory..."));
            bool selfDelete = CleanupInstallDirectory(installDir);

            if (progress != null) progress(100, InstallerI18n.Tr("卸载与恢复已完成。", "Uninstall and restoration complete."));

            OperationResult res = new OperationResult();
            res.Ok = true;
            res.Mode = "uninstall";
            res.InstallDir = installDir;
            res.PluginDir = GetPluginSubDir(installDir);
            res.PrismDir = prismDir;
            res.RestoredShortcuts = sc.Restored;
            res.OrcaPluginStatus = pluginStatus;
            res.SelfDeleteScheduled = selfDelete;
            res.Headline = InstallerI18n.Tr("已卸载 Obsidian Prism 并还原 Orca 快捷方式", "Obsidian Prism Uninstalled & Shortcuts Restored");
            res.Detail = opts.PurgeData
                ? InstallerI18n.Tr("已移除插件文件、还原快捷方式并清理 ~/.orca-prism 配置数据。", "Removed plugin files, restored shortcuts, and purged ~/.orca-prism config.")
                : InstallerI18n.Tr("已移除插件文件并还原快捷方式（已为你保留 ~/.orca-prism/config.json 个人配置）。", "Removed plugin files and restored shortcuts (~/.orca-prism/config.json was preserved).");
            return res;
        }

        private static bool CleanupInstallDirectory(string installDir)
        {
            if (!Directory.Exists(installDir)) return false;
            string selfLoc = "";
            try { selfLoc = Path.GetFullPath(Assembly.GetExecutingAssembly().Location); } catch { }
            string normDir = Path.GetFullPath(installDir).TrimEnd('\\', '/') + Path.DirectorySeparatorChar;
            bool runningInside = !string.IsNullOrEmpty(selfLoc) && selfLoc.StartsWith(normDir, StringComparison.OrdinalIgnoreCase);

            if (!runningInside)
            {
                try { Directory.Delete(installDir, true); } catch { }
                return false;
            }

            string[] files = Directory.GetFiles(installDir, "*", SearchOption.AllDirectories);
            for (int i = 0; i < files.Length; i++)
            {
                if (string.Equals(Path.GetFullPath(files[i]), selfLoc, StringComparison.OrdinalIgnoreCase)) continue;
                try { File.Delete(files[i]); } catch { }
            }
            return true;
        }

        public static void FinalizeSelfCleanupOnExit(string installDir)
        {
            try
            {
                string selfLoc = Path.GetFullPath(Assembly.GetExecutingAssembly().Location);
                string tempMoved = Path.Combine(Path.GetTempPath(), "orca-prism-uninst-" + Guid.NewGuid().ToString("N") + ".tmp");
                File.Move(selfLoc, tempMoved);
                MoveFileExW(tempMoved, null, MOVEFILE_DELAY_UNTIL_REBOOT);
                if (Directory.Exists(installDir)) Directory.Delete(installDir, true);
            }
            catch { }
        }

        private static void WriteUninstallRegistry(string installDir)
        {
            try
            {
                string exePath = Path.Combine(installDir, InstalledExeName);
                string ver = Assembly.GetExecutingAssembly().GetName().Version.ToString();
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallRegKey))
                {
                    if (key == null) return;
                    key.SetValue("DisplayName", "Obsidian Prism for Orca (Community Port)");
                    key.SetValue("DisplayVersion", ver);
                    key.SetValue("Publisher", "xiaoyu-996 (Upstream: RMvdesi/obsidian-prism, GPL-3.0)");
                    key.SetValue("InstallLocation", installDir);
                    key.SetValue("DisplayIcon", exePath);
                    key.SetValue("UninstallString", "\"" + exePath + "\" --uninstall");
                    key.SetValue("QuietUninstallString", "\"" + exePath + "\" --uninstall --silent");
                    key.SetValue("URLInfoAbout", "https://github.com/xiaoyu-996/orca-obsidian-prism");
                    key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                }
            }
            catch { }
        }

        private static void RemoveUninstallRegistry()
        {
            try { Registry.CurrentUser.DeleteSubKeyTree(UninstallRegKey, false); } catch { }
        }
    }
}
