// Generated from openapi.json. Do not edit by hand.
// Contract SHA-256: 0254b5349a0358d8dd8715974021b4c8c73e56e02cc91d26e108d1d4ae11a4d5

export type AcceptLinkCommand = { "linkToken": null | string; };
export type AccountLinkView = { "id": string; "status": string; "expiresAt": string; "source": LinkedAccount; "candidate": null | LinkedAccount; };
export type CdekPickupPoint = { "code": string; "city": string; "address": string; "addressFull": string; "workTime": null | string; "longitude": number | string; "latitude": number | string; };
export type ClientCategory = { "id": string; "name": string; "description": null | string; "slug": null | string; "sortOrder": number | string; };
export type ClientCategoryPage = { "items": (ClientCategory)[]; "totalCount": number | string; "limit": number | string; "offset": number | string; "hasMore": boolean; };
export type ClientDelivery = { "carrier"?: string; "recipientName"?: null | string; "phone"?: null | string; "deliveryType"?: null | string; "city"?: null | string; "address"?: null | string; "pickupCode"?: null | string; "pickupName"?: null | string; "trackingNumber"?: null | string; "trackingUrl"?: null | string; "expectedFrom"?: null | string; "expectedTo"?: null | string; "events"?: (DeliveryEvent)[]; "shippedAt"?: null | string; "deliveredAt"?: null | string; };
export type ClientOrderCounts = { "total"?: number | string; "active"?: number | string; "completed"?: number | string; };
export type ClientOrderDetails = { "revision"?: number | string; "clientConfirmedAt"?: null | string; "requiresDeliverySelection"?: boolean; "payment"?: null | PaymentDetails; "clientComment"?: null | string; "deliveryAmount"?: number | string; "subtotal"?: number | string; "paid"?: number | string; "refunded"?: number | string; "netPaid"?: number | string; "items"?: (ClientOrderItem)[]; "delivery"?: null | ClientDelivery; "history"?: (ClientOrderEvent)[]; "schedule"?: (OrderScheduleStep)[]; "id"?: string; "number"?: null | string; "statusCode"?: null | string; "statusName"?: string; "statusDescription"?: string; "route"?: null | string; "confirmedAt"?: null | string; "isCompleted"?: boolean; "paymentStatus"?: string; "currency"?: string; "total"?: number | string; "expectedFrom"?: null | string; "expectedTo"?: null | string; "createdAt"?: string; "updatedAt"?: string; "itemCount"?: number | string; "quantityCount"?: number | string; "previewName"?: null | string; "previewPhotoKey"?: null | string; };
export type ClientOrderEvent = { "id"?: string; "createdAt"?: string; "newStatusCode"?: null | string; "statusName"?: null | string; "clientMessage"?: string; };
export type ClientOrderItem = { "productId"?: null | string; "imageId"?: null | string; "imageUrl"?: null | string; "id"?: string; "position"?: number | string; "name"?: string; "quantity"?: number | string; "unitPrice"?: number | string; "lineAmount"?: number | string; "photoKey"?: null | string; "productUrl"?: null | string; "sku"?: null | string; "attributes"?: { [key: string]: string; }; "selectedOptions"?: { [key: string]: string; }; };
export type ClientOrderStatus = { "code"?: string; "name"?: string; "isTerminal"?: boolean; "description"?: string; "route"?: string; };
export type ClientOrderSummary = { "id"?: string; "number"?: null | string; "statusCode"?: null | string; "statusName"?: string; "statusDescription"?: string; "route"?: null | string; "confirmedAt"?: null | string; "isCompleted"?: boolean; "paymentStatus"?: string; "currency"?: string; "total"?: number | string; "expectedFrom"?: null | string; "expectedTo"?: null | string; "createdAt"?: string; "updatedAt"?: string; "itemCount"?: number | string; "quantityCount"?: number | string; "previewName"?: null | string; "previewPhotoKey"?: null | string; };
export type ClientProductDetails = { "id": string; "sku": string; "name": string; "description": null | string; "unitPrice": number | string; "currency": string; "categoryId": null | string; "categoryName": null | string; "slug": null | string; "priceOnRequest": boolean; "priceLabel": null | string; "sortOrder": number | string; "options": ProductOptions; "selectableVariants": (string)[]; "attributes": { [key: string]: string; }; "images": (ProductImage)[]; };
export type ClientProductPage = { "items": (ClientProductDetails)[]; "totalCount": number | string; "limit": number | string; "offset": number | string; "hasMore": boolean; };
export type ClientProfile = { "user": SessionInfo; "accounts": (LinkedAccount)[]; };
export type ClientRequestDetails = { "id"?: string; "orderId"?: string; "orderNumber"?: null | string; "type"?: string; "message"?: string; "status"?: string; "createdAt"?: string; "resolvedAt"?: null | string; };
export type ClientTracking = { "available": boolean; "carrier": null | string; "number": null | string; "url": null | string; "events": (DeliveryEvent)[]; };
export type ConfirmLinkCommand = { "candidateIdentityId": string; };
export type CreateClientRequestCommand = { "type"?: string; "message"?: null | string; };
export type CreatedAccountLink = { "request": AccountLinkView; "linkToken": string; };
export type DeliveryEvent = { "code"?: string; "name"?: string; "occurredAt"?: string; "city"?: string; };
export type HttpValidationProblemDetails = { "type"?: null | string; "title"?: null | string; "status"?: null | number | string; "detail"?: null | string; "instance"?: null | string; "errors"?: { [key: string]: (string)[]; }; };
export type ImageLink = { "url": string; "expiresAt": string; };
export type JsonElement = unknown;
export type LinkedAccount = { "identityId"?: string; "provider"?: string; "username"?: null | string; "displayName"?: null | string; };
export type LoginResponse = { "accessToken": string; "expiresAt": string; "audience": string; "botKey": null | string; "user": LoginUser; "orderId"?: null | string; };
export type LoginUser = { "id": string; "provider": string; "providerUserId": null | number | string; "username": null | string; "displayName": null | string; "role": string; };
export type MarkOrderChatRead = { "throughSequence": number | string; };
export type MemoryOption = { "value": string; "unitPrice": number | string; };
export type MiniAppLoginRequest = { "initData": null | string; };
export type OrderChatPage = { "items": (OrderMessage)[]; "nextAfter": number | string; "hasMore": boolean; "unreadCount": number | string; "lastReadSequence": number | string; "canSend": boolean; };
export type OrderChatReadState = { "lastReadSequence": number | string; "unreadCount": number | string; };
export type OrderMessage = { "id": string; "sequence": number | string; "orderId": string; "authorId": string; "authorRole": string; "authorName": string; "text": string; "createdAt": string; "status": string; };
export type OrderRevision = { "revision": number | string; };
export type OrderScheduleStep = { "stage"?: number | string; "name"?: string; "description"?: string; "dayFrom"?: number | string; "dayTo"?: number | string; "baselineFrom"?: string; "baselineTo"?: string; "expectedFrom"?: string; "expectedTo"?: string; "startedAt"?: null | string; "completedAt"?: null | string; };
export type PaymentDetails = { "id"?: string; "status"?: string; "amount"?: number | string; "currency"?: string; "checkoutUrl"?: null | string; "expiresAt"?: null | string; "confirmedAt"?: null | string; "requiresReview"?: boolean; "failureCode"?: null | string; };
export type ProblemDetails = { "type"?: null | string; "title"?: null | string; "status"?: null | number | string; "detail"?: null | string; "instance"?: null | string; };
export type ProductImage = { "id": string; "position": number | string; "width": number | string; "height": number | string; "byteSize": number | string; "contentType": string; "contentUrl": string; "thumbnailUrl": string; };
export type ProductOptions = { "memory": (MemoryOption)[]; "color": (string)[]; };
export type SelectClientDeliveryCommand = { "revision": number | string; "method": null | string; "pickupCode"?: null | string; };
export type SendOrderMessage = { "text": null | string; "attachments"?: unknown; };
export type SessionInfo = { "id": string; "provider": string; "providerUserId": null | number | string; "audience": string; "botKey": null | string; "displayName": null | string; "username": null | string; "role": string; };

export type DocumentedApiPath = "/api/client/profile" | "/api/client/order-statuses" | "/api/shipping/cdek/pickup-points/{code}" | "/api/shipping/cdek/widget" | "/api/auth/{audience}/{provider}" | "/api/auth/me" | "/api/auth/logout" | "/api/client/orders" | "/api/client/orders/summary" | "/api/client/orders/{id}" | "/api/client/orders/{id}/delivery" | "/api/client/orders/{id}/tracking" | "/api/client/orders/{id}/confirm" | "/api/client/orders/{id}/payment" | "/api/client/accounts" | "/api/client/account-links" | "/api/client/account-links/accept" | "/api/client/account-links/{id}" | "/api/client/account-links/{id}/confirm" | "/api/client/account-links/{id}/cancel" | "/api/client/orders/{id}/requests" | "/api/client/products" | "/api/client/products/{id}" | "/api/client/categories" | "/api/client/orders/{id}/chat/messages" | "/api/client/orders/{id}/chat/read" | "/api/media/images/{id}/content" | "/api/media/images/{id}/url";
