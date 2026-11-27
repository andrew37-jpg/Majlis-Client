import { useRouter } from "#imports";
import type { RouterConfig } from "@nuxt/schema";
import { rememberedPosition } from "./services/navigation-context.ts";
export default {
  async scrollBehavior(to, _from, savedPosition) {
    const position = savedPosition || rememberedPosition(to.fullPath) || { top: 0 };
    if (to.path === "/catalog" && !to.query.product && !to.query.view && position.top) {
      // Nuxt has switched routes, but the old page can still constrain scrollHeight.
      // Apply the offset once the restored rows and tab bar have their layout.
      const router = useRouter();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (router.currentRoute.value.fullPath !== to.fullPath) return false;
    }
    return position;
  },
} satisfies RouterConfig;
