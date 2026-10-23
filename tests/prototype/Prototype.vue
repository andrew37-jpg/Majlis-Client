<script setup>
import { ref, computed, nextTick, onUnmounted } from "vue";
const screen = ref("checkout"),
  modal = ref(""),
  added = ref([]),
  recipient = ref({ name: "Алексей Смирнов", phone: "+7 912 345-67-89" }),
  saved = ref(null),
  selected = ref(null),
  search = ref(""),
  question = ref(""),
  messages = ref([]),
  notice = ref(""),
  undo = ref(null),
  pending = ref(false),
  payment = ref("idle"),
  fail = ref(false),
  mapFail = ref(false),
  zoom = ref(1),
  offset = ref({ x: 0, y: 0 }),
  scroll = ref(0),
  recipientDraft = ref({}),
  focusAccessory = ref(null);
let timer, toastTimer;
const accessories = [
  { id: "case", name: "Чехол MagSafe", price: 5500, icon: "▣" },
  { id: "glass", name: "Защитное стекло", price: 1500, icon: "▱" },
  { id: "adapter", name: "Адаптер 20 Вт", price: 2900, icon: "♧" },
];
const points = [
  {
    id: 1,
    address: "Тверская, 12",
    metro: "Пушкинская",
    hours: "ежедневно 10–21",
    x: 42,
    y: 20,
  },
  {
    id: 2,
    address: "Малый Гнездниковский, 9",
    metro: "Тверская",
    hours: "пн–сб 10–20",
    x: 78,
    y: 28,
  },
  {
    id: 3,
    address: "Страстной бульвар, 4",
    metro: "Чеховская",
    hours: "ежедневно 9–21",
    x: 36,
    y: 68,
  },
  {
    id: 4,
    address: "Петровка, 26",
    metro: "Трубная",
    hours: "ежедневно 10–22",
    x: 18,
    y: 89,
  },
  {
    id: 5,
    address: "Большая Никитская, 21",
    metro: "Арбатская",
    hours: "пн–пт 10–20",
    x: 70,
    y: 75,
  },
];
const visible = computed(() =>
  points.filter((p) =>
    (p.address + " " + p.metro)
      .toLowerCase()
      .includes(search.value.trim().toLowerCase()),
  ),
);
const total = computed(
  () =>
    109000 +
    accessories
      .filter((a) => added.value.includes(a.id))
      .reduce((n, a) => n + a.price, 0),
);
const rub = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";
function toast(text, action = null) {
  notice.value = text;
  undo.value = action;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    notice.value = "";
    undo.value = null;
  }, 2600);
}
async function go(s) {
  if (pending.value) return;
  if (screen.value === "checkout") scroll.value = window.scrollY;
  screen.value = s;
  modal.value = "";
  if (s === "pvz") {
    selected.value = saved.value;
    search.value = "";
  }
  await nextTick();
  window.scrollTo(0, s === "checkout" ? scroll.value : 0);
}
function toggle(a) {
  if (pending.value || payment.value === "paid") return;
  if (fail.value) {
    toast("Тестовая ошибка изменения состава. Заказ не изменён.");
    return;
  }
  const before = [...added.value];
  if (added.value.includes(a.id)) {
    added.value = added.value.filter((id) => id !== a.id);
    toast(a.name + " убран из заказа", () => (added.value = before));
  } else {
    added.value.push(a.id);
    toast(a.name + " · +" + rub(a.price), () => (added.value = before));
  }
}
function choose(p) {
  selected.value = p;
}
function applyPoint() {
  if (
    !selected.value ||
    !visible.value.some((p) => p.id === selected.value.id)
  ) {
    toast("Нажмите на пункт на карте или в списке");
    return;
  }
  if (fail.value) {
    toast("Тестовая ошибка сохранения. Выбор сохранён для повторной попытки.");
    return;
  }
  saved.value = selected.value;
  go("checkout");
  toast("Пункт выдачи сохранён");
}
function pay() {
  if (payment.value === "paid") {
    go("transit");
    return;
  }
  if (!saved.value) {
    go("pvz");
    toast("Сначала выберите пункт выдачи");
    return;
  }
  modal.value = "method";
}
function startPayment() {
  if (pending.value) return;
  if (!recipient.value.name.trim() || !recipient.value.phone.trim()) {
    modal.value = "";
    openRecipient();
    toast("Заполните имя и телефон");
    return;
  }
  modal.value = "";
  pending.value = true;
  screen.value = "checking";
  payment.value = "waiting";
  timer = setTimeout(() => (pending.value = false), 900);
}
function result(state) {
  if (pending.value) return;
  payment.value = state;
  screen.value = state === "paid" ? "paid" : "payment-result";
}
function send() {
  if (!question.value.trim()) {
    toast("Выберите вопрос или напишите свой");
    return;
  }
  if (pending.value) return;
  pending.value = true;
  const text = question.value.trim();
  timer = setTimeout(() => {
    pending.value = false;
    if (fail.value) {
      toast("Тестовая ошибка отправки. Текст сохранён.");
      return;
    }
    messages.value.push(text);
    question.value = "";
    toast("Вопрос принят тестовым стендом");
  }, 650);
}
function openRecipient() {
  recipientDraft.value = { ...recipient.value };
  modal.value = "recipient";
}
function saveRecipient() {
  if (!recipientDraft.value.name.trim() || !recipientDraft.value.phone.trim()) {
    toast("Заполните имя и телефон");
    return;
  }
  recipient.value = { ...recipientDraft.value };
  modal.value = "";
  toast("Получатель сохранён в прототипе");
}
function reset() {
  clearTimeout(timer);
  pending.value = false;
  screen.value = "checkout";
  modal.value = "";
  added.value = [];
  saved.value = null;
  selected.value = null;
  payment.value = "idle";
  messages.value = [];
  notice.value = "";
  question.value = "";
}
function copyLink() {
  navigator.clipboard
    ?.writeText(location.origin + "/#test-payment")
    .then(() => toast("Тестовая ссылка скопирована"))
    .catch(() => toast("Копирование недоступно"));
}
let drag;
function panStart(e) {
  drag = { x: e.clientX, y: e.clientY, ox: offset.value.x, oy: offset.value.y };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function panMove(e) {
  if (drag)
    offset.value = {
      x: drag.ox + e.clientX - drag.x,
      y: drag.oy + e.clientY - drag.y,
    };
}
onUnmounted(() => {
  clearTimeout(timer);
  clearTimeout(toastTimer);
});
</script>
<template>
  <div class="demo-banner">
    <strong>Кликабельный прототип</strong> · Все данные тестовые. Реальных
    платежей и сообщений нет.<button @click="reset">Сбросить</button
    ><label><input type="checkbox" v-model="fail" /> Ошибка запроса</label
    ><label><input type="checkbox" v-model="mapFail" /> Ошибка карты</label>
  </div>
  <div class="phone" :inert="!!modal" :class="{ depth: modal }">
    <header>
      <button @click="modal = 'exit'">Закрыть</button>
      <div><b>MAJLIS</b><small>мини-приложение</small></div>
      <i />
    </header>
    <button
      v-if="screen !== 'checkout' && screen !== 'paid'"
      class="back"
      @click="go('checkout')"
    >
      ‹ Назад
    </button>
    <template v-if="screen === 'checkout'">
      <div class="source">
        Заказ с Авито
        <button @click="toast('Номер MJL-001070 — тестовый')">
          MJL-001070 ▢
        </button>
      </div>
      <h1 class="amount">{{ rub(total) }}</h1>
      <p class="sub">привезём 12–18 ноября, считаем со дня оплаты</p>
      <div class="status">
        <span>Ждёт оплаты</span><small>цена действует до 22 октября</small>
      </div>
      <p class="demo-date">
        Даты — пример из макета, не действующее предложение.
      </p>
      <div class="caption">
        СОСТАВ
        <span
          >{{ 1 + added.length }} {{ added.length ? "ТОВАРА" : "ТОВАР" }}</span
        >
      </div>
      <div class="card items">
        <button class="row" @click="go('item')">
          <div class="thumb"><div class="device tiny">●●</div></div>
          <div class="grow">
            <b>iPhone 16 Pro</b><small>256 ГБ · Natural Titanium</small>
          </div>
          <strong>{{ rub(109000) }}</strong>
        </button>
        <div
          class="row"
          v-for="a in accessories.filter((a) => added.includes(a.id))"
          :key="a.id"
        >
          <span class="icon">{{ a.icon }}</span>
          <div class="grow">
            <b>{{ a.name }}</b
            ><small>1 шт.</small>
          </div>
          <strong>{{ rub(a.price) }}</strong
          ><button
            class="remove"
            @click="toggle(a)"
            :aria-label="'Убрать ' + a.name"
          >
            ×
          </button>
        </div>
      </div>
      <div class="caption">ПОДОЙДЁТ К IPHONE <span>В ТОЙ ЖЕ ПОСЫЛКЕ</span></div>
      <div class="accessories">
        <article
          v-for="a in accessories"
          :key="a.id"
          :class="{ added: added.includes(a.id) }"
          @click="
            focusAccessory = a;
            modal = 'accessory';
          "
          tabindex="0"
          role="button"
          @keydown.enter="
            focusAccessory = a;
            modal = 'accessory';
          "
        >
          <div class="accessory-image">
            <span>{{ a.icon }}</span
            ><button :aria-label="'Добавить ' + a.name" @click.stop="toggle(a)">
              {{ added.includes(a.id) ? "✓" : "+" }}
            </button>
          </div>
          <b>{{ a.name }}</b
          ><strong>{{ rub(a.price) }}</strong>
        </article>
      </div>
      <div class="caption">
        ПРОВЕРЬТЕ ДАННЫЕ <span>ЗАПИСАЛИ ИЗ ПЕРЕПИСКИ</span>
      </div>
      <div class="card">
        <button class="row" @click="openRecipient">
          <span class="icon">♙</span>
          <div class="grow">
            <b>{{ recipient.name }}</b
            ><small>{{ recipient.phone }}</small>
          </div>
          <span>›</span></button
        ><button class="row" @click="go('pvz')">
          <span class="icon">⌖</span>
          <div class="grow">
            <b :class="{ link: !saved }">{{
              saved ? "СДЭК · " + saved.address : "Выбрать пункт выдачи"
            }}</b
            ><small>{{
              saved ? "Москва · хранение 7 дней" : "СДЭК, Москва"
            }}</small>
          </div>
          <span>›</span>
        </button>
      </div>
      <button class="card row after" @click="modal = 'after'">
        <span class="icon">♧</span>
        <div class="grow">
          <b>Что будет после оплаты</b
          ><small
            >выкупим в США за 1–3 дня, каждый этап придёт в Telegram</small
          >
        </div>
        <span>›</span></button
      ><button class="textlink" @click="go('question')">
        Вопрос менеджеру
      </button>
    </template>
    <template v-else-if="screen === 'pvz'"
      ><h1>Пункт выдачи</h1>
      <p class="sub">СДЭК, Москва · заказ хранится 7 дней</p>
      <div
        v-if="!mapFail"
        class="map"
        @pointerdown="panStart"
        @pointermove="panMove"
        @pointerup="drag = null"
        @pointercancel="drag = null"
      >
        <div
          class="map-grid"
          :style="{
            transform: `translate(${offset.x}px,${offset.y}px) scale(${zoom})`,
          }"
        >
          <i
            v-for="n in 24"
            :key="n"
            :style="{
              left: (n % 6) * 17 + '%',
              top: Math.floor(n / 6) * 27 + '%',
            }"
          /><button
            v-for="p in points"
            :key="p.id"
            :style="{ left: p.x + '%', top: p.y + '%' }"
            :class="{ chosen: selected?.id === p.id }"
            @pointerdown.stop
            @click.stop="choose(p)"
            :aria-label="p.address"
          >
            ●<span v-if="selected?.id === p.id">СДЭК · {{ p.address }}</span>
          </button>
        </div>
        <div class="map-tools">
          <button @pointerdown.stop @click="zoom = Math.min(zoom + 0.2, 2)">
            +</button
          ><button @pointerdown.stop @click="zoom = Math.max(zoom - 0.2, 0.8)">
            −
          </button>
        </div>
        <small>Схема прототипа · не настоящая карта</small>
      </div>
      <div v-else class="card map-error">
        Карта не загрузилась. Выберите пункт из списка.
      </div>
      <input
        class="search"
        placeholder="Улица или метро"
        v-model="search"
        @input="selected = null"
      />
      <div class="caption">ПУНКТЫ РЯДОМ</div>
      <div class="card">
        <button
          class="row point"
          v-for="p in visible"
          :key="p.id"
          @click="choose(p)"
        >
          <span class="icon">⌖</span>
          <div class="grow">
            <b>{{ p.address }}</b
            ><small>м. {{ p.metro }} · {{ p.hours }}</small>
          </div>
          <span class="radio" :class="{ on: selected?.id === p.id }" />
        </button>
        <p v-if="!visible.length" class="empty">
          Ничего не нашли. Попробуйте улицу или станцию метро.
        </p>
      </div></template
    >
    <template v-else-if="screen === 'item'"
      ><div class="product-image">
        <div class="device">● ●<br />●</div>
      </div>
      <h1>iPhone 16 Pro</h1>
      <div class="pills">
        <span>256 ГБ</span><span>Natural Titanium</span><span>1 шт.</span>
      </div>
      <h2>{{ rub(109000) }}</h2>
      <div class="caption">ХАРАКТЕРИСТИКИ</div>
      <div class="card specs">
        <div
          v-for="(v, k) in {
            Модель: 'iPhone 16 Pro',
            Память: '256 ГБ',
            Цвет: 'Natural Titanium',
            Версия: 'США, только eSIM',
            Состояние: 'новый, запечатан',
          }"
          :key="k"
        >
          <small>{{ k }}</small
          ><span>{{ v }}</span>
        </div>
      </div>
      <p class="info">♧ Выкупаем новый товар в официальном магазине в США.</p>
      <button
        class="textlink"
        @click="toast('В рабочем приложении откроется ссылка товара из заказа')"
      >
        Страница товара в магазине</button
      ><button
        class="textlink muted"
        @click="
          question = 'Можно другой цвет или память?';
          go('question');
        "
      >
        Нужен другой цвет или память? Спросить менеджера
      </button></template
    >
    <template v-else-if="screen === 'question'"
      ><div class="manager">
        <div class="avatar">А<i /></div>
        <h1>Анна</h1>
        <p class="sub">Ваш менеджер · время ответа — пример макета</p>
      </div>
      <div class="card row">
        <div class="thumb"><div class="device tiny">●●</div></div>
        <div class="grow">
          <small>Вопрос по заказу</small><b>iPhone 16 Pro</b>
        </div>
        <small class="link">MJL-001070</small>
      </div>
      <div class="caption">БЫСТРЫЙ ВОПРОС</div>
      <div class="questions">
        <button
          v-for="q in [
            'Можно другой цвет?',
            'Можно быстрее?',
            'Есть гарантия?',
          ]"
          @click="question = q"
        >
          {{ q }}
        </button>
      </div>
      <div class="caption">ИЛИ СВОЙ</div>
      <textarea
        v-model="question"
        placeholder="Например: успеете до 15 ноября?"
        rows="3"
      />
      <div class="message" v-for="(m, i) in messages" :key="i">
        {{ m }}<small>MJL-001070 · тест</small>
      </div>
      <p v-if="messages.length" class="accepted">
        Вопрос принят тестовым стендом. Ответ менеджера не имитируется.
      </p></template
    >
    <template v-else-if="screen === 'checking'"
      ><div class="spinner" />
      <h1 class="checking">Проверяем<br />оплату</h1>
      <p class="sub">Банк подтверждает платёж…</p>
      <div class="test-controls">
        <p>Тестовый сценарий результата:</p>
        <button :disabled="pending" @click="result('paid')">
          Подтвердить тестовую оплату</button
        ><button :disabled="pending" @click="result('cancelled')">Отмена</button
        ><button :disabled="pending" @click="result('error')">
          Ошибка сети</button
        ><button :disabled="pending" @click="result('timeout')">
          Долгое ожидание
        </button>
      </div></template
    >
    <template v-else-if="screen === 'payment-result'"
      ><h1>
        {{
          payment === "cancelled"
            ? "Платёж отменён"
            : payment === "timeout"
              ? "Оплата пока не подтверждена"
              : "Не удалось проверить оплату"
        }}
      </h1>
      <p class="sub">
        Заказ и ваши данные сохранены. Это тестовое состояние, реальная оплата
        не выполнялась.
      </p>
      <button class="primary" @click="screen = 'checking'">
        Проверить снова</button
      ><button class="textlink" @click="go('checkout')">
        К заказу
      </button></template
    >
    <template v-else-if="screen === 'paid'"
      ><p class="sub">Заказ MJL-001070 оплачен · тест</p>
      <h1 class="amount">12–18 <em>ноя</em></h1>
      <p class="sub">ожидаемый срок доставки</p>
      <p class="status paid"><span>Оплачено</span>{{ rub(total) }}</p>
      <div class="card row">
        <div class="thumb"><div class="device tiny">●●</div></div>
        <div>
          <b>iPhone 16 Pro{{ added.length ? " и ещё " + added.length : "" }}</b
          ><small>MJL-001070 · {{ rub(total) }}</small>
        </div>
      </div>
      <div class="card row">
        <div class="avatar mini">А</div>
        <div>
          <b>Анна выкупит заказ в США</b
          ><small>в ближайшие 1–3 дня, сообщим в Telegram</small>
        </div>
      </div>
      <div class="card row">
        <span class="icon">⌖</span>
        <div>
          <b>СДЭК · {{ saved?.address }}</b
          ><small>пришлём трек, когда заказ придёт в Москву</small>
        </div>
      </div></template
    >
    <template v-else-if="screen === 'transit'"
      ><h1>Ваш заказ</h1>
      <p class="status paid"><span>Оплачен · тест</span></p>
      <div class="card specs">
        <p>MJL-001070 · {{ rub(total) }}</p>
        <p>Ожидает выкупа → В пути → Готов к получению</p>
        <p>СДЭК · {{ saved?.address }}</p>
      </div>
      <button class="textlink" @click="go('question')">
        Связаться с менеджером
      </button></template
    >
    <footer
      v-if="['checkout', 'item', 'pvz', 'question', 'paid'].includes(screen)"
    >
      <div class="actions">
        <button
          class="primary"
          :disabled="pending"
          @click="
            screen === 'pvz'
              ? applyPoint()
              : screen === 'question'
                ? send()
                : screen === 'paid'
                  ? go('transit')
                  : pay()
          "
        >
          {{
            pending
              ? "Отправляем…"
              : screen === "pvz"
                ? selected && visible.some((p) => p.id === selected.id)
                  ? "Выбрать · " + selected.address
                  : "Выберите пункт"
                : screen === "question"
                  ? "Отправить"
                  : screen === "paid"
                    ? "Готово"
                    : "Оплатить " + rub(total)
          }}</button
        ><button
          v-if="screen === 'checkout'"
          class="round"
          aria-label="Отправить оплату другому человеку"
          @click="modal = 'payfor'"
        >
          ➤
        </button>
      </div>
      <small v-if="screen === 'checkout' || screen === 'item'"
        >Нажимая «Оплатить», вы соглашаетесь с
        <button @click="modal = 'terms'">условиями</button></small
      >
    </footer>
  </div>
  <Transition name="toast"
    ><div class="toast" v-if="notice" role="status">
      {{ notice }}
      <button
        v-if="undo"
        @click="
          undo();
          notice = '';
          undo = null;
        "
      >
        Отменить
      </button>
    </div></Transition
  >
  <div v-if="modal" class="overlay" @click.self="modal = ''">
    <section class="sheet" role="dialog" aria-modal="true" :aria-label="modal">
      <div class="handle" />
      <button class="close" aria-label="Закрыть шторку" @click="modal = ''">
        ×
      </button>
      <template v-if="modal === 'payfor'"
        ><h1>Оплатить может другой</h1>
        <p class="sub">
          Отправьте ссылку близкому в Telegram. Он увидит товары и сумму, ваш
          телефон и пункт выдачи скрыты. Заказ останется вашим.
        </p>
        <div class="preview">
          <b>Алексей просит оплатить заказ</b>
          <p>
            iPhone 16 Pro{{ added.length ? " и ещё " + added.length : "" }} ·
            MJL-001070<br />привезём 12–18 ноября
          </p>
          <div>Оплатить {{ rub(total) }}</div>
        </div>
        <p class="sub">
          Ссылка действует 24 часа — пример поведения. В прототипе защищённая
          ссылка не создаётся.
        </p>
        <button class="primary" @click="modal = 'share'">Выбрать чат</button
        ><button class="secondary" @click="copyLink">
          Скопировать тестовую ссылку
        </button></template
      >
      <template v-else-if="modal === 'share'"
        ><h1>Выбор чата · тест</h1>
        <p class="sub">
          В Telegram здесь откроется shareMessage. Настоящих сообщений прототип
          не отправляет.
        </p>
        <button
          class="primary"
          @click="
            modal = '';
            toast('Тестовый сценарий отправки завершён');
          "
        >
          Имитировать выбор чата</button
        ><button
          class="secondary"
          @click="
            modal = 'payfor';
            toast('Выбор чата отменён');
          "
        >
          Отмена
        </button></template
      >
      <template v-else-if="modal === 'method'"
        ><h1>Способ оплаты</h1>
        <p>{{ rub(total) }} · весь заказ</p>
        <p class="sub">
          Тестовый переход к платёжному провайдеру. Деньги не списываются.
        </p>
        <button class="primary" @click="startPayment">
          Банковская карта · тест
        </button></template
      >
      <template v-else-if="modal === 'recipient'"
        ><h1>Получатель</h1>
        <label
          >Имя<input v-model="recipientDraft.name" autocomplete="name" /></label
        ><label
          >Телефон<input
            v-model="recipientDraft.phone"
            type="tel"
            autocomplete="tel" /></label
        ><button class="primary" @click="saveRecipient">
          Сохранить в прототипе
        </button></template
      >
      <template v-else-if="modal === 'accessory'"
        ><h1>{{ focusAccessory.name }}</h1>
        <div class="accessory-detail">{{ focusAccessory.icon }}</div>
        <h2>{{ rub(focusAccessory.price) }}</h2>
        <p class="sub">Совместимый аксессуар · тестовая позиция</p>
        <button
          class="primary"
          @click="
            toggle(focusAccessory);
            modal = '';
          "
        >
          {{
            added.includes(focusAccessory.id)
              ? "Убрать из заказа"
              : "Добавить в заказ"
          }}
        </button></template
      >
      <template v-else-if="modal === 'terms'"
        ><h1>Условия</h1>
        <p>
          Это кликабельный прототип. Все товары, адреса, даты и сообщения
          демонстрационные. Действительные юридические условия сюда не
          подключены.
        </p></template
      >
      <template v-else-if="modal === 'exit'"
        ><h1>Закрыть прототип?</h1>
        <p>
          Данные сохраняются при переходах в текущей вкладке. После перезагрузки
          — начальное состояние.
        </p>
        <button class="primary" @click="modal = ''">Продолжить проверку</button
        ><button class="secondary" @click="reset">
          Начать сначала
        </button></template
      >
      <template v-else
        ><h1>Что будет после оплаты</h1>
        <p>
          Демонстрационный сценарий: выкуп → доставка → выдача. Сроки и
          уведомления в рабочем приложении определяет backend.
        </p></template
      >
    </section>
  </div>
</template>
<style src="./prototype.css"></style>
