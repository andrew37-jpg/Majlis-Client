import { isRecord } from "../../utils/errors";
// Published operations only. A database table is not a client API contract.
export const featureRequirements: Record<string, [string,string][]> = {
  catalog: [
    ["get", "/api/client/categories"],
    ["get", "/api/client/products"],
    ["get", "/api/client/products/{id}"],
  ],
  media: [
    ["get", "/api/media/images/{id}/content"],
    ["get", "/api/media/images/{id}/url"],
  ],
  auth: [
    ["post", "/api/auth/{audience}/{provider}"],
    ["get", "/api/auth/me"],
    ["post", "/api/auth/logout"],
  ],
  profile: [["get", "/api/client/profile"]],
  orders: [
    ["get", "/api/client/orders"],
    ["get", "/api/client/orders/{id}"],
    ["get", "/api/client/orders/summary"],
    ["get", "/api/client/orders/{id}/tracking"],
  ],
  payment: [
    ["post", "/api/client/orders/{id}/confirm"],
    ["post", "/api/client/orders/{id}/payment"],
  ],
  delivery: [["put", "/api/client/orders/{id}/delivery"]],
  shipping: [
    ["get", "/api/shipping/cdek/pickup-points/{code}"],
    ["get", "/api/shipping/cdek/widget"],
    ["post", "/api/shipping/cdek/widget"],
  ],
  chat: [
    ["get", "/api/client/orders/{id}/chat/messages"],
    ["post", "/api/client/orders/{id}/chat/messages"],
    ["put", "/api/client/orders/{id}/chat/read"],
  ],
  accounts: [
    ["get", "/api/client/accounts"],
    ["post", "/api/client/account-links"],
    ["post", "/api/client/account-links/accept"],
    ["get", "/api/client/account-links/{id}"],
    ["post", "/api/client/account-links/{id}/confirm"],
    ["post", "/api/client/account-links/{id}/cancel"],
  ],
  requests: [
    ["post", "/api/client/orders/{id}/requests"],
    ["get", "/api/client/orders/{id}/requests"],
  ],
};
// No route names or DTOs are guessed for operations not present in the saved contract.
export const unpublishedFeatures = {
  cart: "Корзина: чтение, позиции, количество, оформление",
  accessories: "Аксессуары: совместимость и изменение состава заказа",
  recipient: "Сохранение получателя с контролем revision",
  sharedPayment: "Подготовка защищённой ссылки оплаты другим человеком",
  preferences: "Сохранение уведомлений и привязка заказа по коду",
  manager: "Создание и правка заказов, шаблоны, этапы и нормы менеджера",
  generalChat: "Общий чат с менеджером без orderId",
};
export function inspectContract(doc: unknown) {
  if (!isRecord(doc) || !doc.openapi || !isRecord(doc.paths))
    throw new Error("Некорректный OpenAPI.");
  const paths = doc.paths;
  const operation = (path: string, method: string) => isRecord(paths[path]) ? paths[path][method] : undefined;
  const features = Object.fromEntries(
    Object.entries(featureRequirements).map(([key, ops]) => [
      key,
      {
        supported: ops.every(([method, path]) =>
          Boolean(operation(path, method)),
        ),
        missing: ops
          .filter(([method, path]) => !operation(path, method))
          .map(([method, path]) => method.toUpperCase() + " " + path),
      },
    ]),
  );
  return {
    features,
    requiresPublishedContract: { ...unpublishedFeatures },
    fullySpecified: false,
  };
}
