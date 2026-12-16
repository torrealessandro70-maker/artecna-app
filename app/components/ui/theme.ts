export const UI_THEME = {

  colors: {

    background: "var(--ao-surface)",

    panel: "var(--ao-surface)",

    border: "var(--ao-border)",

    text: "var(--ao-text)",

    textSecondary: "var(--ao-muted)",

    primary: "var(--ao-action)",

    primarySoft: "var(--ao-soft)",

    disabled: "var(--ao-muted)",

    danger: "var(--ao-negative)",

    success: "var(--ao-positive)",
  },

  radius: {

    sm: "var(--ao-radius-small)",

    md: "var(--ao-radius-small)",

    lg: "var(--ao-radius-small)",

    xl: "var(--ao-radius-small)",
  },

  button: {

    size: "var(--ao-row-height)",

    icon: 18,

    font: "0.75rem",
  },

  spacing: {
    xs: "calc(var(--ao-space) * .25)",
    sm: "calc(var(--ao-space) * .5)",
    md: "calc(var(--ao-space) * .75)",
    lg: "var(--ao-space)",
    xl: "calc(var(--ao-space) * 1.5)",
  },

  shadow: {

    panel:
      "var(--ao-shadow)",

    active:
      "0 0 0 2px var(--ao-focus)",
  },

} as const;