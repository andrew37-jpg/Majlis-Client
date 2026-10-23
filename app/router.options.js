export default {
  scrollBehavior(to, from, savedPosition) {
    return savedPosition || { top: 0 };
  },
};
