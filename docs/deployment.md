# Автодеплой client

Push в защищённую `dev` запускает сборку production-образа.
Собранный образ публикуется в GitLab Container Registry и передаётся на VPS по digest.
CI обновляет сервис `client` в существующем Swarm-стеке `majlis` через SSH и Portainer.
API, manager, тома, сертификаты и переменные остальных сервисов сохраняются.

## Перед первым запуском

1. В репозитории manager примените поддержку Nginx Config `v3` в `deploy/deploy.py`.
   Это позволит последующим деплоям manager работать после обновления Nginx.
2. Выполните деплой API с `majlis_nginx_https_v3`. Он добавляет client и сохраняет маршруты manager.
3. В проекте client защитите `dev` и включите instance runners с тегом `saas-linux-small-amd64`.
4. Проверьте доступ к registry client у Deploy Token, который используется пользователем `deploy`
   на VPS и в Portainer → Registries. Для общего стека нужен доступ ко всем его приватным образам.
5. Добавьте переменные ниже. Затем выполните push в `dev` либо запустите pipeline через интерфейс GitLab.

Пока подготовка не завершена, задайте `STAGING_DEPLOY_ENABLED=false` со scope `*`.
Сборка продолжит работать. Перед первым деплоем удалите этот флаг или задайте `true`.

## GitLab Variables

Scope `staging` или `*`; переменные и ветка `dev` — Protected.
Для секретов отключите expansion. Токен Portainer — Masked/Hidden.

| Имя | Тип | Значение |
| --- | --- | --- |
| `SSH_PRIVATE_KEY` | File | Ключ CI, наследуется из группы |
| `SSH_KNOWN_HOSTS` | File | Проверенный host key VPS, наследуется из группы |
| `STAGING_HOST` | Variable | `72.56.28.209`, наследуется из группы |
| `STAGING_USER` | Variable | `deploy`, наследуется из группы |
| `PORTAINER_API_KEY` | Variable | Тот же токен с доступом к стеку `majlis` |
| `STAGING_ROOT` | Variable, необязательно | `/opt/majlis` |
| `STAGING_SSH_PORT` | Variable, необязательно | `22` |

Не дублируйте унаследованные переменные. `CLIENT_IMAGE` приходит из build по digest.
В GitLab включите Prevent outdated deployment jobs.

## Portainer Variables

| Имя | Значение |
| --- | --- |
| `CLIENT_DOMAIN` | Уже настроенный `client.inside-test.ru` |
| `CLIENT_API_BASE_URL` | По умолчанию `https://client.inside-test.ru`, без `/api` |
| `CLIENT_IMAGE` | CI обновляет автоматически |

В контейнер передаётся `NUXT_PUBLIC_API_BASE_URL`. Значение применяется при запуске Node-сервера,
без пересборки образа. Nginx отправляет `/api/` в API, остальные запросы — в `majlis-client:8080`.
Порт client наружу не публикуется. Бот-токены и пароли во frontend не передаются.

Этот образ собран для Telegram: SDK выбирается при сборке, `NUXT_PUBLIC_MESSENGER=telegram`.
Для MAX нужен отдельный образ с соответствующим SDK. Изменение только runtime-переменной недостаточно.
Приложение требует подписанный initData мессенджера. После деплоя проверяется readiness.

## Обновление и откат

Runner собирает linux/amd64-образ. Docker CLI/DinD используют версию `28.5.2`, TLS и MTU 1360.
Pipeline выполняет сборку, публикацию и деплой. Тесты приложения и их настройки
поддерживает фронтенд-команда; этот pipeline тесты не запускает.
Финальный образ содержит только Node и `.output`, работает без root.

Все три проекта используют `/opt/majlis/.deploy.lock`. У client отдельный маркер `.last-client-pipeline`.
Скрипт заменяет только свой сервис, сохраняет файл и переменные Portainer, проверяет Swarm и HTTPS.
При ошибке восстанавливает предыдущий стек и образ. При неудаче первого запуска удаляет только новый client.
Миграции БД и очистка резервных копий при деплое client не выполняются.
Запрос записи Portainer не повторяется после обрыва; скрипт проверяет сохранённые настройки.
Стек со статусом Error не переобновляется автоматически.

Релизы: `/opt/majlis/releases/client-<pipeline>-<job>-<commit>`.

## Проверка

```sh
docker build --platform linux/amd64 -t majlis-client:check .
```

На VPS:

```sh
docker service ls
docker service ps --no-trunc majlis_client
docker service logs --tail 80 majlis_client
curl --fail https://client.inside-test.ru/health/ready
```

После деплоя откройте Mini App через тестового Telegram-бота и проверьте авторизацию и загрузку заказов.

### Карта СДЭК

Для карты задайте `CLIENT_YANDEX_MAPS_KEY` в окружении стека. Он передаётся как `NUXT_PUBLIC_YANDEX_MAPS_KEY` при запуске Nuxt. Это публичный ключ Яндекс.Карт («JavaScript API и HTTP Геокодер»); ограничьте HTTP Referrer доменами frontend. Секреты СДЭК остаются на API. См. [интеграцию СДЭК](cdek-integration.md).
