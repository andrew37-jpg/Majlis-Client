# Выбор ПВЗ СДЭК

Выбор доступен для любого опубликованного заказа в `awaiting_confirmation`, пока
`clientConfirmedAt=null`. Архивные заказы закрыты для изменений. Источник заказа не важен.
`requiresDeliverySelection=true` означает, что доставку нужно выбрать перед подтверждением.
При `false` выбранную доставку всё ещё можно заменить до подтверждения.

## Виджет

Подключите официальный `@cdek-it/widget@4`, задайте:

```js
{
  servicePath: `${apiBase}/api/shipping/cdek/widget`,
  apiKey: yandexMapsKey,
  from: 'Москва',
  hideDeliveryOptions: { door: true },
  forceFilters: { type: 'PVZ' },
  onChoose(mode, tariff, point) {
    if (mode === 'office') savePickup(point.code)
  }
}
```

`servicePath` — публичный обработчик без bearer; поддерживает `offices`,
`byCoordinate`, `calculate`. Лимит — 60 запросов в минуту на IP.
Ключи СДЭК frontend не получает. Для карты нужен ключ Яндекс.Карт с ограничением домена.
Расчёт тарифа не добавляет стоимость доставки к сумме оплаты заказа.

## Сохранение

С bearer-токеном клиента:

```http
PUT /api/client/orders/{id}/delivery
Content-Type: application/json
Authorization: Bearer <accessToken>

{"revision":3,"method":"cdek_pickup","pickupCode":"MSK93"}
```

Передавайте `point.code` из `onChoose`. Город, адрес и название не нужны.
Backend проверяет наличие ПВЗ и возможность выдачи через СДЭК без кеша.
Ответ `200` — актуальная карточка заказа. Сохраните новую `revision`.
Повтор того же выбора с актуальной версией не меняет версию и историю.
Для бесплатного офиса в Иваново: `{"revision":3,"method":"ivanovo_office"}`.

## Отображение адреса

```http
GET /api/shipping/cdek/pickup-points/MSK93
Authorization: Bearer <accessToken>
```

Ответ:

```json
{
  "code":"MSK93",
  "city":"Москва",
  "address":"ул. Тестовая, 1",
  "addressFull":"Москва, ул. Тестовая, 1",
  "workTime":"10:00–20:00",
  "longitude":37.6,
  "latitude":55.7
}
```

Код берите из `order.delivery.pickupCode`. Адреса в заказе нет: `city`, `address`,
`pickupName` для ПВЗ равны `null`. Чтение адреса доступно клиенту и менеджеру.
Backend кеширует данные до часа; успешное сохранение ПВЗ обновляет кеш.
Неизвестный, закрытый пункт или постамат — `404`. Покажите код и предложите новый выбор,
если заказ ещё можно изменить. При `503` покажите код и возможность повторить загрузку.

## Подтверждение и ошибки

После выбора вызовите `POST /api/client/orders/{id}/confirm` с новой `revision`.
После подтверждения изменение доставки возвращает `409`.

- `400` при сохранении: неверные поля или недоступный ПВЗ; ошибки в `errors`.
- `401/403`: требуется вход или неверный кабинет.
- `404`: заказ недоступен; для GET ПВЗ — пункт не найден или недоступен.
- `409`: перечитайте заказ; проверьте версию и возможность изменения.
- `429`: превышен лимит запросов справочника или виджета.
- `503`: СДЭК отключён или недоступен; не подтверждайте выбор как сохранённый.

На сервере нужны `CDEK_ENABLED=true`, `CDEK_CLIENT_ID`, `CDEK_CLIENT_SECRET`
и разрешённый origin frontend (`FRONTEND_ALLOWED_ORIGINS`). Для тестовой среды:
`CDEK_API_BASE_URL=https://api.edu.cdek.ru/v2/`. ПВЗ и ключи разных сред не смешивайте.
Перед запуском примените миграцию `024_cdek_pickup_code.sql` стандартной командой миграции.
