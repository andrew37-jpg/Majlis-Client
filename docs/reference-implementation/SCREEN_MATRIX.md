# Трассировка физических экранов

В пакете 98 клиентских PNG и 58 логических ID. Подсчёт: фильтр role=client в screens.json; уникальные logicalId. Каждый вариант сохранён отдельно.

Ни одна строка не означает полное визуальное совпадение. Снимки репрезентативных состояний — в отчёте; подробные действия/DTO/границы — SCREEN_MATRIX.json.

| ID | Logical ID | Компонент / состояние | Граница | Визуальная проверка |
|---|---|---|---|---|
| C-01-01 | home1 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-02 | home2 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-03 | home3 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-04 | home4 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-05 | home5 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-06 | home6 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-07 | home7 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-01-08 | home8 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-01 | corder1 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-02 | corder2 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-03 | corder3 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-04 | corder4 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-05 | corder5 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-06 | corder6 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-07 | corder7 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-02-08 | corder8 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-03-01 | catalog1 | CatalogScreen.vue · /catalog | blocked or alternate flow | Точное совпадение не подтверждено |
| C-03-02 | catalog2 | CatalogScreen.vue · /catalog | blocked or alternate flow | Точное совпадение не подтверждено |
| C-03-03 | catalog3 | CatalogScreen.vue · /catalog | blocked or alternate flow | Точное совпадение не подтверждено |
| C-03-04 | product | CatalogScreen.vue · /catalog | blocked or alternate flow | Точное совпадение не подтверждено |
| C-03-05 | cart | CatalogScreen.vue · /catalog | blocked or alternate flow | Точное совпадение не подтверждено |
| C-03-06 | cartempty | CatalogScreen.vue · /catalog | blocked or alternate flow | Точное совпадение не подтверждено |
| C-04-01 | avito1 | CheckoutScreen.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-02 | avito2 | CheckoutScreen.vue · no runtime accessory mutation | blocked or alternate flow | Точное совпадение не подтверждено |
| C-04-03 | pickup1 | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-04 | pickup2 | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-05 | pickup3 | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-06 | avproduct | CheckoutScreen.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-07 | cquestion | QuestionForm.vue / SheetHost.vue correction · checkout question / /chats?order=:id | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-08 | checking | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-09 | avdone | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-10 | accessory | CheckoutScreen.vue · no runtime accessory mutation | blocked or alternate flow | Точное совпадение не подтверждено |
| C-04-11 | recipient | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | blocked or alternate flow | Точное совпадение не подтверждено |
| C-04-12 | recipienterror | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | blocked or alternate flow | Точное совпадение не подтверждено |
| C-04-13 | after | SheetHost.vue + CheckoutScreen.vue · about / after / terms sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-14 | terms | SheetHost.vue + CheckoutScreen.vue · about / after / terms sheet | blocked or alternate flow | Точное совпадение не подтверждено |
| C-04-15 | pay | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-04-16 | share | CheckoutScreen.vue payfor sheet · checkout → payfor | blocked or alternate flow | Точное совпадение не подтверждено |
| C-05-01 | paid | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-05-02 | failed | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-05-03 | bound | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-05-04 | expired | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-05-05 | notfound | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-05-06 | profile | ProfileScreen.vue · /profile | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-06-01 | chats | ChatsScreen.vue · /chats | blocked or alternate flow | Точное совпадение не подтверждено |
| C-06-02 | cchat1 | ChatsScreen.vue + OrderChat.vue · /chats?order=:id | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-06-03 | cchat2 | ChatsScreen.vue + OrderChat.vue · /chats?order=:id | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-06-04 | cchat3 | ChatsScreen.vue · /chats | blocked or alternate flow | Точное совпадение не подтверждено |
| C-06-05 | profiledone | ProfileScreen.vue · /profile | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-07-01 | pay | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-07-02 | composition | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-07-03 | correction | QuestionForm.vue / SheetHost.vue correction · checkout question / /chats?order=:id | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-07-04 | bind | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-07-05 | how | SheetHost.vue + CheckoutScreen.vue · about / after / terms sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-07-06 | calendar | ProfileScreen.vue + SheetHost.vue + calendar.js · /profile → calendar sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-08-01 | splash | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-08-02 | loading | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-08-03 | offline | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-08-04 | toasts | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-01 | home1 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-02 | home2 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-03 | home3 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-04 | home4 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-05 | home5 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-06 | home6 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-07 | home7 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-09-08 | home8 | HomeScreen.vue · / | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-01 | corder1 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-02 | corder2 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-03 | corder3 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-04 | corder4 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-05 | corder5 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-06 | corder6 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-07 | corder7 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-10-08 | corder8 | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-11-01 | avito1 | CheckoutScreen.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-11-02 | avito2 | CheckoutScreen.vue · no runtime accessory mutation | blocked or alternate flow | Точное совпадение не подтверждено |
| C-11-03 | pickup1 | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-11-04 | pickup2 | CheckoutScreen.vue + DeliverySelector.vue · checkout pickup / delivery sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-11-05 | avproduct | CheckoutScreen.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-11-06 | cquestion | QuestionForm.vue / SheetHost.vue correction · checkout question / /chats?order=:id | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-11-07 | share | CheckoutScreen.vue payfor sheet · checkout → payfor | blocked or alternate flow | Точное совпадение не подтверждено |
| C-11-08 | avdone | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-12-01 | paid | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-12-02 | failed | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-12-03 | bound | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-12-04 | expired | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-12-05 | notfound | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-12-06 | profile | ProfileScreen.vue · /profile | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-13-01 | pay | CheckoutScreen.vue + PaymentPanel.vue · /orders/:id?checkout=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-13-02 | composition | OrderScreen.vue · /orders/:id?details=1 | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-13-03 | correction | QuestionForm.vue / SheetHost.vue correction · checkout question / /chats?order=:id | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-13-04 | bind | SessionGate.vue + ResultScreen.vue + SheetHost.vue · signed start_param via auth / generic unavailable | blocked or alternate flow | Точное совпадение не подтверждено |
| C-13-05 | how | SheetHost.vue + CheckoutScreen.vue · about / after / terms sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-13-06 | calendar | ProfileScreen.vue + SheetHost.vue + calendar.js · /profile → calendar sheet | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-14-01 | loading | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-14-02 | offline | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
| C-14-03 | toasts | SessionGate.vue + ResourceState.vue + layout · current resource route | partial implementation; local shared-logic check | Точное совпадение не подтверждено |
