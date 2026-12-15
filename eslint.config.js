import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "playwright-report", "test-results", "ios", "android", "tutorial-output", ".cache"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2023,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    // The audio scripts run a browser callback to decode recordings.
    languageOptions: { globals: { ...globals.node, AudioContext: "readonly" } },
  },
  {
    // Runs inside AudioWorkletGlobalScope, which has its own globals.
    files: ["src/audio/pitch/pitch-worklet.js", "src/audio/chord/chord-analysis.js"],
    languageOptions: {
      ecmaVersion: 2023,
      globals: { AudioWorkletProcessor: "readonly", registerProcessor: "readonly", sampleRate: "readonly" },
    },
  },
);
