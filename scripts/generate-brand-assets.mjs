import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKENS_PATH = path.join(ROOT, 'src/marrowstone/tokens/tokens.json');
const EMBLEM_PATH = path.join(ROOT, 'src/assets/brand/emblem.svg');
const FAVICON_SOURCE_PATH = path.join(ROOT, 'src/assets/brand/favicon.svg');
const MONOGRAPHS_DIR = path.join(ROOT, 'src/content/monographs');
const PUBLIC_DIR = path.join(ROOT, 'public');
const OG_DIR = path.join(PUBLIC_DIR, 'og');
const OG_MONOGRAPHS_DIR = path.join(OG_DIR, 'monographs');

const tokens = JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf8'));
const palette = tokens.surfaces.subterranean;

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);

  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error(
    'No headless Chromium/Chrome binary found. Set CHROME_BIN to rasterize PNG brand assets.'
  );
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapText(text, maxChars, maxLines) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);

  const consumedWords = lines.join(' ').split(/\s+/).length;
  if (consumedWords < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1).trimEnd()}…` : `${last}…`;
  }
  return lines;
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const trimmed = rawVal.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        data[key] = JSON.parse(trimmed);
      } catch {
        data[key] = [];
      }
    } else if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      data[key] = trimmed.slice(1, -1);
    } else {
      data[key] = trimmed;
    }
  }
  return data;
}

function extractModeSvg(svgText, mode) {
  // Produces a standalone single-mode SVG (light or dark) for browsers that select
  // favicons via <link rel="icon" media="(prefers-color-scheme: light|dark)">.
  const keepClass = mode === 'dark' ? 'mode-dark' : 'mode-light';
  const dropClass = mode === 'dark' ? 'mode-light' : 'mode-dark';
  return svgText
    .replace(/<style>[\s\S]*?<\/style>\s*/i, '')
    .replace(new RegExp(`<g class="${dropClass}">[\\s\\S]*?<\\/g>\\s*`, 'i'), '')
    .replace(new RegExp(`<g class="${keepClass}">`, 'i'), '<g>');
}

function extractEmblemInner(svgText, forceDark = true) {
  const innerMatch = svgText.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  let inner = innerMatch ? innerMatch[1] : svgText;
  if (forceDark) {
    // Force subterranean dark styling inside the Subterranean OG card & Apple Touch Icon
    inner = inner
      .replace(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{([\s\S]*?)\}\s*(?=<\/style>)/i, '$1')
      .replace(/\.mode-light\s*\{[^}]*\}/gi, '')
      .replace(
        /\.mode-dark\s*\{\s*display:\s*none;\s*\}/gi,
        '.mode-light { display: none; } .mode-dark { display: inline; }'
      );
  }
  return inner.trim();
}

function buildOgCardSvg({
  kicker,
  title,
  subtitle,
  metaStrip,
  routeLabel,
  tags = [],
  emblemInner,
}) {
  const titleLines = wrapText(title, 26, 3);
  const subtitleLines = wrapText(subtitle, 54, 3);
  const titleFontSize = titleLines.length >= 3 ? 48 : 56;
  const titleLineHeight = titleLines.length >= 3 ? 56 : 64;
  const titleStartY = 196;
  const subtitleStartY = titleStartY + titleLines.length * titleLineHeight + 22;

  const titleTspans = titleLines
    .map(
      (line, idx) =>
        `<text x="64" y="${titleStartY + idx * titleLineHeight}" fill="${palette.inkPrimary}" font-family="STIX Two Text, Georgia, serif" font-size="${titleFontSize}" font-weight="600" letter-spacing="-1">${escapeXml(line)}</text>`
    )
    .join('\n    ');

  const subtitleTspans = subtitleLines
    .map(
      (line, idx) =>
        `<text x="64" y="${subtitleStartY + idx * 30}" fill="${palette.inkMuted}" font-family="IBM Plex Sans, -apple-system, BlinkMacSystemFont, sans-serif" font-size="20">${escapeXml(line)}</text>`
    )
    .join('\n    ');

  // Tag chips along bottom of left 8-col cell
  let tagX = 64;
  const tagY = 504;
  const tagChips = tags
    .slice(0, 4)
    .map((tag) => {
      const label = String(tag).toUpperCase();
      const chipW = Math.max(72, label.length * 8.4 + 22);
      const svg = `
      <rect x="${tagX}" y="${tagY}" width="${chipW.toFixed(0)}" height="28" fill="${palette.slab}" stroke="${palette.borderDatum}" stroke-width="1" />
      <text x="${(tagX + 11).toFixed(0)}" y="${tagY + 18}" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="11.5" letter-spacing="1">${escapeXml(label)}</text>`;
      tagX += chipW + 10;
      return svg;
    })
    .join('');

  // Subtle 24px drafting grid inside the right 4-col emblem cell (x=820..1176, y=80..568)
  const gridLines = [];
  for (let gx = 844; gx < 1176; gx += 24) {
    gridLines.push(
      `<line x1="${gx}" y1="80" x2="${gx}" y2="568" stroke="${palette.borderDatum}" stroke-width="1" stroke-opacity="0.38" />`
    );
  }
  for (let gy = 104; gy < 568; gy += 24) {
    gridLines.push(
      `<line x1="820" y1="${gy}" x2="1176" y2="${gy}" stroke="${palette.borderDatum}" stroke-width="1" stroke-opacity="0.38" />`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect x="0" y="0" width="1200" height="630" fill="${palette.canvas}" />

  <!-- Outer 1px architectural datum perimeter + 3px Oxblood top beam -->
  <rect x="24" y="24" width="1152" height="582" fill="none" stroke="${palette.borderDatum}" stroke-width="1" />
  <rect x="24" y="24" width="1152" height="4" fill="${palette.accentSignal}" />

  <!-- Top SpecimenStrip telemetry header (y=28..80) -->
  <rect x="25" y="28" width="1150" height="52" fill="${palette.slab}" />
  <line x1="24" y1="80" x2="1176" y2="80" stroke="${palette.borderDatum}" stroke-width="1" />
  <rect x="52" y="49" width="10" height="10" fill="${palette.accentOrganic}" />
  <text x="72" y="59" fill="${palette.inkPrimary}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13" font-weight="600" letter-spacing="1.4">JEXOS.IO</text>
  <text x="176" y="59" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="12" letter-spacing="1.1">${escapeXml(metaStrip)}</text>
  <text x="1148" y="59" text-anchor="end" fill="${palette.accentOrganic}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="12" font-weight="600" letter-spacing="1.1">MARROWSTONE // V2.0</text>

  <!-- Asymmetric 8/4 vertical datum seam (x=820) -->
  <line x1="820" y1="80" x2="820" y2="568" stroke="${palette.borderDatum}" stroke-width="1" />

  <!-- Left 8-col Editorial Cell -->
  <text x="64" y="136" fill="${palette.accentSignal}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13" font-weight="600" letter-spacing="1.4">${escapeXml(kicker)}</text>
  ${titleTspans}
  ${subtitleTspans}
  ${tagChips}

  <!-- Right 4-col Emblem Chamber Cell -->
  <rect x="821" y="81" width="354" height="486" fill="${palette.slab}" />
  ${gridLines.join('\n  ')}
  <!-- Corner registration ticks (+) -->
  <text x="834" y="102" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13">+</text>
  <text x="1156" y="102" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13">+</text>
  <text x="834" y="556" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13">+</text>
  <text x="1156" y="556" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13">+</text>
  <!-- Embedded 256x256 Canonical Brand Emblem centered in right cell -->
  <g transform="translate(870, 196) scale(1.0)">
    <svg viewBox="0 0 256 256" width="256" height="256" overflow="visible">
      ${emblemInner}
    </svg>
  </g>

  <!-- Bottom Archival Footer Rail (y=568..606) -->
  <line x1="24" y1="568" x2="1176" y2="568" stroke="${palette.borderDatum}" stroke-width="1" />
  <rect x="25" y="569" width="1150" height="36" fill="${palette.slab}" />
  <text x="64" y="592" fill="${palette.inkMuted}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="12" letter-spacing="1.1">JEX FATIN // ARCHIVAL SYSTEMS MONOLITH</text>
  <text x="1148" y="592" text-anchor="end" fill="${palette.inkPrimary}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="12" font-weight="600" letter-spacing="1">${escapeXml(routeLabel)}</text>
</svg>`;
}

