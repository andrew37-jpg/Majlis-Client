# GitHub Actions: проверка, сборка и staging

Репозиторий: [korytovaf/majlis.client](https://github.com/korytovaf/majlis.client).
Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

На push в любую ветку и pull request выполняются `npm ci`, `npm run typecheck`,
`npm test` и сборка production Docker-образа для `linux/amd64`.
Ручной запуск через Actions → MAJLIS client → Run workflow выполняет те же проверки.
Для появления ручного запуска workflow должен находиться в default branch репозитория.

Только push или ручной запуск на `dev` публикует образ в
`ghcr.io/korytovaf/majlis.client`. В тег входят commit SHA, run ID и run attempt.
Публикация использует временный `GITHUB_TOKEN` с `packages: write`.
Деплою передаётся неизменяемый `image@sha256:...`, а не тег `latest`.

Деплой выполняется только при repository variable `STAGING_DEPLOY_ENABLED=true`.
Пока переменная отсутствует или имеет другое значение, проверки и сборка работают,
но задание деплоя пропускается. Публикация образа на `dev` не зависит от этого флага.
В pull request нет публикации образа и доступа к секретам staging.

## Перед первым деплоем

1. Загрузите изменения в GitHub отдельным согласованным push. Локальная настройка
   remote сама по себе не создаёт файлы и workflow на GitHub.
2. Защитите `dev` и настройте необходимые проверки pull request.
3. Создайте GitHub Environment `staging`, разрешите деплой только из `dev`;
   при необходимости назначьте обязательное подтверждение деплоя.
4. Проверьте существующий Swarm-стек: API должен быть развёрнут с Nginx Config
   `majlis_nginx_https_v3`. Скрипт деплоя manager также должен поддерживать Config `v3`.
5. Настройте чтение приватного GHCR-образа на VPS для пользователя `deploy` и
   в Portainer → Registries. Для внешнего сервера нужен GitHub PAT (classic)
   с `read:packages` и доступом к пакету. Не используйте временный токен Actions
   как постоянные учётные данные VPS. Сохраните доступ к образам остальных сервисов стека.
6. Добавьте переменные и секреты ниже. После проверки настроек установите
   repository variable `STAGING_DEPLOY_ENABLED=true` и запустите workflow на `dev`.

## Переменные и секреты GitHub

Settings → Secrets and variables → Actions — переменные репозитория.
Settings → Environments → staging — переменные и секреты окружения.
Флаг включения должен быть переменной **репозитория**, поскольку он проверяется
до старта задания с environment `staging`.

| Имя | Где задать | Значение |
| --- | --- | --- |
| `STAGING_DEPLOY_ENABLED` | Repository variable | `true` только после подготовки сервера; иначе не задавать или `false` |
| `STAGING_HOST` | staging variable | Адрес существующего VPS |
| `STAGING_USER` | staging variable | Пользователь SSH с правами деплоя, например `deploy` |
| `STAGING_ROOT` | staging variable, необязательно | По умолчанию `/opt/majlis` |
| `STAGING_SSH_PORT` | staging variable, необязательно | По умолчанию `22` |
| `SSH_PRIVATE_KEY` | staging secret | Полное многострочное содержимое отдельного ключа CI для VPS |
| `SSH_KNOWN_HOSTS` | staging secret | Проверенные строки host key VPS в формате `known_hosts` |
| `PORTAINER_API_KEY` | staging secret | Существующий токен с доступом к стеку `majlis` |

`SSH_PRIVATE_KEY` и `SSH_KNOWN_HOSTS` содержат текст, не пути к файлам.
Скрипт создаёт временные файлы с правами `600` и удаляет их при завершении.
Личный SSH-ключ разработчика для GitHub не требуется передавать в workflow.
`GITHUB_TOKEN` создаётся GitHub автоматически. `CLIENT_IMAGE` приходит из build.

## Существующее приложение и Portainer

CI обновляет сервис `client` в существующем Swarm-стеке `majlis` через SSH и Portainer.
Сохраняются API, manager, тома, сертификаты и переменные остальных сервисов.

| Имя | Значение |
| --- | --- |
| `CLIENT_DOMAIN` | Уже настроенный `client.inside-test.ru` |
| `CLIENT_API_BASE_URL` | По умолчанию `https://client.inside-test.ru`, без `/api` |
| `CLIENT_IMAGE` | Workflow обновляет автоматически по digest |

В контейнер передаётся `NUXT_PUBLIC_API_BASE_URL`; значение применяется при запуске
Node без пересборки образа. Nginx направляет `/api/` в API, остальные запросы —
в `majlis-client:8080`. Порт client наружу не публикуется.
Бот-токены и пароли во frontend не передаются.

Образ сохраняет текущий Dockerfile и выбирает Telegram SDK при сборке
(`NUXT_PUBLIC_MESSENGER=telegram`). Для MAX требуется отдельная сборка.
Финальный образ содержит Node и `.output`, работает без root.
Версии зависимостей приложения и виджета СДЭК при переносе CI не меняются.

## Очередь, защита от устаревшего запуска и откат

Workflow на `dev` и задание staging используют `concurrency` без отмены выполняемого
деплоя. Перед подключением к VPS скрипт сравнивает `GITHUB_SHA` с текущим `origin/dev`;
устаревший запуск пропускается. На сервере сохраняется общий lock `/opt/majlis/.deploy.lock`.
Отдельный маркер `.last-client-github-run` хранит `GITHUB_RUN_NUMBER` этого workflow:
счётчик прежней CI-системы не сравнивается со счётчиком Actions.
При переносе workflow в другой репозиторий или сбросе его нумерации нужна отдельная
проверка этого маркера; автоматически удалять его нельзя.

Релизы: `/opt/majlis/releases/client-gh-<run-id>-<attempt>-<commit>`.
Повторный запуск получает отдельный каталог. Скрипт сохраняет текущие настройки
Portainer, проверяет Swarm и HTTPS, при ошибке выполняет существующий откат.
Запрос записи Portainer после обрыва не повторяется: проверяются сохранённые настройки.
Миграции БД и очистка резервных копий не выполняются.

## Проверки перед публикацией

```sh
npm run typecheck
npm test
npm run build
bash -n scripts/ci-deploy-staging.sh
docker build --platform linux/amd64 -t majlis-client:check .
```

На VPS после согласованного деплоя:

```sh
docker service ls
docker service ps --no-trunc majlis_client
docker service logs --tail 80 majlis_client
curl --fail https://client.inside-test.ru/health/ready
```

Затем откройте Mini App через тестового Telegram-бота и проверьте авторизацию и заказы.
Успешные локальные тесты не подтверждают наличие секретов, доступ GHCR, работу VPS
или выполнение GitHub Actions; это проверяется отдельно.

Для карты СДЭК сохранён `CLIENT_YANDEX_MAPS_KEY` в окружении стека, передаваемый как
`NUXT_PUBLIC_YANDEX_MAPS_KEY`. См. [интеграцию СДЭК](cdek-integration.md).

Основание настройки: [синтаксис GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax),
[аутентификация GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

## Персональный переход из Авито

Публичная страница: `https://<CLIENT_DOMAIN>/open-order?startapp=order_<токен>`.
Она не использует SessionGate и обычный layout, не запускает авторизацию и не
отправляет токен в API. Telegram получает полное значение `startapp` без изменения.
В Mini App сохраняется существующий вход: исходная подписанная строка SDK `initData`
отправляется в `POST /api/auth/client/telegram`, затем открывается серверный `orderId`.

В локальном `.env` и в **переменных существующего стека Portainer** задайте:

```dotenv
NUXT_PUBLIC_TELEGRAM_CLIENT_BOT_USERNAME=majlis_client_dev_bot
```

Это публичный username без `@`, пробелов и полного URL, не секретный bot token.
`deploy/client.json` передаёт эту переменную в окружение Node. Для staging при пустом
или отсутствующем значении используется `majlis_client_dev_bot`; явно заданный username
имеет приоритет. Для другого окружения обязательно задайте его собственного бота.
В компоненте адрес не задан: при отсутствии или неверном значении runtime-настройки
страница показывает недоступность перехода.
Для обычного запуска `.output/server/index.mjs` передайте переменную в окружении процесса.
Изменение runtime-настройки требует перезапуска сервиса, но не пересборки образа.

В BotFather у `majlis_client_dev_bot` должна быть настроена **Main Mini App** с URL входа
в пользовательское приложение (не `/open-order`). Тогда работает адрес
`https://t.me/majlis_client_dev_bot?startapp=order_<токен>`.
Если настроено только именованное приложение, Telegram требует `/appname` в ссылке;
этот другой формат здесь не включён. Username `majlis_client_dev_bot` указан владельцем
2026-11-05. Наличие Main Mini App именно у этого бота и переход на устройстве
требуют отдельной проверки; подтверждение для прежнего бота к нему не относится.
Основание: [Main Mini App](https://core.telegram.org/bots/webapps#launching-the-main-mini-app),
[именованные приложения](https://core.telegram.org/bots/webapps#direct-link-mini-apps),
[синтаксис username](https://core.telegram.org/method/bots.checkUsername).

Сохранённый `openapi.json` описывает `order_…`, но не длину/алфавит токена.
Клиент проверяет только одиночный строковый параметр с префиксом и непустым остатком;
не обрезает, не декодирует повторно и не нормализует токен. Срок, отзыв, привязка и
права остаются серверной проверкой. Генерация персональных ссылок — зависимость от backend.

Автопереход выполняется один раз на запись истории, кнопка доступна для повторения.
Для защиты от повторного перехода в state текущей записи истории добавляется только
булев флаг; токен дополнительно не копируется в localStorage/sessionStorage.
Для страницы установлены `Referrer-Policy: no-referrer`, `Cache-Control: no-store`
и запрет индексации; аналитика не подключается. На внешнем Nginx/прокси необходимо
исключить query string `/open-order` из access-логов: конфигурация этого сервера
не входит в данный репозиторий, приложение не может гарантировать её содержимое.
Проверки Telegram/Авито на устройстве и серверной привязки выполняются отдельно
на тестовом заказе; локальные тесты используют изолированные ответы и фиктивные токены.

Оформление `/open-order` согласовано 2026-11-04: тёмно-синий фон заставки,
плавное движение и мерцание частиц, логотип MAJLIS и синяя кнопка Telegram.
`SplashBackdrop.vue` содержит только оформление и не запускает вход или загрузку заказа.
При `prefers-reduced-motion: reduce` фон остаётся неподвижным. Демо-панели,
имитация Telegram, тестовые заказы и подпись «Тестовая страница» в приложение не входят.

У страницы для клиента сохраняется строгая проверка входящей персональной ссылки:
без `startapp`, с пустым или повторяющимся параметром переход не выполняется.
Отдельная демонстрация без токена открывала только Main Mini App; она не является
рабочей ссылкой на заказ и не меняет серверный сценарий привязки клиента.

Локальная проверка собранной версии, без запросов к настоящему API и Telegram:

```sh
npm run typecheck
npm run lint
npm test
npm run api:contract
npm run build
npm run test:browser -- tests/browser/open-order.spec.mjs
```

Браузерные тесты поднимают production-сборку на `127.0.0.1:5395`, подменяют
API изолированными ответами и перехватывают внешние переходы в Telegram.
Они проверяют публичность маршрута, сохранение полного `startapp`, повторную
попытку, возврат, ошибочные ссылки и настройки, мобильную вёрстку, уменьшенную
анимацию, защиту остальных страниц и передачу исходного `initData` при входе в Mini App.
Для проверки на устройстве нужны опубликованная версия, настроенная Main Mini App
и действующий токен тестового заказа, выпущенный backend.
