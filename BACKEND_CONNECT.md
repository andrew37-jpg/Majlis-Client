# Подключение backend — Majlis_пользователь

Изменения и проверки: 20.10.2026. Рабочий проект: /Users/andreyromanov/Desktop/Majlis_пользователь.

## Что передать frontend-разработчику
- Реальный HTTPS origin API без /api, например https://api.company.ru (пример, не действующий адрес проекта).
- Подтверждение соответствия приложенному openapi.json; актуальную спецификацию при изменениях.
- Username клиентского Telegram-бота, адрес опубликованного frontend; для MAX — отдельный бот и адрес его сборки.
- Тестовый клиент с заказами и согласованный сценарий привязки аккаунтов.
Токены ботов остаются у backend-разработчика в серверных секретах. Во frontend они не используются.

## Настройка
1. В корне рабочего проекта скопировать .env.api.example в .env.api.local.
2. Заполнить VITE_API_BASE_URL реальным HTTPS origin. VITE_MESSENGER=telegram либо max.
3. Локальный API-режим: npm run dev:api. В PyCharm также доступна конфигурация MAJLIS API.
4. Сборка для размещения: npm run build:api. Опубликовать dist на HTTPS-хостинге.
5. В настройках бота указать HTTPS URL frontend, не API и не localhost.
6. После изменения .env перезапустить dev-сервер; для хостинга пересобрать и загрузить dist.

API-режим явно перекрывает mock из .env.local. Без адреса API запуск останавливается с ошибкой, без подмены реальных ответов демонстрационными. Существующий MAJLIS Frontend остаётся демозапуском.
Для Telegram и MAX создаются отдельные сборки с соответствующим VITE_MESSENGER; index.html получает только выбранный SDK. Не размещать последовательно обе сборки в одной папке хостинга, если нужны два отдельных приложения.

## Авторизация
Telegram: window.Telegram.WebApp.initData -> POST /api/auth/client/telegram.
MAX: window.WebApp.initData -> POST /api/auth/client/max.
JSON: {"initData":"исходная подписанная строка SDK"}.
Запрос входа не содержит Bearer. Backend проверяет подпись, срок initData и соответствие клиентскому боту. initDataUnsafe не используется для авторизации.
По LoginResponse в openapi.json ответ содержит accessToken, expiresAt, audience, botKey, user. Клиент проверяет непустой accessToken и будущую дату expiresAt, затем запрашивает /api/client/profile с Authorization: Bearer <accessToken>.
Токен хранится только в памяти. При перезагрузке — новый вход из SDK. 401 и истечение expiresAt блокируют защищённые запросы; интерфейс предлагает повторный вход. Refresh endpoint не предполагается.
При выходе отправляется POST /api/auth/logout; локальная сессия очищается и при сетевой ошибке. При такой ошибке отзыв токена сервером не подтверждён.

## CORS на backend
Разрешить точные origins опубликованного frontend и отдельно локального тестирования при необходимости.
Methods: GET, POST, OPTIONS.
Allow-Headers: Authorization, Content-Type, Idempotency-Key; ngrok-skip-browser-warning — только если включён соответствующий режим.
Expose-Headers: X-Total-Count, X-Has-More.
OPTIONS должен проходить до Bearer-проверки. Клиент не использует cookie-сессию и не отправляет credentials: include.

## Приёмка с живым сервером
- Открыть Mini App из соответствующего бота; получить успешные login и profile.
- Проверить 401 для неверной/просроченной подписи, 403 для запрещённого доступа.
- Проверить заказы, summary, статусы, страницы, nullable поля и UUID.
- Проверить создание обращений с Idempotency-Key и повтор после сетевого сбоя.
- Проверить вход/выход, истечение accessToken, отсутствие токенов в storage и URL.
- Проверить CORS и ошибки сети в реальном Telegram/MAX WebView.
- Проверить привязку аккаунтов с двумя клиентами совместно с backend.

## Подтверждено локально
18 тестов: транспорт/контракт, исходный initData и Bearer для Telegram/MAX, отказ без SDK, отклонение некорректной сессии, очистка после неуспешного logout и существующие проверки.
Сборки demo, API Telegram и API MAX успешны. Для API использован синтетический https://api.example.invalid только при компиляции, запросы к нему не выполнялись.
Не проверено: живой backend, реальные подписи SDK, CORS сервера, Telegram/MAX WebView. MAX-авторизация подготовлена; полная адаптация системной навигации MAX требует проверки в его клиенте.
Нереализованные бизнес-функции и пробелы контракта перечислены в API_GAPS.md; эта подготовка их не заменяет.

## Источники
- openapi.json: /api/auth/{audience}/{provider}, LoginResponse и клиентские методы.
- https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
- https://dev.max.ru/docs/webapps/bridge
- https://dev.max.ru/docs/webapps/validation
