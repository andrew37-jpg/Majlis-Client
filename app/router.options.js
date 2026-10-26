import { rememberedPosition } from "./services/navigation-context.js";
export default {
  scrollBehavior(to, from, savedPosition) {
    return savedPosition || rememberedPosition(to.fullPath) || { top: 0 };
  },
};
