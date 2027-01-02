<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>

  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title><xsl:value-of select="/rss/channel/title"/> — RSS Feed</title>
        <link rel="icon" type="image/svg+xml" href="/favicon-light.svg" media="(prefers-color-scheme: light)"/>
        <link rel="icon" type="image/svg+xml" href="/favicon-dark.svg" media="(prefers-color-scheme: dark)"/>
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-light-32x32.png" media="(prefers-color-scheme: light)"/>
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-dark-32x32.png" media="(prefers-color-scheme: dark)"/>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg"/>
        <style>
          :root {
            color-scheme: light;
            --font-display: 'STIX Two Text', Georgia, serif;
            --font-sans: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
            --font-mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
            --radius-structure: 0px;
            --container-max: 1320px;
            --measure-prose: 66ch;
            --motion-snap: 140ms cubic-bezier(0.2, 0, 0, 1);

            --surface-canvas: #EAE7E1;
            --surface-slab: #E0DDD5;
            --surface-elevated: #F2EFEA;
            --ink-primary: #141413;
            --ink-muted: #5A5852;
            --border-datum: #C5C1B8;
            --border-strong: #141413;
            --accent-organic: #0F3D2E;
            --accent-organic-fill: rgba(15, 61, 46, 0.14);
            --accent-signal: #7A1C20;
            --accent-signal-fill: rgba(122, 28, 32, 0.11);
            --grain-opacity: 0.035;
          }

          @media (prefers-color-scheme: dark) {
            :root {
              color-scheme: dark;
              --surface-canvas: #0E0F0F;
              --surface-slab: #171817;
              --surface-elevated: #1F201E;
              --ink-primary: #E8E6E0;
              --ink-muted: #86847D;
              --border-datum: #2A2B29;
              --border-strong: #E8E6E0;
              --accent-organic: #249672;
              --accent-organic-fill: rgba(36, 150, 114, 0.20);
              --accent-signal: #CC4B4F;
              --accent-signal-fill: rgba(122, 28, 32, 0.34);
              --grain-opacity: 0.045;
            }
          }

          *, *::before, *::after {
            box-sizing: border-box;
            border-radius: var(--radius-structure);
          }

          html, body {
            margin: 0;
            padding: 0;
            min-height: 100vh;
            background-color: var(--surface-canvas);
            color: var(--ink-primary);
            font-family: var(--font-sans);
            font-size: 16px;
            -webkit-font-smoothing: antialiased;
          }

          body::after {
            content: "";
            position: fixed;
            inset: 0;
            pointer-events: none;
            z-index: 9999;
            opacity: var(--grain-opacity);
            background-image: radial-gradient(var(--ink-primary) 0.5px, transparent 0.5px);
            background-size: 3px 3px;
          }

          a {
            color: var(--accent-signal);
            text-decoration: underline;
            text-decoration-thickness: 1px;
            text-underline-offset: 3px;
            transition: color var(--motion-snap), background-color var(--motion-snap);
          }

          a:hover {
            background-color: var(--accent-signal-fill);
          }

          .ms-spine {
            position: sticky;
            top: 0;
            z-index: 40;
            width: 100%;
            background-color: var(--surface-canvas);
            border-bottom: 1px solid var(--border-datum);
          }

          .ms-spine-inner {
            max-width: var(--container-max);
            margin: 0 auto;
            padding: 0 32px;
            height: 52px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            border-left: 1px solid var(--border-datum);
            border-right: 1px solid var(--border-datum);
          }

          .ms-brand {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            font-family: var(--font-mono);
            font-size: 11.5px;
            font-weight: 600;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--ink-primary);
            text-decoration: none;
          }

          .ms-brand:hover {
            color: var(--accent-signal);
            background-color: transparent;
          }

          .ms-brand-icon {
            width: 22px;
            height: 22px;
            display: block;
            flex-shrink: 0;
          }

          .ms-return-link {
            display: inline-flex;
            align-items: center;
            padding: 6px 12px;
            border: 1px solid var(--border-datum);
            background-color: var(--surface-slab);
            font-family: var(--font-mono);
            font-size: 11px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--ink-primary);
            text-decoration: none;
          }

          .ms-return-link:hover {
            background-color: var(--ink-primary);
            color: var(--surface-canvas);
            border-color: var(--ink-primary);
          }

          .ms-shell {
            max-width: var(--container-max);
            margin: 0 auto;
            border-left: 1px solid var(--border-datum);
            border-right: 1px solid var(--border-datum);
            border-bottom: 1px solid var(--border-datum);
          }

          .ms-masthead {
            display: grid;
            grid-template-columns: minmax(0, 8fr) minmax(0, 4fr);
            border-bottom: 1px solid var(--border-datum);
          }

          .ms-cell {
            padding: 36px 32px;
          }

          .ms-cell-rail {
            border-left: 1px solid var(--border-datum);
            background-color: var(--surface-slab);
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 16px;
          }

          .ms-kicker {
            margin: 0 0 12px 0;
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 600;
            letter-spacing: 0.09em;
            text-transform: uppercase;
            color: var(--accent-organic);
          }

          .ms-h1 {
            margin: 0 0 14px 0;
            font-family: var(--font-display);
            font-size: clamp(2rem, 4vw, 3.1rem);
            font-weight: 600;
            line-height: 1.06;
            letter-spacing: -0.025em;
            color: var(--ink-primary);
          }

          .ms-lead {
            margin: 0;
            max-width: var(--measure-prose);
            font-size: 1.06rem;
            line-height: 1.62;
            color: var(--ink-muted);
          }

          .ms-subscribe-label {
            margin: 0 0 8px 0;
            font-family: var(--font-mono);
            font-size: 10.5px;
            font-weight: 600;
            letter-spacing: 0.09em;
            text-transform: uppercase;
            color: var(--accent-signal);
          }

          .ms-feed-url {
            display: block;
            margin: 0 0 12px 0;
            padding: 10px 12px;
            border: 1px solid var(--border-datum);
            background-color: var(--surface-canvas);
            font-family: var(--font-mono);
            font-size: 12px;
            color: var(--ink-primary);
            overflow-wrap: anywhere;
            user-select: all;
          }

          .ms-subscribe-note {
            margin: 0;
            font-size: 0.9rem;
            line-height: 1.55;
            color: var(--ink-muted);
          }

          .ms-section-bar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 10px 16px;
            padding: 12px 32px;
            border-bottom: 1px solid var(--border-datum);
            background-color: var(--surface-slab);
            font-family: var(--font-mono);
            font-size: 11px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--ink-muted);
          }

          .ms-section-bar strong {
            color: var(--ink-primary);
            font-weight: 600;
          }

          .ms-list {
            display: flex;
            flex-direction: column;
          }

          .ms-item {
            display: grid;
            grid-template-columns: 200px minmax(0, 1fr);
            gap: 14px 28px;
            padding: 24px 32px;
            border-bottom: 1px solid var(--border-datum);
            background-color: var(--surface-canvas);
            transition: background-color var(--motion-snap);
          }

          .ms-item:last-child {
            border-bottom: none;
          }

          .ms-item:hover {
            background-color: var(--surface-slab);
          }

          .ms-item-meta {
            display: flex;
            flex-direction: column;
            gap: 6px;
            font-family: var(--font-mono);
            font-size: 11px;
            letter-spacing: 0.06em;
            text-transform: uppercase;
            color: var(--ink-muted);
          }

          .ms-item-index {
            color: var(--accent-signal);
            font-weight: 600;
          }

          .ms-item-title {
            margin: 0 0 8px 0;
            font-family: var(--font-display);
            font-size: clamp(1.25rem, 2.1vw, 1.6rem);
            font-weight: 600;
            line-height: 1.18;
            letter-spacing: -0.015em;
          }

          .ms-item-title a {
            color: var(--ink-primary);
            text-decoration: none;
            border-bottom: 1px solid var(--border-datum);
          }

          .ms-item-title a:hover {
            color: var(--accent-signal);
            border-bottom-color: var(--accent-signal);
            background-color: var(--accent-signal-fill);
          }

          .ms-item-desc {
            margin: 0;
            max-width: var(--measure-prose);
            font-size: 0.95rem;
            line-height: 1.6;
            color: var(--ink-muted);
          }

          .ms-tags {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            list-style: none;
            margin: 14px 0 0 0;
            padding: 0;
          }

          .ms-tag {
            padding: 3px 8px;
            border: 1px solid var(--border-datum);
            background-color: var(--surface-slab);
            font-family: var(--font-mono);
            font-size: 10.5px;
            letter-spacing: 0.07em;
            text-transform: uppercase;
            color: var(--ink-muted);
          }

          .ms-footer {
            max-width: var(--container-max);
            margin: 0 auto;
            padding: 18px 32px;
            border-left: 1px solid var(--border-datum);
            border-right: 1px solid var(--border-datum);
            border-bottom: 1px solid var(--border-datum);
            background-color: var(--surface-slab);
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 10px 20px;
            font-family: var(--font-mono);
            font-size: 11px;
            letter-spacing: 0.07em;
            text-transform: uppercase;
            color: var(--ink-muted);
          }

          .ms-footer-links {
            display: inline-flex;
            flex-wrap: wrap;
            gap: 16px;
          }

          .ms-footer a {
            color: var(--ink-muted);
            text-decoration: none;
          }

          .ms-footer a:hover {
            color: var(--accent-signal);
            background-color: transparent;
          }

          @media (max-width: 960px) {
            .ms-spine-inner,
            .ms-section-bar,
            .ms-cell,
            .ms-item,
            .ms-footer {
              padding-left: 16px;
              padding-right: 16px;
            }

            .ms-spine-inner,
            .ms-shell,
            .ms-footer {
              border-left: none;
              border-right: none;
            }

            .ms-masthead,
            .ms-item {
              grid-template-columns: minmax(0, 1fr);
            }

            .ms-cell-rail {
              border-left: none;
              border-top: 1px solid var(--border-datum);
            }
          }

          @media print {
            :root {
              color-scheme: light;
              --surface-canvas: #FFFFFF;
              --surface-slab: #F7F7F7;
              --ink-primary: #000000;
              --ink-muted: #444444;
              --border-datum: #CCCCCC;
            }

            .ms-return-link,
            .ms-footer {
              display: none;
            }
          }
        </style>
      </head>
      <body>
        <header class="ms-spine">
          <div class="ms-spine-inner">
            <a class="ms-brand" href="/">
              <svg class="ms-brand-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
                <path d="M 14.5,3.5 A 13.0,13.0 0 0,1 28.8,17.2" fill="none" stroke="var(--accent-organic)" stroke-width="2.2" stroke-linecap="square"/>
                <path d="M 2.5,23.2 C 8.5,29.0 23.5,29.0 29.5,23.2" fill="none" stroke="var(--accent-organic)" stroke-width="2.2"/>
                <path d="M 9.0,22.5 L 20.5,22.5 L 29.0,23.5 C 24.5,28.2 14.5,28.4 9.5,25.2 Z" fill="var(--accent-organic)"/>
                <path d="M 8.5,3.2 L 20.8,22.6 L 8.5,22.6 Z M 11.2,11.6 L 11.2,19.8 L 16.2,19.8 Z" fill="var(--accent-signal)" fill-rule="evenodd" stroke="var(--accent-signal)" stroke-width="1.2" stroke-linejoin="miter"/>
                <line x1="8.5" y1="2.2" x2="8.5" y2="23.4" stroke="var(--accent-signal)" stroke-width="2.4" stroke-linecap="butt"/>
                <circle cx="28.2" cy="23.4" r="2.3" fill="var(--accent-organic)"/>
              </svg>
              <span>JEXOS // RSS 2.0 SYNDICATION FEED</span>
            </a>
            <a class="ms-return-link" href="/">← RETURN TO ARCHIVE</a>
          </div>
        </header>

        <main class="ms-shell">
          <section class="ms-masthead">
            <div class="ms-cell">
              <p class="ms-kicker">SYNDICATION PROTOCOL // RSS 2.0</p>
              <h1 class="ms-h1"><xsl:value-of select="/rss/channel/title"/></h1>
              <p class="ms-lead"><xsl:value-of select="/rss/channel/description"/></p>
            </div>
            <aside class="ms-cell ms-cell-rail">
              <div>
                <p class="ms-subscribe-label">HOW TO SUBSCRIBE</p>
                <code class="ms-feed-url"><xsl:value-of select="/rss/channel/link"/><xsl:if test="substring(/rss/channel/link, string-length(/rss/channel/link)) != '/'">/</xsl:if>rss.xml</code>
                <p class="ms-subscribe-note">
                  This URL is a live RSS 2.0 feed. Copy the address above into your feed reader
                  (NetNewsWire, Reeder, Feedly, Inoreader) to receive new monographs automatically.
                </p>
              </div>
            </aside>
          </section>

          <div class="ms-section-bar">
            <span>PUBLISHED ENTRIES // <strong><xsl:value-of select="count(/rss/channel/item)"/><xsl:choose><xsl:when test="count(/rss/channel/item) = 1"> MONOGRAPH</xsl:when><xsl:otherwise> MONOGRAPHS</xsl:otherwise></xsl:choose></strong></span>
            <span>CANONICAL PERMALINKS &amp; ARCHIVAL FALLBACKS</span>
          </div>

          <section class="ms-list">
            <xsl:for-each select="/rss/channel/item">
              <article class="ms-item">
                <div class="ms-item-meta">
                  <span class="ms-item-index">ITEM <xsl:value-of select="format-number(position(), '00')"/></span>
                  <span><xsl:value-of select="substring(pubDate, 1, 16)"/></span>
                </div>
                <div>
                  <h2 class="ms-item-title">
                    <a>
                      <xsl:attribute name="href">
                        <xsl:value-of select="link"/>
                      </xsl:attribute>
                      <xsl:value-of select="title"/>
                    </a>
                  </h2>
                  <p class="ms-item-desc"><xsl:value-of select="description"/></p>
                  <xsl:if test="category">
                    <ul class="ms-tags">
                      <xsl:for-each select="category">
                        <li class="ms-tag"><xsl:value-of select="."/></li>
                      </xsl:for-each>
                    </ul>
                  </xsl:if>
                </div>
              </article>
            </xsl:for-each>
          </section>
        </main>

        <footer class="ms-footer">
          <span>JEXOS // MARROWSTONE SPEC V2.0 // SYNDICATION LAYER</span>
          <div class="ms-footer-links">
            <a href="/">01 / ARCHIVE</a>
            <a href="/sequences">02 / SEQUENCES</a>
            <a href="/lab">03 / LAB</a>
          </div>
        </footer>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
