using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace OrcaObsidianPrism.Installer
{
    internal static class MiniJson
    {
        public static object Parse(string json)
        {
            if (string.IsNullOrEmpty(json)) return null;
            int idx = 0;
            return ParseValue(json, ref idx);
        }

        public static Dictionary<string, object> ParseFirstObject(string text)
        {
            if (string.IsNullOrEmpty(text)) return null;
            object direct = null;
            try { direct = Parse(text.Trim()); } catch { }
            Dictionary<string, object> dict = direct as Dictionary<string, object>;
            if (dict != null) return dict;

            int first = text.IndexOf('{');
            int last = text.LastIndexOf('}');
            if (first >= 0 && last > first)
            {
                try
                {
                    return Parse(text.Substring(first, last - first + 1)) as Dictionary<string, object>;
                }
                catch { }
            }
            return null;
        }

        private static void SkipWs(string s, ref int i)
        {
            while (i < s.Length && char.IsWhiteSpace(s[i])) i++;
        }

        private static object ParseValue(string s, ref int i)
        {
            SkipWs(s, ref i);
            if (i >= s.Length) return null;
            char c = s[i];
            if (c == '{') return ParseObject(s, ref i);
            if (c == '[') return ParseArray(s, ref i);
            if (c == '"') return ParseString(s, ref i);
            if (c == 't' && i + 4 <= s.Length && s.Substring(i, 4) == "true") { i += 4; return true; }
            if (c == 'f' && i + 5 <= s.Length && s.Substring(i, 5) == "false") { i += 5; return false; }
            if (c == 'n' && i + 4 <= s.Length && s.Substring(i, 4) == "null") { i += 4; return null; }
            return ParseNumber(s, ref i);
        }

        private static Dictionary<string, object> ParseObject(string s, ref int i)
        {
            Dictionary<string, object> obj = new Dictionary<string, object>(StringComparer.Ordinal);
            i++; // '{'
            SkipWs(s, ref i);
            if (i < s.Length && s[i] == '}') { i++; return obj; }
            while (i < s.Length)
            {
                SkipWs(s, ref i);
                if (i >= s.Length || s[i] != '"') throw new FormatException("Expected JSON key");
                string key = ParseString(s, ref i);
                SkipWs(s, ref i);
                if (i >= s.Length || s[i] != ':') throw new FormatException("Expected ':'");
                i++;
                obj[key] = ParseValue(s, ref i);
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ',') { i++; continue; }
                if (i < s.Length && s[i] == '}') { i++; break; }
                throw new FormatException("Expected ',' or '}'");
            }
            return obj;
        }

        private static List<object> ParseArray(string s, ref int i)
        {
            List<object> list = new List<object>();
            i++; // '['
            SkipWs(s, ref i);
            if (i < s.Length && s[i] == ']') { i++; return list; }
            while (i < s.Length)
            {
                list.Add(ParseValue(s, ref i));
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ',') { i++; continue; }
                if (i < s.Length && s[i] == ']') { i++; break; }
                throw new FormatException("Expected ',' or ']'");
            }
            return list;
        }

        private static string ParseString(string s, ref int i)
        {
            StringBuilder sb = new StringBuilder();
            i++; // '"'
            while (i < s.Length)
            {
                char c = s[i++];
                if (c == '"') return sb.ToString();
                if (c == '\\' && i < s.Length)
                {
                    char esc = s[i++];
                    if (esc == '"' || esc == '\\' || esc == '/') sb.Append(esc);
                    else if (esc == 'b') sb.Append('\b');
                    else if (esc == 'f') sb.Append('\f');
                    else if (esc == 'n') sb.Append('\n');
                    else if (esc == 'r') sb.Append('\r');
                    else if (esc == 't') sb.Append('\t');
                    else if (esc == 'u' && i + 4 <= s.Length)
                    {
                        int hex;
                        if (int.TryParse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out hex))
                        {
                            sb.Append((char)hex);
                            i += 4;
                        }
                    }
                }
                else
                {
                    sb.Append(c);
                }
            }
            throw new FormatException("Unterminated JSON string");
        }

        private static object ParseNumber(string s, ref int i)
        {
            int start = i;
            if (i < s.Length && (s[i] == '-' || s[i] == '+')) i++;
            while (i < s.Length && (char.IsDigit(s[i]) || s[i] == '.' || s[i] == 'e' || s[i] == 'E' || s[i] == '+' || s[i] == '-')) i++;
            string raw = s.Substring(start, i - start);
            long lVal;
            if (raw.IndexOf('.') < 0 && raw.IndexOf('e') < 0 && raw.IndexOf('E') < 0 &&
                long.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out lVal))
            {
                return lVal;
            }
            double dVal;
            if (double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out dVal)) return dVal;
            throw new FormatException("Invalid JSON number: " + raw);
        }

        public static string Stringify(object value, bool pretty)
        {
            StringBuilder sb = new StringBuilder();
            WriteValue(sb, value, pretty, 0);
            return sb.ToString();
        }

        private static void WriteIndent(StringBuilder sb, int depth)
        {
            for (int k = 0; k < depth; k++) sb.Append("  ");
        }

        private static void WriteString(StringBuilder sb, string str)
        {
            sb.Append('"');
            if (str != null)
            {
                for (int i = 0; i < str.Length; i++)
                {
                    char c = str[i];
                    if (c == '"') sb.Append("\\\"");
                    else if (c == '\\') sb.Append("\\\\");
                    else if (c == '\b') sb.Append("\\b");
                    else if (c == '\f') sb.Append("\\f");
                    else if (c == '\n') sb.Append("\\n");
                    else if (c == '\r') sb.Append("\\r");
                    else if (c == '\t') sb.Append("\\t");
                    else if (c < 0x20) sb.AppendFormat("\\u{0:x4}", (int)c);
                    else sb.Append(c);
                }
            }
            sb.Append('"');
        }

        private static void WriteValue(StringBuilder sb, object val, bool pretty, int depth)
        {
            if (val == null) { sb.Append("null"); return; }
            if (val is bool) { sb.Append(((bool)val) ? "true" : "false"); return; }
            if (val is string) { WriteString(sb, (string)val); return; }
            if (val is int || val is long || val is short || val is byte)
            {
                sb.Append(Convert.ToInt64(val, CultureInfo.InvariantCulture).ToString(CultureInfo.InvariantCulture));
                return;
            }
            if (val is float || val is double || val is decimal)
            {
                sb.Append(Convert.ToDouble(val, CultureInfo.InvariantCulture).ToString("R", CultureInfo.InvariantCulture));
                return;
            }

            IDictionary dict = val as IDictionary;
            if (dict != null)
            {
                sb.Append('{');
                int count = 0;
                foreach (DictionaryEntry de in dict)
                {
                    if (count > 0) sb.Append(',');
                    if (pretty) { sb.Append('\n'); WriteIndent(sb, depth + 1); }
                    WriteString(sb, Convert.ToString(de.Key));
                    sb.Append(pretty ? ": " : ":");
                    WriteValue(sb, de.Value, pretty, depth + 1);
                    count++;
                }
                if (pretty && count > 0) { sb.Append('\n'); WriteIndent(sb, depth); }
                sb.Append('}');
                return;
            }

            IEnumerable enumerable = val as IEnumerable;
            if (enumerable != null)
            {
                sb.Append('[');
                int count = 0;
                foreach (object item in enumerable)
                {
                    if (count > 0) sb.Append(',');
                    if (pretty) { sb.Append('\n'); WriteIndent(sb, depth + 1); }
                    WriteValue(sb, item, pretty, depth + 1);
                    count++;
                }
                if (pretty && count > 0) { sb.Append('\n'); WriteIndent(sb, depth); }
                sb.Append(']');
                return;
            }

            WriteString(sb, val.ToString());
        }
    }
}
