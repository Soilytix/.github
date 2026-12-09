#!/usr/bin/env node
// ui-slop: flags the lintable smells of generated UI. Run from a repo root.
// Usage: node check.mjs [--strict] [files...]   (no files: every tracked file, via git ls-files)
// Errors exit 1; heuristics are warnings unless --strict. Escape hatch, on the line or the one
// above: `ui-slop-ok: <rule> — <reason>`. `.ui-slop.json` {"ignore": [globs]} is for bundled
// third-party files only. Rules and rationale: README.md next to this file.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const FIX = {
  "fingernail-border":
    "state is a fill, a full ring (inset 0 0 0 1px) or text weight; a single side is only a 1px neutral hairline border divider",
  "fingernail-pseudo": "state is a fill, a full ring (inset 0 0 0 1px) or text weight; drop the edge bar",
  "purple-gradient": "use the design system's flat brand or neutral colour",
  "decorative-pulse": "show real state as static text or nothing; animate only skeletons and loading",
  "emoji-ui": "use text, or one icon from the project's icon set",
  "performative-copy": "say the plain claim: what the user gets",
  "mono-eyebrow": "delete the eyebrow label; the heading carries itself",
  "pill-tab": "put the label inside the card or drop it; nothing pokes out of a card edge",
  "card-inception": "use one surface: rows, dividers or a table inside a single card",
  "escape-hatch": "write `ui-slop-ok: <rule> — <reason>` with a real reason",
};
const WARN = new Set(["mono-eyebrow", "pill-tab", "card-inception", "fingernail-pseudo"]);

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const given = args.filter((a) => !a.startsWith("--"));

const EXT = /\.(css|scss|sass|less|html|tsx|jsx|ts|js|mjs|cjs|astro|svelte|vue|mdx|md)$/;
const MARKUP = /\.(tsx|jsx|html|astro|svelte|vue|mdx)$/;
const STYLE = /\.(css|scss|sass|less)$/;
const PROSE_MD = /(^|\/)(src|content|pages|posts|_posts)\/.*\.md$/; // site content, not READMEs
const SKIP =
  /(^|\/)(node_modules|dist|build|out|vendor|coverage|\.next|\.astro|\.svelte-kit)\/|\.min\.|(^|\/)ui-slop\/|check-no-fingernails|\.(test|spec|stories)\.|(^|\/)(__tests__|e2e|tests?)\//;

const globRe = (g) =>
  new RegExp(
    "^" +
      g
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*\/?/g, "\u0000")
        .replace(/\*/g, "[^/]*")
        .replace(/\?/g, "[^/]")
        .replace(/\u0000/g, ".*") +
      "$"
  );
const ignore = existsSync(".ui-slop.json")
  ? (JSON.parse(readFileSync(".ui-slop.json", "utf8")).ignore ?? []).map(globRe)
  : [];

const files = (
  given.length ? given : execFileSync("git", ["ls-files"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n")
).filter(
  (f) =>
    EXT.test(f) &&
    (!f.endsWith(".md") || PROSE_MD.test(f)) &&
    (given.length || !SKIP.test(f)) &&
    !ignore.some((r) => r.test(f))
);

// ---------- colour helpers (purple = hue band covering Tailwind indigo..fuchsia) ----------
const PURPLE_NAMES =
  /\b(purple|violet|indigo|fuchsia|magenta|orchid|plum|blueviolet|darkviolet|darkorchid|darkmagenta|mediumpurple|mediumorchid|rebeccapurple|slateblue|mediumslateblue|darkslateblue)\b/i;
const PURPLE_TOKEN = /(purple|violet|indigo|fuchsia|lavender|lilac|aurora)/i;
const hslHue = (r, g, b) => {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2,
    d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
};
const purpleHsl = ({ h, s, l }) => h >= 235 && h <= 315 && s >= 0.35 && l >= 0.15 && l <= 0.9;
const isPurple = (c) => {
  if (PURPLE_NAMES.test(c) || /var\(--[\w-]*/.test(c) && PURPLE_TOKEN.test(c)) return true;
  let m = c.match(/#([0-9a-f]{3,8})\b/i);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h.slice(0, 3)].map((x) => x + x).join("");
    return purpleHsl(hslHue(...[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))));
  }
  if ((m = c.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i)))
    return purpleHsl(hslHue(+m[1], +m[2], +m[3]));
  if ((m = c.match(/hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i)))
    return purpleHsl({ h: +m[1], s: m[2] / 100, l: m[3] / 100 });
  if ((m = c.match(/oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)/i)))
    return +m[2] >= 0.08 && +m[3] >= 270 && +m[3] <= 330;
  return false;
};

