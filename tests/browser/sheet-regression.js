// Isolated real-DOM regression tests; no API, SDK or production entry point.
import { createApp, h, ref, nextTick } from "vue";
import BottomSheet from "~/components/ui/BottomSheet.vue";
import "~/styles/fonts.css";
import "~/styles/tokens.css";
import "~/styles/client-ui.css";
const ChildForm = {
  setup() {
    const draft = ref("");
    return () =>
      h("label", [
        "Локальный черновик",
        h("input", {
          "aria-label": "Локальный черновик",
          value: draft.value,
          onInput: (e) => (draft.value = e.target.value),
        }),
      ]);
  },
};
createApp({
  setup() {
    const open = ref(false),
      busy = ref(false),
      results = ref([]),
      running = ref(false);
    const settle = async () => {
      await nextTick();
      await nextTick();
    };
    const key = (value, shiftKey = false) =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: value,
          shiftKey,
          bubbles: true,
          cancelable: true,
        }),
      );
    const button = (text) =>
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent.trim().replace(/\s+/g, " ") === text,
      );
    const check = (name, ok) => {
      results.value.push(`${ok ? "PASS" : "FAIL"} · ${name}`);
      if (!ok) throw Error(name);
    };
    async function run() {
      running.value = true;
      results.value = [];
      const originalPosition = document.body.style.position;
      try {
        const opener = button("Открыть тестовую шторку");
        opener.focus();
        open.value = true;
        await settle();
        const panel = document.querySelector("[role=dialog]");
        check(
          "При открытии фокус внутри диалога",
          document.activeElement === panel,
        );
        key("Tab", true);
        await settle();
        check(
          "Shift+Tab с контейнера остаётся внутри",
          panel.contains(document.activeElement),
        );
        const input = panel.querySelector("input");
        input.value = "Сохранить мой ввод";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
        key("Escape");
        await settle();
        check(
          "Подтверждение закрытия получает фокус",
          document.activeElement === button("Продолжить заполнение"),
        );
        check(
          "Форма сохранена в DOM и скрыта",
          input.isConnected && input.getClientRects().length === 0,
        );
        button("Продолжить заполнение").click();
        await settle();
        check(
          "Продолжение сохраняет внутреннее состояние дочерней формы",
          panel.querySelector("input").value === "Сохранить мой ввод",
        );
        check("Фокус возвращается в поле", document.activeElement === input);
        key("Escape");
        await settle();
        key("Escape");
        await settle();
        check(
          "Escape отменяет подтверждение без потери ввода",
          input.getClientRects().length > 0 &&
            input.value === "Сохранить мой ввод",
        );
        busy.value = true;
        await settle();
        key("Escape");
        await settle();
        check(
          "Ожидание запроса блокирует закрытие",
          open.value && !button("Закрыть без сохранения"),
        );
        busy.value = false;
        await settle();
        opener.focus();
        await settle();
        check(
          "Программный уход фокуса перехвачен",
          panel.contains(document.activeElement),
        );
        key("Escape");
        await settle();
        button("Закрыть без сохранения").click();
        await settle();
        check("Подтверждённое закрытие удаляет диалог", !open.value);
        check(
          "Фокус возвращается к источнику открытия",
          document.activeElement === opener,
        );
        check(
          "Блокировка прокрутки снята",
          document.body.style.position === originalPosition,
        );
      } catch (e) {
        results.value.push("Остановлено: " + e.message);
      } finally {
        busy.value = false;
        open.value = false;
        running.value = false;
      }
    }
    return () =>
      h("main", [
        h("h1", "Регрессии общей шторки"),
        h("p", "Только локальный DOM; сеть и backend не используются."),
        h(
          "button",
          { onClick: () => (open.value = true) },
          "Открыть тестовую шторку",
        ),
        h(
          "button",
          { onClick: run, disabled: running.value },
          "Запустить регрессии",
        ),
        h("pre", { "data-testid": "results" }, results.value.join("\n")),
        open.value
          ? h(
              BottomSheet,
              {
                title: "Тестовая форма",
                dirty: true,
                busy: busy.value,
                onClose: () => (open.value = false),
              },
              () => h(ChildForm),
            )
          : null,
      ]);
  },
}).mount("#app");
