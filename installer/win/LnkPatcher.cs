using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Microsoft.Win32;

namespace OrcaObsidianPrism.Installer
{
    internal sealed class ParsedLnk
    {
        public uint Flags;
        public bool IsUnicode;
        public string TargetPath;
        public string Arguments;
        public int StringDataStart;
        public int ArgsStart;
        public int ArgsEnd;
        public int ExtraDataStart;
        public Dictionary<string, string> Strings = new Dictionary<string, string>(StringComparer.Ordinal);
    }

    internal sealed class ShortcutPatchSummary
    {
        public int Scanned;
        public int Matched;
        public int Patched;
        public int AlreadySet;
        public int Restored;
        public List<string> PatchedFiles = new List<string>();
    }

    internal static class LnkPatcher
    {
        public const string CdpOptInSwitch = "--remote-debugging-port=0";
        public const string PatchedRecordFile = ".orca-patched-shortcuts.json";

        private const int HeaderSize = 0x4c;
        private const int MaxLnkBytes = 1024 * 1024;
        private static readonly byte[] LnkClsid = new byte[] { 1, 20, 2, 0, 0, 0, 0, 0, 192, 0, 0, 0, 0, 0, 0, 70 };

        private const uint LNK_HAS_IDLIST = 0x01;
        private const uint LNK_HAS_LINK_INFO = 0x02;
        private const uint LNK_HAS_NAME = 0x04;
        private const uint LNK_HAS_REL_PATH = 0x08;
        private const uint LNK_HAS_WORK_DIR = 0x10;
        private const uint LNK_HAS_ARGS = 0x20;
        private const uint LNK_HAS_ICON = 0x40;
        private const uint LNK_IS_UNICODE = 0x80;

        public static bool IsOrcaExecutableTarget(string targetPath)
        {
            if (string.IsNullOrEmpty(targetPath)) return false;
            string cleaned = targetPath.Trim().Trim('"', '\'');
            if (cleaned.Length == 0) return false;
            string low = cleaned.Replace('\\', '/').ToLowerInvariant();
            string[] parts = low.Split(new char[] { '/' }, StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length == 0) return false;
            string baseName = parts[parts.Length - 1];
            if (baseName.Contains("orca-cli") || baseName.Contains("orca_cli") ||
                baseName.StartsWith("uninstall") || baseName.StartsWith("unins000") ||
                baseName.Contains("crashpad") || low.Contains("/uninstall"))
            {
                return false;
            }
            return baseName == "orca.exe" || baseName == "orca";
        }

        public static bool HasRemoteDebuggingPortSwitch(string args)
        {
            if (string.IsNullOrEmpty(args)) return false;
            List<string> vals;
            List<string> raws = TokenizeArgs(args, out vals);
            for (int i = 0; i < vals.Count; i++)
            {
                string low = vals[i].ToLowerInvariant();
                if (low == "--remote-debugging-port" || low.StartsWith("--remote-debugging-port=")) return true;
            }
            return false;
        }

        public static string AppendCdpFlag(string args)
        {
            string orig = args ?? "";
            if (HasRemoteDebuggingPortSwitch(orig)) return orig;
            string trimmed = orig.Trim();
            return trimmed.Length > 0 ? (trimmed + " " + CdpOptInSwitch) : CdpOptInSwitch;
        }

        public static string StripCdpFlag(string args)
        {
            string orig = args ?? "";
            List<string> vals;
            List<string> raws = TokenizeArgs(orig, out vals);
            List<string> kept = new List<string>();
            bool removed = false;
            for (int i = 0; i < raws.Count; i++)
            {
                if (string.Equals(vals[i], CdpOptInSwitch, StringComparison.OrdinalIgnoreCase)) removed = true;
                else kept.Add(raws[i]);
            }
            return removed ? string.Join(" ", kept.ToArray()) : orig;
        }

        private static List<string> TokenizeArgs(string raw, out List<string> values)
        {
            List<string> raws = new List<string>();
            values = new List<string>();
            if (string.IsNullOrEmpty(raw)) return raws;
            int i = 0;
            while (i < raw.Length)
            {
                while (i < raw.Length && char.IsWhiteSpace(raw[i])) i++;
                if (i >= raw.Length) break;
                int start = i;
                StringBuilder val = new StringBuilder();
                char quote = '\0';
                for (; i < raw.Length; i++)
                {
                    char ch = raw[i];
                    if (quote != '\0')
                    {
                        if (ch == '\\' && quote == '"' && i + 1 < raw.Length) val.Append(raw[++i]);
                        else if (ch == quote) quote = '\0';
                        else val.Append(ch);
                    }
                    else if (char.IsWhiteSpace(ch)) break;
                    else if (ch == '"' || ch == '\'') quote = ch;
                    else val.Append(ch);
                }
                raws.Add(raw.Substring(start, i - start));
                values.Add(val.ToString());
            }
            return raws;
        }