function buildSquareBrandIconSvg(emblemInner, size) {
  const pad = Math.round(size * 0.1);
  const innerSize = size - pad * 2;
  const beam = Math.max(4, Math.round(size * 0.022));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <rect x="0" y="0" width="${size}" height="${size}" fill="${palette.canvas}" />
  <rect x="0" y="0" width="${size}" height="${beam}" fill="${palette.accentSignal}" />
  <g transform="translate(${pad}, ${pad}) scale(${(innerSize / 256).toFixed(6)})">
    <svg viewBox="0 0 256 256" width="256" height="256" overflow="visible">
      ${emblemInner}
    </svg>
  </g>
</svg>`;
}

function rasterizeSvgToPng(chromeBin, profileDir, svgContent, width, height, outputPngPath) {
  // Render small square icons (<512px) at >=512px for crisp supersampling.
  // Wrap every SVG in a symmetric margin inside the headless viewport so macOS Chrome's
  // headless edge wrap never touches the artwork, then center-crop exact pixel bounds via `sips`.
  const minChromeDim = 512;
  const needsDownsample = width < minChromeDim || height < minChromeDim;
  const scaleFactor = needsDownsample ? Math.ceil(minChromeDim / Math.min(width, height)) : 1;
  const renderW = width * scaleFactor;
  const renderH = height * scaleFactor;
  const margin = 48;
  const winW = renderW + margin * 2;
  const winH = renderH + margin * 2;

  const tmpHtml = path.join(
    profileDir,
    `render-${Date.now()}-${Math.random().toString(16).slice(2)}.html`
  );
  const tmpPng = path.join(
    profileDir,
    `hi-${Date.now()}-${Math.random().toString(16).slice(2)}.png`
  );

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: ${winW}px;
        height: ${winH}px;
        overflow: hidden;
        background: transparent;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      svg { display: block; width: ${renderW}px; height: ${renderH}px; flex: 0 0 auto; }
    </style>
  </head>
  <body>${svgContent}</body>
</html>`;
  fs.writeFileSync(tmpHtml, html, 'utf8');

  fs.mkdirSync(path.dirname(outputPngPath), { recursive: true });
  execFileSync(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--user-data-dir=${profileDir}`,
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${winW},${winH}`,
      `--screenshot=${tmpPng}`,
      pathToFileURL(tmpHtml).href,
    ],
    { stdio: 'pipe' }
  );

  // Center-crop exact renderW x renderH artwork out of the symmetric winW x winH frame
  execFileSync(
    '/usr/bin/sips',
    ['--cropToHeightWidth', String(renderH), String(renderW), tmpPng, '--out', outputPngPath],
    { stdio: 'pipe' }
  );

  if (needsDownsample) {
    execFileSync(
      '/usr/bin/sips',
      ['-z', String(height), String(width), outputPngPath, '--out', outputPngPath],
      {
        stdio: 'pipe',
      }
    );
  }

  fs.rmSync(tmpPng, { force: true });
  fs.rmSync(tmpHtml, { force: true });
}

