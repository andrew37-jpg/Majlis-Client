<script setup>
import { computed } from "vue";
import { useRoute } from "#imports";
import AppHeader from "~/components/layout/AppHeader.vue";
import Icon from "~/components/ui/Icon.vue";
import CatalogScreen from "~/components/screens/CatalogScreen.vue";
import { items, accessories, initialCart } from "./catalog-fixtures.js";
const props = defineProps({ state: Number });
const route = useRoute();
const list = computed(
  () => !route.query.product && route.query.view !== "cart",
);
const data = {
  items,
  accessories,
  initialCart: props.state === 5 ? initialCart : [],
  initialSortOpen: props.state === 3,
};
</script>
<template>
  <div class="app-frame catalog-reference">
    <AppHeader /><CatalogScreen :catalog="data" />
    <nav v-if="list" class="catalog-reference-nav">
      <a href="/home-review.html" target="_top"><Icon name="home" />Главная</a
      ><a class="active" href="/catalog-review.html?state=1" target="_top">
        <Icon name="grid" />Каталог</a
      ><a href="/chat-review.html?state=1" target="_top"
        ><Icon name="chat" />Чаты</a
      ><a href="/chat-review.html?state=5" target="_top"
        ><Icon name="user" />Профиль</a
      >
    </nav>
  </div>
</template>
<style>
.catalog-reference {
  max-width: 600px;
  margin: auto;
  min-height: 100dvh;
}
.catalog-reference-nav {
  display: flex;
  justify-content: space-around;
  align-items: center;
  margin: 4px 12px 30px;
  padding: 5px;
  background: #0b0d1b;
  border-top: 1px solid #ffffff19;
  border-radius: 40px;
}
.catalog-reference-nav a {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: #92939e !important;
  padding: 9px 0;
  flex: 1;
}
.catalog-reference-nav svg {
  width: 20px;
  height: 20px;
}
.catalog-reference-nav .active {
  color: #fff !important;
  background: #ffffff19;
  border-radius: 40px;
}
.catalog-reference .commerce-list {
  min-height: calc(100dvh - 215px);
}
.catalog-reference .client-chrome {
  margin-bottom: 0;
  padding-bottom: 8px;
}
</style>
