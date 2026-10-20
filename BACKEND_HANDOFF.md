Актуальная инструкция подключения: BACKEND_CONNECT.md. Поддержан выбор провайдера telegram/max.

# Передача бэкенд-разработчику

Источник API: `openapi.json` (копия приложенного файла без изменения). Источник Telegram SDK: https://core.telegram.org/bots/webapps — проверено 20.10.2026. Подпись initData проверяет ваш сервер; frontend отправляет исходную строку SDK.

## Реализованные методы

| Метод                                       | Вызов / назначение                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| POST /api/auth/client/telegram              | `login(initData)`; client/telegram подставляются в шаблон audience/provider                        |
| GET /api/auth/me                            | `me()`; доступен для проверки сессии, не нужен дополнительный обязательный запрос после login      |
| POST /api/auth/logout                       | `logout()`; 204 не парсится как JSON                                                               |
| GET /api/client/profile                     | `profile()`; user + accounts                                                                       |
| GET /api/client/accounts                    | `accounts()`; собственный и подтверждённые аккаунты                                                |
| GET /api/client/order-statuses              | `statuses()`; коды фильтров берутся с сервера                                                      |
| GET /api/client/orders/summary              | `summary()`; независимые счётчики                                                                  |
| GET /api/client/orders                      | `orders(params, signal)`; массив + X-Total-Count/X-Has-More                                        |
| GET /api/client/orders/{id}                 | `order(UUID, signal)`; карточка, товары, суммы, доставка, history                                  |
| GET /api/client/orders/{id}/tracking        | `tracking()`; available, number, nullable url                                                      |
| GET /api/client/orders/{id}/requests        | `requests()`; по 20 в интерфейсе менеджера с кнопкой дозагрузки                                    |
| POST /api/client/orders/{id}/requests       | `createRequest()` + `createRequestSender`; неизменяемое тело/UUID при сетевом повторе              |
| POST /api/client/account-links              | `createLink()`; без тела                                                                           |
| POST /api/client/account-links/accept       | `acceptLink(linkToken)` в API-слое для контракта; НЕ вызывается Telegram UI вместо второго клиента |
| GET /api/client/account-links/{id}          | `link()`; ручное обновление заявки                                                                 |
| POST /api/client/account-links/{id}/confirm | `confirmLink(id,candidateIdentityId)` после проверки кандидата                                     |
| POST /api/client/account-links/{id}/cancel  | `cancelLink()`; только незавершённая заявка, не unlink                                             |

Сверяйте поля с components.schemas; frontend не добавляет поля в команды. Категория исправления включается в message. Первый успешный POST requests 201 и повтор 200 обрабатываются одинаково. 409 не считается успехом.

## Конфигурация

- VITE_DATA_MODE=api или mock; production build mock запрещён, demo имеет отдельную команду и маркировку.
- VITE_API_BASE_URL — актуальный HTTPS origin, без пути /api. HTTP ngrok из servers не используется.
- VITE_NGROK_SKIP_WARNING=true — только при необходимости для соответствующего ngrok host. Заголовок включается лишь для распознанных ngrok доменов.
- FRONTEND_ALLOWED_ORIGINS на вашем сервере должен содержать точный frontend origin (схема, домен, порт).
- CORS allow headers: Authorization, Content-Type, Idempotency-Key; при ngrok также ngrok-skip-browser-warning.
- CORS expose headers: X-Total-Count, X-Has-More. Разрешить GET, POST, OPTIONS. Не использовать no-cors.
- accessToken только в памяти + expiresAt; никакого refresh-token flow. 401 очищает сессию и блокирует защищённые операции. initData/токен не сохраняются в storage, URL или логах.

## Запуск через клиентского бота

1. Разместите production dist на HTTPS-хостинге; проверьте сертификат и загрузку JS/CSS.
2. Владелец бота настраивает Mini App / menu button с URL frontend через BotFather или setChatMenuButton (серверная операция).
3. Backend использует токен именно клиентского бота для верификации initData и проверяет срок, подпись, audience/provider. Токен бота никогда не передаётся frontend.
4. `/start`, webhook, сообщение с кнопкой web_app и отправка сообщений клиенту реализуются владельцем бота/бэкендом. Здесь они не развёрнуты.
5. Для deep links согласовать формат start_param и отдельную операцию разрешения. Frontend не извлекает заказ из неподтверждённого формата.
6. Протестировать iOS/Android/Desktop Telegram, системную клавиатуру, safe areas, BackButton и внешние ссылки.

SDK-адаптер использует ready/expand, viewportChanged, visualViewport, проверку версии BackButton >=6.1 и safe-area events >=8.0. Подписки снимаются. BackButton сначала закрывает шторку; заполненная форма запрашивает подтверждение закрытия. MainButton не создаётся.

## Требует согласования

Полные enum statusCode/paymentStatus/account-link status, этапы и следующий ETA, реальный HTTPS API и тестовый бот; фото resolver; оплата; привязка заказа; ссылка; каталог; имя; настройки; менеджер и общий контакт. Подробности в API_GAPS.md. Порядок 8 этапов из PDF не выдаётся за контракт.

## Совместная интеграционная приёмка

- Войти из тестового клиентского бота; проверить audience, срок токена, 401, 403, logout 204 и отсутствие данных в storage/logs.
- Создать тестовые active/completed/cancelled заказы, проверить массив, заголовки CORS, все фильтры, offset/limit, поиск <=100 символов и отдельные summary.
- Открыть UUID напрямую; проверить nullable поля, числовые строки, currency, ISO UTC history и календарные даты без сдвига.
- Проверить tracking: available=false; номер без URL; разрешённый URL.
- Создать contact_manager / data_correction, отключить сеть после отправки, повторить с тем же ключом и телом; проверить 201→200, конфликт 409 и 429. Не ждать изменения заказа после обращения.
- Создать link в Telegram; accept из MAX-клиента; проверить кандидата; confirm исходным аккаунтом. Отдельно проверить 410, cancel, создание нового кода и невозможность unlink через cancel.
- Проверить функции без API: нет сетевого запроса и ложного успеха.

Живой API, реальный Telegram и второй клиент MAX в текущей проверке не подтверждены. Подготовлены локальные сервисы, browser mock и тесты транспорта, не production-развёртывание.
