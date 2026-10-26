// A command response is not proof of the state shown after a payment operation.
// Re-read the order; never open another payment attempt automatically.
export async function runPaymentCommand(
  service,
  command,
  id,
  revision,
  signal,
) {
  if (!["confirmOrder", "preparePayment"].includes(command))
    throw new Error("Неизвестная операция оплаты.");
  await service[command](id, revision, signal);
  const order = await service.order(id, signal);
  if (!order || order.id !== id)
    throw new Error("Сервер вернул другой заказ. Обновите данные.");
  return order;
}