        private static string ReadNullStr(byte[] buf, int start, int limit, bool utf16)
        {
            if (buf == null || start < 0 || (utf16 ? start + 1 : start) >= limit || limit > buf.Length) return "";
            int end = start;
            if (utf16)
            {
                while (end + 1 < limit && BitConverter.ToUInt16(buf, end) != 0) end += 2;
                return Encoding.Unicode.GetString(buf, start, end - start);
            }
            while (end < limit && buf[end] != 0) end++;
            return Encoding.GetEncoding(28591).GetString(buf, start, end - start);
        }

        public static ParsedLnk ParseLnk(byte[] buf, string lnkPath)
        {
            if (buf == null || buf.Length < HeaderSize || buf.Length > MaxLnkBytes) throw new InvalidDataException("Invalid .lnk size");
            if (BitConverter.ToUInt32(buf, 0) != HeaderSize) throw new InvalidDataException("Invalid .lnk header");
            for (int k = 0; k < 16; k++)
            {
                if (buf[4 + k] != LnkClsid[k]) throw new InvalidDataException("Invalid .lnk CLSID");
            }

            uint flags = BitConverter.ToUInt32(buf, 20);
            bool isUnicode = (flags & LNK_IS_UNICODE) != 0;
            int off = HeaderSize;
            byte[] idList = null;
            byte[] linkInfo = null;

            if ((flags & LNK_HAS_IDLIST) != 0)
            {
                if (off + 2 > buf.Length) throw new InvalidDataException("Truncated IDList");
                int sz = BitConverter.ToUInt16(buf, off);
                if (off + 2 + sz > buf.Length) throw new InvalidDataException("Truncated IDList body");
                idList = new byte[sz];
                Buffer.BlockCopy(buf, off + 2, idList, 0, sz);
                off += 2 + sz;
            }
            if ((flags & LNK_HAS_LINK_INFO) != 0)
            {
                if (off + 4 > buf.Length) throw new InvalidDataException("Truncated LinkInfo");
                int sz = (int)BitConverter.ToUInt32(buf, off);
                if (sz < 0x1c || off + sz > buf.Length) throw new InvalidDataException("Invalid LinkInfo");
                linkInfo = new byte[sz];
                Buffer.BlockCopy(buf, off, linkInfo, 0, sz);
                off += sz;
            }

            ParsedLnk p = new ParsedLnk();
            p.Flags = flags;
            p.IsUnicode = isUnicode;
            p.StringDataStart = off;
            p.ArgsStart = off;
            p.ArgsEnd = off;

            uint[] bits = new uint[] { LNK_HAS_NAME, LNK_HAS_REL_PATH, LNK_HAS_WORK_DIR, LNK_HAS_ARGS, LNK_HAS_ICON };
            string[] keys = new string[] { "name", "relativePath", "workingDir", "arguments", "iconLocation" };

            for (int idx = 0; idx < bits.Length; idx++)
            {
                uint bit = bits[idx];
                string key = keys[idx];
                if (key == "arguments" && (flags & bit) == 0) { p.ArgsStart = off; p.ArgsEnd = off; }
                if ((flags & bit) == 0) continue;
                if (off + 2 > buf.Length) throw new InvalidDataException("Truncated StringData");
                int chars = BitConverter.ToUInt16(buf, off);
                int bytes = isUnicode ? chars * 2 : chars;
                if (off + 2 + bytes > buf.Length) throw new InvalidDataException("Truncated StringData body");
                string val = isUnicode
                    ? Encoding.Unicode.GetString(buf, off + 2, bytes)
                    : Encoding.GetEncoding(28591).GetString(buf, off + 2, bytes);
                p.Strings[key] = val;
                if (key == "arguments") { p.ArgsStart = off; p.ArgsEnd = off + 2 + bytes; }
                off += 2 + bytes;
            }

            p.ExtraDataStart = off;
            p.Arguments = p.Strings.ContainsKey("arguments") ? p.Strings["arguments"] : "";
            p.TargetPath = ExtractTarget(linkInfo, buf, off, idList, p.Strings.ContainsKey("relativePath") ? p.Strings["relativePath"] : null, lnkPath);
            return p;
        }

