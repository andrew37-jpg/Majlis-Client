export const OFFICE_ADDRESS = "Иваново, ул. Зверева, д. 8";
export const REGION_NOTE =
  "В Московской области курьер доставляет до 30 км от МКАД включительно. Менеджер проверит зону по точному адресу. Если адрес дальше — доставка СДЭК.";

function normalize(value: unknown) {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/\s+/g, " ")
    : "";
}

function mentionsMoscowRegion(value: string) {
  return /(?:^|[\s,(])(?:московская\s+обл(?:асть|\.)?|московской\s+области|мо)(?=$|[\s,.)])/u.test(
    value,
  );
}

export function deliveryArea(city?: string | null, address?: string | null) {
  const locality = normalize(city);
  if (
    mentionsMoscowRegion(locality) ||
    mentionsMoscowRegion(normalize(address))
  )
    return "region";
  const parts = locality
    .split(",")
    .map((part) => part.trim().replace(/^(?:город\s+|г\.\s*|г\s+)/u, ""));
  if (parts.includes("москва")) return "moscow";
  if (parts.includes("иваново")) return "ivanovo";
  return locality ? "other" : "unknown";
}

export type DeliveryArea = ReturnType<typeof deliveryArea>;

export function invitationMethodFor(
  area: DeliveryArea,
  useRegionalCdek: boolean,
) {
  switch (area) {
    case "moscow":
      return "moscowCourier";
    case "ivanovo":
      return "pickup";
    case "other":
      return "cdek";
    case "region":
      return useRegionalCdek ? "cdek" : "";
    default:
      return "";
  }
}
