<script setup>
import { ref, computed, watch, nextTick, onScopeDispose } from "vue";
import { useRoute, useRouter } from "#imports";
import ProductImage from "~/components/orders/ProductImage.vue";
import { catalogProduct, catalogSwatch, catalogNewProducts } from "~/services/adapters/catalog.js";
import { money } from "~/services/adapters/order.js";
import Icon from "~/components/ui/Icon.vue";
import BottomSheet from "~/components/ui/BottomSheet.vue";
const props = defineProps({
  remoteSource: Object,
  items: { type: Array, default: () => [] },
  accessories: { type: Array, default: () => [] },
  initialCart: { type: Array, default: () => [] },
  cartState: Object,
  contact: Function,
  initialSortOpen: Boolean,
  checkout: Function,
});
const emit = defineEmits(["contact"]);
const route = useRoute(),
  router = useRouter();
const query = ref(String(route.query.q || "")),
  filter = ref("Все"),
  sort = ref("new"),
  sheet = ref(props.initialSortOpen ? "sort" : ""),
  chosenAccessory = ref(null),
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
  extras = ref([]);
const mode = computed(() =>
  route.query.view === "cart"
    ? "cart"
    : route.query.product
      ? "product"
      : "list",
);
const accessoryRows = ref([]), accessoryError = ref(""), accessoriesBusy = ref(false);
const visibleAccessories = computed(() => props.remoteSource ? accessoryRows.value.filter(a => a.id !== product.value?.id) : props.accessories);
const modelRows = ref([]), modelError = ref(""), modelsBusy = ref(false);
const remoteRows = ref([]),
  remoteProduct = ref(null),
  categories = ref([]),
  remoteTotal = ref(null),
  remoteMore = ref(false),
  remoteBusy = ref(false),
  remoteError = ref(""),
  categoryError = ref("");
let generation = 0,
  listController,
  detailController,
  categoryController;
