import { defineEcConfig } from "@astrojs/starlight/expressive-code";

/** Builds a Shiki theme tuned for PHP, .env, Bash, and JSON in Interchange. */
function codeTheme(name, type, c) {
  const rule = (scope, foreground, fontStyle) => ({
    scope,
    settings: { foreground, ...(fontStyle ? { fontStyle } : {}) },
  });

  return {
    name,
    type,
    colors: { "editor.background": c.bg, "editor.foreground": c.fg },
    tokenColors: [
      { settings: { foreground: c.fg, background: c.bg } },
      rule(["comment", "punctuation.definition.comment"], c.comment, "italic"),
      rule(["string", "punctuation.definition.string"], c.string),
      rule(["string.unquoted.argument.shell"], c.shellArg),
      rule(
        ["constant.numeric", "constant.language", "constant.other.option"],
        c.number,
      ),
      rule(
        [
          "keyword",
          "storage",
          "storage.type",
          "storage.modifier",
          "variable.language.this",
        ],
        c.key,
      ),
      rule(
        ["keyword.operator", "punctuation", "punctuation.section.embedded"],
        c.punct,
      ),
      rule(
        ["entity.name.function", "support.function", "entity.name.command"],
        c.fn,
      ),
      rule(
        [
          "entity.name.type",
          "entity.name.class",
          "entity.other.inherited-class",
          "support.class",
          "support.other.namespace",
          "support.attribute",
        ],
        c.type,
      ),
      rule(
        [
          "variable",
          "variable.other",
          "punctuation.definition.variable",
          "variable.key.dotenv",
          "support.type.property-name",
        ],
        c.variable,
      ),
      rule(["variable.other.property", "property.value.dotenv"], c.prop),
    ],
  };
}

// A real color, since token contrast is checked against it.
const background = ({ theme }) => theme.colors["editor.background"];

export default defineEcConfig({
  // Long lines wrap where they do not fit, so code never scrolls sideways.
  defaultProps: { wrap: true, hangingIndent: 2 },
  themes: [
    codeTheme("spoolrail-dark", "dark", {
      bg: "#151d30",
      fg: "#e6ebf8",
      comment: "#7d8bb5",
      string: "#ff9e85",
      shellArg: "#e6ebf8",
      number: "#ffd166",
      key: "#7ca6ff",
      punct: "#8896bf",
      fn: "#c9a8ff",
      type: "#56dfa8",
      variable: "#7cd4f5",
      prop: "#d2dcf5",
    }),
    codeTheme("spoolrail-light", "light", {
      bg: "#f6f8fc",
      fg: "#101c42",
      comment: "#68759c",
      string: "#c2330c",
      shellArg: "#101c42",
      number: "#9e5b00",
      key: "#1b4fe0",
      punct: "#647299",
      fn: "#6930c3",
      type: "#047451",
      variable: "#0b6380",
      prop: "#2b3a67",
    }),
  ],
  styleOverrides: {
    borderRadius: "6px",
    borderWidth: "0px",
    codeFontSize: "0.84375rem",
    codeLineHeight: "1.65",
    codePaddingBlock: "1rem",
    codePaddingInline: "1.125rem",
    codeBackground: background,
    frames: {
      shadowColor: "transparent",
      editorBackground: background,
      terminalBackground: background,
    },
  },
});
