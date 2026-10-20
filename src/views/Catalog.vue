<script setup>
import { useRouter } from "vue-router";
import { useApp } from "../stores/app.js";
import Icon from "../components/ui/Icon.vue";
import consoleImage from "../assets/console.png";
import appleImage from "../assets/apple.png";
import dysonImage from "../assets/dyson.png";
import cameraImage from "../assets/camera.png";
import laptopImage from "../assets/laptop.png";
const pictures = [
  consoleImage,
  appleImage,
  dysonImage,
  cameraImage,
  laptopImage,
];
const app = useApp(),
  router = useRouter();
const categories = [
  ["Игровые консоли", "PS5, Xbox, Switch", "52 000"],
  ["Apple", "iPhone, AirPods, Mac", "17 500"],
  ["Dyson", "пылесосы, фены", "38 000"],
  ["Экшн-камеры", "GoPro, DJI, Insta360", "32 000"],
  ["Ноутбуки", "подберём под задачу", "89 000"],
];
</script>
<template>
  <h1 class="page-title">Каталог</h1>
  <p class="muted">
    {{
      app.isMock
        ? "Техника из США под заказ. В цене выкуп, доставка до СДЭК и пошлина."
        : "Каталог временно недоступен."
    }}
  </p>
  <div v-if="app.isMock" class="catalog-grid">
    <button
      v-for="([name, description, price], index) in categories"
      :key="name"
      class="catalog-card"
      @click="app.open('catalog', { category: name })"
    >
      <span class="product-placeholder"
        ><img :src="pictures[index]" :alt="name" /></span
      ><strong>{{ name }}</strong
      ><small>{{ description }}</small
      ><b>от {{ price }} ₽</b></button
    ><button
      class="catalog-card catalog-contact"
      @click="router.push('/manager')"
    >
      <Icon name="chat" /><strong>Не нашли?</strong
      ><small>Опишите задачу — подберём</small>
    </button>
  </div>
  <button v-else class="button primary" @click="router.push('/manager')">
    Связаться с менеджером
  </button>
</template>
