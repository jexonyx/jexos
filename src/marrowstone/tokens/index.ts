/* ==========================================================================
   MARROWSTONE — Typed Design Token Module (v2.0.0)
   Generated from packages/tokens/src/tokens.json — DO NOT EDIT DIRECTLY.
   ========================================================================== */

export type SurfaceMode = 'daylight' | 'subterranean';

export interface SurfacePalette {
  readonly material: 'travertine' | 'basalt';
  readonly colorScheme: 'light' | 'dark';
  readonly canvas: string;
  readonly slab: string;
  readonly elevated: string;
  readonly inkPrimary: string;
  readonly inkMuted: string;
  readonly inkOnAccent: string;
  readonly borderDatum: string;
  readonly borderStrong: string;
  readonly accentOrganic: string;
  readonly accentOrganicFill: string;
  readonly accentOrganicStroke: string;
  readonly accentSignal: string;
  readonly accentSignalFill: string;
  readonly accentSignalStroke: string;
  readonly shadowCantilever: string;
  readonly shadowCantileverHard: string;
  readonly cantileverGridLine: string;
  readonly backdropScrim: string;
  readonly grainOpacity: number;
}

export interface ShikiTokenColor {
  readonly name: string;
  readonly scope: readonly string[];
  readonly settings: {
    readonly foreground?: string;
    readonly fontStyle?: string;
  };
}

export interface ShikiTheme {
  readonly name: 'marrowstone-daylight' | 'marrowstone-subterranean';
  readonly displayName: string;
  readonly type: 'light' | 'dark';
  readonly colors: Readonly<Record<string, string>>;
  readonly tokenColors: readonly ShikiTokenColor[];
}

export const TOKENS_META = {
  "name": "Marrowstone",
  "version": "2.0.0",
  "ratio": "80/20 Brutalist/Biomorphic"
} as const;

export const PRIMITIVES = {
  "stone-50": "#F2EFEA",
  "stone-100": "#EAE7E1",
  "stone-200": "#E0DDD5",
  "stone-400": "#C5C1B8",
  "basalt-950": "#0E0F0F",
  "basalt-900": "#171817",
  "basalt-850": "#1F201E",
  "basalt-700": "#2A2B29",
  "ink-soot": "#141413",
  "ink-graphite": "#5A5852",
  "ink-chalk": "#E8E6E0",
  "ink-steel": "#86847D",
  "phthalo-deep": "#0F3D2E",
  "phthalo-mid": "#165B44",
  "phthalo-lifted": "#249672",
  "oxblood-deep": "#7A1C20",
  "oxblood-lifted": "#CC4B4F"
} as const;

export const TYPOGRAPHY = {
  "display": "'STIX Two Text', Georgia, serif",
  "sans": "'IBM Plex Sans', system-ui, sans-serif",
  "mono": "'IBM Plex Mono', ui-monospace, monospace",
  "proseSize": "17.5px",
  "proseLineHeight": 1.68,
  "proseMeasure": "66ch",
  "displayTracking": "-0.025em"
} as const;

export const GEOMETRY = {
  "radiusStructure": "0px",
  "borderWeight": "1px",
  "gridUnit": "8px",
  "diagramGridStep": "24px",
  "containerMax": "1320px",
  "measureProse": "66ch",
  "cantileverOffsetX": "10px",
  "cantileverOffsetY": "10px",
  "cantileverBeamWeight": "3px"
} as const;

export const MOTION = {
  "snap": "140ms cubic-bezier(0.2, 0, 0, 1)",
  "viscous": "650ms cubic-bezier(0.22, 1, 0.36, 1)"
} as const;

