export default [
  {
    files: ["src/**/*.js", "tests/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { console: "readonly", setTimeout: "readonly", clearTimeout: "readonly", fetch: "readonly", Request: "readonly", Response: "readonly", URL: "readonly" }
    },
    plugins: {},
    rules: {
      "no-unused-vars": "warn",
      "no-console": "off",
      "strict": ["error", "never"],
      "no-var": "error",
      "prefer-const": "error",
      "no-undef": "error"
    }
  }
];
