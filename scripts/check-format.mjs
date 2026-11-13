// Incremental formatting boundary: refactored modules and quality infrastructure.
// Expand this list when touching legacy modules; do not reformat the entire UI incidentally.
import { readFile, writeFile } from "node:fs/promises";
import prettier from "prettier";
const files = [
  ".github/workflows/ci.yml",
  "app/components/catalog/CatalogExperience.vue",
  "app/components/checkout/AvitoCheckout.vue",
  "app/components/checkout/AvitoRecipientForm.vue",
  "app/components/checkout/CheckoutScreen.vue",
  "app/components/orders/OrderDetailItems.vue",
  "app/components/orders/OrderDetailTimeline.vue",
  "app/services/order-detail-presentation.ts",
  "tests/order-detail-presentation.test.js",
  "tests/browser/order-details.spec.mjs",
  "app/components/orders/OrderOutcome.vue",
  "app/components/orders/PaymentPanel.vue",
  "app/components/screens/ChatsScreen.vue",
  "app/components/screens/ManagerScreen.vue",
  "app/components/screens/OrderScreen.vue",
  "app/components/sheets/AccountLinkSheet.vue",
  "app/components/sheets/SheetHost.vue",
  "app/components/ui/BottomSheet.vue",
  "app/composables/useAnimatedAmount.ts",
  "app/composables/useCheckoutDelivery.ts",
  "app/composables/useCheckoutMainButton.ts",
  "app/composables/useCheckoutPayment.ts",
  "app/composables/usePaymentPanel.ts",
  "app/composables/useSessionRequestSender.ts",
  "app/services/payment-return.ts",
  "app/stores/app.ts",
  "app/styles/client-ui.scss",
  "eslint.config.mjs",
  "package.json",
  "playwright.config.ts",
  "app/pages/open-order.vue",
  "app/components/ui/SplashBackdrop.vue",
  "app/services/open-order.ts",
  "tests/open-order.test.js",
  "tests/browser/open-order.spec.mjs",
  "tests/browser/api.mjs",
  "tests/browser/server-route-security.spec.mjs",
  "tests/dependency-security.test.js",
  "tests/browser/reliability.spec.mjs",
  "tests/payment-return.test.js",
];
files.push("scripts/check-format.mjs");
let failed = false;
for (const filepath of files) {
  const text = await readFile(filepath, "utf8");
  const options = { ...(await prettier.resolveConfig(filepath)), filepath };
  if (process.argv.includes("--write"))
    await writeFile(filepath, await prettier.format(text, options));
  else if (!(await prettier.check(text, options))) {
    console.error(filepath);
    failed = true;
  }
}
if (failed) process.exitCode = 1;
else console.log(`Formatting checked: ${files.length} maintained files.`);
