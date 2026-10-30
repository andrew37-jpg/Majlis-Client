// Exact visual copy uses synthetic DTOs only. Never imported by app/.
const id = (n) => `a1000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export function homeReferenceFixture(name) {
  const index = Number(name.match(/^home-ref-([1-8])$/)?.[1]);
  if (!index) return null;
  const order = {
    id: id(1),
    number: "MJL-001045",
    previewName: "PlayStation 5 Pro и геймпад",
    statusCode: "departed_us",
    route: "США",
    isCompleted: false,
    paymentStatus: "paid",
    currency: "RUB",
    total: "103000",
    revision: "1",
    expectedFrom: "2026-10-18",
    expectedTo: "2026-10-21",
    createdAt: "2026-10-02T10:00:00Z",
    updatedAt: "2026-10-10T10:00:00Z",
    items: [],
    delivery: null,
  };
  if (index === 2) {
    Object.assign(order, {
      previewName: "AirPods Max",
      expectedFrom: "2026-10-19",
      expectedTo: "2026-10-22",
    });
  }
  if (index === 3)
    Object.assign(order, {
      previewName: "iPhone 16 Pro и чехол",
      number: "MJL-001058",
      statusCode: "awaiting_confirmation",
      paymentStatus: "unpaid",
      total: "118000",
      expectedFrom: "2026-11-02",
      expectedTo: "2026-11-04",
    });
  if (index === 4)
    Object.assign(order, {
      number: "MJL-001064",
      statusCode: "awaiting_payment",
      paymentStatus: "unpaid",
      clientConfirmedAt: "2026-10-26T10:00:00Z",
      payment: { status: "pending", checkoutUrl: null },
    });
  if (index === 5) {
    Object.assign(order, {
      previewName: "Dyson V15 Detect",
      statusCode: "fixture_unapproved_pickup",
      delivery: {
        carrier: "СДЭК",
        pickupName: "СДЭК Тверская",
        trackingNumber: "12345 6789 01",
        trackingUrl: "https://www.cdek.ru/ru/tracking",
        expectedFrom: "2026-10-12",
        expectedTo: "2026-10-24",
      },
    });
  }
  if (index === 6)
    Object.assign(order, {
      previewName: "GoPro HERO13 Black",
      number: "MJL-001033",
      isCompleted: true,
      statusCode: "fixture_unapproved_cancelled",
      paymentStatus: "refunded",
      updatedAt: new Date(Date.now() - 3 * 60000).toISOString(),
      refunded: "55500",
      total: "55500",
    });
  if (index === 7) {
    Object.assign(order, {
      previewName: "iPhone 16 Pro",
      expectedFrom: "2026-10-10",
      expectedTo: "2026-10-12",
    });
  }
  const stages = ["purchased_us", "received_us", "international_carrier", "departed_us", "in_transit_turkey", "arrived_istanbul", "processing_turkey", "departed_turkey", "customs", "received_moscow"];
  if (index === 2) order.statusCode = "customs";
  if (index === 7) order.statusCode = "received_moscow";
  const current = stages.indexOf(order.statusCode);
  order.statusHistory = current < 0 ? [] : stages.slice(0, current + 1).map((statusCode, i) => ({
    statusCode, changedAt: `2026-10-${String(4 + i * 2).padStart(2, "0")}T10:00:00Z`,
  }));
  let orders = index === 8 ? [] : [order];
  if (index === 7)
    orders.push(
      {
        ...order,
        id: id(2),
        previewName: "Sony A7 IV и ещё 9 товаров",
        expectedFrom: "2026-10-22",
        expectedTo: "2026-10-25",
      },
      {
        ...order,
        id: id(3),
        previewName: 'MacBook Air 15"',
        expectedFrom: "2026-10-22",
        expectedTo: "2026-10-25",
      },
      {
        ...order,
        id: id(4),
        previewName: "GoPro HERO13",
        isCompleted: true,
        delivery: { deliveredAt: "2026-10-15T12:00:00Z" },
      },
    );
  return {
    orders,
    profile: {
      user: { id: id(8), displayName: "Алексей", providerUserId: "777000099" },
      accounts: [],
    },
    summary: {
      total: orders.length,
      active: orders.filter((o) => !o.isCompleted).length,
      completed: orders.filter((o) => o.isCompleted).length,
    },
  };
}
