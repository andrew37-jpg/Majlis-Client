# Подключение backend — Majlis_пользователь

Актуально после удаления демоданных, 20.10.2026. Проект: `/Users/andreyromanov/Desktop/Majlis_пользователь`.
Источник контракта: `openapi.json`, `info.description`, `paths`, `components.schemas`. Файл не менялся.

## Что требуется от backend-разработчика

1. Подтвердить действующий HTTPS origin и соответствие `openapi.json`. Существующий локальный ngrok-адрес сохранён, удалён только ошибочный суффикс `/api`. Доступность и стабильность этого временного адреса не подтверждены.
2. Предоставить тестового Telegram/MAX-бота, тестовый аккаунт с заказами, точный frontend HTTPS origin и согласованную тестовую среду.
3. Настроить CORS и подтвердить пробелы из `API_GAPS.md`. Таблица экранов — `BACKEND_HANDOFF.md`.
4. Токены ботов хранить только на backend. Не передавать их во frontend, публичные env, URL или логи.

## Единственная конфигурация

Сохраните существующий `.env` или при первичной настройке скопируйте `.env.example` в `.env`:

- `NUXT_PUBLIC_API_BASE_URL` — HTTPS origin без `/api`, пути, query и credentials. Пути `/api/...` добавляет клиент. Пустое/некорректное значение даёт понятный экран недоступности, сборка не падает.
- `NUXT_PUBLIC_MESSENGER=telegram` либо `max` — выбранный SDK и endpoint входа.
- `NUXT_PUBLIC_NGROK_SKIP_WARNING=false` — включать только для согласованного ngrok-хоста; заголовок добавляется лишь для распознанных ngrok-доменов.

Все параметры публичные. `NUXT_PUBLIC_DATA_MODE` удалён из кода; fallback на mock отсутствует. `.env.local` и `.env.api.local` команды проекта не загружают. Они сохранены как пользовательские файлы, а не второй источник настроек.

Запуск `npm run dev`; WebStorm: MAJLIS Nuxt. Совместимая конфигурация MAJLIS API вызывает тот же режим. Сборка `npm run build`; статическая публикация `npm run generate` → `.output/public`. Перезапускайте dev после изменения env; статические файлы пересобирайте. В боте задаётся HTTPS URL frontend, а не API или localhost. Для двух мессенджеров — отдельные сборки/адреса.

## Авторизация и сессия

Telegram `window.Telegram.WebApp.initData` → `POST /api/auth/client/telegram`; MAX `window.WebApp.initData` → `POST /api/auth/client/max`.
Тело строго `{ "initData": "исходная подписанная строка" }`, вход без Bearer. Сервер проверяет подпись, срок, audience=client и клиентского бота. `initDataUnsafe` не используется как доказательство входа.
Клиент проверяет непустой `accessToken` и будущий `expiresAt`, далее `GET /api/client/profile` с `Authorization: Bearer <accessToken>`.
Токен только в памяти; после перезагрузки новый вход через SDK. Refresh endpoint не придуман. При 401/выходе очищаются профиль, выбранный заказ, шторка, поиск, фильтры, уведомления и все страницы прошлой сессии. Старые ответы отбрасываются.
`POST /api/auth/logout` поддерживает 204. Локальный выход происходит и при сетевом сбое; сообщение в этом случае не утверждает, что сервер отозвал токен.

## CORS

На backend: `FRONTEND_ALLOWED_ORIGINS` — точные origins через запятую, включая `http://localhost:3001` только если локальная проверка согласована. Без путей и `*`.
Methods GET, POST, PUT, OPTIONS; allow headers Authorization, Content-Type, Idempotency-Key; при использовании туннеля также ngrok-skip-browser-warning.
Expose headers X-Total-Count, X-Has-More; OPTIONS до Bearer-проверки. Bearer-запросы транспорта используют credentials: omit и cache: no-store. Для браузерной сессии нужны HttpOnly-cookie и credentials: include при refresh/logout (см. BROWSER_AUTH.md). При работе через один origin маршрут Nitro /api/[...path] передаёт запрос на настроенный API upstream.

## Совместная сквозная приёмка

- Открыть Mini App из тестового бота; проверить login/profile, подпись, expiresAt, 401/403 и logout 204.
- Проверить active/completed/all, поиск и фильтр status, offset/limit, CORS-заголовки пагинации, независимые summary.
- Проверить UUID-карточку, чужой/неопубликованный заказ 404, nullable суммы, currency, UTC timestamps и календарные даты.
- Проверить tracking available=false, номер без URL, внешнюю ссылку.
- В согласованной среде создать contact_manager/data_correction: 201, повтор 200 с тем же UUID/телом, конфликт 409, 429. Автоповтора нет. Обращение не изменяет заказ и не гарантирует сообщение в бот.
- Проверить Telegram → создать код; MAX → принять; исходный аккаунт → проверить кандидата и подтвердить. Отдельно 410 и cancel. Cancel не unlink.
- Проверить iOS/Android/Desktop WebView, BackButton, safe areas, клавиатуру, внешние ссылки, переходы и перезагрузку вложенного маршрута.

Прежние результаты локальных проверок собраны в [архиве](docs/archive/VERIFICATION.md). Реальный авторизованный backend, его CORS и Telegram/MAX WebView пока не подтверждены.
