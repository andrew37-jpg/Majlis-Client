import tseslint from "typescript-eslint";
import vue from "eslint-plugin-vue";
export default [
  {
    ignores: [
      "node_modules/**",
      ".nuxt/**",
      ".output/**",
      "app/types/api.d.ts",
      "public/**",
      "docs/generated/**",
    ],
  },
  ...vue.configs["flat/essential"],
  // Nuxt filenames are routes; Icon is an existing named UI primitive.
  {
    files: [
      "app/pages/**/*.vue",
      "app/layouts/**/*.vue",
      "app/components/ui/Icon.vue",
    ],
    rules: { "vue/multi-word-component-names": "off" },
  },
  // The preview explicitly accepts a shared mutable cart container; its reference is readonly.
  {
    files: ["app/components/catalog/CatalogExperience.vue"],
    rules: { "vue/no-mutating-props": ["error", { shallowOnly: true }] },
  },
  {
    files: ["app/**/*.ts", "server/**/*.ts", "*.ts"],
    languageOptions: { parser: tseslint.parser },
  },
  {
    files: ["**/*.vue"],
    languageOptions: {
      parserOptions: { parser: tseslint.parser, extraFileExtensions: [".vue"] },
    },
  },
  {
    files: ["app/**/*.{ts,vue}", "server/**/*.ts"],
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-nocheck": true },
      ],
      "no-unreachable": "error",
      "no-duplicate-case": "error",
      "no-unsafe-finally": "error",
      "no-constant-condition": ["error", { checkLoops: false }],
      "constructor-super": "error",
      "no-async-promise-executor": "error",
    },
  },
];
