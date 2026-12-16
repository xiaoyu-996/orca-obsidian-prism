// Channel 2: WebGL2 Bottom Conversation 7-State Spectral Aurora + Procedural Optical Wallpapers (Canvas2D fallback).
// Mounts strictly on document.body (zero #root mutation). Upper 72%+ of active conversations stays pure dark Smoked Obsidian.
// Phases: idle | start (+720ms liftoffEbb) | running | long-thinking (>=15s) | awaiting-decision | error-halted | complete.

export function createWebglAuroraChannel(ctx) {
  'use strict';

  const HOST_ATTR = 'data-orca-prism-aurora-host';
  const START_MS = 1150, LIFTOFF_MS = 720, LONG_THINK_MS = 15000, COMPLETE_MS = 1200, ERROR_MS = 1800;
  const WALLPAPER_MAP = { none: 0.0, 'prism-void': 1.0, 'aurora-silk': 2.0, 'warm-nebula': 3.0, 'crystal-day': 4.0 };
  const CAMP_COLORS = {
    gemini: [0.259, 0.522, 0.957],
    claude: [0.878, 0.490, 0.357],
    gpt: [0.643, 0.718, 0.824],
    deepseek: [0.220, 0.741, 0.973],
  };

  const VERT_SRC = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

  const FRAG_SRC = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime, uDark, uAmbient, uReach, uStrength, uPrism, uMode, uStyle, uSurge, uWallpaper, uWpReveal;
uniform vec3 uAccent0, uAccent1, uAccent2, uCampCol;
out vec4 outColor;
const float PI2 = 6.2831853;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float ss(float a, float b, float x) { return smoothstep(a, b, x); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm3(vec2 p) {
  const mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.0, a = 0.54;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = rot * p * 2.03 + vec2(1.7, 9.2); a *= 0.48; }
  return v;
}

float caust(vec2 p, float t) {
  vec2 q = vec2(fbm3(p * 1.15 + vec2(0.0, t * 0.08)), fbm3(p * 1.15 + vec2(5.2, -t * 0.06)));
  vec2 r = vec2(fbm3(p * 1.35 + 1.55 * q + vec2(t * 0.05, 1.4)), fbm3(p * 1.35 + 1.55 * q + vec2(-2.1, t * 0.04)));
  float r1 = 1.0 - abs(sin((p.x * 1.6 + r.x * 3.1 - r.y * 1.4) * 1.8));
  float r2 = 1.0 - abs(sin((p.y * 1.4 - r.y * 2.7 + q.x * 2.2) * 1.6));
  return pow(clamp(r1 * 0.58 + r2 * 0.42, 0.0, 1.0), 4.2) * (0.55 + 0.45 * r.x);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec3 cosPal(float t, vec3 a, vec3 b, vec3 d) { return a + b * cos(PI2 * (t + d)); }
vec3 lmix(vec3 a, vec3 b, float f) { return sqrt(max(mix(a * a, b * b, clamp(f, 0.0, 1.0)), vec3(0.0))); }

float micaSdf(vec2 p, vec2 c1, vec2 c2, vec2 c3) {
  return smin(smin(length((p - c1) * vec2(0.86, 1.12)) - 0.34, length((p - c2) * vec2(1.05, 0.90)) - 0.28, 0.26),
              length((p - c3) * vec2(0.95, 1.08)) - 0.22, 0.24);
}

float halftone(vec2 px, vec2 res, float uvY, float t, float cell, float msk) {
  float ps = 1.0 / (0.55 + uvY);
  vec2 g = vec2((px.x - res.x * 0.5) * ps, res.y * log(0.55 + uvY));
  g.y += 10.0 * sin(g.x * 0.007 + t * 0.42) + 3.2 * sin(g.x * 0.019 - t * 0.28) - t * 1.5;
  float dist = length(fract(g / cell) - 0.5);
  float aa = clamp(fwidth(dist) * 1.15, 0.035, 0.14);
  float r = 0.08 + 0.16 * msk;
  return (1.0 - ss(r - aa, r + aa * 0.35, dist)) * msk;
}

vec3 evalIdleMist(float x, float t, float turb) {
  float ph = x * 0.82 + t * 0.08 + 0.18 * turb;
  vec3 cobalt = lmix(vec3(0.20, 0.50, 0.95), uAccent0, 0.28);
  vec3 cyan = lmix(vec3(0.22, 0.74, 0.97), uAccent2, 0.24);
  vec3 violet = lmix(vec3(0.53, 0.39, 0.79), uAccent1, 0.28);
  return lmix(lmix(cobalt, cyan, 0.5 + 0.5 * sin(ph * PI2)), violet, 0.28 + 0.18 * sin((x * 1.4 - t * 0.06) * PI2));
}

// Multi-lobed spectral aurora (Video 2 @ 36s..43s):
// Warm amber-gold (#fbbc04/#ea4335) flanks + iris-violet (#9b72cb/#8b5cf6) center-left + cobalt-cyan (#4285f4/#38bdf8) center-right
vec3 evalRunningLobes(float x, float bandY, float t, float turb, bool deepThink) {
  float drift = (deepThink ? 0.045 : 0.095) * sin(t * (deepThink ? 0.35 : 0.62)) + 0.09 * (turb - 0.5);
  float xw = clamp(x + drift, 0.0, 1.0);
  vec3 goldA = vec3(0.984, 0.737, 0.016), coral = vec3(0.918, 0.267, 0.208);
  vec3 leftWarm = lmix(coral, goldA, 0.52 + 0.42 * sin(t * 0.7 + x * 4.0));
  vec3 midIris  = lmix(vec3(0.608, 0.447, 0.796), vec3(0.545, 0.361, 0.965), 0.5 + 0.5 * sin(t * 0.55 + turb * 3.1));
  vec3 midCyan  = lmix(vec3(0.259, 0.522, 0.957), vec3(0.220, 0.741, 0.973), 0.5 + 0.5 * cos(t * 0.64 - x * 3.2));
  vec3 rightWarm = lmix(goldA, coral, 0.35 + 0.35 * sin(t * 0.58 + 1.7));

  vec3 col = lmix(leftWarm, midIris, ss(0.14, 0.34, xw));
  col = lmix(col, midCyan, ss(0.42, 0.64, xw));
  col = lmix(col, rightWarm, ss(0.72, 0.91, xw) * (1.0 - ss(0.42, 0.88, bandY)) * 0.86);
  if (deepThink) col = lmix(col, vec3(0.32, 0.36, 0.82), 0.20);
  if (uStyle > 0.5) {
    vec3 neon = lmix(vec3(0.15, 0.78, 0.95), vec3(0.79, 0.34, 0.76), 0.5 + 0.5 * sin((xw * 1.4 - t * 0.14) * PI2));
    col = lmix(col, neon, 0.34);
  }
  return lmix(col, uCampCol, 0.18);
}

vec4 evalWallpaper(vec2 uv, float t) {
  if (uWallpaper < 0.5) return vec4(0.0);
  vec2 p = (uv - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);
  if (uWallpaper < 1.5) {
    vec2 cp = p * 1.55, fp = (uv - vec2(0.68, 0.42)) * vec2(1.15, 1.4);
    float ct = t * 0.28, d = 0.0065;
    vec3 cRgb = vec3(caust(cp + vec2(d, 0.002), ct), caust(cp, ct), caust(cp - vec2(d, 0.002), ct));
    float silk = fbm3(cp * 0.85 + vec2(ct * 0.03, -ct * 0.02));
    vec3 bCol = uDark > 0.5 ? vec3(0.032, 0.037, 0.054) : vec3(0.895, 0.916, 0.946);
    vec3 mCol = uDark > 0.5 ? vec3(0.068, 0.082, 0.118) : vec3(0.815, 0.855, 0.915);
    vec3 col = mix(bCol, mCol, ss(0.22, 0.82, silk));
    vec3 tint = mix(vec3(0.84, 0.89, 0.98), mix(uAccent0, vec3(0.76, 0.84, 0.96), 0.32), 0.58);
    col += cRgb * tint * (uDark > 0.5 ? 0.28 : 0.14) * (0.48 + 0.68 * exp(-dot(fp, fp)));
    float vig = 1.0 - ss(0.45, 1.38, length(p * vec2(0.78, 0.96)));
    return vec4(clamp(mix(bCol * 0.82, col, 0.65 + 0.35 * vig), 0.0, 1.0), 1.0);
  }
  if (uWallpaper < 3.5) {
    bool warm = uWallpaper >= 2.5;
    float mt = t * 0.22;
    vec2 c1 = vec2(0.32 + sin(mt * 0.72) * 0.12, 0.04 + cos(mt * 0.58) * 0.10);
    vec2 c2 = vec2(-0.18 + cos(mt * 0.51) * 0.14, -0.14 + sin(mt * 0.67) * 0.11);
    vec2 c3 = vec2(0.14 + sin(mt * 0.43 + 1.4) * 0.18, 0.24 + cos(mt * 0.49 + 0.8) * 0.09);
    float sdf = micaSdf(p, c1, c2, c3);
    vec2 e = vec2(0.012, 0.0);
    vec2 grad = vec2(micaSdf(p + e.xy, c1, c2, c3) - sdf, micaSdf(p + e.yx, c1, c2, c3) - sdf) / e.x;
    vec2 rp = p + grad * 0.065;
    float fld = 0.5 + 0.26 * sin(rp.x * 2.4 + mt * 0.8 + sin(rp.y * 1.9 - mt * 0.5))
      + 0.24 * cos(rp.y * 2.7 - mt * 0.65 + cos(rp.x * 2.1 + mt * 0.4));
    vec3 col = uDark > 0.5
      ? (warm ? cosPal(fld, vec3(0.074, 0.066, 0.060), vec3(0.030, 0.025, 0.022), vec3(0.04, 0.14, 0.26))
              : cosPal(fld, vec3(0.064, 0.076, 0.108), vec3(0.028, 0.035, 0.052), vec3(0.12, 0.22, 0.34)))
      : (warm ? cosPal(fld, vec3(0.946, 0.928, 0.896), vec3(0.036, 0.032, 0.028), vec3(0.02, 0.12, 0.24))
              : cosPal(fld, vec3(0.910, 0.928, 0.956), vec3(0.036, 0.034, 0.042), vec3(0.08, 0.16, 0.26)));
    float inside = 1.0 - ss(-0.08, 0.14, sdf);
    float rim = exp(-pow(sdf / 0.055, 2.0)) * clamp(length(grad), 0.2, 1.2);
    vec3 tint = warm ? mix(vec3(0.84, 0.54, 0.36), vec3(0.95, 0.92, 0.88), 0.42)
                     : mix(uAccent0, vec3(0.94, 0.96, 0.99), uDark > 0.5 ? 0.42 : 0.64);
    return vec4(clamp(mix(col, mix(col, tint, 0.08), inside) + tint * rim * (warm ? 0.12 : 0.13), 0.0, 1.0), 1.0);
  }
  vec2 cp = p * 1.48;
  float ct = t * 0.24, cVal = caust(cp, ct);
  if (uDark > 0.5) {
    float silk = fbm3(cp * 0.82 + vec2(ct * 0.03, -ct * 0.02));
    vec3 col = mix(vec3(0.035, 0.047, 0.078), vec3(0.067, 0.094, 0.153), ss(0.20, 0.84, silk));
    return vec4(clamp(col + vec3(0.76, 0.88, 0.99) * cVal * 0.24, 0.0, 1.0), 1.0);
  }
  float slat = 0.5 + 0.5 * sin((p.x * 0.34 + p.y * 0.94) * 18.0 + sin(ct * 0.4) * 0.25);
  vec3 dCol = mix(vec3(0.890, 0.925, 0.969), vec3(0.945, 0.961, 0.980), ss(0.22, 0.78, slat));
  return vec4(clamp(dCol + vec3(1.0) * cVal * 0.08, 0.0, 1.0), 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
  float t = uTime, turb = fbm3(vec2(uv.x * 2.4 + t * 0.11, uv.y * 1.85 - t * 0.08));
  vec4 wp = evalWallpaper(uv, t);
  float wpAlpha = wp.a * uWpReveal;

  // Strict upper 72%+ alpha = 0 pure dark cutoff (0.28 of full pane, or 0.875 of 32% strip; +liftoff surge)
  float surgePos = max(0.0, uSurge);
  float bandCap = uWallpaper > 0.5 ? (0.28 + 0.055 * surgePos) : min(0.995, 0.875 + 0.12 * surgePos);
  float reach = max(0.08, uReach), y = uv.y / reach, bandUvY = uv.y / max(0.12, bandCap);
  float field = 0.0, surgeArc = 0.0;

  if (uAmbient > 0.001 && bandUvY < 0.998 && y <= 1.62) {
    float wA = sin(uv.x * 4.8 - t * 0.64), wB = sin(uv.x * 8.2 + t * 0.44 + 1.4);
    float lC = 0.52 + 0.28 * wA + 0.20 * wB;
    float xEdge = mix(0.56, 1.0, ss(0.0, 0.14, uv.x) * (1.0 - ss(0.86, 1.0, uv.x)));
    float h = max(y + 0.22 * (turb - 0.5) + 0.09 * (wA * 0.65 + wB * 0.35), 0.0);
    float vertical = 0.76 * exp(-h * h * 2.90) + 0.24 * exp(-h * 2.15);
    float topFeather = (1.0 - ss(0.96, 1.54, y)) * (1.0 - ss(0.68, 0.995, bandUvY));
    field = clamp((1.0 - exp(-1.82 * vertical * (0.78 + 0.40 * lC) * xEdge * (0.78 + 0.38 * turb))) * topFeather, 0.0, 1.0);
    if (surgePos > 0.001) {
      float xr = (uv.x - 0.5) * 2.0, dy = bandUvY - (0.34 + 0.24 * surgePos - 0.14 * xr * xr);
      surgeArc = exp(-dy * dy * 18.0) * surgePos * ss(0.04, 0.24, uv.x) * (1.0 - ss(0.76, 0.96, uv.x)) * topFeather;
      field = clamp(field + surgeArc * 0.38, 0.0, 1.0);
    }
  }

  if ((field < 0.0008 || uAmbient <= 0.001) && wpAlpha < 0.001) { outColor = vec4(0.0); return; }

  float hzAlpha = 0.0;
  vec3 hzPremul = vec3(0.0);
  if (field >= 0.0008 && uAmbient > 0.001) {
    vec3 aurCol;
    if (uMode < 0.5) aurCol = evalIdleMist(uv.x, t, turb);
    else if (uMode < 2.5) aurCol = lmix(evalIdleMist(uv.x, t, turb), evalRunningLobes(uv.x, bandUvY, t, turb, uMode > 1.5), clamp(uPrism, 0.0, 1.0));
    else if (uMode < 3.5) aurCol = lmix(vec3(0.961, 0.620, 0.043), vec3(0.984, 0.749, 0.141), 0.5 + 0.5 * sin((uv.x * 0.9 + t * 0.35) * PI2));
    else if (uMode < 4.5) aurCol = lmix(vec3(0.937, 0.267, 0.267), vec3(0.976, 0.451, 0.086), 0.5 + 0.5 * sin((uv.x * 1.1 - t * 0.6) * PI2));
    else aurCol = lmix(evalIdleMist(uv.x, t, turb), lmix(vec3(0.36, 0.78, 0.99), vec3(0.76, 0.62, 0.98), ss(0.0, 0.45, abs(uv.x - 0.5))), clamp(uPrism, 0.0, 1.0));
    if (surgeArc > 0.002) aurCol = lmix(aurCol, vec3(0.55, 0.84, 1.0), clamp(surgeArc * 0.65, 0.0, 0.72));

    vec3 lin = aurCol * aurCol * (uDark > 0.5 ? 1.20 : 1.04);
    lin /= (1.0 + 0.26 * lin);
    vec3 aurSrgb = clamp(sqrt(max(lin, vec3(0.0))), 0.0, 1.0);
    vec3 dotSrgb = clamp(sqrt(max(lin * 1.68 + vec3(0.045), vec3(0.0))), 0.0, 1.0);

    float dotMsk = clamp(ss(0.16, 0.44, field) * (1.0 - ss(0.74, 0.99, field)) * 0.86 + surgeArc * 0.42, 0.0, 0.95);
    vec2 bandRes = vec2(uRes.x, max(16.0, uRes.y * bandCap));
    float dA = dotMsk > 0.001 ? halftone(gl_FragCoord.xy, bandRes, clamp(bandUvY, 0.0, 1.0), t, 10.5, dotMsk) : 0.0;

    float intensityScale = mix(0.68, 1.12, clamp(uStrength, 0.0, 1.0));
    float aurAlpha = clamp(field * (uDark > 0.5 ? 0.40 : 0.28) * intensityScale * uAmbient, 0.0, uDark > 0.5 ? 0.44 : 0.30);
    float dotAlpha = clamp(dA * sqrt(max(aurAlpha, 0.0)) * 0.74, 0.0, uDark > 0.5 ? 0.38 : 0.28);
    hzAlpha = clamp(aurAlpha + dotAlpha * (1.0 - aurAlpha), 0.0, uDark > 0.5 ? 0.48 : 0.34);
    hzPremul = aurSrgb * aurAlpha * (1.0 - dotAlpha) + dotSrgb * dotAlpha;
  }

  float alpha = clamp(hzAlpha + wpAlpha * (1.0 - hzAlpha), 0.0, 1.0);
  vec3 premul = clamp(hzPremul + wp.rgb * wpAlpha * (1.0 - hzAlpha), vec3(0.0), vec3(alpha));
  if (alpha > 0.0006) {
    vec2 dp = gl_FragCoord.xy + fract(t * 1.7) * vec2(37.0, 19.0);
    vec3 d3 = vec3(ign(dp) - ign(dp.yx + vec2(11.3, 27.1)), ign(dp + vec2(17.1, 31.7)) - ign(dp.yx + vec2(43.9, 7.3)), ign(dp + vec2(53.3, 13.9)) - ign(dp.yx + vec2(29.7, 61.1)));
    float dFade = ss(0.0006, 0.008, alpha);
    alpha = clamp(alpha + d3.x * (0.85 / 255.0) * dFade, 0.0, 1.0);
    premul = clamp(premul + d3 * (1.15 / 255.0) * dFade, vec3(0.0), vec3(alpha));
  }
  outColor = clamp(vec4(premul, alpha), 0.0, 1.0);
}`;

  let disposed = false, hostEl = null, canvas = null, gl = null, glProgram = null, glUniforms = null, ctx2d = null;
  let backend = 'none', rafId = 0, lastDrawAt = 0, lastFrameAt = 0, simTime = 0, syncTimer = 0;
  let anchorEl = null, resizeObserver = null, domObserver = null, cachedRect = null;
  let winResizeBound = false, unsubHibernation = null, unsubFocus = null, unsubSend = null, unsubStop = null, unsubActivity = null;
  let phase = 'idle', phaseAt = 0, runStartedAt = 0, wasWorking = false;
  let liftoffAt = -9999, userStoppedAt = -9999, awaitingEmitted = false;
  const seenErrorNodes = typeof WeakSet === 'function' ? new WeakSet() : null;

  const curAccent = [[0.376, 0.647, 0.98], [0.506, 0.549, 0.973], [0.22, 0.741, 0.973]];
  const targetAccent = [[0.376, 0.647, 0.98], [0.506, 0.549, 0.973], [0.22, 0.741, 0.973]];
  const curCampRgb = [0.259, 0.522, 0.957];

  const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  const copyRgb = (dst, src) => { dst[0] = src[0]; dst[1] = src[1]; dst[2] = src[2]; };

  function lerpColors(dtSec) {
    const k = 1 - Math.exp(-Math.min(0.2, Math.max(0.001, dtSec)) * 5.2);
    for (let i = 0; i < 3; i += 1) {
      curAccent[i][0] += (targetAccent[i][0] - curAccent[i][0]) * k;
      curAccent[i][1] += (targetAccent[i][1] - curAccent[i][1]) * k;
      curAccent[i][2] += (targetAccent[i][2] - curAccent[i][2]) * k;
    }
    const campKey = (ctx.bus?.state?.workingCamps?.[0]) || ctx.bus?.state?.activeCamp || 'gemini';
    const tgtCamp = CAMP_COLORS[campKey] || CAMP_COLORS.gemini;
    curCampRgb[0] += (tgtCamp[0] - curCampRgb[0]) * k;
    curCampRgb[1] += (tgtCamp[1] - curCampRgb[1]) * k;
    curCampRgb[2] += (tgtCamp[2] - curCampRgb[2]) * k;
  }

  function resolveWallpaperCode(cfg) {
    const key = String(cfg?.wallpaperPreset || 'none');
    return Object.hasOwn(WALLPAPER_MAP, key) ? WALLPAPER_MAP[key] : 0.0;
  }

  function resolveWpReveal(cfg, wpCode) {
    if (wpCode <= 0) return 0.0;
    const rawOverlay = Number(cfg?.convOverlay);
    const convOverlay = Number.isFinite(rawOverlay) ? Math.max(0, Math.min(100, rawOverlay)) : 78;
    return Math.max(0.04, Math.min(0.58, (100 - Math.round(44 + (convOverlay / 100) * 50)) / 100));
  }

  function popFreshError(scope) {
    if (!seenErrorNodes || !scope || typeof scope.querySelectorAll !== 'function') return false;
    const candidates = [...scope.querySelectorAll('[data-native-chat-error="true"]'), ...scope.querySelectorAll('[data-error="true"]')];
    for (let i = 0; i < candidates.length; i += 1) {
      const n = candidates[i];
      if (n && !seenErrorNodes.has(n) && ctx.isElementVisible(n)) { seenErrorNodes.add(n); return true; }
    }
    return false;
  }

  function detectRawSignals(state, scope) {
    let awaiting = Boolean(ctx.bus?.state?.awaitingDecision);
    if (!awaiting) {
      const approvalEl = ctx.queryFirst('nativeChatApprovalCard');
      if ((approvalEl && ctx.isElementVisible(approvalEl)) || (state?.sessionsSummary?.blockedCount || 0) > 0) awaiting = true;
    }
    let working = Boolean(ctx.bus?.state?.streaming);
    if (!working) {
      const workingEl = ctx.queryFirst('nativeChatWorking'), stopBtn = ctx.queryFirst('nativeChatStopAction');
      if ((workingEl && ctx.isElementVisible(workingEl)) || (stopBtn && ctx.isElementVisible(stopBtn))) working = true;
    }
    const agents = state?.agents || [];
    for (let i = 0; i < agents.length; i += 1) {
      const s = String(agents[i]?.state || '').toLowerCase();
      if (s === 'blocked' || s === 'waiting' || s === 'approval' || s === 'awaiting-input') awaiting = true;
      if (s === 'working' || s === 'running' || s === 'streaming' || s === 'thinking') working = true;
    }
    return { awaiting, working, freshErr: !working && popFreshError(scope) };
  }

  function setPhase(next, now) {
    if (phase === next) return;
    phase = next;
    phaseAt = now;
    if (ctx.bus?.state) {
      ctx.bus.state.phase = next === 'long-thinking' ? 'running' : next;
      ctx.bus.state.hasError = next === 'error-halted';
    }
    if (hostEl) hostEl.setAttribute('data-orca-prism-aurora-phase', next);
  }

  function advancePhaseMachine(state, now) {
    const sig = detectRawSignals(state, anchorEl);
    const camp = (ctx.bus?.state?.workingCamps?.[0]) || ctx.bus?.state?.activeCamp || 'gemini';

    if (sig.awaiting !== awaitingEmitted) {
      awaitingEmitted = sig.awaiting;
      ctx.bus?.emit?.('awaiting-decision', { active: sig.awaiting });
    }
    if (sig.freshErr) {
      wasWorking = false;
      runStartedAt = 0;
      setPhase('error-halted', now);
      ctx.bus?.emit?.('stream-error', { camp });
      return phase;
    }
    if (sig.awaiting) {
      wasWorking = sig.working;
      setPhase('awaiting-decision', now);
      return phase;
    }

    if (phase === 'awaiting-decision') {
      if (sig.working) { wasWorking = true; runStartedAt = runStartedAt || now; setPhase('start', now); }
      else setPhase('idle', now);
    } else if (sig.working && !wasWorking) {
      wasWorking = true;
      runStartedAt = now;
      setPhase('start', now);
    } else if (!sig.working && wasWorking) {
      wasWorking = false;
      const durationMs = runStartedAt > 0 ? Math.max(0, Math.round(now - runStartedAt)) : 0;
      runStartedAt = 0;
      if (Math.abs(now - userStoppedAt) < 1800) setPhase('idle', now);
      else { setPhase('complete', now); ctx.bus?.emit?.('aura-complete', { camp, durationMs }); }
    }

    const age = now - phaseAt;
    if (phase === 'start' && age >= START_MS) setPhase(wasWorking ? 'running' : 'idle', now);
    if (phase === 'running' && wasWorking && runStartedAt > 0 && now - runStartedAt >= LONG_THINK_MS) setPhase('long-thinking', now);
    else if ((phase === 'complete' && age >= COMPLETE_MS) || (phase === 'error-halted' && age >= ERROR_MS)) setPhase('idle', now);
    return phase;
  }

  function resolveAnchor() {
    const roots = ctx.queryAll('nativeChatRoot');
    for (let i = 0; i < roots.length; i += 1) { if (ctx.isElementVisible(roots[i])) return roots[i]; }
    return null;
  }

  function compileShader(context, type, src) {
    const sh = context.createShader(type);
    if (!sh) return null;
    context.shaderSource(sh, src);
    context.compileShader(sh);
    if (!context.getShaderParameter(sh, context.COMPILE_STATUS)) { context.deleteShader(sh); return null; }
    return sh;
  }

  function initRenderer() {
    if (!canvas) return false;
    try {
      const context = canvas.getContext('webgl2', {
        alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false, powerPreference: 'low-power',
      });
      if (context) {
        const vs = compileShader(context, context.VERTEX_SHADER, VERT_SRC);
        const fs = compileShader(context, context.FRAGMENT_SHADER, FRAG_SRC);
        if (vs && fs) {
          const prog = context.createProgram();
          context.attachShader(prog, vs);
          context.attachShader(prog, fs);
          context.linkProgram(prog);
          context.deleteShader(vs);
          context.deleteShader(fs);
          if (context.getProgramParameter(prog, context.LINK_STATUS)) {
            gl = context;
            glProgram = prog;
            glUniforms = {};
            const names = [
              'uRes', 'uTime', 'uDark', 'uAmbient', 'uReach', 'uStrength', 'uPrism', 'uMode',
              'uStyle', 'uSurge', 'uWallpaper', 'uWpReveal', 'uAccent0', 'uAccent1', 'uAccent2', 'uCampCol',
            ];
            for (let i = 0; i < names.length; i += 1) glUniforms[names[i]] = context.getUniformLocation(prog, names[i]);
            backend = 'webgl2';
            return true;
          }
          context.deleteProgram(prog);
        }
      }
    } catch {}
    try {
      ctx2d = canvas.getContext('2d');
      if (ctx2d) { backend = '2d'; return true; }
    } catch {}
    backend = 'none';
    return false;
  }

  function ensureHost() {
    if (typeof document === 'undefined' || !document.body) return false;
    if (hostEl && hostEl.isConnected) {
      if (hostEl.parentNode !== document.body) document.body.appendChild(hostEl);
      return backend !== 'none';
    }
    hostEl = document.createElement('div');
    hostEl.setAttribute(HOST_ATTR, '1');
    hostEl.setAttribute('data-orca-prism-owned', '1');
    hostEl.setAttribute('data-orca-prism-aurora-phase', phase);
    hostEl.setAttribute('aria-hidden', 'true');
    hostEl.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:0;overflow:hidden;display:none;contain:layout style;';
    canvas = document.createElement('canvas');
    canvas.setAttribute('data-orca-prism-aurora-canvas', '1');
    canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';
    hostEl.appendChild(canvas);
    document.body.appendChild(hostEl);
    return initRenderer();
  }

  function hideAndShrink() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (hostEl) hostEl.style.display = 'none';
    if (canvas && (canvas.width > 0 || canvas.height > 0)) { canvas.width = 0; canvas.height = 0; }
  }

  function syncAnchorBounds() {
    if (!anchorEl || anchorEl.isConnected === false || !ctx.isElementVisible(anchorEl)) { cachedRect = null; return false; }
    const r = anchorEl.getBoundingClientRect();
    if (!r || r.width < 80 || r.height < 80) { cachedRect = null; return false; }
    const wpCode = resolveWallpaperCode(ctx.getState()?.config || {});
    const paneHeight = Math.max(80, r.height), left = Math.round(r.left), width = Math.round(r.width);
    const height = wpCode > 0 ? Math.round(paneHeight) : Math.max(150, Math.min(320, Math.round(paneHeight * 0.32)));
    const top = wpCode > 0 ? Math.round(r.top) : Math.round(r.bottom - height);
    cachedRect = { left, top, width, height };
    if (hostEl) {
      hostEl.style.left = `${left}px`;
      hostEl.style.top = `${top}px`;
      hostEl.style.width = `${width}px`;
      hostEl.style.height = `${height}px`;
    }
    return true;
  }

  function bindAnchor(nextAnchor) {
    if (anchorEl === nextAnchor) { syncAnchorBounds(); return; }
    if (resizeObserver && anchorEl) { try { resizeObserver.unobserve(anchorEl); } catch {} }
    anchorEl = nextAnchor;
    if (anchorEl && typeof ResizeObserver === 'function') {
      if (!resizeObserver) resizeObserver = new ResizeObserver(() => { if (!disposed) syncAnchorBounds(); });
      try { resizeObserver.observe(anchorEl); } catch {}
    }
    syncAnchorBounds();
  }

  function drawCanvas2dFallback(cw, ch, curPhase, strength, reach, hzAmbient, wpReveal, wpCode, isDark) {
    ctx2d.clearRect(0, 0, cw, ch);
    if (wpCode > 0 && wpReveal > 0.001) {
      const wpGrad = ctx2d.createLinearGradient(0, 0, cw, ch), wa = wpReveal;
      const stops = isDark
        ? wpCode < 1.5 ? [[8, 9, 14], [13, 16, 24], [17, 21, 30]] : wpCode < 2.5 ? [[11, 14, 22], [16, 20, 30], [20, 25, 38]]
          : wpCode < 3.5 ? [[16, 14, 13], [21, 18, 16], [26, 22, 19]] : [[9, 12, 20], [14, 19, 31], [17, 24, 39]]
        : wpCode < 1.5 ? [[228, 234, 241], [218, 226, 237], [208, 218, 233]] : wpCode < 2.5 ? [[232, 237, 244], [226, 232, 242], [219, 227, 239]]
          : wpCode < 3.5 ? [[241, 237, 229], [235, 229, 219], [228, 221, 210]] : [[241, 245, 250], [234, 240, 248], [227, 236, 247]];
      wpGrad.addColorStop(0, `rgba(${stops[0][0]},${stops[0][1]},${stops[0][2]},${wa.toFixed(3)})`);
      wpGrad.addColorStop(0.52, `rgba(${stops[1][0]},${stops[1][1]},${stops[1][2]},${wa.toFixed(3)})`);
      wpGrad.addColorStop(1, `rgba(${stops[2][0]},${stops[2][1]},${stops[2][2]},${wa.toFixed(3)})`);
      ctx2d.fillStyle = wpGrad;
      ctx2d.fillRect(0, 0, cw, ch);
    }
    if (hzAmbient > 0.001) {
      const bandH = Math.max(24, Math.min(ch * (wpCode > 0 ? 0.28 : 0.875), ch * Math.min(1, reach * 1.4)));
      const a0 = Math.min(isDark ? 0.42 : 0.30, (isDark ? 0.38 : 0.28) * (0.68 + 0.40 * Math.max(0, Math.min(1, strength))) * hzAmbient);
      const c0 = curPhase === 'awaiting-decision' ? [245, 158, 11] : curPhase === 'error-halted' ? [239, 68, 68] : [66, 133, 244];
      const c1 = curPhase === 'awaiting-decision' ? [251, 191, 36] : curPhase === 'error-halted' ? [249, 115, 22] : [155, 114, 203];
      const grad = ctx2d.createRadialGradient(cw * 0.5, ch, bandH * 0.04, cw * 0.5, ch, Math.max(cw * 0.52, bandH));
      grad.addColorStop(0, `rgba(${c0[0]},${c0[1]},${c0[2]},${a0.toFixed(3)})`);
      grad.addColorStop(0.52, `rgba(${c1[0]},${c1[1]},${c1[2]},${(a0 * 0.46).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(0, Math.max(0, ch - bandH), cw, bandH);
    }
  }

  function drawFrame(ts) {
    rafId = 0;
    if (disposed) return;
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
    const state = ctx.getState(), cfg = state?.config || {};
    const wpCode = resolveWallpaperCode(cfg), motion = cfg.motionLevel || 'ultra';
    const hzAmbient = motion === 'off' ? 0 : Math.max(0, Math.min(1, (Number(cfg.ambientGlow) || 0) / 100));

    if (ctx.isHibernated() || (wpCode === 0 && hzAmbient <= 0.001)) {
      hideAndShrink();
      ctx.markChannelHealth('webgl-aurora', 'hibernated', { reason: ctx.isHibernated() ? 'hibernated' : 'ambient-zero' });
      return;
    }
    const nextAnchor = resolveAnchor();
    if (!nextAnchor) { hideAndShrink(); ctx.markChannelHealth('webgl-aurora', 'idle-no-chat'); return; }
    if (!ensureHost()) return;
    bindAnchor(nextAnchor);
    if (!cachedRect && !syncAnchorBounds()) { hideAndShrink(); return; }

    const curPhase = advancePhaseMachine(state, now);
    const liftoffAge = now - liftoffAt, inLiftoff = liftoffAge >= 0 && liftoffAge < LIFTOFF_MS;
    const minGap = curPhase === 'idle' && !inLiftoff ? Math.max(44, ctx.getMinFrameMs()) : ctx.getMinFrameMs();
    if (lastDrawAt > 0 && now - lastDrawAt < minGap) { rafId = requestAnimationFrame(drawFrame); return; }

    const dtSec = lastFrameAt > 0 ? Math.min(0.1, Math.max(0.004, (now - lastFrameAt) / 1000)) : 0.016;
    lastFrameAt = now;
    lastDrawAt = now;

    const tier = ctx.bus?.state?.streamTier || 2;
    const tierMul = tier === 3 ? 1.16 : tier === 1 ? 0.86 : 1.0;
    const speedMul = curPhase === 'start' ? 1.85 * tierMul : curPhase === 'running' ? 1.52 * tierMul
      : curPhase === 'long-thinking' ? 0.92 : curPhase === 'complete' ? 1.18
      : curPhase === 'awaiting-decision' ? 1.05 : curPhase === 'error-halted' ? 1.25 : 0.68;
    simTime += dtSec * speedMul;
    lerpColors(dtSec);

    const isDark = ctx.isDarkTheme(), isNeon = cfg.darkAuraStyle === 'neon';
    const dpr = Math.min(1.5, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1) * 0.75;
    const cw = Math.max(16, Math.round(cachedRect.width * dpr)), ch = Math.max(16, Math.round(cachedRect.height * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    hostEl.style.display = 'block';
    hostEl.style.mixBlendMode = 'normal';

    const liftoffSurge = inLiftoff ? Math.sin((liftoffAge / LIFTOFF_MS) * Math.PI) : 0;
    let strength = 0.34, rawReach = 0.19, prism = 0.76, modeCode = 0.0, surge = liftoffSurge * 0.72;

    if (curPhase === 'start') {
      const p = Math.min(1, Math.max(0, (now - phaseAt) / START_MS)), arc = Math.sin(p * Math.PI);
      strength = 0.44 + 0.18 * arc; rawReach = 0.21 + 0.045 * arc; prism = 0.90; modeCode = 1.0;
      surge = Math.max(surge, 0.48 * (1 - p * p));
    } else if (curPhase === 'running') {
      strength = 0.50 + 0.04 * Math.sin(simTime * 2.0) + (ctx.bus?.state?.orchestrator ? 0.06 : 0);
      rawReach = 0.215; prism = 0.94; modeCode = 1.0;
    } else if (curPhase === 'long-thinking') {
      strength = 0.45 + 0.035 * Math.sin(simTime * 1.15); rawReach = 0.205; prism = 0.88; modeCode = 2.0;
    } else if (curPhase === 'awaiting-decision') {
      strength = 0.28 + 0.05 * Math.sin(simTime * 2.6); rawReach = 0.182; prism = 0.36; modeCode = 3.0;
    } else if (curPhase === 'error-halted') {
      const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, (now - phaseAt) / ERROR_MS)), 2.2);
      strength = 0.48 * (1 - 0.55 * e); rawReach = 0.20 - 0.04 * e; prism = 0.65 * (1 - e); modeCode = 4.0;
    } else if (curPhase === 'complete') {
      const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, (now - phaseAt) / COMPLETE_MS)), 2.1);
      strength = 0.52 + (0.34 - 0.52) * e; rawReach = 0.23 + (0.19 - 0.23) * e; prism = 0.92 * (1 - e); modeCode = 5.0;
      surge = Math.max(surge, 0.34 * (1 - e));
    } else {
      const breathe = 0.65 * Math.sin(simTime * 0.84) + 0.35 * Math.sin(simTime * 0.51 + 1.3);
      strength = 0.34 * (1 + 0.05 * breathe); rawReach = 0.19 + 0.008 * breathe; prism = 0.76; modeCode = 0.0;
    }
    if (liftoffSurge > 0.001) {
      rawReach += 0.052 * liftoffSurge;
      strength = Math.min(0.86, strength + 0.22 * liftoffSurge);
      if (modeCode < 0.5) { modeCode = 1.0; prism = Math.max(prism, 0.85 * liftoffSurge); }
    }

    const reach = wpCode > 0 ? rawReach : rawReach / 0.32;
    const wpReveal = resolveWpReveal(cfg, wpCode);

    if (backend === 'webgl2' && gl && glProgram && !gl.isContextLost()) {
      gl.viewport(0, 0, cw, ch);
      gl.useProgram(glProgram);
      gl.uniform2f(glUniforms.uRes, cw, ch);
      gl.uniform1f(glUniforms.uTime, simTime);
      gl.uniform1f(glUniforms.uDark, isDark ? 1.0 : 0.0);
      gl.uniform1f(glUniforms.uAmbient, hzAmbient);
      gl.uniform1f(glUniforms.uReach, reach);
      gl.uniform1f(glUniforms.uStrength, strength);
      gl.uniform1f(glUniforms.uPrism, prism);
      gl.uniform1f(glUniforms.uMode, modeCode);
      gl.uniform1f(glUniforms.uStyle, isNeon ? 1.0 : 0.0);
      gl.uniform1f(glUniforms.uSurge, surge);
      gl.uniform1f(glUniforms.uWallpaper, wpCode);
      gl.uniform1f(glUniforms.uWpReveal, wpReveal);
      gl.uniform3f(glUniforms.uAccent0, curAccent[0][0], curAccent[0][1], curAccent[0][2]);
      gl.uniform3f(glUniforms.uAccent1, curAccent[1][0], curAccent[1][1], curAccent[1][2]);
      gl.uniform3f(glUniforms.uAccent2, curAccent[2][0], curAccent[2][1], curAccent[2][2]);
      gl.uniform3f(glUniforms.uCampCol, curCampRgb[0], curCampRgb[1], curCampRgb[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (ctx2d) {
      drawCanvas2dFallback(cw, ch, curPhase, strength, reach, hzAmbient, wpReveal, wpCode, isDark);
    }

    ctx.markChannelHealth('webgl-aurora', 'active', {
      backend, phase: curPhase, style: isNeon ? 'neon' : 'prism',
      wallpaperPreset: cfg.wallpaperPreset || 'none', ambientGlow: cfg.ambientGlow,
    });
    if (motion !== 'subtle' && motion !== 'off' && !ctx.isHibernated()) rafId = requestAnimationFrame(drawFrame);
  }

  function kick() {
    if (disposed) return;
    if (ctx.isHibernated()) { hideAndShrink(); return; }
    const cfg = ctx.getState()?.config || {};
    const wpCode = resolveWallpaperCode(cfg);
    const hzAmbient = cfg.motionLevel === 'off' ? 0 : Math.max(0, Math.min(1, (Number(cfg.ambientGlow) || 0) / 100));
    if (wpCode === 0 && hzAmbient <= 0.001) { hideAndShrink(); return; }
    syncAnchorBounds();
    lastDrawAt = 0;
    if (!rafId && typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(drawFrame);
  }

  const onWindowResize = () => { if (!disposed && !ctx.isHibernated()) { syncAnchorBounds(); scheduleSync(); } };
  function scheduleSync() {
    if (disposed || syncTimer) return;
    syncTimer = setTimeout(() => { syncTimer = 0; if (!disposed) kick(); }, 160);
  }

  function ensureObservers() {
    if (!unsubHibernation) unsubHibernation = ctx.onHibernationChange((h) => { if (h) hideAndShrink(); else kick(); });
    if (!unsubFocus && typeof ctx.onFocusChange === 'function') unsubFocus = ctx.onFocusChange((f) => { if (f && !ctx.isHibernated()) kick(); });
    if (!unsubSend && ctx.bus && typeof ctx.bus.on === 'function') unsubSend = ctx.bus.on('send', () => { if (!disposed) { liftoffAt = nowMs(); kick(); } });
    if (!unsubStop && ctx.bus && typeof ctx.bus.on === 'function') unsubStop = ctx.bus.on('user-stop', () => { userStoppedAt = nowMs(); });
    if (!unsubActivity && ctx.bus && typeof ctx.bus.on === 'function') unsubActivity = ctx.bus.on('activity-change', () => { if (!disposed && !ctx.isHibernated()) kick(); });
    if (!winResizeBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      winResizeBound = true;
      window.addEventListener('resize', onWindowResize, { passive: true });
    }
    if (!domObserver && typeof MutationObserver === 'function' && document.body) {
      domObserver = new MutationObserver(() => { if (!disposed && !ctx.isHibernated()) scheduleSync(); });
      domObserver.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-native-chat-working', 'data-native-chat-scheme'],
      });
    }
  }

  function update() {
    if (disposed || typeof document === 'undefined') return;
    const acc = ctx.getAccent();
    copyRgb(targetAccent[0], ctx.hexToRgb01(acc.rim[0] || acc.primary));
    copyRgb(targetAccent[1], ctx.hexToRgb01(acc.rim[1] || acc.ring));
    copyRgb(targetAccent[2], ctx.hexToRgb01(acc.rim[2] || acc.primary));
    ensureObservers();
    kick();
  }

  function dispose() {
    disposed = true;
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
    hideAndShrink();
    if (winResizeBound && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      winResizeBound = false;
      window.removeEventListener('resize', onWindowResize);
    }
    for (const fn of [unsubHibernation, unsubFocus, unsubSend, unsubStop, unsubActivity]) { if (fn) fn(); }
    unsubHibernation = unsubFocus = unsubSend = unsubStop = unsubActivity = null;
    if (resizeObserver) { try { resizeObserver.disconnect(); } catch {} resizeObserver = null; }
    if (domObserver) { try { domObserver.disconnect(); } catch {} domObserver = null; }
    if (gl) {
      try { if (glProgram) gl.deleteProgram(glProgram); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
      gl = glProgram = glUniforms = null;
    }
    ctx2d = null;
    if (hostEl) { hostEl.remove(); hostEl = null; }
    canvas = anchorEl = cachedRect = null;
    ctx.markChannelHealth('webgl-aurora', 'disposed');
  }

  return { update, dispose };
}
