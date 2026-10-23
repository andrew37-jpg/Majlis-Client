import { useNuxtApp } from "#imports";
export const useService = () => useNuxtApp().$client;
