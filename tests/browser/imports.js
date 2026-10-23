import { inject } from 'vue';
export { useRoute, useRouter } from 'vue-router';
export const useNuxtApp = () => inject('test-nuxt');

export const useRuntimeConfig = () => ({public:{supportUrl:"",apiBaseUrl:"https://test-only.invalid",yandexMapsKey:""}});