// ---------- fingernail borders (ported from platform scripts/check-no-fingernails.mjs) ----------
const SIDE = "(?:left|right|top|bottom|inline-start|inline-end|block-start|block-end)";
const NEUTRAL_NAME =
  "border|line|rule|grid|axis|hairline|divider|ink|text|muted|n\\d+|gr[ae]y|shade|neutral|charcoal|stone|graphite|slate";
const NEUTRAL = new RegExp(
  `var\\(--[\\w-]*(${NEUTRAL_NAME})[\\w-]*\\)|^\\s*(transparent|currentcolor)\\s*(!important)?\\s*$`,
  "i"
);
const ACCENT_VAR = new RegExp(`var\\(--(?![\\w-]*(${NEUTRAL_NAME}))[\\w-]+\\)`, "i");
const widthOf = (v) => {
  if (/(^|\s)(medium|thick)(\s|$)/.test(v)) return 3;
  const m = v.match(/(^|\s)([\d.]+)(px|rem|em|mm)?\b/);
  if (!m) return null;
  const n = Number(m[2]);
  return m[3] === "rem" || m[3] === "em" ? n * 16 : m[3] === "mm" ? n * 3.78 : n;
};
// An inset box-shadow layer offset on one axis only, with no blur or spread, draws a one-edge bar.
const topLevel = (s, sep) => {
  const out = [""];
  let depth = 0;
  for (const ch of s) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (depth === 0 && sep.test(ch)) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((x) => x.trim()).filter(Boolean);
};
const insetBar = (value) =>
  topLevel(value, /,/).some((layer) => {
    const parts = topLevel(layer, /\s/);
    if (!parts.some((p) => /^inset$/i.test(p))) return false;
    const len = parts.filter((p) => /^-?(\d*\.)?\d+(px|rem|em)?$/.test(p)).map(parseFloat);
    if (len.length < 2) return false;
    const [x, y, blur = 0, spread = 0] = len;
    if (blur || spread || (x === 0) === (y === 0)) return false;
    // A 1px achromatic bevel (white/black/grey highlight) is a hairline, like a 1px neutral border.
    const colour = parts.find((p) => !/^inset$/i.test(p) && !/^-?(\d*\.)?\d+(px|rem|em)?$/.test(p)) ?? "";
    return !(Math.abs(x || y) <= 1 && achromatic(colour));
  });
const achromatic = (c) => {
  if (/^(white|black|transparent|currentcolor)$/i.test(c) || NEUTRAL.test(c)) return true;
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    const h = m[1].length <= 4 ? [...m[1]].map((x) => x + x).join("") : m[1];
    return h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6);
  }
  m = c.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  return !!m && m[1] === m[2] && m[2] === m[3];
};

