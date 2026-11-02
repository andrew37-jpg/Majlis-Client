<script setup lang="ts">
import UiButton from "~/components/ui/UiButton.vue";
import CartItemRow from "~/components/catalog/CartItemRow.vue";
import AccessoryCarousel from "~/components/catalog/AccessoryCarousel.vue";
import CatalogProductCard from "~/components/catalog/CatalogProductCard.vue";
import ProductModelSelector from "~/components/catalog/ProductModelSelector.vue";
import ProductMemorySelector from "~/components/catalog/ProductMemorySelector.vue";
import ProductColorSelector from "~/components/catalog/ProductColorSelector.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { PropType } from "vue";
import type { CatalogProduct, CatalogProps, CartItem } from "~/types/catalog";
import { errorInfo } from "~/utils/errors";
import { ref, computed, watch, nextTick } from "vue";
import { useRoute, useRouter } from "#imports";
import { useCatalog } from "~/composables/useCatalog.ts";
import ProductImage from "~/components/orders/ProductImage.vue";
import { catalogSwatch } from "~/services/adapters/catalog.ts";
import { money } from "~/services/adapters/order.ts";
import Icon from "~/components/ui/Icon.vue";
import BottomSheet from "~/components/ui/BottomSheet.vue";

const props = defineProps({
  remoteSource: Object as PropType<CatalogProps["remoteSource"]>,
  items: { type: Array as PropType<CatalogProduct[]>, default: () => [] },
  accessories: { type: Array as PropType<CatalogProduct[]>, default: () => [] },
  initialCart: { type: Array as PropType<CartItem[]>, default: () => [] },
  cartState: { type: Object as PropType<{ items: CartItem[] }> },
  contact: Function as PropType<CatalogProps["contact"]>,
  initialSortOpen: Boolean,
  checkout: Function as PropType<CatalogProps["checkout"]>,
});
const emit = defineEmits<{
  contact: [product: CatalogProduct | null | undefined];
}>();
const route = useRoute(),
  router = useRouter();
const query = ref(String(route.query.q || "")),
  filter = ref("Все"),
  sort = ref("new"),
  sheet = ref(props.initialSortOpen ? "sort" : ""),
  chosenAccessory = ref<CatalogProduct | null>(null),
  memory = ref(0),
  color = ref(0),
  photo = ref(0),
  notice = ref("");

const localCart = ref(props.initialCart.map((x) => ({ ...x })));

const cart = computed({
    get: () => props.cartState?.items || localCart.value,

    set: (value) => {
      if (props.cartState) props.cartState.items = value;
      else localCart.value = value;
    },
  }),
  extras = ref<string[]>([]);
const mode = computed(() =>
  route.query.view === "cart"
    ? "cart"
    : route.query.product
      ? "product"
      : "list",
);
const {
  visibleAccessories,
  modelRows,
  modelError,
  modelsBusy,
  remoteTotal,
  remoteMore,
  remoteBusy,
  remoteError,
  categoryError,
  product,
  filters,
  filterLabel,
  rows,
  accessoryError,
  accessoriesBusy,
  loadRemote,
  loadCategories,
  loadDetail,
  retryModels,
  retryAccessories,
} = useCatalog(props, route, { query, filter, sort, mode });
let lastSubmittedSearch = query.value.trim();
function submitSearch() {
  if (!props.remoteSource) return;
  lastSubmittedSearch = query.value.trim();
  void loadRemote();
}
function commitSearch() {
  if (query.value.trim() !== lastSubmittedSearch) submitSearch();
}
function onSearchKeydown(event: KeyboardEvent) {
  if (event.key !== "Enter" || event.isComposing || event.keyCode === 229)
    return;
  // Cancel the native search-input commit: it would also fire change and fetch twice.
  event.preventDefault();
  submitSearch();
}
function resetSearch() {
  query.value = "";
  lastSubmittedSearch = "";
  filter.value = "Все";
  if (props.remoteSource) loadRemote();
}
const price = computed(
  () =>
    product.value?.memories?.[memory.value]?.price ??
    product.value?.price ??
    null,
);
const total = computed(() =>
  cart.value.reduce((sum, x) => sum + Number(x.price) * x.quantity, 0),
);
const count = computed(() =>
  cart.value.reduce((sum, x) => sum + x.quantity, 0),
);
const delivery = computed(() =>
  [
    ...new Set(cart.value.filter((x) => x.delivery).map((x) => x.delivery)),
  ].join(" / "),
);
const fmt = (n: string | number | null) =>
  props.remoteSource
    ? money(n, product.value?.currency || "RUB")
    : new Intl.NumberFormat("ru-RU").format(Number(n)) + " ₽";
