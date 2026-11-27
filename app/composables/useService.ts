import type { ClientContext } from "../types/client";
import { useNuxtApp } from "#imports";
export const useService = () => useNuxtApp().$client as ClientContext;
