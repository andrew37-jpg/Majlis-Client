export function configurationError(baseUrl, messenger = "telegram") {
  if (!["telegram", "max"].includes(messenger))
    return "Не настроен мессенджер приложения.";
  if (!baseUrl) return "Сервис пока не подключён. Адрес API не настроен.";
  try {
    const u = new URL(baseUrl);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.pathname === "/" &&
      !u.search &&
      !u.hash
    )
      return "";
  } catch {}
  return "Сервис пока недоступен: проверьте HTTPS-адрес API в настройках приложения.";
}
