# MAJLIS — клиентский Telegram Mini App

Vue 3 + JavaScript + Vite + Vue Router + Pinia. Отдельный frontend; сервер не входит в проект.

## Запуск

Требуется Node.js 22.12+ (либо 20.19+), npm. Версии пакетов закреплены в package.json и package-lock.json.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Откройте адрес Vite. В обычном браузере работает явный mock-режим. Панель «Сценарии разработки» находится ниже приложения на узком экране и слева на широком. В ней выбираются состояния и экраны. После изменения исходников сервисов сделайте полную перезагрузку: HMR не гарантирует пересоздание замыканий Pinia и mock-сервиса.

```bash
npm test
npm run build:demo
npm run preview
```

`build:demo` создаёт явно маркированную демонстрацию. Она НЕ является рабочим сервисом. В собранном проекте нет панели разработки. Данные mock хранятся только в памяти и сбрасываются при перезагрузке.

Для API заполните `.env.local`:

```dotenv
VITE_DATA_MODE=api
VITE_API_BASE_URL=https://ACTUAL-AGREED-HOST
VITE_NGROK_SKIP_WARNING=false
```

Замените значение на согласованный с бэкенд-разработчиком HTTPS origin без `/api`. Пример — не адрес работающего сервиса. Затем `npm run dev` или `npm run build`. Обычная production-сборка с mock отклоняется. Токены бота и другие секреты запрещены в VITE\_\*.

В API-режиме приложение требует Telegram initData. Для проверки реального входа нужен клиентский бот и опубликованный HTTPS frontend. Внешний браузер показывает экран запуска через бота. Ошибка API никогда не переключает приложение на mock.

## Структура

- `src/views/` — страницы; `components/` — UI, карточки, навигация, общий BottomSheet.
- `services/api/http.js` — fetch, timeout, abort, problem+json, bearer в памяти, 204.
- `services/api/client.js` — методы OpenAPI; `openapi.json` — копия исходного контракта.
- `services/adapters/order.js` — DTO/числа/даты; неизвестные статусы отображаются без предположений.
- `services/mock/` — демонстрационные фикстуры и действия, без внешних мутаций.
- `services/requests.js` — стабильные Idempotency-Key и тело для повтора обращения.
- `integrations/telegram/` — SDK, viewport, ссылки, BackButton, снятие подписок.
- `stores/`, `composables/`, `styles/`, `utils/` — состояние, загрузка, токены, календарь.

Маршруты используют hash history: `/#/orders/<UUID>` работает без rewrite сервера. Входящие start-параметры не интерпретируются без согласованного формата.

## Передача

Прочитайте `BACKEND_HANDOFF.md`, `API_GAPS.md`, `DESIGN_GAPS.md`, `SCREEN_INVENTORY.md`, `BUTTON_ACTIONS.md` и `VERIFICATION.md`. Наличие API-метода в исходниках не означает проверку живого сервера. Точное визуальное совпадение не подтверждено; оставшиеся расхождения перечислены отдельно.