        private static string ExtractTarget(byte[] li, byte[] fullBuf, int extraStart, byte[] idBuf, string relPath, string lnkPath)
        {
            if (li != null && li.Length >= 0x1c)
            {
                int size = (int)BitConverter.ToUInt32(li, 0);
                int hdr = (int)BitConverter.ToUInt32(li, 4);
                uint flags = BitConverter.ToUInt32(li, 8);
                bool uni = hdr >= 0x24 && li.Length >= 0x24;
                if (size >= 0x1c && hdr >= 0x1c && size <= li.Length && (flags & 0x01) != 0)
                {
                    string basePath = "";
                    string suffix = "";
                    if (uni && (int)BitConverter.ToUInt32(li, 28) >= hdr) basePath = ReadNullStr(li, (int)BitConverter.ToUInt32(li, 28), size, true);
                    if (string.IsNullOrEmpty(basePath) && (int)BitConverter.ToUInt32(li, 16) >= hdr) basePath = ReadNullStr(li, (int)BitConverter.ToUInt32(li, 16), size, false);
                    if (uni && (int)BitConverter.ToUInt32(li, 32) >= hdr) suffix = ReadNullStr(li, (int)BitConverter.ToUInt32(li, 32), size, true);
                    if (string.IsNullOrEmpty(suffix) && (int)BitConverter.ToUInt32(li, 24) >= hdr) suffix = ReadNullStr(li, (int)BitConverter.ToUInt32(li, 24), size, false);
                    if (!string.IsNullOrEmpty(basePath))
                    {
                        return !string.IsNullOrEmpty(suffix)
                            ? (basePath.TrimEnd('\\', '/') + "\\" + suffix.TrimStart('\\', '/'))
                            : basePath;
                    }
                }
            }

            for (int off = extraStart; fullBuf != null && off + 8 <= fullBuf.Length;)
            {
                int sz = (int)BitConverter.ToUInt32(fullBuf, off);
                if (sz < 4 || off + sz > fullBuf.Length) break;
                if (sz >= 0x0314 && BitConverter.ToUInt32(fullBuf, off + 4) == 0xa0000001)
                {
                    string t = ReadNullStr(fullBuf, off + 268, off + 788, true);
                    if (string.IsNullOrEmpty(t)) t = ReadNullStr(fullBuf, off + 8, off + 268, false);
                    if (!string.IsNullOrEmpty(t)) return Environment.ExpandEnvironmentVariables(t);
                }
                off += sz;
            }

            if (!string.IsNullOrEmpty(relPath))
            {
                try
                {
                    if (!string.IsNullOrEmpty(lnkPath)) return Path.GetFullPath(Path.Combine(Path.GetDirectoryName(lnkPath), relPath));
                }
                catch { }
                return relPath;
            }

            if (idBuf != null)
            {
                string drive = "";
                List<string> segs = new List<string>();
                for (int iOff = 0, sz = 0; iOff + 2 <= idBuf.Length; iOff += sz)
                {
                    sz = BitConverter.ToUInt16(idBuf, iOff);
                    if (sz < 3 || iOff + sz > idBuf.Length) break;
                    byte t = idBuf[iOff + 2];
                    if (t >= 0x20 && t <= 0x2f && sz >= 6)
                    {
                        string d = ReadNullStr(idBuf, iOff + 3, iOff + sz, false).Trim();
                        if (d.Length >= 2 && char.IsLetter(d[0]) && d[1] == ':') drive = d.EndsWith("\\") ? d : (d + "\\");
                    }
                    else if (t >= 0x30 && t <= 0x3f && sz >= 16)
                    {
                        string name = ReadNullStr(idBuf, iOff + 14, iOff + sz, (t & 0x04) != 0);
                        if (!string.IsNullOrEmpty(name)) segs.Add(name);
                    }
                }
                if (!string.IsNullOrEmpty(drive) && segs.Count > 0) return drive + string.Join("\\", segs.ToArray());
            }
            return "";
        }

        private static byte[] EncodeLnkStr(string text, bool isUnicode)
        {
            string s = text ?? "";
            byte[] body = isUnicode ? Encoding.Unicode.GetBytes(s) : Encoding.GetEncoding(28591).GetBytes(s);
            int count = isUnicode ? s.Length : body.Length;
            byte[] res = new byte[2 + body.Length];
            byte[] hdr = BitConverter.GetBytes((ushort)count);
            res[0] = hdr[0];
            res[1] = hdr[1];
            Buffer.BlockCopy(body, 0, res, 2, body.Length);
            return res;
        }

