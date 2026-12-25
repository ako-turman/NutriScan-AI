export type Product = {
  id: string;
  name: string;
  barcode: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
};

// Демонстрационные данные, не база реальных товаров.
// Штрихкоды используются только для проверки поиска.
export const products: Product[] = [
  {
    id: 'oatmeal',
    name:'Йогурт натуральный',
    barcode: 'demo001',
    calories: 370,
    protein: 13,
    fat: 7,
    carbs: 63,
  },
  {
    id: 'yogurt',
    name: 'Йогурт натуральный',
    barcode: 'demo002',
    calories: 60,
    protein: 4,
    fat: 2,
    carbs: 6.5,
  },
  {
    id: 'apple',
    name: 'Яблоко',
    barcode: 'demo003',
    calories: 52,
    protein: 0.3,
    fat: 0.2,
    carbs: 14,
  },
];