const cardPrice = (p: CatalogProduct) =>
  p.priceOnRequest
    ? p.priceLabel
    : props.remoteSource
      ? money(p.price, p.currency)
      : fmt(p.price);
const sorts: [string, string][] = [
  ["new", "Сначала новые"],
  ["low", "Сначала дешевле"],
  ["high", "Сначала дороже"],
];
let listScroll = 0;
watch(
  () => route.query.product,
  () => {
    memory.value = 0;
    color.value = 0;
    photo.value = 0;
    extras.value = [];
  },
);
watch(
  () => route.fullPath,
  () => {
    sheet.value = "";
    notice.value = "";
  },
);
async function openProduct(p: CatalogProduct) {
  listScroll = window.scrollY;
  await router.push({ path: "/catalog", query: { product: p.id } });
  window.scrollTo(0, 0);
}
async function back() {
  await router.push("/catalog");
  await nextTick();
  window.scrollTo(0, listScroll);
}
async function openCart() {
  await router.push({ path: "/catalog", query: { view: "cart" } });
  window.scrollTo(0, 0);
}
function addRow(row: Omit<CartItem, "quantity">) {
  const existing = cart.value.find((x) => x.key === row.key);
  if (existing) existing.quantity++;
  else cart.value.push({ ...row, quantity: 1 });
}
function addAccessory(a: CatalogProduct) {
  if (mode.value === "product") {
    if (!extras.value.includes(a.id)) extras.value.push(a.id);
  } else if (!cart.value.some((x) => x.key === a.id))
    addRow({
      key: a.id,
      name: a.name,
      price: a.price,
      icon: a.icon,
      subtitle: "аксессуар",
    });
  sheet.value = "";
}
function isAdded(a: CatalogProduct) {
  return mode.value === "product"
    ? extras.value.includes(a.id)
    : cart.value.some((x) => x.key === a.id);
}
function toggleAccessory(a: CatalogProduct) {
  if (isAdded(a)) {
    if (mode.value === "product")
      extras.value = extras.value.filter((id) => id !== a.id);
    else cart.value = cart.value.filter((x) => x.key !== a.id);
  } else addAccessory(a);
}
function accessoryDetails(a: CatalogProduct) {
  chosenAccessory!.value = a;
  sheet.value = "accessory";
}
async function addProduct() {
  if (props.remoteSource) {
    notice.value =
      "Добавление в корзину пока недоступно: сервер не предоставляет эту операцию.";
    return;
  }
  const p = product.value;
  if (!p) return;
  const mem = p.memories?.[memory.value]?.label || "",
    col = p.colors?.[color.value]?.name || "";
  addRow({
    key: [p.id, mem, col].join(":"),
    productId: p.id,
    name: p.name,
    subtitle: [mem, col].filter(Boolean).join(" · "),
    price: price.value,
    image: p.image,
    delivery: p.delivery,
  });
  for (const id of extras.value) {
    const a = props.accessories.find((a) => a.id === id);
    if (a && !cart.value.some((x) => x.key === a.id))
      addRow({
        key: a.id,
        name: a.name,
        price: a.price,
        icon: a.icon,
        subtitle: "аксессуар",
      });
  }
  await openCart();
}
function decrease(row: CartItem) {
  if (row.quantity > 1) row.quantity--;
  else cart.value = cart.value.filter((x) => x.key !== row.key);
}
function contactProduct() {
  if (props.remoteSource) {
    router.push("/manager");
    return;
  }
  if (props.contact) {
    props.contact(product.value);
    return;
  }
  sheet.value = "contact";
  emit("contact", product.value);
}
async function submitCheckout() {
  if (!props.checkout) {
    sheet.value = "checkout";
    return;
  }
  try {
    await props.checkout(cart.value.map((x) => ({ ...x })));
  } catch (e) {
    notice.value = errorInfo(e).message || "Не удалось оформить заказ";
  }
}
</script>
<template>
  <section class="commerce" :class="'commerce-' + mode">
    <div :inert="!!sheet">
      <template v-if="mode === 'list'">
        <div class="commerce-title">
          <h1>Каталог</h1>
          <button
            class="round cart-open"
            :aria-label="
              remoteSource ? 'Корзина пока недоступна' : 'Открыть корзину'
            "
            :disabled="!!remoteSource"
            @click="openCart"
          >
            <Icon name="bag" /><b v-if="count">{{ count }}</b>
          </button>
        </div>
        <p v-if="remoteSource" class="muted">
          Корзина пока недоступна. Заказ оформляется по ссылке менеджера.
        </p>
        <label class="commerce-search"
          ><Icon name="search" /><input
            v-model="query"
            placeholder="Модель, например 17 Pro"
            aria-label="Поиск модели"
            type="search"
            maxlength="100"
            @change="commitSearch"
            @keydown="onSearchKeydown"
        /></label>
        <div class="commerce-filters">
          <button
            v-for="name in filters"
            :key="name"
            :class="{ active: filter === name }"
            :aria-pressed="filter === name"
            @click="filter = name"
          >
            {{ filterLabel(name) }}
          </button>
        </div>
        <button
          class="commerce-count"
          aria-label="Сортировка"
          @click="sheet = 'sort'"
        >
          {{ remoteSource ? (remoteTotal ?? "—") : rows.length }} моделей{{
            remoteSource ? "" : " · цены с доставкой до пункта СДЭК"
          }}
          <span aria-hidden="true">↕</span>
        </button>
        <UiInlineError v-if="categoryError" class="error" role="alert">
          {{ categoryError }}
          <button @click="loadCategories">Повторить категории</button>
        </UiInlineError>
        <p v-if="remoteBusy && !rows.length" role="status">
          Загружаем каталог…
        </p>
        <UiInlineError
          v-if="remoteError && mode === 'list'"
          class="error"
          role="alert"
        >
          {{ remoteError }} <button @click="loadRemote()">Повторить</button>
        </UiInlineError>
        <div v-if="rows.length" class="commerce-grid">
          <CatalogProductCard
            v-for="p in rows"
            :key="p.id"
            :p="p"
            :remote-source="!!remoteSource"
            :card-price="cardPrice"
            :catalog-swatch="catalogSwatch"
            @open="openProduct"
          />
        </div>
        <div v-else-if="!remoteBusy && !remoteError" class="commerce-empty">
          <div class="empty-symbol"><Icon name="search" /></div>
          <h2>
            {{
              query || filter !== "Все"
                ? "Ничего не нашли"
                : "В каталоге пока пусто"
            }}
          </h2>
          <p>
            {{
              remoteSource
                ? "Измените запрос или выберите другую категорию."
                : "Попробуйте «Pro», «Air» или «17e»"
            }}
          </p>
          <UiButton class="commerce-button secondary" @click="resetSearch">
            Сбросить поиск
          </UiButton>
        </div>
        <UiButton
          v-if="remoteMore"
          :disabled="remoteBusy"
          class="commerce-button secondary"
          @click="loadRemote(true)"
        >
          Показать ещё
        </UiButton>
        <button class="commerce-other" @click="contactProduct">
          <span class="icon-tile"><Icon name="link" /></span
          ><span
            ><b>Нужна другая модель?</b
            ><small
              >Пришлите ссылку из магазина США — посчитаем цену и срок</small
            ></span
          ><Icon name="arrow" />
        </button>
      </template>
      <template v-else-if="mode === 'product'">
        <button class="commerce-back" @click="back">‹ Назад</button>
        <template v-if="product">
          <div class="commerce-gallery">
            <ProductImage
              v-if="remoteSource"
              :image-url="product.photos?.[photo] || product.image"
              :name="product.name"
            />
            <img
              v-else
              :src="product.photos?.[photo] || product.image"
              :alt="product.name"
            />
            <div v-if="product.photos?.length > 1" class="gallery-dots">
              <button
                v-for="photoNumber in product.photos.length"
                :key="photoNumber"
                :class="{ active: photo === photoNumber - 1 }"
                :aria-label="'Фото ' + photoNumber"
                :aria-pressed="photo === photoNumber - 1"
                @click="photo = photoNumber - 1"
              />
            </div>
          </div>
          <h1 class="product-heading">{{ product.name }}</h1>
          <p class="product-description">{{ product.description }}</p>
          <div class="product-price">
            {{ product.priceOnRequest ? product.priceLabel : fmt(price) }}
          </div>
          <p v-if="product.delivery" class="product-delivery">
            <Icon name="truck" /> привезём {{ product.delivery }}, считаем со
            дня оплаты
          </p>
          <label
            v-if="!remoteSource || /^iPhone\s+\d+(?=\s|$)/i.test(product.name)"
            class="option-label"
            >Модель</label
          >
          <ProductModelSelector
            v-if="!remoteSource || /^iPhone\s+\d+(?=\s|$)/i.test(product.name)"
            :product="product"
            :models="
              remoteSource
                ? modelRows
                : items.filter((x) => x.family === product!.family)
            "
            :card-price="cardPrice"
            @select="openProduct"
          />
          <p v-if="modelsBusy" class="muted" role="status">Загружаем модели…</p>
          <UiInlineError v-if="modelError" class="error" role="alert"
            >{{ modelError }}
            <button @click="retryModels()">Повторить</button>
          </UiInlineError>
          <div class="option-label">
            Цвет <span>{{ product.colors?.[color]?.name }}</span>
          </div>
          <ProductColorSelector
            :colors="product.colors"
            :selected="color"
            :swatch="catalogSwatch"
            @select="color = $event"
          />
          <label class="option-label">Память</label>
          <ProductMemorySelector
            :product="product"
            :selected="memory"
            :fmt="fmt"
            @select="memory = $event"
          />
        </template>
        <div v-else class="commerce-empty">
          <p v-if="remoteBusy" role="status">Загружаем товар…</p>
          <UiInlineError v-if="remoteError" class="error" role="alert">
            {{ remoteError }}
            <button @click="loadDetail(String(route.query.product))">
              Повторить
            </button>
          </UiInlineError>
          <h2 v-if="!remoteBusy && !remoteError">Товар не найден</h2>
          <button @click="back">Вернуться в каталог</button>
        </div>
      </template>
      <template v-else>
        <button class="commerce-back" @click="back">‹ Назад</button>
        <h1>Корзина</h1>
        <template v-if="cart.length"
          ><div class="cart-delivery">
            <span class="icon-tile"><Icon name="truck" /></span>
            <div>
              <h2>Привезём {{ delivery || "вместе с заказом" }}</h2>
              <p>все товары придут одной посылкой в пункт СДЭК</p>
            </div>
          </div>
          <p class="section-label">
            {{ count }}
            {{ count === 1 ? "ТОВАР" : count < 5 ? "ТОВАРА" : "ТОВАРОВ" }}
          </p>
          <div class="cart-items">
            <CartItemRow
              v-for="row in cart"
              :key="row.key"
              :row="row"
              :fmt="fmt"
              @open="
                row.productId &&
                openProduct(items.find((p) => p.id === row.productId)!)
              "
              @decrease="decrease(row)"
              @increase="row.quantity++"
            /></div
        ></template>
        <div v-else class="commerce-empty cart-empty">
          <div class="empty-symbol"><Icon name="bag" /></div>
          <h2>
            {{ remoteSource ? "Корзина пока недоступна" : "В корзине пусто" }}
          </h2>
          <p>
            {{
              remoteSource
                ? "Серверный метод корзины ещё не опубликован."
                : "Выберите iPhone в каталоге — привезём из США за 20 дней"
            }}
          </p>
        </div>
      </template>
      <template
        v-if="
          (mode === 'product' && product) || (mode === 'cart' && cart.length)
        "
      >
        <p
          v-if="accessoriesBusy && mode === 'product'"
          role="status"
          class="muted"
        >
          Загружаем аксессуары…
        </p>
        <UiInlineError
          v-if="accessoryError && mode === 'product'"
          role="alert"
          class="error"
          >{{ accessoryError }}
          <button @click="retryAccessories()">Повторить</button></UiInlineError
        >
        <div
          v-if="visibleAccessories.length"
          class="section-label accessories-label"
        >
          <span>{{
            remoteSource
              ? "АКСЕССУАРЫ"
              : mode === "cart"
                ? "ДОБАВИТЬ К ЗАКАЗУ"
                : "ПОДОЙДЁТ К IPHONE"
          }}</span
          ><span v-if="!remoteSource">в той же посылке</span>
        </div>
        <AccessoryCarousel
          v-if="visibleAccessories.length"
          :accessories="visibleAccessories"
          :remote-source="!!remoteSource"
          :is-added="isAdded"
          :card-price="cardPrice"
          :fmt="fmt"
          @open="remoteSource ? openProduct($event) : accessoryDetails($event)"
          @toggle="toggleAccessory"
        />
        <template v-if="mode === 'product'"
          ><div class="product-sections">
            <button
              v-for="label in [
                'В коробке',
                'Гарантия и проверка',
                'Характеристики',
              ]"
              :key="label"
              @click="sheet = label"
            >
              {{ label }}<Icon name="arrow" />
            </button>
          </div>
          <button class="product-contact" @click="contactProduct">
            <Icon name="chat" /> Вопрос менеджеру об этом товаре</button
          ><UiButton
            class="commerce-button primary"
            :disabled="!!remoteSource"
            @click="addProduct"
          >
            {{ remoteSource ? "В корзину недоступно" : "В корзину ·" }}
            {{
              remoteSource
                ? ""
                : fmt(
                    Number(price) +
                      accessories
                        .filter((a) => extras.includes(a.id))
                        .reduce((s, a) => s + Number(a.price), 0),
                  )
            }}
          </UiButton>
          <p v-if="remoteSource" class="muted">
            Оформление из каталога пока недоступно на сервере.
          </p></template
        >
        <template v-else
          ><div class="cart-summary">
            <div>
              <span>Товары</span><b>{{ count }} шт.</b>
            </div>
            <div><span>Доставка</span><b>до пункта СДЭК</b></div>
            <div>
              <span>Итого</span><strong>{{ fmt(total) }}</strong>
            </div>
          </div>
          <UiButton class="commerce-button primary" @click="submitCheckout">
            Оформить · {{ fmt(total) }}
          </UiButton></template
        >
      </template>
      <p v-if="notice" role="status">{{ notice }}</p>
    </div>
    <BottomSheet
      v-if="sheet"
      :title="
        sheet === 'sort'
          ? 'Сортировка'
          : sheet === 'accessory'
            ? chosenAccessory!.name
            : sheet === 'contact'
              ? 'Вопрос менеджеру'
              : sheet === 'checkout'
                ? 'Оформление заказа'
                : sheet
      "
      variant="reference"
      swipe
      @close="sheet = ''"
    >
      <div class="commerce-sheet">
        <template v-if="sheet === 'sort'"
          ><button
            v-for="[value, label] in sorts"
            :key="value"
            class="sort-option"
            :class="{ selected: sort === value }"
            :aria-pressed="sort === value"
            @click="
              sort = value;
              sheet = '';
            "
          >
            <i />{{ label }}
          </button></template
        >
        <template v-else-if="sheet === 'accessory'"
          ><div class="accessory-large">
            <Icon :name="chosenAccessory!.icon" />
          </div>
          <p>{{ chosenAccessory!.description }}</p>
          <p>Приедет в той же посылке</p>
          <UiButton
            class="commerce-button primary"
            @click="
              toggleAccessory(chosenAccessory!);
              sheet = '';
            "
          >
            {{
              isAdded(chosenAccessory!)
                ? "Убрать из заказа"
                : "Добавить · " + fmt(chosenAccessory!.price)
            }}
          </UiButton></template
        >
        <template v-else-if="sheet === 'contact'"
          ><p>
            Общий чат менеджера пока не подключён. Отправка вопроса с этого
            экрана недоступна.
          </p>
          <UiButton class="commerce-button secondary" @click="sheet = ''">
            Понятно
          </UiButton></template
        >
        <template v-else-if="sheet === 'checkout'"
          ><p>Корзина собрана: {{ count }} шт. на {{ fmt(total) }}.</p>
          <p>
            Этот стенд не создаёт заказы. Серверное оформление ещё не
            подключено.
          </p>
          <UiButton class="commerce-button primary" @click="sheet = ''">
            Вернуться в корзину
          </UiButton></template
        >
        <template v-else
          ><p>
            {{
              product?.details?.[sheet] ||
              "Информация по этому товару пока не предоставлена."
            }}
          </p>
          <UiButton class="commerce-button secondary" @click="sheet = ''">
            Понятно
          </UiButton></template
        >
      </div>
    </BottomSheet>
  </section>
</template>
<style src="./catalog.css"></style>