const allItems = computed(() =>
  props.remoteSource ? remoteRows.value : props.items,
);
const product = computed(() =>
  props.remoteSource
    ? remoteProduct.value
    : props.items.find((p) => p.id === route.query.product),
);
const filters = computed(() =>
  props.remoteSource
    ? ["Все", ...categories.value.map((c) => c.id)]
    : ["Все", ...new Set(props.items.map((p) => p.family))],
);
function filterLabel(key) {
  return categories.value.find((c) => c.id === key)?.name || key;
}
const rows = computed(() => {
  if (props.remoteSource) return remoteRows.value;
  const result = props.items.filter(
    (p) =>
      (filter.value === "Все" || p.family === filter.value) &&
      p.name.toLowerCase().includes(query.value.trim().toLowerCase()),
  );
  return sort.value === "new"
    ? result
    : result.sort((a, b) =>
        sort.value === "low" ? a.price - b.price : b.price - a.price,
      );
});
async function loadRemote(append = false) {
  if (!props.remoteSource) return;
  const current = ++generation;
  listController?.abort();
  listController = new AbortController();
  remoteBusy.value = true;
  remoteError.value = "";
  if (!append) {
    remoteRows.value = [];
    remoteTotal.value = null;
    remoteMore.value = false;
  }
  try {
    const params = {
        q: query.value.trim(),
        categoryId: filter.value === "Все" ? undefined : filter.value,
        sort: { new: "created_desc", low: "price_asc", high: "price_desc" }[
          sort.value
        ],
        limit: 20,
        offset: append ? remoteRows.value.length : 0,
      };
    const isNewCategory = filterLabel(filter.value).trim().toLowerCase() === "новинки";
    const page = isNewCategory
      ? await catalogNewProducts(props.remoteSource, params, filter.value, listController.signal)
      : await props.remoteSource.products(params, listController.signal);
    if (current !== generation) return;
    remoteRows.value = append
      ? [...remoteRows.value, ...page.items.map(catalogProduct)]
      : page.items.map(catalogProduct);
    remoteTotal.value = page.totalCount;
    remoteMore.value = page.hasMore;
  } catch (e) {
    if (current === generation && e.name !== "AbortError")
      remoteError.value = e.message;
  } finally {
    if (current === generation) remoteBusy.value = false;
  }
}
async function loadCategories() {
  if (!props.remoteSource) return;
  categoryController?.abort();
  categoryController = new AbortController();
  categoryError.value = "";
  try {
    let result = [],
      offset = 0;
    while (true) {
      const page = await props.remoteSource.categories(
        { limit: 100, offset },
        categoryController.signal,
      );
      result.push(...page.items);
      if (!page.hasMore) break;
      offset += page.items.length;
    }
    categories.value = result;
  } catch (e) {
    if (e.name !== "AbortError") categoryError.value = e.message;
  }
}
async function loadModels(currentProduct, signal) {
  const series = currentProduct.name.match(/^iPhone\s+(\d+)(?=\s|$)/i)?.[1];
  modelRows.value = [currentProduct];
  modelError.value = "";
  if (!series) return;
  modelsBusy.value = true;
  try {
    const found = new Map([[currentProduct.id, currentProduct]]);
    let offset = 0;
    while (true) {
      const page = await props.remoteSource.products({ q: `iPhone ${series}`, limit: 100, offset, sort: "price_asc" }, signal);
      signal.throwIfAborted();
      for (const dto of page.items) {
        if (dto.name.match(/^iPhone\s+(\d+)(?=\s|$)/i)?.[1] === series)
          found.set(dto.id, catalogProduct(dto));
      }
      if (!page.hasMore) break;
      if (!page.items.length) throw new Error("Не удалось загрузить модели");
      offset += page.items.length;
    }
    if (route.query.product === currentProduct.id) modelRows.value = [...found.values()];
  } catch (e) {
    if (e.name !== "AbortError" && route.query.product === currentProduct.id)
      modelError.value = "Не удалось загрузить другие модели.";
  } finally {
    if (route.query.product === currentProduct.id) modelsBusy.value = false;
  }
}
async function loadAccessories(id, signal) {
  accessoryRows.value = [];
  accessoryError.value = "";
  accessoriesBusy.value = true;
  try {
    const categoryIds = [];
    let offset = 0;
    while (true) {
      const page = await props.remoteSource.categories({ limit: 100, offset }, signal);
      signal.throwIfAborted();
      categoryIds.push(...page.items.filter(c => /^(аксессуары|accessories)$/i.test(c.name.trim())).map(c => c.id));
      if (!page.hasMore) break;
      if (!page.items.length) throw new Error("Категории не загружены");
      offset += page.items.length;
    }
    const found = new Map();
    for (const categoryId of categoryIds) {
      offset = 0;
      while (true) {
        const page = await props.remoteSource.products({ categoryId, limit: 100, offset, sort: "catalog" }, signal);
        signal.throwIfAborted();
        let added = 0;
        for (const dto of page.items) if (!found.has(dto.id)) { found.set(dto.id, catalogProduct(dto)); added++; }
        if (!page.hasMore) break;
        if (!added) throw new Error("Аксессуары не загружены");
        offset += page.items.length;
      }
    }
    if (route.query.product === id) accessoryRows.value = [...found.values()];
  } catch (e) {
    if (e.name !== "AbortError" && route.query.product === id) accessoryError.value = "Не удалось загрузить аксессуары.";
  } finally {
    if (route.query.product === id) accessoriesBusy.value = false;
  }
}
async function loadDetail(id) {
  if (!props.remoteSource) return;
  detailController?.abort();
  detailController = new AbortController();
  remoteProduct.value = null;
  modelRows.value = [];
  modelError.value = "";
  modelsBusy.value = false;
  remoteError.value = "";
  remoteBusy.value = true;
  try {
    const dto = await props.remoteSource.product(id, detailController.signal);
    if (route.query.product === id) {
      remoteProduct.value = catalogProduct(dto);
      loadModels(remoteProduct.value, detailController.signal);
      loadAccessories(id, detailController.signal);
    }
  } catch (e) {
    if (e.name !== "AbortError") remoteError.value = e.message;
  } finally {
    if (route.query.product === id) remoteBusy.value = false;
  }
}
watch([filter, sort], () => {
  if (props.remoteSource && mode.value === "list") loadRemote();
});
watch(
  () => route.query.product,
  (id) => {
    if (props.remoteSource) {
      if (id) loadDetail(id);
      else {
        detailController?.abort();
        remoteBusy.value = false;
        remoteError.value = "";
      }
    }
  },
  { immediate: true },
);
if (props.remoteSource) {
  loadCategories();
  if (mode.value === "list") loadRemote();
}
onScopeDispose(() => {
  generation++;
  listController?.abort();
  detailController?.abort();
  categoryController?.abort();
});
const price = computed(
  () =>
    product.value?.memories?.[memory.value]?.price ??
    product.value?.price ??
    null,
);
const total = computed(() =>
  cart.value.reduce((sum, x) => sum + x.price * x.quantity, 0),
);
const count = computed(() =>
  cart.value.reduce((sum, x) => sum + x.quantity, 0),
);
const delivery = computed(() =>
  [
    ...new Set(cart.value.filter((x) => x.delivery).map((x) => x.delivery)),
  ].join(" / "),
);
const fmt = (n) =>
  props.remoteSource
    ? money(n, product.value?.currency || "RUB")
    : new Intl.NumberFormat("ru-RU").format(n) + " ₽";
