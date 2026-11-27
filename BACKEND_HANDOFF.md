# Экран / действие → контракт API

Источник: `openapi.json` (info.description, paths, schemas), 17 пар HTTP-метод + путь, включая шаблон входа. Проверка текущего кода: 20.10.2026. Реализация в таблице означает наличие вызовов и обработки, а не подтверждение работы живого сервера.

| Экран / действие | Необходимые данные | Метод API | Авторизация | Состояние интеграции |
|---|---|---|---|---|
| Вход Telegram/MAX | raw initData → accessToken, expiresAt | POST /api/auth/client/{telegram\|max} | Подпись SDK проверяет сервер | Подключён, проверка сессии; без SDK нет фиктивного пользователя |
| Профиль / заголовок | user, accounts | GET /api/client/profile | Bearer | Подключён, некорректный ответ — ошибка |
| Проверка сессии | SessionInfo | GET /api/auth/me | Bearer | Доступен в API-слое; не создаёт лишний запрос при входе |
| Выход | пустой 204 | POST /api/auth/logout | Bearer | Подключён, локальная очистка при любом исходе |
| Главная | активные заказы, счётчики, первая карточка | GET /api/client/orders?scope=active; GET /api/client/orders/summary; GET /api/client/orders/{id} | Bearer | Подключён; пустой экран только после успешного ответа |
| Список заказов | массив, X-Total-Count, X-Has-More | GET /api/client/orders | Bearer | scope/status/q/limit/offset; отмена устаревшего поиска; неизвестные метаданные не угадываются |
| Фильтры и счётчики | code/name/isTerminal, total/active/completed | GET /api/client/order-statuses; GET /api/client/orders/summary | Bearer | Подключены; отдельная ошибка с повторной загрузкой |
| Карточка / состав / доставка / история | ClientOrderDetails | GET /api/client/orders/{id} | Bearer | Подключены; 404 не выдаёт чужие данные; нет фиктивных этапов |
| Оплата / возврат: просмотр | paymentStatus, paid, refunded, netPaid, currency | GET /api/client/orders/{id} | Bearer | Серверные суммы и payment; подтверждение через POST /confirm и получение ссылки через POST /payment с revision |
| Отслеживание | available, carrier, number, nullable url | GET /api/client/orders/{id}/tracking | Bearer | Подключено; ссылка не строится из номера |
| Менеджер / исправление данных | type, message, результат ClientRequestDetails | POST /api/client/orders/{id}/requests | Bearer + Idempotency-Key UUID | Подключено; защита повторного нажатия; успех только при валидном ответе |
| История обращений | массив ClientRequestDetails | GET /api/client/orders/{id}/requests | Bearer | Подключено, limit/offset; без двойной подписки. Полная страница допускает дополнительный запрос |
| Аккаунты | LinkedAccount[] | GET /api/client/accounts | Bearer | Подключено |
| Создать код связи | request, linkToken | POST /api/client/account-links | Bearer | Подключено; без тела |
| Принять код в другом мессенджере | linkToken → AccountLinkView | POST /api/client/account-links/accept | Bearer | Подключена форма приёма; не используется для привязки заказов |
| Обновить заявку | AccountLinkView | GET /api/client/account-links/{id} | Bearer | Ручное обновление, без polling |
| Подтвердить кандидата | candidateIdentityId → AccountLinkView | POST /api/client/account-links/{id}/confirm | Bearer | Подключено после просмотра кандидата |
| Отменить заявку | AccountLinkView | POST /api/client/account-links/{id}/cancel | Bearer | Подключено; сервер решает допустимость, не unlink |
| Календарь | expectedFrom/expectedTo первых 100 активных заказов | GET /api/client/orders?scope=active&limit=100 | Bearer | Локальная ICS-выгрузка серверных дат; явно отмечается неполнота выборки |
| Каталог, фото, имя, настройки, привязка заказа, общий чат | Контракт отсутствует | — | — | Недоступные состояния без вымышленных данных; подробности API_GAPS.md |
| /result/* и неизвестный маршрут | Проверенный результат отсутствует | — | — | Нейтральный экран; URL не доказывает оплату или привязку |

Суммы показываются в переданной currency без пересчёта единиц. События отображаются в UTC согласно info.description; сроки YYYY-MM-DD не сдвигаются по часовому поясу. paymentStatus не выводится из статуса доставки. Неизвестные показатели — «—» либо пояснение.

HTTP: 15-секундный тайм-аут, AbortController, различимые ошибки сети/HTTP/конфигурации, отмена и защита от поздних ответов, 204, no-store. Автоматических повторов POST нет. При ручном повторе обращения сохраняются UUID и тело; изменение текста создаёт новый ключ, как требует контракт.

Конфигурация, CORS, токены и порядок совместной проверки — BACKEND_CONNECT.md. Проверки настоящего сервера не заменяются тестовым стендом.

## Подключение оплаты (22.10.2026)

Контракт: https://69c8-13-143-179-7.ngrok-free.app/openapi/client.json (Payments). Перед подтверждением клиент загружает актуальный заказ и показывает получателя, город, товары. POST /api/client/orders/{id}/confirm и /payment передают { revision } без округления int64. Ответ обновляет карточку; checkoutUrl открывается отдельным нажатием только по HTTPS. creating и requiresReview блокируют повторную подготовку. После ошибки требуется GET и повторная проверка данных. Возврат в приложение и кнопка обновления читают GET заказа; URL возврата не доказывает оплату. Реальная оплата не выполнялась.

## Чат, получение и ссылки (23.10.2026)

- GET/POST /api/client/orders/{id}/chat/messages, PUT /chat/read подключены. Курсоры int64 сохраняются строками; дубли страниц объединяются. Polling 4 с, при скрытом документе запросы приостанавливаются. Чтение отмечается IntersectionObserver только при видимости сообщения, открытом приложении и без перекрывающей шторки. Отправка с Idempotency-Key сохраняет ключ при неоднозначной ошибке. Реальных сообщений при проверке не отправляли.
- PUT /api/client/orders/{id}/delivery: офис Иваново либо pickupCode из официального виджета СДЭК; используется актуальная revision. Подтверждение оплаты блокируется при requiresDeliverySelection=true. После сохранения используется ответ сервера с новой revision. Карта использует публичный /api/shipping/cdek/widget; адрес читается отдельным защищённым GET /api/shipping/cdek/pickup-points/{code}. Настройка: docs/cdek-integration.md.
- POST /api/auth/client/telegram получает только исходный initData. order_/checkout_ не разбираются из неподписанных URL клиентом: сервер возвращает orderId, после загрузки профиля приложение открывает /orders/{orderId}. Успех оплаты не выводится из ссылки.
- Изолированный стенд: case=flow-link-order, flow-link-checkout, flow-closed. 35 unit/contract tests passed; браузер проверяет переход, офис/ПВЗ, отправку тестового сообщения и исчезновение счётчика после чтения; горизонтального overflow нет при 320/360/390/430. Тесты стенда не доказывают реальный Telegram initData, CORS PUT или доставку Platega.

Проверка CORS 23.10.2026: OPTIONS на /api/client/orders/{id}/delivery с Origin https://mnl1lphw-3001.use.devtunnels.ms и Access-Control-Request-Method PUT вернул 204 без Access-Control-Allow-Origin/Methods/Headers. Для живой интеграции требуется разрешить origin и PUT (Authorization, Content-Type, ngrok-skip-browser-warning; для POST чата также Idempotency-Key). Настройку сервера не изменяли.

## Исправления по аудиту (23.10.2026)

Черновики чата и неопределённые попытки отправки сохраняются в памяти Pinia по orderId между переходами, очищаются при смене/завершении сессии. После успешной отправки очищается только тот же черновик. История запрашивается по одной странице (50); при hasMore пользователь явно загружает следующую страницу, автоматическое обновление возобновляется после достижения конца. Получение самых новых сообщений сразу требует дополнительного серверного контракта (сейчас after задаёт прямой курсор).

Блоки профиля имеют независимые запросы, ошибки и повторную загрузку. Недоступные имя, настройки и ручная привязка показаны информационно. Все стандартные команды dev/dev:api/preview и devServer используют порт 3001. Пульт на 3000 не изменяли.

Для клиентов без заказов предусмотрен NUXT_PUBLIC_SUPPORT_URL: официальный HTTPS-контакт, согласованный владельцем. До получения контакта нет кнопки, обещающей несуществующий общий чат; показано объяснение персональной ссылки заказа. Необходимо предоставить официальный URL для завершения сценария связи без заказа.
