import pro18 from "../fixtures/catalog-reference/pro18.png?url";
import duo from "../fixtures/catalog-reference/duo.png?url";
import air from "../fixtures/catalog-reference/air.png?url";
import pro17 from "../fixtures/catalog-reference/pro17.png?url";
import iphone17 from "../fixtures/catalog-reference/iphone17.png?url";
import e from "../fixtures/catalog-reference/17e.png?url";
import detail from "../fixtures/catalog-reference/detail.png?url";
const colors = [
  { name: "Глубокий синий", hex: "#3d4e6d" },
  { name: "Оранжевый", hex: "#dd772a" },
  { name: "Серебристый", hex: "#e7e7e9" },
];
export const items = [
  ["18pro", "iPhone 18 Pro", 149900, pro18, "iPhone 18 Pro", true],
  ["18max", "iPhone 18 Pro Max", 164900, pro18, "iPhone 18 Pro", true],
  ["duo", "iPhone Duo", 249900, duo, "iPhone Duo", true],
  ["air", "iPhone Air", 119900, air, "iPhone Air"],
  ["17pro", "iPhone 17 Pro", 129900, pro17, "iPhone 17 Pro"],
  ["17max", "iPhone 17 Pro Max", 144900, pro17, "iPhone 17 Pro"],
  ["17", "iPhone 17", 89900, iphone17, "iPhone 17"],
  ["17e", "iPhone 17e", 69900, e, "iPhone 17e"],
].map(([id, name, price, image, family, isNew]) => ({
  id,
  name,
  price,
  image,
  family,
  isNew,
  delivery: isNew ? "20–26 ноя" : "12–18 ноября",
  size: name.includes("Max") ? "6,9″" : "6,3″",
  description: "Новый, запечатан · версия США · eSIM",
  colors:
    id.startsWith("17p") || id === "17max"
      ? colors
      : [
          { name: "Бордовый", hex: "#743443" },
          { name: "Тёмный", hex: "#35363c" },
          { name: "Белый", hex: "#e4e5e6" },
          { name: "Светлый", hex: "#c1d2da" },
        ],
  memories: [
    { label: "256 ГБ", price },
    { label: "512 ГБ", price: price + 20000 },
    { label: "1 ТБ", price: price + 40000 },
  ],
  photos: id === "17pro" ? [detail, pro17] : [image],
  details: {
    "В коробке": "Комплектацию уточнит менеджер перед выкупом.",
    "Гарантия и проверка": "Условия гарантии и проверки уточнит менеджер.",
    Характеристики:
      name +
      " · версия США · eSIM. Выбранные память и цвет указаны в карточке.",
  },
}));
export const accessories = [
  {
    id: "case",
    name: "Чехол MagSafe",
    price: 5500,
    icon: "case",
    description:
      "Чехол с магнитами MagSafe: держит беспроводную зарядку и кошелёк, защищает углы и камеру.",
  },
  {
    id: "glass",
    name: "Защитное стекло",
    price: 1500,
    icon: "glass",
    description: "Защитное стекло для экрана выбранного iPhone.",
  },
  {
    id: "adapter",
    name: "Адаптер 20 Вт",
    price: 2900,
    icon: "plug",
    description: "Адаптер питания 20 Вт.",
  },
];
export const initialCart = [
  {
    key: "17pro:256 ГБ:Глубокий синий",
    productId: "17pro",
    name: "iPhone 17 Pro",
    subtitle: "256 ГБ · Глубокий синий",
    price: 129900,
    image: pro17,
    quantity: 1,
    delivery: "12–18 ноября",
  },
  {
    key: "case",
    name: "Чехол MagSafe",
    subtitle: "аксессуар",
    price: 5500,
    icon: "case",
    quantity: 1,
  },
];