const cardPrice = (p) =>
  p.priceOnRequest
    ? p.priceLabel
    : props.remoteSource
      ? money(p.price, p.currency)
      : fmt(p.price);
const sorts = [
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
async function openProduct(p) {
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
function addRow(row) {
  const existing = cart.value.find((x) => x.key === row.key);
  if (existing) existing.quantity++;
  else cart.value.push({ ...row, quantity: 1 });
}
function addAccessory(a) {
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
function isAdded(a) {
  return mode.value === "product"
    ? extras.value.includes(a.id)
    : cart.value.some((x) => x.key === a.id);
}
function toggleAccessory(a) {
  if (isAdded(a)) {
    if (mode.value === "product")
      extras.value = extras.value.filter((id) => id !== a.id);
    else cart.value = cart.value.filter((x) => x.key !== a.id);
  } else addAccessory(a);
}
function accessoryDetails(a) {
  chosenAccessory.value = a;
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
function decrease(row) {
  if (row.quantity > 1) row.quantity--;
  else cart.value = cart.value.filter((x) => x.key !== row.key);
}
function contact() {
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
async function checkout() {
  if (!props.checkout) {
    sheet.value = "checkout";
    return;
  }
  try {
    await props.checkout(cart.value.map((x) => ({ ...x })));
  } catch (e) {
    notice.value = e.message || "Не удалось оформить заказ";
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
            aria-label="Открыть корзину"
            @click="openCart"
          >
            <Icon name="bag" /><b v-if="count">{{ count }}</b>
          </button>
        </div>
        <label class="commerce-search"
          ><Icon name="search" /><input
            v-model="query"
            placeholder="Модель, например 17 Pro"
            aria-label="Поиск модели"
            type="search"
            maxlength="100"
            @change="remoteSource && loadRemote()"
            @keyup.enter="remoteSource && loadRemote()"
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
        <p v-if="categoryError" class="error" role="alert">
          {{ categoryError }}
          <button @click="loadCategories">Повторить категории</button>
        </p>
        <p v-if="remoteBusy && !rows.length" role="status">
          Загружаем каталог…
        </p>
        <p v-if="remoteError && mode === 'list'" class="error" role="alert">
          {{ remoteError }} <button @click="loadRemote()">Повторить</button>
        </p>
        <div v-if="rows.length" class="commerce-grid">
          <article
            v-for="p in rows"
            :key="p.id"
            class="commerce-card"
            tabindex="0"
            :aria-label="p.name"
            @keydown.enter.self="openProduct(p)"
            @keydown.space.prevent.self="openProduct(p)"
            @click="openProduct(p)"
          >
            <ProductImage
              v-if="remoteSource"
              :image-url="p.image"
              :name="p.name"
            /><img v-else :src="p.image" :alt="p.name" />
            <div>
              <small v-if="p.isNew" class="new">НОВИНКА</small
              ><span>{{ p.name }}</span
              ><strong
                >{{ p.priceOnRequest ? "" : "от " }}{{ cardPrice(p) }}</strong
              ><small v-if="p.delivery">привезём {{ p.delivery }}</small>
              <div v-if="p.colors?.length" class="mini-swatches">
                <i
                  v-for="c in p.colors"
                  :key="c.name"
                  :style="{ background: catalogSwatch(c) }"
                  :title="c.name"
                  role="img"
                  :aria-label="c.name"
                />
              </div>
            </div>
          </article>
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
          <button
            class="commerce-button secondary"
            @click="
              query = '';
              filter = 'Все';
              if (remoteSource) loadRemote();
            "
          >
            Сбросить поиск
          </button>
        </div>
        <button
          v-if="remoteMore"
          :disabled="remoteBusy"
          class="commerce-button secondary"
          @click="loadRemote(true)"
        >
          Показать ещё
        </button>
        <button class="commerce-other" @click="contact">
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
                v-for="(_, i) in product.photos"
                :key="i"
                :class="{ active: photo === i }"
                :aria-label="'Фото ' + (i + 1)"
                :aria-pressed="photo === i"
                @click="photo = i"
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
          <label v-if="!remoteSource || /^iPhone\s+\d+(?=\s|$)/i.test(product.name)" class="option-label">Модель</label>
          <div v-if="!remoteSource || /^iPhone\s+\d+(?=\s|$)/i.test(product.name)" class="model-options">
            <button
              v-for="p in (remoteSource ? modelRows : items.filter((x) => x.family === product.family))"
              :key="p.id"
              :class="{ selected: p.id === product.id }"
              :aria-pressed="p.id === product.id"
              @click="p.id !== product.id && openProduct(p)"
            >
              {{ p.name.replace("iPhone ", "")
              }}<small><template v-if="p.size">{{ p.size }} · </template>{{ p.priceOnRequest ? p.priceLabel : "от " + cardPrice(p) }}</small>
            </button>
          </div>
          <p v-if="modelsBusy" class="muted" role="status">Загружаем модели…</p>
          <p v-if="modelError" class="error" role="alert">{{ modelError }}
            <button @click="loadModels(product, detailController.signal)">Повторить</button>
          </p>
          <div class="option-label">
            Цвет <span>{{ product.colors?.[color]?.name }}</span>
          </div>
          <div class="color-options" role="group" aria-label="Цвет товара">
            <button
              v-for="(c, i) in product.colors"
              :key="c.name"
              :aria-label="c.name"
              :aria-pressed="color === i"
              :class="{ 'is-color-selected': color === i }"
              :style="{ background: catalogSwatch(c) }"
              :title="c.name"
              type="button"
              @click="color = i"
            />
          </div>
          <label class="option-label">Память</label>
          <div class="memory-options">
            <button
              v-for="(m, i) in product.memories"
              :key="m.label"
              :class="{ selected: memory === i }"
              :aria-pressed="memory === i"
              @click="memory = i"
            >
              <b>{{ m.label }}</b
              ><span>{{
                product.priceOnRequest ? product.priceLabel : fmt(m.price)
              }}</span>
            </button>
          </div>
        </template>
        <div v-else class="commerce-empty">
          <p v-if="remoteBusy" role="status">Загружаем товар…</p>
          <p v-if="remoteError" class="error" role="alert">
            {{ remoteError }}
            <button @click="loadDetail(route.query.product)">Повторить</button>
          </p>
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
            <article v-for="row in cart" :key="row.key">
              <img v-if="row.image" :src="row.image" :alt="row.name" /><span
                v-else
                class="icon-tile"
                ><Icon :name="row.icon"
              /></span>
              <div class="cart-row-main">
                <button
                  class="cart-item-name"
                  @click="
                    row.productId &&
                    openProduct(items.find((p) => p.id === row.productId))
                  "
                >
                  {{ row.name }}</button
                ><small>{{ row.subtitle }}</small>
                <div class="cart-price-line">
                  <strong>{{ fmt(row.price * row.quantity) }}</strong>
                  <div class="quantity">
                    <button
                      :aria-label="
                        (row.quantity === 1
                          ? 'Удалить '
                          : 'Уменьшить количество ') + row.name
                      "
                      @click="decrease(row)"
                    >
                      <Icon v-if="row.quantity === 1" name="trash" /><span
                        v-else
                        >−</span
                      ></button
                    ><span>{{ row.quantity }}</span
                    ><button
                      :aria-label="'Добавить ещё ' + row.name"
                      @click="row.quantity++"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div></template
        >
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
        <p v-if="accessoriesBusy && mode === 'product'" role="status" class="muted">Загружаем аксессуары…</p>
        <p v-if="accessoryError && mode === 'product'" role="alert" class="error">{{ accessoryError }} <button @click="loadAccessories(product.id, detailController.signal)">Повторить</button></p>
        <div v-if="visibleAccessories.length" class="section-label accessories-label">
          <span>{{
            remoteSource ? "АКСЕССУАРЫ" : mode === "cart" ? "ДОБАВИТЬ К ЗАКАЗУ" : "ПОДОЙДЁТ К IPHONE"
          }}</span
          ><span v-if="!remoteSource">в той же посылке</span>
        </div>
        <div v-if="visibleAccessories.length" class="accessory-strip">
          <article
            v-for="a in visibleAccessories"
            :key="a.id"
            :class="{ added: isAdded(a) }"
          >
            <button
              class="accessory-info"
              :aria-label="'Подробнее: ' + a.name"
              @click="remoteSource ? openProduct(a) : accessoryDetails(a)"
            >
              <span class="accessory-picture"><ProductImage v-if="remoteSource" :image-url="a.image" :name="a.name" /><Icon v-else :name="a.icon" /></span
              ><span>{{ a.name }}</span
              ><strong>{{ remoteSource ? cardPrice(a) : fmt(a.price) }}</strong></button
            ><button
              v-if="!remoteSource"
              class="accessory-add"
              :class="{ added: isAdded(a) }"
              :aria-label="(isAdded(a) ? 'Убрать ' : 'Добавить ') + a.name"
              @click="toggleAccessory(a)"
            >
              <Icon :name="isAdded(a) ? 'check' : 'plus'" />
            </button>
          </article>
        </div>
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
          <button class="product-contact" @click="contact">
            <Icon name="chat" /> Вопрос менеджеру об этом товаре</button
          ><button
            class="commerce-button primary"
            :disabled="!!remoteSource"
            @click="addProduct"
          >
            {{ remoteSource ? "В корзину недоступно" : "В корзину ·" }}
            {{
              remoteSource
                ? ""
                : fmt(
                    price +
                      accessories
                        .filter((a) => extras.includes(a.id))
                        .reduce((s, a) => s + a.price, 0),
                  )
            }}
          </button>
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
          <button class="commerce-button primary" @click="checkout">
            Оформить · {{ fmt(total) }}
          </button></template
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
            ? chosenAccessory.name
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
            <Icon :name="chosenAccessory.icon" />
          </div>
          <p>{{ chosenAccessory.description }}</p>
          <p>Приедет в той же посылке</p>
          <button
            class="commerce-button primary"
            @click="
              toggleAccessory(chosenAccessory);
              sheet = '';
            "
          >
            {{
              isAdded(chosenAccessory)
                ? "Убрать из заказа"
                : "Добавить · " + fmt(chosenAccessory.price)
            }}
          </button></template
        >
        <template v-else-if="sheet === 'contact'"
          ><p>
            Общий чат менеджера пока не подключён. Отправка вопроса с этого
            экрана недоступна.
          </p>
          <button class="commerce-button secondary" @click="sheet = ''">
            Понятно
          </button></template
        >
        <template v-else-if="sheet === 'checkout'"
          ><p>Корзина собрана: {{ count }} шт. на {{ fmt(total) }}.</p>
          <p>
            Этот стенд не создаёт заказы. Серверное оформление ещё не
            подключено.
          </p>
          <button class="commerce-button primary" @click="sheet = ''">
            Вернуться в корзину
          </button></template
        >
        <template v-else
          ><p>
            {{
              product?.details?.[sheet] ||
              "Информация по этому товару пока не предоставлена."
            }}
          </p>
          <button class="commerce-button secondary" @click="sheet = ''">
            Понятно
          </button></template
        >
      </div>
    </BottomSheet>
  </section>
</template>
<style src="./catalog.css"></style>