export const SURFACE_PALETTES: Readonly<Record<SurfaceMode, SurfacePalette>> = {
  "daylight": {
    "material": "travertine",
    "colorScheme": "light",
    "canvas": "#EAE7E1",
    "slab": "#E0DDD5",
    "elevated": "#F2EFEA",
    "inkPrimary": "#141413",
    "inkMuted": "#5A5852",
    "inkOnAccent": "#F2EFEA",
    "borderDatum": "#C5C1B8",
    "borderStrong": "#141413",
    "accentOrganic": "#0F3D2E",
    "accentOrganicFill": "rgba(15, 61, 46, 0.14)",
    "accentOrganicStroke": "rgba(15, 61, 46, 0.55)",
    "accentSignal": "#7A1C20",
    "accentSignalFill": "rgba(122, 28, 32, 0.11)",
    "accentSignalStroke": "rgba(122, 28, 32, 0.65)",
    "shadowCantilever": "rgba(20, 20, 19, 0.22)",
    "shadowCantileverHard": "#141413",
    "cantileverGridLine": "rgba(20, 20, 19, 0.08)",
    "backdropScrim": "rgba(20, 20, 19, 0.45)",
    "grainOpacity": 0.035
  },
  "subterranean": {
    "material": "basalt",
    "colorScheme": "dark",
    "canvas": "#0E0F0F",
    "slab": "#171817",
    "elevated": "#1F201E",
    "inkPrimary": "#E8E6E0",
    "inkMuted": "#86847D",
    "inkOnAccent": "#F2EFEA",
    "borderDatum": "#2A2B29",
    "borderStrong": "#E8E6E0",
    "accentOrganic": "#249672",
    "accentOrganicFill": "rgba(36, 150, 114, 0.20)",
    "accentOrganicStroke": "rgba(36, 150, 114, 0.72)",
    "accentSignal": "#CC4B4F",
    "accentSignalFill": "rgba(122, 28, 32, 0.34)",
    "accentSignalStroke": "rgba(204, 75, 79, 0.78)",
    "shadowCantilever": "rgba(0, 0, 0, 0.85)",
    "shadowCantileverHard": "#000000",
    "cantileverGridLine": "rgba(232, 230, 224, 0.06)",
    "backdropScrim": "rgba(8, 9, 9, 0.72)",
    "grainOpacity": 0.045
  }
} as const;

export const SURFACE_CSS_VARS = {
  canvas: '--surface-canvas',
  slab: '--surface-slab',
  elevated: '--surface-elevated',
  inkPrimary: '--ink-primary',
  inkMuted: '--ink-muted',
  inkOnAccent: '--ink-on-accent',
  borderDatum: '--border-datum',
  borderStrong: '--border-strong',
  accentOrganic: '--accent-organic',
  accentOrganicFill: '--accent-organic-fill',
  accentOrganicStroke: '--accent-organic-stroke',
  accentSignal: '--accent-signal',
  accentSignalFill: '--accent-signal-fill',
  accentSignalStroke: '--accent-signal-stroke',
  shadowCantilever: '--shadow-cantilever',
  shadowCantileverHard: '--shadow-cantilever-hard',
  cantileverGridLine: '--cantilever-grid-line',
  backdropScrim: '--backdrop-scrim',
  grainOpacity: '--grain-opacity',
} as const;

