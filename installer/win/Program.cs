using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace OrcaObsidianPrism.Installer
{
    internal sealed class InstallerForm : Form
    {
        private readonly InstallerOptions _opts;
        private readonly Label _statusHeadline;
        private readonly Label _statusDetail;
        private readonly Label _metaLabel;
        private readonly ProgressBar _progressBar;
        private readonly TextBox _logBox;
        private readonly Button _uninstallBtn;
        private readonly Button _openDirBtn;
        private readonly Button _installBtn;
        private readonly Button _launchOrcaBtn;
        private readonly Button _closeBtn;

        private string _activeInstallDir;
        private string _activePluginDir;
        private string _orcaExe;
        private bool _selfDeleteOnClose;
        private bool _busy;

        public InstallerForm(InstallerOptions opts)
        {
            _opts = opts;
            _activeInstallDir = Path.GetFullPath(string.IsNullOrEmpty(opts.InstallDir) ? InstallerCore.GetDefaultInstallDir() : opts.InstallDir);
            _activePluginDir = InstallerCore.GetPluginSubDir(_activeInstallDir);
            string uiFont = InstallerI18n.IsZh ? "Microsoft YaHei UI" : "Segoe UI";

            SuspendLayout();

            Text = InstallerI18n.Tr("Obsidian Prism for Orca · 黑曜棱镜安装与配置工具", "Obsidian Prism for Orca — Setup");
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            Font = new Font(uiFont, 9.5f, FontStyle.Regular);
            ClientSize = new Size(592, 476);
            BackColor = Color.FromArgb(244, 247, 251);
            try { Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location); } catch { }

            Panel header = new Panel();
            header.Dock = DockStyle.Top;
            header.Height = 86;
            header.BackColor = Color.FromArgb(14, 17, 25);

            Label titleLabel = new Label();
            titleLabel.UseMnemonic = false;
            titleLabel.Text = InstallerI18n.Tr("Obsidian Prism for Orca · 黑曜棱镜", "Obsidian Prism for Orca");
            titleLabel.ForeColor = Color.FromArgb(248, 250, 252);
            titleLabel.Font = new Font(uiFont, 13.5f, FontStyle.Bold);
            titleLabel.AutoSize = true;
            titleLabel.Location = new Point(20, 13);

            Label subLabel = new Label();
            subLabel.UseMnemonic = false;
            subLabel.Text = InstallerI18n.Tr(
                "78-Token 智能动态配色 · 300Hz 零端口 CDP 光学引擎 · 像素萌宠酒馆与思考翻译",
                "78-Token Agent-Aware Palettes · 300Hz Zero-Port CDP Optics · Pixel Mascot Tavern");
            subLabel.ForeColor = Color.FromArgb(96, 165, 250);
            subLabel.Font = new Font(uiFont, 8.8f, FontStyle.Regular);
            subLabel.AutoSize = true;
            subLabel.Location = new Point(21, 43);

            Label creditLabel = new Label();
            creditLabel.UseMnemonic = false;
            creditLabel.Text = "GPL-3.0-only · Community Port (xiaoyu-996) · Upstream: RMvdesi/obsidian-prism · Host: stablyai/orca";
            creditLabel.ForeColor = Color.FromArgb(148, 163, 184);
            creditLabel.Font = new Font(uiFont, 7.6f, FontStyle.Regular);
            creditLabel.AutoSize = true;
            creditLabel.Location = new Point(21, 64);

            header.Controls.Add(titleLabel);
            header.Controls.Add(subLabel);
            header.Controls.Add(creditLabel);
            Controls.Add(header);

            Panel card = new Panel();
            card.Location = new Point(20, 100);
            card.Size = new Size(552, 118);
            card.BackColor = Color.White;
            card.BorderStyle = BorderStyle.FixedSingle;

            _statusHeadline = new Label();
            _statusHeadline.UseMnemonic = false;
            _statusHeadline.Text = InstallerI18n.Tr("正在检测本地 Orca 环境...", "Detecting local Orca environment...");
            _statusHeadline.ForeColor = Color.FromArgb(28, 25, 23);
            _statusHeadline.Font = new Font(uiFont, 11f, FontStyle.Bold);
            _statusHeadline.Location = new Point(14, 11);
            _statusHeadline.Size = new Size(522, 25);

            _statusDetail = new Label();
            _statusDetail.UseMnemonic = false;
            _statusDetail.Text = InstallerI18n.Tr(
                "正在执行只读环境预检（零 app.asar 修改，保留用户个人配置）...",
                "Running read-only pre-check (zero app.asar modification, preserves user settings)...");
            _statusDetail.ForeColor = Color.FromArgb(87, 83, 78);
            _statusDetail.Location = new Point(14, 40);
            _statusDetail.Size = new Size(522, 46);

            _metaLabel = new Label();
            _metaLabel.UseMnemonic = false;
            _metaLabel.Text = _activePluginDir;
            _metaLabel.ForeColor = Color.FromArgb(120, 113, 108);
            _metaLabel.Font = new Font(uiFont, 8.2f, FontStyle.Regular);
            _metaLabel.Location = new Point(14, 90);
            _metaLabel.Size = new Size(522, 20);
            _metaLabel.AutoEllipsis = true;

            card.Controls.Add(_statusHeadline);
            card.Controls.Add(_statusDetail);
            card.Controls.Add(_metaLabel);
            Controls.Add(card);

            _progressBar = new ProgressBar();
            _progressBar.Location = new Point(20, 228);
            _progressBar.Size = new Size(552, 14);
            _progressBar.Minimum = 0;
            _progressBar.Maximum = 100;
            Controls.Add(_progressBar);

            _logBox = new TextBox();
            _logBox.Location = new Point(20, 252);
            _logBox.Size = new Size(552, 154);
            _logBox.Multiline = true;
            _logBox.ReadOnly = true;
            _logBox.ScrollBars = ScrollBars.Vertical;
            _logBox.BackColor = Color.FromArgb(252, 251, 249);
            _logBox.ForeColor = Color.FromArgb(41, 37, 36);
            _logBox.Font = new Font("Consolas", 8.8f, FontStyle.Regular);
            Controls.Add(_logBox);

            _uninstallBtn = new Button();
            _uninstallBtn.UseMnemonic = false;
            _uninstallBtn.Text = InstallerI18n.Tr("卸载并恢复", "Uninstall & Reset");
            _uninstallBtn.Location = new Point(20, 422);
            _uninstallBtn.Size = new Size(128, 34);
            _uninstallBtn.Enabled = false;
            _uninstallBtn.FlatStyle = FlatStyle.System;
            _uninstallBtn.Click += async (s, e) => await HandleUninstallClickAsync();

            _openDirBtn = new Button();
            _openDirBtn.UseMnemonic = false;
            _openDirBtn.Text = InstallerI18n.Tr("打开目录", "Open Dir");
            _openDirBtn.Location = new Point(156, 422);
            _openDirBtn.Size = new Size(106, 34);
            _openDirBtn.Enabled = false;
            _openDirBtn.FlatStyle = FlatStyle.System;
            _openDirBtn.Click += (s, e) =>
            {
                try
                {
                    if (Directory.Exists(_activeInstallDir)) Process.Start("explorer.exe", _activeInstallDir);
                }
                catch { }
            };

            _installBtn = new Button();
            _installBtn.UseMnemonic = false;
            _installBtn.Text = InstallerI18n.Tr("立即安装", "Install Now");
            _installBtn.Location = new Point(316, 422);
            _installBtn.Size = new Size(140, 34);
            _installBtn.Enabled = false;
            _installBtn.FlatStyle = FlatStyle.Flat;
            _installBtn.FlatAppearance.BorderSize = 0;
            _installBtn.Font = new Font(uiFont, 9.5f, FontStyle.Bold);
            _installBtn.Cursor = Cursors.Hand;
            _installBtn.Click += async (s, e) => await ExecuteInstallAsync();

            _launchOrcaBtn = new Button();
            _launchOrcaBtn.UseMnemonic = false;
            _launchOrcaBtn.Text = InstallerI18n.Tr("启动 Orca", "Launch Orca");
            _launchOrcaBtn.Location = new Point(316, 422);
            _launchOrcaBtn.Size = new Size(140, 34);
            _launchOrcaBtn.Visible = false;
            _launchOrcaBtn.FlatStyle = FlatStyle.System;
            _launchOrcaBtn.Click += (s, e) => LaunchOrcaWithCdp();

            _closeBtn = new Button();
            _closeBtn.UseMnemonic = false;
            _closeBtn.Text = InstallerI18n.Tr("取消", "Cancel");
            _closeBtn.Location = new Point(464, 422);
            _closeBtn.Size = new Size(108, 34);
            _closeBtn.FlatStyle = FlatStyle.System;
            _closeBtn.Click += (s, e) => Close();

            Controls.Add(_uninstallBtn);
            Controls.Add(_openDirBtn);
            Controls.Add(_installBtn);
            Controls.Add(_launchOrcaBtn);
            Controls.Add(_closeBtn);
            CancelButton = _closeBtn;
            UpdateInstallBtnStyle();

            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            ResumeLayout(false);
            PerformLayout();

            Shown += async (s, e) => await InitializePrecheckAsync();
            FormClosing += (s, e) =>
            {
                if (_busy) { e.Cancel = true; return; }
                if (_selfDeleteOnClose) InstallerCore.FinalizeSelfCleanupOnExit(_activeInstallDir);
            };
        }

        private void UpdateInstallBtnStyle()
        {
            if (_installBtn.Enabled)
            {
                _installBtn.BackColor = Color.FromArgb(37, 99, 235);
                _installBtn.ForeColor = Color.White;
            }
            else
            {
                _installBtn.BackColor = Color.FromArgb(203, 213, 225);
                _installBtn.ForeColor = Color.FromArgb(100, 116, 139);
            }
        }

        private void AppendLog(string msg)
        {
            if (IsDisposed || Disposing) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action<string>(AppendLog), msg); } catch { }
                return;
            }
            _logBox.AppendText(string.Format("[{0}] {1}\r\n", DateTime.Now.ToString("HH:mm:ss"), msg));
        }

        private void UpdateProgress(int pct, string msg)
        {
            if (IsDisposed || Disposing) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action<int, string>(UpdateProgress), pct, msg); } catch { }
                return;
            }
            _progressBar.Value = Math.Max(0, Math.Min(100, pct));
            AppendLog(msg);
        }

        private bool PromptApprovalOnUiThread(string pluginKey, string fingerprint, List<string> capabilities)
        {
            if (InvokeRequired)
            {
                object res = Invoke(new Func<bool>(() => PromptApprovalOnUiThread(pluginKey, fingerprint, capabilities)));
                return res is bool && (bool)res;
            }
            string capText = (capabilities != null && capabilities.Count > 0)
                ? string.Join(", ", capabilities.ToArray())
                : "appearance:write, workspace:read/write, agent:read/launch, storage:own, secrets:own";
            string body = InstallerI18n.Tr(
                "Orca 需要你确认授权以启用 Trusted-Worker 插件 (" + pluginKey + ")：\r\n\r\n" +
                "指纹 (Fingerprint): " + fingerprint + "\r\n" +
                "申请权限: " + capText + "\r\n\r\n" +
                "是否立即授权并在 Orca 中激活 Obsidian Prism？",
                "Orca requires your explicit approval to enable the Trusted-Worker plugin (" + pluginKey + "):\r\n\r\n" +
                "Fingerprint: " + fingerprint + "\r\n" +
                "Capabilities: " + capText + "\r\n\r\n" +
                "Approve and activate Obsidian Prism in Orca now?");
            DialogResult dr = MessageBox.Show(
                this,
                body,
                InstallerI18n.Tr("确认 Orca 插件授权", "Confirm Orca Plugin Approval"),
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question);
            return dr == DialogResult.Yes;
        }

        private async Task InitializePrecheckAsync()
        {
            if (_opts.Uninstall)
            {
                await HandleUninstallClickAsync();
                return;
            }

            OrcaHostInfo host = null;
            bool installed = false;
            await Task.Run(() =>
            {
                host = InstallerCore.DetectOrca();
                installed = File.Exists(Path.Combine(_activePluginDir, "orca-plugin.json"));
            });
            if (IsDisposed || Disposing) return;

            _orcaExe = host != null ? host.ExePath : null;
            if (installed)
            {
                _statusHeadline.Text = InstallerI18n.Tr("已检测到本地 Obsidian Prism · 请选择操作", "Obsidian Prism Detected · Choose an Action");
                _statusDetail.Text = InstallerI18n.Tr(
                    "点击「重新安装 / 升级」可覆盖更新插件包并保留 ~/.orca-prism/config.json 配置；点击「卸载并恢复」可干净移除并还原快捷方式。",
                    "Click 'Reinstall / Update' to update while keeping ~/.orca-prism/config.json, or 'Uninstall & Reset' to remove cleanly.");
                _installBtn.Text = InstallerI18n.Tr("重新安装 / 升级", "Reinstall / Update");
            }
            else
            {
                _statusHeadline.Text = InstallerI18n.Tr("准备安装 Obsidian Prism for Orca", "Ready to Install Obsidian Prism for Orca");
                _statusDetail.Text = InstallerI18n.Tr(
                    "将部署预构建插件包、无损为 Orca 快捷方式追加 --remote-debugging-port=0 并注册插件（无需本机预装 Node.js，零 app.asar 修改）。",
                    "Deploys the pre-built plugin bundle, adds --remote-debugging-port=0 to Orca shortcuts, and registers the plugin (zero Node.js required, zero app.asar touch).");
                _installBtn.Text = InstallerI18n.Tr("立即安装", "Install Now");
            }

            string orcaSummary = (host != null && !string.IsNullOrEmpty(host.ExePath))
                ? string.Format("Orca {0} ({1}{2})",
                    string.IsNullOrEmpty(host.Version) ? "" : ("v" + host.Version),
                    host.IsRunning ? InstallerI18n.Tr("运行中", "Running") : InstallerI18n.Tr("未运行", "Stopped"),
                    host.CdpPort.HasValue ? (" · CDP:" + host.CdpPort.Value) : "")
                : InstallerI18n.Tr("未检测到 Orca（支持预先部署）", "Orca not detected (pre-install supported)");

            _metaLabel.Text = orcaSummary + " | " + _activeInstallDir;
            AppendLog(InstallerI18n.Tr("环境只读预检完成，等待确认。", "Read-only pre-check complete. Waiting for confirmation."));
            AppendLog(InstallerI18n.Tr("目标部署目录: ", "Target install dir: ") + _activeInstallDir);
            if (!string.IsNullOrEmpty(_orcaExe)) AppendLog(InstallerI18n.Tr("检测到 Orca: ", "Detected Orca: ") + _orcaExe);

            _installBtn.Enabled = true;
            _uninstallBtn.Enabled = installed;
            _openDirBtn.Enabled = Directory.Exists(_activeInstallDir);
            AcceptButton = _installBtn;
            UpdateInstallBtnStyle();
        }

        private async Task ExecuteInstallAsync()
        {
            if (_busy) return;
            _busy = true;
            SetActionButtons(false);
            _statusHeadline.Text = InstallerI18n.Tr("正在安装 Obsidian Prism for Orca...", "Installing Obsidian Prism for Orca...");
            _statusHeadline.ForeColor = Color.FromArgb(28, 25, 23);
            try
            {
                OperationResult res = await Task.Run(() => InstallerCore.RunInstall(_opts, UpdateProgress, PromptApprovalOnUiThread));
                _orcaExe = res.OrcaExe;
                _statusHeadline.Text = res.Headline;
                _statusHeadline.ForeColor = Color.FromArgb(21, 128, 61);
                _statusDetail.Text = res.Detail;
                for (int i = 0; i < res.Warnings.Count; i++) AppendLog("[!] " + res.Warnings[i]);
                AppendLog(string.Format(
                    InstallerI18n.Tr("快捷方式修补: 新增 {0} 处, 已就绪 {1} 处 | Orca 插件状态: {2}",
                                     "Shortcuts: patched={0}, alreadySet={1} | Orca plugin: {2}"),
                    res.PatchedShortcuts, res.AlreadyPatchedShortcuts, res.OrcaPluginStatus));

                _uninstallBtn.Enabled = true;
                _openDirBtn.Enabled = Directory.Exists(_activeInstallDir);
                bool canLaunch = !string.IsNullOrEmpty(_orcaExe) && File.Exists(_orcaExe) && !res.OrcaRunning;
                _launchOrcaBtn.Visible = canLaunch;
                _launchOrcaBtn.Enabled = canLaunch;
                _installBtn.Visible = !canLaunch;
                _installBtn.Text = InstallerI18n.Tr("重新安装", "Reinstall");
                _installBtn.Enabled = !canLaunch;
                _closeBtn.Text = InstallerI18n.Tr("完成并关闭", "Done & Close");
                AcceptButton = _closeBtn;
            }
            catch (Exception ex)
            {
                _statusHeadline.Text = InstallerI18n.Tr("安装失败", "Installation Failed");
                _statusHeadline.ForeColor = Color.FromArgb(185, 28, 28);
                _statusDetail.Text = ex.Message;
                AppendLog("[X] " + ex);
                _installBtn.Visible = true;
                _installBtn.Text = InstallerI18n.Tr("重试安装", "Retry");
                _installBtn.Enabled = true;
            }
            finally
            {
                _busy = false;
                _closeBtn.Enabled = true;
                UpdateInstallBtnStyle();
            }
        }

        private async Task HandleUninstallClickAsync()
        {
            DialogResult dr = MessageBox.Show(
                this,
                InstallerI18n.Tr(
                    "确认卸载 Obsidian Prism for Orca 并还原 Orca 快捷方式吗？（你的 ~/.orca-prism/config.json 个人配置将默认保留）",
                    "Uninstall Obsidian Prism for Orca and restore Orca shortcuts? (~/.orca-prism/config.json will be preserved)"),
                InstallerI18n.Tr("确认卸载", "Confirm Uninstall"),
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question);
            if (dr != DialogResult.Yes)
            {
                if (_opts.Uninstall) Close();
                return;
            }

            _busy = true;
            SetActionButtons(false);
            _statusHeadline.Text = InstallerI18n.Tr("正在卸载并恢复原状...", "Uninstalling and restoring...");
            try
            {
                OperationResult res = await Task.Run(() => InstallerCore.RunUninstall(_opts, UpdateProgress));
                _selfDeleteOnClose = res.SelfDeleteScheduled;
                _statusHeadline.Text = res.Headline;
                _statusHeadline.ForeColor = Color.FromArgb(3, 105, 161);
                _statusDetail.Text = res.Detail;
                _openDirBtn.Enabled = false;
                _uninstallBtn.Enabled = false;
                _launchOrcaBtn.Visible = false;
                _installBtn.Visible = !_selfDeleteOnClose;
                _installBtn.Enabled = !_selfDeleteOnClose;
                _closeBtn.Text = InstallerI18n.Tr("完成并关闭", "Done & Close");
                AcceptButton = _closeBtn;
            }
            catch (Exception ex)
            {
                _statusHeadline.Text = InstallerI18n.Tr("卸载失败", "Uninstall Failed");
                _statusHeadline.ForeColor = Color.FromArgb(185, 28, 28);
                _statusDetail.Text = ex.Message;
                AppendLog("[X] " + ex);
            }
            finally
            {
                _busy = false;
                _closeBtn.Enabled = true;
                UpdateInstallBtnStyle();
            }
        }

        private void LaunchOrcaWithCdp()
        {
            try
            {
                if (string.IsNullOrEmpty(_orcaExe) || !File.Exists(_orcaExe)) return;
                ProcessStartInfo psi = new ProcessStartInfo(_orcaExe, LnkPatcher.CdpOptInSwitch);
                psi.UseShellExecute = false;
                psi.WorkingDirectory = Path.GetDirectoryName(_orcaExe);
                psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
                Process.Start(psi);
                AppendLog(InstallerI18n.Tr("已带 --remote-debugging-port=0 启动 Orca。", "Launched Orca with --remote-debugging-port=0."));
            }
            catch (Exception ex)
            {
                AppendLog("[!] " + ex.Message);
            }
        }

        private void SetActionButtons(bool enabled)
        {
            _uninstallBtn.Enabled = enabled;
            _openDirBtn.Enabled = enabled;
            _installBtn.Enabled = enabled;
            _launchOrcaBtn.Enabled = enabled;
            _closeBtn.Enabled = enabled;
            UpdateInstallBtnStyle();
        }
    }

    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [STAThread]
        private static int Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }
            InstallerOptions opts = ParseArgs(args);
            if (!string.IsNullOrEmpty(opts.Lang)) InstallerI18n.SetLang(opts.Lang);

            if (opts.ShowHelp)
            {
                string help =
                    "Obsidian Prism for Orca Setup (GPL-3.0-only)\r\n" +
                    "Usage: orca-obsidian-prism-setup.exe [--silent] [--uninstall] [--status] [--yes] [--no-shortcuts] [--skip-orca] [--purge-data] [--no-registry] [--install-dir <dir>] [--prism-dir <dir>] [--lang zh|en] [--out <jsonPath>]\r\n";
                WriteOutput(opts.OutFile, help);
                return 0;
            }

            if (opts.StatusOnly)
            {
                string dir = Path.GetFullPath(string.IsNullOrEmpty(opts.InstallDir) ? InstallerCore.GetDefaultInstallDir() : opts.InstallDir);
                string pluginDir = InstallerCore.GetPluginSubDir(dir);
                string prismDir = Path.GetFullPath(string.IsNullOrEmpty(opts.PrismDir) ? InstallerCore.GetDefaultPrismDir() : opts.PrismDir);
                OrcaHostInfo host = InstallerCore.DetectOrca();

                Dictionary<string, object> st = new Dictionary<string, object>(StringComparer.Ordinal);
                st["ok"] = true;
                st["mode"] = "status";
                st["installed"] = File.Exists(Path.Combine(pluginDir, @"dist\main.mjs"));
                st["installDir"] = dir;
                st["pluginDir"] = pluginDir;
                st["prismDir"] = prismDir;
                st["orcaExe"] = host.ExePath;
                st["orcaCli"] = host.CliPath;
                st["orcaVersion"] = host.Version;
                st["orcaRunning"] = host.IsRunning;
                st["cdpPort"] = host.CdpPort.HasValue ? (object)host.CdpPort.Value : null;
                WriteOutput(opts.OutFile, MiniJson.Stringify(st, true) + "\n");
                return 0;
            }

            if (opts.Silent)
            {
                try
                {
                    OperationResult res = opts.Uninstall
                        ? InstallerCore.RunUninstall(opts, null)
                        : InstallerCore.RunInstall(opts, null, null);
                    Dictionary<string, object> d = new Dictionary<string, object>(StringComparer.Ordinal);
                    d["ok"] = res.Ok;
                    d["mode"] = res.Mode;
                    d["headline"] = res.Headline;
                    d["installDir"] = res.InstallDir;
                    d["pluginDir"] = res.PluginDir;
                    d["prismDir"] = res.PrismDir;
                    d["patchedShortcuts"] = res.PatchedShortcuts;
                    d["restoredShortcuts"] = res.RestoredShortcuts;
                    d["configPreserved"] = res.ConfigPreserved;
                    d["orcaPluginStatus"] = res.OrcaPluginStatus;
                    d["approvalFingerprint"] = res.ApprovalFingerprint;
                    WriteOutput(opts.OutFile, MiniJson.Stringify(d, true) + "\n");
                    if (res.SelfDeleteScheduled) InstallerCore.FinalizeSelfCleanupOnExit(res.InstallDir);
                    return res.Ok ? 0 : 1;
                }
                catch (Exception ex)
                {
                    Dictionary<string, object> err = new Dictionary<string, object>(StringComparer.Ordinal);
                    err["ok"] = false;
                    err["error"] = ex.Message;
                    WriteOutput(opts.OutFile, MiniJson.Stringify(err, true) + "\n");
                    return 1;
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerForm(opts));
            return 0;
        }

        private static void WriteOutput(string outFile, string content)
        {
            if (!string.IsNullOrEmpty(outFile))
            {
                string dir = Path.GetDirectoryName(Path.GetFullPath(outFile));
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                File.WriteAllText(outFile, content, new UTF8Encoding(false));
            }
            else
            {
                try { Console.Write(content); } catch { }
            }
        }

        private static InstallerOptions ParseArgs(string[] args)
        {
            InstallerOptions o = new InstallerOptions();
            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a == "--uninstall") o.Uninstall = true;
                else if (a == "--silent" || a == "/S" || a == "-s") o.Silent = true;
                else if (a == "--status") o.StatusOnly = true;
                else if (a == "--help" || a == "-h" || a == "/?") o.ShowHelp = true;
                else if (a == "--yes" || a == "-y" || a == "--approve-plugin") o.ApprovePlugin = true;
                else if (a == "--no-shortcuts") o.NoShortcuts = true;
                else if (a == "--skip-orca") o.SkipOrcaCli = true;
                else if (a == "--purge-data") o.PurgeData = true;
                else if (a == "--no-registry") o.NoRegistry = true;
                else if (a == "--install-dir" && i + 1 < args.Length) o.InstallDir = args[++i];
                else if (a == "--prism-dir" && i + 1 < args.Length) o.PrismDir = args[++i];
                else if (a == "--lang" && i + 1 < args.Length) o.Lang = args[++i];
                else if (a == "--out" && i + 1 < args.Length) o.OutFile = args[++i];
            }
            return o;
        }
    }
}