// ---------- copy ----------
const PERFORMATIVE =
  /(?<![-.\w$])(seamless(ly)?|supercharg(e|es|ed|ing)|unlock(s|ing)? (the |your )?(full |true |hidden )?(power|potential|insights?|value|growth)|effortless(ly)?|blazing(ly)?|elevat(e|es|ing)|revolutioni[sz](e|es|ed|ing)|next-level|game-chang(er|ers|ing)|cutting-edge|unleash(es|ed|ing)?|turbocharg(e|es|ed|ing)|best-in-class|world-class)(?![-\w(:])/i;
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const stripComments = (line) =>
  line
    .replace(/\{\/\*.*?\*\/\}|\/\*.*?\*\/|<!--.*?-->/g, "")
    .replace(/(^|[^:"'`\w])\/\/.*$/, "$1")
    .replace(/^\s*(\*|\/\*|#\s).*$/, "");
const NON_UI = /\b(console\.|logger\.|log\.(debug|info|warn|error)|import\s|require\(|throw new)/;
const strings = (line) =>
  [...line.matchAll(/"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^`\\]|\\.)*`|>([^<>{}]*)</g)].map((m) => m[0]);

// ---------- Tailwind helpers ----------
const CLS = "(^|[\\s\"'`{(:])";
const has = (line, re) => new RegExp(CLS + re + "(?=$|[\\s\"'`})])").test(line);
const isCard = (s) =>
  /<Card\b/.test(s) ||
  (has(s, "rounded(-(sm|md|lg|xl|2xl|3xl|\\[[^\\]]+\\]))?") && has(s, "border(-[2-8])?"));

const findings = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  const lines = text.split("\n");
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  const lineOf = (i) => {
    let lo = 0,
      hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= i) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const seen = new Set();
  const add = (line, rule, msg) => {
    const key = `${line}:${rule}`;
    if (seen.has(key)) return;
    seen.add(key);
    for (const l of [lines[line - 1], lines[line - 2]]) {
      const m = l?.match(/ui-slop-ok:\s*([\w-]+)\s*(—|–|--|-|:)?\s*([^*\/>}]*)/);
      if (m && (m[1] === rule || m[1] === "all")) {
        if (m[3].trim().length >= 3) return;
        findings.push({ file, line, rule: "escape-hatch", msg: `ui-slop-ok: ${m[1]} has no reason` });
        return;
      }
    }
    findings.push({ file, line, rule, msg });
  };
  const markup = MARKUP.test(file);
  const prose = file.endsWith(".md") || file.endsWith(".mdx");

  // CSS rule blocks: fingernail borders, eyebrows, decorative pulse.
  if (!prose)
    for (const m of text.matchAll(/([^{}\n]{0,400})\{([^{}]{0,4000})\}/g)) {
      const [, selector, body] = m;
      const at = m.index + selector.length;
      if (!/\.cm-cursor/.test(selector)) {
        let oneSided = false;
        for (const d of body.matchAll(
          new RegExp(`border-${SIDE}(-width|-color|-style)?\\s*:\\s*([^;]+)`, "gi")
        )) {
          const [, part, value] = d;
          if (/^\s*(0|none)\b/.test(value)) continue;
          oneSided = true;
          const w = part === "-color" || part === "-style" ? null : widthOf(value);
          const where = lineOf(at + d.index);
          if (w !== null && w > 1)
            add(where, "fingernail-border", `one-sided border ${w}px wide (only 1px hairlines allowed)`);
          if (part === "-color" && !NEUTRAL.test(value))
            add(where, "fingernail-border", "one-sided border colour change (state/accent strip)");
          if (!part && ACCENT_VAR.test(value))
            add(where, "fingernail-border", "one-sided border in an accent colour");
        }
        if (oneSided && /border-radius\s*:\s*(?!0\b)/.test(body))
          add(lineOf(at), "fingernail-border", "one-sided border on a rounded surface");
      }
      if (/::?(before|after)\b/.test(selector) && /position\s*:\s*absolute/i.test(body)) {
        const px = (prop) => {
          const v = body.match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, "i"))?.[1];
          return v === undefined ? undefined : /^\s*0(px)?\s*(!important)?\s*$/.test(v) ? 0 : widthOf(v) ?? Infinity;
        };
        const edge = (a, b) => (px(a) === 0) !== (px(b) === 0) && (px(a) === undefined || px(b) === undefined);
        const thin = (p) => px(p) !== undefined && px(p) <= 6;
        const bar = (edge("left", "right") && thin("width") && px("width") > 1 && !thin("height")) ||
          (edge("top", "bottom") && thin("height") && px("height") > 1 && !thin("width"));
        if (bar && !/skeleton|loading|waiting|progress|busy|pending/i.test(selector) && /background(-color)?\s*:\s*(?!\s*(none|transparent)\b)/i.test(body))
          add(lineOf(at), "fingernail-pseudo", "pseudo-element bar pinned to one edge");
      }
      if (
        /text-transform\s*:\s*uppercase/i.test(body) &&
        /letter-spacing\s*:\s*(0?\.\d*[1-9]|[1-9])/i.test(body) &&
        /font-family\s*:[^;]*(mono|code|courier|menlo|consolas)/i.test(body)
      )
        add(lineOf(at), "mono-eyebrow", "monospace uppercase tracked label");
      const anim = body.match(/animation(-name)?\s*:([^;]*[\s,])?(pulse|ping|blink|glow|breathe)(-dot)?(?=[\s,;]|$)/i);
      if (anim && !/skeleton|loading|shimmer|placeholder|spinner|busy|pending/i.test(selector))
        add(lineOf(at + body.indexOf(anim[0])), "decorative-pulse", `decorative ${anim[3]} animation`);
    }

  // CSS gradients anywhere (stylesheets, inline styles, Tailwind arbitrary values).
  if (!prose)
    for (const m of text.matchAll(/(?:repeating-)?(?:linear|radial|conic)-gradient\(/g)) {
      let depth = 1,
        i = m.index + m[0].length;
      while (i < text.length && depth) {
        if (text[i] === "(") depth++;
        else if (text[i] === ")") depth--;
        i++;
      }
      const inner = text.slice(m.index + m[0].length, i - 1);
      const colours = inner.match(/#[0-9a-f]{3,8}\b|(rgba?|hsla?|oklch)\([^)]*\)|var\([^)]*\)|[a-z]+/gi) ?? [];
      if (colours.some(isPurple))
        add(lineOf(m.index), "purple-gradient", "purple/indigo/violet gradient");
    }

  // One-sided inset box-shadow bars: CSS / inline styles, JSX boxShadow, Tailwind shadow-[inset_…].
  if (!prose)
    for (const d of text.matchAll(
      /box-shadow\s*:\s*([^;}"'`]+)|boxShadow\s*:\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)|(?:^|[\s"'`:])shadow-\[(inset_[^\]\s]+)\]/g
    )) {
      const value = (d[1] ?? d[2] ?? d[3] ?? d[4] ?? d[5]).replace(/_/g, " ");
      if (insetBar(value)) add(lineOf(d.index + d[0].search(/[^\s"'`:]/)), "fingernail-border", "one-sided inset box-shadow bar");
    }

  // JSX inline styles: one-sided borders.
  for (const d of text.matchAll(
    /border(Left|Right|Top|Bottom|InlineStart|InlineEnd|BlockStart|BlockEnd)(Width|Color)?\s*:\s*("[^"]*"|'[^']*'|`[^`]*`|[\d.]+)/g
  )) {
    const [, , part, raw] = d;
    const value = raw.replace(/^["'`]|["'`]$/g, "");
    if (/^\s*(0|none)\b/.test(value)) continue;
    const w = part === "Color" ? null : widthOf(value);
    const where = lineOf(d.index);
    if (w !== null && w > 1)
      add(where, "fingernail-border", `one-sided border ${w}px wide (only 1px hairlines allowed)`);
    if (part === "Color") add(where, "fingernail-border", "one-sided border colour change (state/accent strip)");
    if (!part && ACCENT_VAR.test(value)) add(where, "fingernail-border", "one-sided border in an accent colour");
  }

  let inFence = false;
  lines.forEach((raw, n) => {
    const ln = n + 1;
    if (prose && /^\s*(```|~~~)/.test(raw)) inFence = !inFence;
    if (inFence) return;
    const line = stripComments(raw);

    if (!prose && !STYLE.test(file)) {
      // Tailwind fingernail borders.
      if (/(^|[\s"'`])border-[lrtbse]-([2-9]|\d{2}|\[)/.test(line))
        add(ln, "fingernail-border", "one-sided Tailwind border wider than 1px");
      if (
        /(^|[\s"'`])(?:[\w[\]&=.-]+:)*(hover|focus|focus-visible|focus-within|active|visited|checked|selected|open|disabled|aria-[\w[\]=-]+|data-[\w[\]=-]+|group-[\w[\]=-]+|peer-[\w[\]=-]+):(?:[\w[\]&=.-]+:)*border-[lrtbse](?!-0\b)(-|[\s"'`]|$)/.test(
          line
        )
      )
        add(ln, "fingernail-border", "one-sided Tailwind border toggled by state");
      if (/(^|[\s"'`])border-[lrtbse]-(brand|status|functional|accent|lime|gold|warn|primary-(?!dark))/.test(line))
        add(ln, "fingernail-border", "one-sided Tailwind border in an accent colour");
      if (
        /(^|[\s"'`])rounded(?!-none)(-|[\s"'`]|$)/.test(line) &&
        /(^|[\s"'`])border-[lrtbse](?!-0\b)([\s"'`-]|$)/.test(line)
      )
        add(ln, "fingernail-border", "one-sided Tailwind border on a rounded surface");

      // Tailwind gradient stops.
      const stop = line.match(/(^|[\s"'`:])(from|via|to)-(purple|violet|indigo|fuchsia)-\d{2,3}\b/);
      const arb = line.match(/(^|[\s"'`:])(from|via|to)-\[([^\]]+)\]/);
      if (stop || (arb && isPurple(arb[3])))
        add(ln, "purple-gradient", "purple/indigo/violet Tailwind gradient stop");
      if (/(^|[\s"'`.:-])(bg|animate)-aurora\b|(^|[\s"'`.])aurora(-[\w-]+)?(?=[\s"'`{,]|$)/.test(line) && /class|aurora-|\.aurora/.test(line))
        add(ln, "purple-gradient", "aurora background");

      // Decorative pulse/ping.
      const pulse = line.match(/(^|[\s"'`:])animate-(pulse|ping)(-[\w-]+)?(?=$|[\s"'`])/);
      if (pulse && !/\butility\s*:/.test(line)) {
        const ctx = lines.slice(Math.max(0, n - 3), n + 2).join("\n");
        if (!/skeleton|loading|isLoading|placeholder|shimmer|spinner|aria-busy|pending|isPending|fetching|progress|uploading|saving|syncing|streaming/i.test(ctx))
          add(ln, "decorative-pulse", `decorative animate-${pulse[2]}`);
      }

      // Monospace eyebrow.
      if (has(line, "font-mono") && has(line, "uppercase") && !/(^|[\s"'`])fill-/.test(line) && /(^|[\s"'`:])tracking-(wide|wider|widest|\[(0?\.\d*[1-9]|[1-9])[^\]]*\])/.test(line))
        add(ln, "mono-eyebrow", "monospace uppercase tracked label");

      // Pill tab poking out of a card's top edge.
      if (has(line, "absolute") && /(^|[\s"'`:])(-top-|top-0\b.*-translate-y-|-translate-y-1\/2.*top-0\b)/.test(line) && has(line, "rounded-full")) {
        const back = lines.slice(Math.max(0, n - 20), n).reverse();
        if (back.some((l) => has(l, "relative") && isCard(l)))
          add(ln, "pill-tab", "pill tab protruding from a card's top edge");
      }

      // Card inception: a card whose first child element is another card.
      if (isCard(line) && !/\/>\s*$/.test(line)) {
        const indent = raw.search(/\S/);
        for (let j = n + 1; j < Math.min(lines.length, n + 8); j++) {
          const t = lines[j].trim();
          if (!t || t.startsWith("{/*") || t.startsWith("//")) continue;
          if (!t.startsWith("<")) {
            if (/^[\w-]+=|^>$|^\/?>/.test(t)) continue; // still inside the parent's attributes
            break;
          }
          if (t.startsWith("</")) break;
          const tag = lines.slice(j, j + 5).join("\n");
          const end = tag.search(/>/);
          if (lines[j].search(/\S/) > indent && isCard(end === -1 ? tag : tag.slice(0, end + 1)))
            add(j + 1, "card-inception", "bordered rounded card directly inside another card");
          break;
        }
      }
    }

    // Copy: emoji and performative words in user-visible text.
    if (STYLE.test(file) || NON_UI.test(line)) return;
    const bare = markup && /^[^<>{}=;()]+$/.test(line.trim()) ? [line] : []; // JSX text on its own line
    const visible = prose ? [line] : [...bare, ...strings(line)].filter((s) => !/^["'`][\w./@:#-]*["'`]$/.test(s));
    if ((markup || prose) && visible.some((s) => EMOJI.test(s)))
      add(ln, "emoji-ui", "emoji in UI text");
    const word = visible.filter((s) => !s.includes("\\b")).map((s) => s.match(PERFORMATIVE)).find(Boolean); // regex sources are not copy
    if (word) add(ln, "performative-copy", `performative copy "${word[0]}"`);
  });
}

// ---------- report ----------
const gha = process.env.GITHUB_ACTIONS === "true";
const counts = {};
let errors = 0;
for (const f of findings) {
  const level = WARN.has(f.rule) && !strict ? "warning" : "error";
  if (level === "error") errors++;
  counts[f.rule] = (counts[f.rule] ?? 0) + 1;
  const text = `${f.msg} — fix: ${FIX[f.rule]}`;
  if (gha) console.log(`::${level} file=${f.file},line=${f.line},title=ui-slop/${f.rule}::${text}`);
  else console.log(`${f.file}:${f.line}: ${level} [${f.rule}] ${text}`);
}
const summary = Object.entries(counts)
  .map(([r, c]) => `${r} ${c}`)
  .join(", ");
console.error(
  findings.length
    ? `ui-slop: ${errors} error(s), ${findings.length - errors} warning(s) in ${files.length} files (${summary})`
    : `ui-slop: clean (${files.length} files)`
);
process.exit(errors ? 1 : 0);