        public static byte[] UpdateLnkArguments(byte[] buf, string nextArgs, string lnkPath)
        {
            ParsedLnk p = ParseLnk(buf, lnkPath);
            string next = nextArgs ?? "";
            bool hasArgs = next.Length > 0;
            byte[] argBytes = hasArgs ? EncodeLnkStr(next, p.IsUnicode) : new byte[0];
            uint newFlags = hasArgs ? (p.Flags | LNK_HAS_ARGS) : (p.Flags & ~LNK_HAS_ARGS);

            int tailLen = buf.Length - p.ArgsEnd;
            byte[] outBuf = new byte[p.ArgsStart + argBytes.Length + tailLen];
            Buffer.BlockCopy(buf, 0, outBuf, 0, p.ArgsStart);
            byte[] flagBytes = BitConverter.GetBytes(newFlags);
            Buffer.BlockCopy(flagBytes, 0, outBuf, 20, 4);
            if (argBytes.Length > 0) Buffer.BlockCopy(argBytes, 0, outBuf, p.ArgsStart, argBytes.Length);
            if (tailLen > 0) Buffer.BlockCopy(buf, p.ArgsEnd, outBuf, p.ArgsStart + argBytes.Length, tailLen);
            return outBuf;
        }

        public static List<string> CollectShortcutCandidates()
        {
            List<string> dirs = new List<string>();
            try
            {
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders"))
                {
                    if (k != null)
                    {
                        object d = k.GetValue("Desktop");
                        if (d != null) dirs.Add(Environment.ExpandEnvironmentVariables(d.ToString()));
                    }
                }
            }
            catch { }

            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string oneDrive = Environment.GetEnvironmentVariable("OneDrive");
            string publicDir = Environment.GetEnvironmentVariable("PUBLIC") ?? @"C:\Users\Public";
            string progData = Environment.GetEnvironmentVariable("ProgramData") ?? @"C:\ProgramData";

            dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
            if (!string.IsNullOrEmpty(home))
            {
                dirs.Add(Path.Combine(home, "Desktop"));
                dirs.Add(Path.Combine(home, @"OneDrive\Desktop"));
            }
            if (!string.IsNullOrEmpty(oneDrive)) dirs.Add(Path.Combine(oneDrive, "Desktop"));
            if (!string.IsNullOrEmpty(appData))
            {
                dirs.Add(Path.Combine(appData, @"Microsoft\Windows\Start Menu\Programs"));
                dirs.Add(Path.Combine(appData, @"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"));
            }
            dirs.Add(Path.Combine(publicDir, "Desktop"));
            dirs.Add(Path.Combine(progData, @"Microsoft\Windows\Start Menu\Programs"));

            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            List<string> files = new List<string>();
            for (int i = 0; i < dirs.Count; i++)
            {
                WalkLnkDir(dirs[i], 0, seen, files);
            }
            return files;
        }

        private static void WalkLnkDir(string dir, int depth, HashSet<string> seen, List<string> files)
        {
            if (string.IsNullOrEmpty(dir) || depth > 3 || files.Count >= 1200) return;
            try
            {
                if (!Directory.Exists(dir)) return;
                FileAttributes attr = File.GetAttributes(dir);
                if ((attr & FileAttributes.ReparsePoint) != 0) return;
                string[] lnks = Directory.GetFiles(dir, "*.lnk");
                for (int i = 0; i < lnks.Length; i++)
                {
                    string f = Path.GetFullPath(lnks[i]);
                    if (!seen.Contains(f))
                    {
                        FileInfo fi = new FileInfo(f);
                        if ((fi.Attributes & FileAttributes.ReparsePoint) == 0 && fi.Length <= MaxLnkBytes)
                        {
                            seen.Add(f);
                            files.Add(f);
                        }
                    }
                }
                if (depth < 3)
                {
                    string[] subs = Directory.GetDirectories(dir);
                    for (int j = 0; j < subs.Length; j++) WalkLnkDir(subs[j], depth + 1, seen, files);
                }
            }
            catch { }
        }

