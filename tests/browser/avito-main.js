import { createApp } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import AvitoReference from "./AvitoReference.vue";
import "~/styles/fonts.css";
import "~/styles/tokens.css";
import "~/styles/client-ui.css";
import iphone from "../fixtures/order-reference/iphone.png?url";
import product from "../fixtures/avito-reference/product.png?url";
const app = createApp(AvitoReference);
app.provide("test-nuxt", {
  $client: {
    service: {
      imageContent: async (name) => (await fetch(product)).blob(),
    },
  },
});
app.use(
  createRouter({
    history: createWebHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: { template: "<span/>" } }],
  }),
);
app.mount("#app");
