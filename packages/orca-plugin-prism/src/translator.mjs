// Obsidian Prism TUI Reasoning Extractor & Dual-Engine Translator (Machine + OpenAI-Compatible AI)

const MAX_TRANSLATION_CACHE = 256;

const THOUGHT_LINE_PATTERNS = [
  /^\s*(?:thinking|thought|reasoning|analysis|plan)\s*[:：]\s*(.+)$/i,
  /^\s*(?:∴|💭|▸\s*thinking|•\s*thinking|◆\s*thinking)\s*[:：-]?\s*(.+)$/i,
  /^\s*<thinking>\s*(.+?)(?:<\/thinking>)?\s*$/i
];

const TOOL_VERB_PATTERNS = [
  /^\s*(?:[•▸◆▶●→]\s*)?(?:Reading|Editing|Writing|Running|Searching|Inspecting|Checking|Testing|Building|Fixing|Patching|Creating|Deleting|Updating)\s+.{6,}$/i
];

export function extractReasoningCandidates(lines, includeToolVerbs) {
  const found = [];
  let inThinkingTag = false;
  for (const rawLine of lines) {
    const line = String(rawLine || '').trim();
    if (!line || line.length < 6) continue;
    if (/<thinking>/i.test(line)) {
      inThinkingTag = !/<\/thinking>/i.test(line);
      const cleaned = line.replace(/<\/?thinking>/gi, '').trim();
      if (cleaned.length >= 6) found.push(cleaned);
      continue;
    }
    if (inThinkingTag) {
      if (/<\/thinking>/i.test(line)) {
        inThinkingTag = false;
        const cleaned = line.replace(/<\/thinking>/gi, '').trim();
        if (cleaned.length >= 6) found.push(cleaned);
      } else {
        found.push(line);
      }
      continue;
    }
    let matched = false;
    for (const pattern of THOUGHT_LINE_PATTERNS) {
      const m = pattern.exec(line);
      if (m && m[1] && m[1].trim().length >= 6) {
        found.push(m[1].trim());
        matched = true;
        break;
      }
    }
    if (!matched && includeToolVerbs) {
      for (const pattern of TOOL_VERB_PATTERNS) {
        if (pattern.test(line)) {
          found.push(line.replace(/^[•▸◆▶●→]\s*/, '').trim());
          break;
        }
      }
    }
  }
  return found.slice(-6);
}

export function parseSseOrJsonCompletion(bodyText, contentType) {
  const trimmed = bodyText.trim();
  if (contentType.includes('text/event-stream') || trimmed.startsWith('data:')) {
    let acc = '';
    for (const line of trimmed.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const chunk = JSON.parse(payload);
        const delta = chunk?.choices?.[0]?.delta?.content ?? chunk?.choices?.[0]?.message?.content;
        if (typeof delta === 'string') acc += delta;
      } catch {
        // Ignore SSE keep-alive / partial lines
      }
    }
    return acc.trim();
  }
  const parsed = JSON.parse(trimmed);
  const content = parsed?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

export function createThoughtTranslator({ getConfig, getApiKey, defaultBaseUrl, defaultModel }) {
  const cache = new Map();

  function cacheSet(key, value) {
    if (cache.size >= MAX_TRANSLATION_CACHE) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, value);
  }

  async function translate(text, options = {}) {
    const cfg = getConfig();
    const cleanText = String(text || '').trim();
    const targetLang = options.targetLang || cfg.thoughtTargetLang || 'zh-CN';
    const engine = options.engine || cfg.thoughtTranslate;
    const started = Date.now();

    if (!cleanText) {
      return { ok: false, engine, latencyMs: 0, translated: '', error: 'Empty text' };
    }
    if (engine === 'off') {
      return {
        ok: false,
        engine: 'off',
        latencyMs: 0,
        translated: '',
        error: 'Thought translation is disabled (off)'
      };
    }

    const cacheKey = `${engine}|${targetLang}|${cfg.aiModel}|${cleanText}`;
    if (!options.bypassCache && cache.has(cacheKey)) {
      return {
        ok: true,
        engine,
        latencyMs: 0,
        cached: true,
        translated: cache.get(cacheKey)
      };
    }

    if (engine === 'machine') {
      try {
        const url = new URL('https://translate.googleapis.com/translate_a/single');
        url.searchParams.set('client', 'gtx');
        url.searchParams.set('sl', 'auto');
        url.searchParams.set('tl', targetLang);
        url.searchParams.set('dt', 't');
        url.searchParams.set('q', cleanText.slice(0, 1200));
        const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(6_000) });
        if (!res.ok) {
          return {
            ok: false,
            engine: 'machine',
            latencyMs: Date.now() - started,
            translated: '',
            error: `Machine translate HTTP ${res.status}`
          };
        }
        const data = await res.json();
        const translated = Array.isArray(data?.[0])
          ? data[0].map((seg) => (Array.isArray(seg) ? String(seg[0] || '') : '')).join('').trim()
          : '';
        if (!translated) {
          return {
            ok: false,
            engine: 'machine',
            latencyMs: Date.now() - started,
            translated: '',
            error: 'Empty translation response'
          };
        }
        cacheSet(cacheKey, translated);
        return { ok: true, engine: 'machine', latencyMs: Date.now() - started, cached: false, translated };
      } catch (err) {
        return {
          ok: false,
          engine: 'machine',
          latencyMs: Date.now() - started,
          translated: '',
          error: err?.message || 'Machine translation network error'
        };
      }
    }

    const apiKey = await getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        engine: 'ai',
        latencyMs: Date.now() - started,
        translated: '',
        error: 'Missing AI API key in orca.secrets (aiApiKey)'
      };
    }

    const baseUrl = (cfg.aiApiBaseUrl || defaultBaseUrl).replace(/\/+$/, '');
    const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: cfg.aiModel || defaultModel,
          temperature: 0.1,
          max_tokens: 320,
          messages: [
            {
              role: 'system',
              content: `Translate the following coding-agent reasoning line concisely into ${targetLang}. Keep file paths, symbols, and code identifiers intact. Output only the translation.`
            },
            { role: 'user', content: cleanText.slice(0, 1600) }
          ]
        }),
        signal: AbortSignal.timeout(12_000)
      });
      if (!res.ok) {
        const snippet = (await res.text().catch(() => '')).slice(0, 180);
        return {
          ok: false,
          engine: 'ai',
          latencyMs: Date.now() - started,
          translated: '',
          error: `AI endpoint HTTP ${res.status}${snippet ? `: ${snippet}` : ''}`
        };
      }
      const rawBody = await res.text();
      const translated = parseSseOrJsonCompletion(rawBody, res.headers.get('content-type') || '');
      if (!translated) {
        return {
          ok: false,
          engine: 'ai',
          latencyMs: Date.now() - started,
          translated: '',
          error: 'AI endpoint returned empty completion'
        };
      }
      cacheSet(cacheKey, translated);
      return { ok: true, engine: 'ai', latencyMs: Date.now() - started, cached: false, translated };
    } catch (err) {
      return {
        ok: false,
        engine: 'ai',
        latencyMs: Date.now() - started,
        translated: '',
        error: err?.message || 'AI translation request failed'
      };
    }
  }

  return { translate };
}
