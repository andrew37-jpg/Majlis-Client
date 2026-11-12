# MAJLIS — Nuxt SPA

Текущий пакет клиентских референсов: [`design/majlis-client-2026-10-25`](design/majlis-client-2026-10-25). Сценарии: `05_CLIENT_FLOWS.md`. [Отчёт и границы реализации](docs/reference-implementation/REPORT.md), [матрица физических экранов](docs/reference-implementation/SCREEN_MATRIX.md), [API-пробелы](docs/reference-implementation/API_GAPS.md). Старые отчёты не заменяют этот статус.

Nuxt 4.6.4, TypeScript, Pinia; `ssr: false`, файловые маршруты `app/pages`, общий layout `app/layouts/default.vue`.

## Репозиторий и GitHub Actions

Исходники: [korytovaf/majlis.client](https://github.com/korytovaf/majlis.client).
SSH-адрес `origin`: `git@github.com:korytovaf/majlis.client.git`.

```sh
git clone git@github.com:korytovaf/majlis.client.git
cd majlis.client
```

Workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) проверяет типы,
запускает тесты и собирает production Docker-образ. На `dev` образ публикуется
в GHCR. Деплой включается отдельно через `STAGING_DEPLOY_ENABLED=true` после
настройки окружения `staging`; [инструкция](docs/deployment.md).
Смена remote не отправляет локальные коммиты и незакоммиченные файлы на GitHub.

## Запуск

```sh
nvm install
nvm use
node --version
npm ci --engine-strict
# При первом подключении: скопируйте .env.example в .env, не перезаписывая существующий .env.
npm run dev
```

http://localhost:3001. В WebStorm используйте **MAJLIS Nuxt**. Node 22.22.3 указан в `.nvmrc` и используется CI. Команды `nvm` требуют установленного менеджера версий nvm; без него установите Node 22.22.3 подходящим для вашей системы способом. В WebStorm сохранён локальный интерпретатор `node_modules/node/bin/node`. Локальный пакет `node` не меняет версию Node.js в терминале: перед установкой проверяйте `node --version`. Если зависимости уже установлены, текущий терминал можно переключить без глобальной установки: `export PATH="$PWD/node_modules/node/bin:$PATH"`. Проектная `.npmrc` включает `engine-strict`; в CI и Docker эта проверка также явно включена флагом. Неподдерживаемая версия останавливает установку. Docker сохраняет отдельно закреплённый образ Node 24; его совместимость проверяется через engines при установке зависимостей.

Деморежима нет. Без API приложение показывает отсутствие конфигурации; без подписанного initData — просьбу открыть соответствующего бота. Ошибки не подменяются фикстурами.

Единый файл локальной конфигурации — `.env`, образец — `.env.example`. `NUXT_PUBLIC_DATA_MODE` больше не используется. `.env.local`, `.env.api.local` не читаются командами проекта; сохранённые локальные файлы не удалялись. `.env.demo` и `.env.api.example` оставлены только с уведомлением об устаревании. Совместимые `dev:api`/`build:api` — псевдонимы обычных команд, используют ту же `.env`.

## Проверка и сборка

```sh
npm test
npm run build
npm run generate
```

`build` создаёт `.output`: запуск `node .output/server/index.mjs` (PORT=3001). SSR выключен, Node отдаёт оболочку SPA.
`generate` создаёт статические файлы `.output/public`. HTTPS-хостинг должен возвращать `index.html` для вложенных маршрутов (или использовать `200.html` по правилам хостинга).
После изменения публичных настроек пересоберите статическое приложение. Мессенджер выбирается при сборке, загружается только его SDK.

## Интеграция

- `BACKEND_CONNECT.md`: окружение, авторизация, CORS и совместная проверка.
- `BACKEND_HANDOFF.md`: экран → данные → API → статус реализации.
- `API_GAPS.md`: отсутствующие возможности и вопросы.
- `VERIFICATION.md`: реально выполненные проверки и ограничения.
- `openapi.json`: сохранённый клиентский контракт; обновление только через явный `npm run api:sync -- --write`.

`app/pages` сохраняет файловые маршруты; `SessionGate` допускает содержимое из `app/components/screens` только после серверной авторизации.

`app/plugins/api.client.ts` создаёт единственный API-клиент. Токен только в памяти, DTO адаптируются отдельно. Тестовые фикстуры находятся исключительно в `tests`, рабочие страницы их не импортируют.

## Тестовый VPS

[Автодеплой из dev в общий стек majlis](docs/deployment.md).
Production-образ запускает Node-сервер Nuxt. Адрес API задаётся в Portainer при запуске.

Поддержка клиентов без заказов: NUXT_PUBLIC_SUPPORT_URL - официальный HTTPS-контакт менеджера. Если не задан, интерфейс объясняет вход по ссылке заказа без ложного перехода в общий чат.

## Подготовка интеграции в WebStorm

См. `WEBSTORM_START.md`. Read-only проверка текущего API: `npm run check:backend -- https://ваш-frontend-origin`. Рабочее оформление не импортирует прототипы из `tests/prototype` и не подменяет серверные данные.

## Локальная подготовка 24.10.2026

`npm run verify` генерирует типы DTO, проверяет сохранённый контракт, запускает unit-тесты и сборку.
`npm run api:sync` читает опубликованный контракт без записи; `npm run api:sync -- --write` принимает новую версию.
`npm run check:backend -- https://ваш-frontend-origin` проверяет доступность и CORS без авторизации и операций заказа.

Раздел «Чаты» открывает переписку по server orderId. Фото показываются только при наличии URL сервера; неизвестные поля не заполняются демонстрационными значениями.

Полный сценарий ещё не принят: в сохранённом openapi.json описаны категории, список и карточка товара; корзина и ряд мутаций всё ещё требуют серверного контракта. БД и интеграция Авито на сервере не проверены. См. [план приёмки](docs/LIVE_ACCEPTANCE.md) и [сводку поставки](INTEGRATION_STATUS.md).

## TypeScript

Прикладной код переведён на TypeScript. Проверка: `npm run typecheck`; полный прогон: `npm run verify`. Используйте Node 22.22.3 из `.nvmrc`. Исторические отчёты и скриншоты проверок архивированы вне проекта; результаты новых проверок следует фиксировать отдельно.
