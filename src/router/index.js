import { createRouter, createWebHashHistory } from "vue-router";
import Home from "../views/Home.vue";
import Order from "../views/Order.vue";
import Orders from "../views/Orders.vue";
import Profile from "../views/Profile.vue";
import Manager from "../views/Manager.vue";
import Catalog from "../views/Catalog.vue";
import Result from "../views/Result.vue";
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", component: Home },
    { path: "/orders", component: Orders },
    { path: "/orders/:id", component: Order },
    { path: "/profile", component: Profile },
    { path: "/manager", component: Manager },
    { path: "/catalog", component: Catalog },
    { path: "/result/:state", component: Result },
    { path: "/:pathMatch(.*)*", component: Result },
  ],
  scrollBehavior(to, from, saved) {
    return saved || { top: 0 };
  },
});
