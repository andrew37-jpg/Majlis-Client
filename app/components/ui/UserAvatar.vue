<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { isRecord } from "~/utils/errors";
import { provider } from "~/integrations/messenger";
const props = defineProps<{
  name?: string | null;
  userId?: string | number | null;
  userProvider?: string | null;
}>();
const mounted = ref(false);
const failed = ref(false);
onMounted(() => { mounted.value = true; });
const photo = computed(() => {
  if (!mounted.value || provider !== "telegram" || props.userProvider !== "telegram" || props.userId == null)
    return "";
  // Untrusted SDK data is only artwork, never proof of identity or authorization.
  const data = window.Telegram?.WebApp?.initDataUnsafe;
  if (!isRecord(data) || !isRecord(data.user)) return "";
  const user = data.user;
  if (typeof user.id !== "number" || !Number.isSafeInteger(user.id) ||
      String(user.id) !== String(props.userId) || typeof user.photo_url !== "string") return "";
  try {
    const url = new URL(user.photo_url);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
});
watch(photo, () => { failed.value = false; });
</script>
<template>
  <span class="avatar user-avatar" aria-hidden="true">
    <img v-if="photo && !failed" :src="photo" alt="" decoding="async"
      referrerpolicy="no-referrer" @error="failed = true" />
    <template v-else>{{ name?.[0] || "?" }}</template>
  </span>
</template>
<style scoped>
.user-avatar { overflow: hidden; flex-shrink: 0; }
.user-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
</style>
