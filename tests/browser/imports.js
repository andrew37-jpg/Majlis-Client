import { inject } from 'vue';
export { useRoute, useRouter } from 'vue-router';
export const useNuxtApp = () => inject('test-nuxt');
