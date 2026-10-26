# Запуск и проверка

Открыть существующий проект `/Users/andreyromanov/Desktop/Majlis_пользователь`. Стек не менялся: Nuxt 4 / Vue / JavaScript / Pinia, SPA. Node 22.22.3 указан в package.json и установлен локально; не обновляйте зависимости для обхода ошибки окружения.

```sh
npm ci
npm test
npm run api:contract
npm run build
npm run dev
```

WebStorm: существующая конфигурация MAJLIS Nuxt, адрес `http://localhost:3001`. Production: `PORT=3001 node .output/server/index.mjs` после build.

Не перезаписывать `.env`. Требуется `NUXT_PUBLIC_API_BASE_URL=https://<действующий-api-origin>` без `/api`/`/docs`, токенов и query. Для карты — публичный ключ `NUXT_PUBLIC_YANDEX_MAPS_KEY`; для реального контакта — согласованный `NUXT_PUBLIC_SUPPORT_URL`; `NUXT_PUBLIC_MESSENGER=telegram`. Прочие секреты остаются на сервере. `.env` не добавлять в Git.

В обычном браузере без signed initData рабочая версия не авторизует пользователя и не загружает demo. Реальная проверка — по HTTPS Mini App через бота, разрешённый CORS, signed initData, test order/invitation и серверная сессия. Возврат из банка — только повод GET/проверки, не платёжный успех.

Отдельный стенд только для разработчика:

```sh
TEST_PORT=3106 node tests/browser/server.mjs
```

`http://127.0.0.1:3106/?case=audit-paid&visual=1` — изолированный API, не реальный заказ и не банковский платёж. Фикстуры находятся исключительно в tests; Nuxt их не импортирует, Docker исключает tests/design. Не использовать этот URL как доказательство live API.

Для новой проверки Git перед передачей необходимо отдельно добавить нужные исходники и убедиться, что чистый checkout включает их. В этой работе index/commit не изменялись: часть исходников ещё untracked, поэтому результат clean-source copy не является доказательством текущего committed checkout.