        public static ShortcutPatchSummary PatchShortcuts(string prismDir, List<string> customFiles)
        {
            ShortcutPatchSummary sum = new ShortcutPatchSummary();
            List<string> candidates = customFiles != null ? customFiles : CollectShortcutCandidates();
            Dictionary<string, string> recorded = ReadRecordedPaths(prismDir);

            for (int i = 0; i < candidates.Count; i++)
            {
                string path = candidates[i];
                sum.Scanned++;
                try
                {
                    if (!File.Exists(path) || (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) continue;
                    byte[] buf = File.ReadAllBytes(path);
                    ParsedLnk parsed = ParseLnk(buf, path);
                    if (!IsOrcaExecutableTarget(parsed.TargetPath)) continue;
                    sum.Matched++;
                    if (HasRemoteDebuggingPortSwitch(parsed.Arguments))
                    {
                        sum.AlreadySet++;
                        continue;
                    }
                    byte[] updated = UpdateLnkArguments(buf, AppendCdpFlag(parsed.Arguments), path);
                    WriteAtomicBytes(path, updated);
                    sum.Patched++;
                    sum.PatchedFiles.Add(path);
                    recorded[path] = "lnk";
                }
                catch { }
            }

            if (sum.Patched > 0 || recorded.Count > 0)
            {
                WriteRecordedPaths(prismDir, recorded);
            }
            return sum;
        }

        public static ShortcutPatchSummary RestoreShortcuts(string prismDir, List<string> customFiles)
        {
            ShortcutPatchSummary sum = new ShortcutPatchSummary();
            Dictionary<string, string> recorded = ReadRecordedPaths(prismDir);
            HashSet<string> all = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string k in recorded.Keys) all.Add(k);
            List<string> scanned = customFiles != null ? customFiles : CollectShortcutCandidates();
            for (int i = 0; i < scanned.Count; i++) all.Add(scanned[i]);

            foreach (string path in all)
            {
                sum.Scanned++;
                try
                {
                    if (!File.Exists(path) || (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) continue;
                    byte[] buf = File.ReadAllBytes(path);
                    ParsedLnk parsed = ParseLnk(buf, path);
                    if (!IsOrcaExecutableTarget(parsed.TargetPath)) continue;
                    sum.Matched++;
                    string stripped = StripCdpFlag(parsed.Arguments);
                    if (!string.Equals(stripped, parsed.Arguments, StringComparison.Ordinal))
                    {
                        WriteAtomicBytes(path, UpdateLnkArguments(buf, stripped, path));
                        sum.Restored++;
                    }
                }
                catch { }
            }

            try
            {
                string recFile = Path.Combine(prismDir, PatchedRecordFile);
                if (File.Exists(recFile)) File.Delete(recFile);
            }
            catch { }
            return sum;
        }

        private static Dictionary<string, string> ReadRecordedPaths(string prismDir)
        {
            Dictionary<string, string> map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            try
            {
                string recPath = Path.Combine(prismDir, PatchedRecordFile);
                if (!File.Exists(recPath)) return map;
                Dictionary<string, object> root = MiniJson.ParseFirstObject(File.ReadAllText(recPath, Encoding.UTF8));
                if (root == null || !root.ContainsKey("entries")) return map;
                List<object> entries = root["entries"] as List<object>;
                if (entries == null) return map;
                for (int i = 0; i < entries.Count; i++)
                {
                    Dictionary<string, object> item = entries[i] as Dictionary<string, object>;
                    if (item != null && item.ContainsKey("path") && item["path"] is string)
                    {
                        map[(string)item["path"]] = item.ContainsKey("kind") ? Convert.ToString(item["kind"]) : "lnk";
                    }
                }
            }
            catch { }
            return map;
        }

        private static void WriteRecordedPaths(string prismDir, Dictionary<string, string> recorded)
        {
            try
            {
                Directory.CreateDirectory(prismDir);
                List<object> entries = new List<object>();
                foreach (KeyValuePair<string, string> kv in recorded)
                {
                    Dictionary<string, object> item = new Dictionary<string, object>(StringComparer.Ordinal);
                    item["path"] = kv.Key;
                    item["kind"] = kv.Value;
                    entries.Add(item);
                }
                Dictionary<string, object> root = new Dictionary<string, object>(StringComparer.Ordinal);
                long unixMs = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
                root["updatedAt"] = unixMs;
                root["entries"] = entries;
                string json = MiniJson.Stringify(root, true) + "\n";
                WriteAtomicBytes(Path.Combine(prismDir, PatchedRecordFile), Encoding.UTF8.GetBytes(json));
            }
            catch { }
        }

        public static void WriteAtomicBytes(string targetPath, byte[] data)
        {
            string full = Path.GetFullPath(targetPath);
            string dir = Path.GetDirectoryName(full);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            if (File.Exists(full) && (File.GetAttributes(full) & FileAttributes.ReparsePoint) != 0)
            {
                throw new InvalidOperationException("Refusing to write through symbolic link / reparse point: " + full);
            }
            string tmp = full + "." + Guid.NewGuid().ToString("N") + ".tmp";
            File.WriteAllBytes(tmp, data);
            if (File.Exists(full)) File.Delete(full);
            File.Move(tmp, full);
        }
    }
}