export const SHIKI_THEMES: Readonly<{
  'marrowstone-daylight': ShikiTheme;
  'marrowstone-subterranean': ShikiTheme;
}> = {
  "marrowstone-daylight": {
    "name": "marrowstone-daylight",
    "displayName": "Marrowstone Daylight (Travertine)",
    "type": "light",
    "colors": {
      "editor.background": "#E0DDD5",
      "editor.foreground": "#141413",
      "editor.selectionBackground": "rgba(15, 61, 46, 0.14)",
      "editor.lineHighlightBackground": "#F2EFEA",
      "editorLineNumber.foreground": "#5A5852",
      "editorLineNumber.activeForeground": "#141413",
      "editorCursor.foreground": "#7A1C20",
      "editorIndentGuide.background": "#C5C1B8"
    },
    "tokenColors": [
      {
        "name": "Comments",
        "scope": [
          "comment",
          "punctuation.definition.comment",
          "string.comment"
        ],
        "settings": {
          "foreground": "#5A5852",
          "fontStyle": "italic"
        }
      },
      {
        "name": "Keywords & Control Flow (Phthalo)",
        "scope": [
          "keyword",
          "keyword.control",
          "keyword.other",
          "storage",
          "storage.type",
          "storage.modifier",
          "variable.language"
        ],
        "settings": {
          "foreground": "#0F3D2E",
          "fontStyle": "bold"
        }
      },
      {
        "name": "Functions & Callables (Phthalo)",
        "scope": [
          "entity.name.function",
          "support.function",
          "meta.function-call",
          "entity.name.method"
        ],
        "settings": {
          "foreground": "#0F3D2E"
        }
      },
      {
        "name": "Strings & Types (Muted Graphite / Chalk)",
        "scope": [
          "string",
          "string.quoted",
          "string.template",
          "entity.name.type",
          "entity.name.class",
          "entity.other.inherited-class",
          "support.type",
          "support.class"
        ],
        "settings": {
          "foreground": "#5A5852"
        }
      },
      {
        "name": "Operators, Warnings, Annotations & Gates (Oxblood)",
        "scope": [
          "keyword.operator",
          "storage.type.annotation",
          "meta.decorator",
          "punctuation.decorator",
          "entity.name.tag",
          "constant.numeric",
          "constant.language",
          "constant.character.escape",
          "invalid",
          "invalid.illegal",
          "markup.deleted",
          "token.warn-token",
          "token.error-token"
        ],
        "settings": {
          "foreground": "#7A1C20"
        }
      },
      {
        "name": "Variables, Properties & Attributes",
        "scope": [
          "variable",
          "variable.parameter",
          "variable.other.property",
          "meta.object-literal.key",
          "entity.other.attribute-name",
          "support.type.property-name"
        ],
        "settings": {
          "foreground": "#141413"
        }
      },
      {
        "name": "Punctuation & Structural Delimiters",
        "scope": [
          "punctuation",
          "punctuation.separator",
          "punctuation.terminator",
          "punctuation.section",
          "meta.brace"
        ],
        "settings": {
          "foreground": "#5A5852"
        }
      }
    ]
  },
  "marrowstone-subterranean": {
    "name": "marrowstone-subterranean",
    "displayName": "Marrowstone Subterranean (Basalt)",
    "type": "dark",
    "colors": {
      "editor.background": "#171817",
      "editor.foreground": "#E8E6E0",
      "editor.selectionBackground": "rgba(36, 150, 114, 0.20)",
      "editor.lineHighlightBackground": "#1F201E",
      "editorLineNumber.foreground": "#86847D",
      "editorLineNumber.activeForeground": "#E8E6E0",
      "editorCursor.foreground": "#CC4B4F",
      "editorIndentGuide.background": "#2A2B29"
    },
    "tokenColors": [
      {
        "name": "Comments",
        "scope": [
          "comment",
          "punctuation.definition.comment",
          "string.comment"
        ],
        "settings": {
          "foreground": "#86847D",
          "fontStyle": "italic"
        }
      },
      {
        "name": "Keywords & Control Flow (Phthalo)",
        "scope": [
          "keyword",
          "keyword.control",
          "keyword.other",
          "storage",
          "storage.type",
          "storage.modifier",
          "variable.language"
        ],
        "settings": {
          "foreground": "#249672",
          "fontStyle": "bold"
        }
      },
      {
        "name": "Functions & Callables (Phthalo)",
        "scope": [
          "entity.name.function",
          "support.function",
          "meta.function-call",
          "entity.name.method"
        ],
        "settings": {
          "foreground": "#249672"
        }
      },
      {
        "name": "Strings & Types (Muted Graphite / Chalk)",
        "scope": [
          "string",
          "string.quoted",
          "string.template",
          "entity.name.type",
          "entity.name.class",
          "entity.other.inherited-class",
          "support.type",
          "support.class"
        ],
        "settings": {
          "foreground": "#E8E6E0"
        }
      },
      {
        "name": "Operators, Warnings, Annotations & Gates (Oxblood)",
        "scope": [
          "keyword.operator",
          "storage.type.annotation",
          "meta.decorator",
          "punctuation.decorator",
          "entity.name.tag",
          "constant.numeric",
          "constant.language",
          "constant.character.escape",
          "invalid",
          "invalid.illegal",
          "markup.deleted",
          "token.warn-token",
          "token.error-token"
        ],
        "settings": {
          "foreground": "#CC4B4F"
        }
      },
      {
        "name": "Variables, Properties & Attributes",
        "scope": [
          "variable",
          "variable.parameter",
          "variable.other.property",
          "meta.object-literal.key",
          "entity.other.attribute-name",
          "support.type.property-name"
        ],
        "settings": {
          "foreground": "#E8E6E0"
        }
      },
      {
        "name": "Punctuation & Structural Delimiters",
        "scope": [
          "punctuation",
          "punctuation.separator",
          "punctuation.terminator",
          "punctuation.section",
          "meta.brace"
        ],
        "settings": {
          "foreground": "#86847D"
        }
      }
    ]
  }
} as const;

export const marrowstoneDaylightTheme: ShikiTheme = SHIKI_THEMES['marrowstone-daylight'];
export const marrowstoneSubterraneanTheme: ShikiTheme = SHIKI_THEMES['marrowstone-subterranean'];
