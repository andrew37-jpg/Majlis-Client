import type { RouterConfig } from "@nuxt/schema";
import { rememberedPosition } from "./services/navigation-context.ts";
export default {
  scrollBehavior(to, from, savedPosition) {
    return savedPosition || rememberedPosition(to.fullPath) || { top: 0 };
  },
} satisfies RouterConfig;
