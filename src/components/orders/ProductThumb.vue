<script setup>
import { computed } from "vue";
import Icon from "../ui/Icon.vue";
import consoleImage from "../../assets/console.png";
import appleImage from "../../assets/apple.png";
import dysonImage from "../../assets/dyson.png";
import cameraImage from "../../assets/camera.png";
import laptopImage from "../../assets/laptop.png";
const props = defineProps({ name: String, demo: Boolean });
const image = computed(() =>
  !props.demo
    ? null
    : /PlayStation/i.test(props.name)
      ? consoleImage
      : /iPhone/i.test(props.name)
        ? appleImage
        : /Dyson/i.test(props.name)
          ? dysonImage
          : /GoPro/i.test(props.name)
            ? cameraImage
            : /MacBook/i.test(props.name)
              ? laptopImage
              : null,
);
</script>
<template>
  <span class="thumb"
    ><img v-if="image" :src="image" :alt="name" /><Icon v-else name="box"
  /></span>
</template>