function main() {
  const chromeBin = findChromeBinary();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jexos-brand-'));

  try {
    const emblemSvg = fs.readFileSync(EMBLEM_PATH, 'utf8');
    const emblemInnerDark = extractEmblemInner(emblemSvg, true);
    const faviconSvg = fs.existsSync(FAVICON_SOURCE_PATH)
      ? fs.readFileSync(FAVICON_SOURCE_PATH, 'utf8')
      : emblemSvg;

    fs.mkdirSync(OG_MONOGRAPHS_DIR, { recursive: true });

    // 1. Write responsive public/favicon.svg + dedicated light/dark browser-tab SVGs & 32x32 PNGs,
    //    plus 180x180 apple-touch-icon, 192x192 & 512x512 icons, and site.webmanifest
    const faviconLightSvg = extractModeSvg(faviconSvg, 'light');
    const faviconDarkSvg = extractModeSvg(faviconSvg, 'dark');

    fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.svg'), faviconSvg, 'utf8');
    fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-light.svg'), faviconLightSvg, 'utf8');
    fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-dark.svg'), faviconDarkSvg, 'utf8');

    rasterizeSvgToPng(
      chromeBin,
      profileDir,
      faviconLightSvg,
      32,
      32,
      path.join(PUBLIC_DIR, 'favicon-light-32x32.png')
    );
    rasterizeSvgToPng(
      chromeBin,
      profileDir,
      faviconDarkSvg,
      32,
      32,
      path.join(PUBLIC_DIR, 'favicon-dark-32x32.png')
    );
    rasterizeSvgToPng(
      chromeBin,
      profileDir,
      faviconLightSvg,
      32,
      32,
      path.join(PUBLIC_DIR, 'favicon-32x32.png')
    );
    rasterizeSvgToPng(
      chromeBin,
      profileDir,
      buildSquareBrandIconSvg(emblemInnerDark, 180),
      180,
      180,
      path.join(PUBLIC_DIR, 'apple-touch-icon.png')
    );
    rasterizeSvgToPng(
      chromeBin,
      profileDir,
      buildSquareBrandIconSvg(emblemInnerDark, 192),
      192,
      192,
      path.join(PUBLIC_DIR, 'icon-192.png')
    );
    rasterizeSvgToPng(
      chromeBin,
      profileDir,
      buildSquareBrandIconSvg(emblemInnerDark, 512),
      512,
      512,
      path.join(PUBLIC_DIR, 'icon-512.png')
    );
    const webmanifest = {
      name: 'JEXOS — Archival Systems Monolith',
      short_name: 'JEXOS',
      start_url: '/',
      display: 'standalone',
      background_color: palette.canvas,
      theme_color: palette.canvas,
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      ],
    };
    fs.writeFileSync(
      path.join(PUBLIC_DIR, 'site.webmanifest'),
      `${JSON.stringify(webmanifest, null, 2)}\n`,
      'utf8'
    );

    // 2. Static route OG cards (1200x630 PNG)
    const cards = [
      {
        out: path.join(OG_DIR, 'default.png'),
        kicker: 'ARCHIVE // JEXOS.IO',
        title: 'Archive, Sequences & Systems Lab',
        subtitle:
          'Long-form technical monographs, conceptual sequences, and short-form dispatches across orthogonal Registers.',
        metaStrip: 'ARCHIVE // REGISTER × SEQUENCE',
        routeLabel: 'jexos.io/',
        tags: ['ARCHIVE', 'SEQUENCES', 'SYSTEMS'],
      },
      {
        out: path.join(OG_DIR, 'home.png'),
        kicker: '01 / ARCHIVE & DISPATCHES',
        title: 'Technical Monographs & Field Dispatches',
        subtitle:
          'Long-form technical monographs, interactive specimens, and field notes organized by Register and Sequence.',
        metaStrip: 'SECTION 01 // ARCHIVE INDEX',
        routeLabel: 'jexos.io/',
        tags: ['MONOGRAPHS', 'DISPATCHES', 'REGISTERS'],
      },
      {
        out: path.join(OG_DIR, 'sequences.png'),
        kicker: '02 / CONCEPTUAL SEQUENCES',
        title: 'Conceptual Sequences & Reading Arcs',
        subtitle:
          'Ordered multi-part monographs traversing Registers with strict reading-flow containment.',
        metaStrip: 'SECTION 02 // SEQUENCE LEDGER',
        routeLabel: 'jexos.io/sequences',
        tags: ['SEQUENCES', 'REGISTERS', 'SPECIMENS'],
      },
      {
        out: path.join(OG_DIR, 'lab.png'),
        kicker: '03 / SUBTERRANEAN INSTRUMENTATION DECK',
        title: 'Systems & Code Lab',
        subtitle:
          'Sortable specimen registry, active runtime specifications, and deterministic execution topology.',
        metaStrip: 'SECTION 03 // SYSTEMS LAB',
        routeLabel: 'jexos.io/lab',
        tags: ['RUNTIME', 'VERIFIERS', 'TOPOLOGY'],
      },
    ];

    // 3. Auto-discover monographs in src/content/monographs/*.{md,mdx}
    if (fs.existsSync(MONOGRAPHS_DIR)) {
      const files = fs
        .readdirSync(MONOGRAPHS_DIR)
        .filter((file) => /\.(md|mdx)$/.test(file))
        .sort();
      for (const file of files) {
        const slug = file.replace(/\.(md|mdx)$/, '');
        const fm = parseFrontmatter(fs.readFileSync(path.join(MONOGRAPHS_DIR, file), 'utf8'));
        if (fm.status === 'DRAFT') continue;
        const domainOrRegister = (fm.domain ?? fm.register ?? 'ARCHIVE').toUpperCase();
        cards.push({
          out: path.join(OG_MONOGRAPHS_DIR, `${slug}.png`),
          kicker: `${fm.idCode ?? 'MONO'} // ${domainOrRegister}`,
          title: fm.title ?? slug,
          subtitle: fm.subtitle ?? '',
          metaStrip: `SPECIMEN ${fm.idCode ?? ''} // ${fm.readTime ?? '6 MIN'} READ`,
          routeLabel: `jexos.io/monographs/${slug}`,
          tags: Array.isArray(fm.tags) ? fm.tags : [],
        });
      }
    }

    for (const card of cards) {
      const svg = buildOgCardSvg({ ...card, emblemInner: emblemInnerDark });
      rasterizeSvgToPng(chromeBin, profileDir, svg, 1200, 630, card.out);
      const rel = path.relative(ROOT, card.out);
      const kb = (fs.statSync(card.out).size / 1024).toFixed(1);
      console.log(`Generated ${rel} (${kb} KB)`);
    }

    console.log(
      'Generated light/dark favicons (SVG + 32x32 PNG), apple-touch-icon.png, icon-192.png, icon-512.png, and site.webmanifest.'
    );
  } finally {
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

main();
