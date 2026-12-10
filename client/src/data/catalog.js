export const CATEGORIES = [
  { value: 'tshirts', label: 'Футболки' },
  { value: 'jeans', label: 'Джинсы' },
  { value: 'hoodies', label: 'Худи' },
  { value: 'jackets', label: 'Куртки' },
  { value: 'shoes', label: 'Обувь' }
];

export const categoryLabel = value =>
  CATEGORIES.find(c => c.value === value)?.label ?? value;

export const MAX_QUANTITY = 99;

export const ORDER_STATUSES = {
  new: 'Новый',
  paid: 'Оплачен',
  shipped: 'Отправлен',
  delivered: 'Доставлен',
  cancelled: 'Отменён'
};

const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'BYN' });
export const formatPrice = value => money.format(value);

const pluralForm = (n, [one, few, many]) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
};

export const pluralReviews = n => `${n} ${pluralForm(n, ['отзыв', 'отзыва', 'отзывов'])}`;
export const pluralProducts = n => `${n} ${pluralForm(n, ['товар', 'товара', 'товаров'])}`;
export const formatRating = value => (value ? Number(value).toFixed(1).replace('.', ',') : '—');

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '38', '39', '40', '41', '42', '43', '44'];

export const SORT_OPTIONS = [
  { value: 'popular', label: 'Популярные' },
  { value: 'rating', label: 'По рейтингу' },
  { value: 'new', label: 'Новинки' },
  { value: 'price_asc', label: 'Сначала дешевле' },
  { value: 'price_desc', label: 'Сначала дороже' }
];

export const defaultSize = sizes => (sizes.includes('M') ? 'M' : sizes[0] ?? '');