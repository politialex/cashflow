import { createTheme } from "@mantine/core";

const sizes = ["xs", "sm", "md", "lg", "xl"];
const scale = (tokens) =>
  Object.fromEntries(sizes.map((size, i) => [size, `var(--cf-${tokens[i]})`]));
export const themes = ["dark", "light", "contrast"];
export const theme = createTheme({
  fontFamily: "var(--cf-font)",
  fontFamilyMonospace: "var(--cf-font-mono)",
  fontSizes: scale(sizes.map((size) => "font-" + size)),
  radius: scale([
    "radius-xs",
    "radius-sm",
    "radius-md",
    "radius-lg",
    "radius-full",
  ]),
  spacing: scale(["space-1", "space-2", "space-4", "space-5", "space-6"]),
  shadows: Object.fromEntries(sizes.map((size) => [size, "none"])),
  defaultRadius: "sm",
  respectReducedMotion: true,
  focusRing: "auto",
  components: {
    Paper: { defaultProps: { radius: "lg" } },
    Popover: {
      defaultProps: {
        radius: "md",
        shadow: "none",
        withinPortal: true,
        zIndex: 100,
      },
    },
    Modal: { defaultProps: { radius: "lg", centered: true, zIndex: 200 } },
    Tooltip: { defaultProps: { zIndex: 300 } },
    Title: { styles: { root: { fontSize: "var(--cf-font-xl)" } } },
  },
});
