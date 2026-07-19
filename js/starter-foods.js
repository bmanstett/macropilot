/* MacroPilot — built-in starter food database.
   Values are per 100 g, sourced from USDA FoodData Central reference data
   (rounded). basis: 'raw' or 'cooked' identifies the weight basis.
   Global: window.STARTER_FOODS */
(function () {
  'use strict';

  // f(name, kcal, protein, carbs, fat, extras, units, basis)
  // extras: {fiber, satfat, sugar, sodium(mg), chol(mg), potassium(mg)}
  let n = 0;
  function f(name, kcal, protein, carbs, fat, extras, units, basis) {
    n++;
    return Object.assign({
      id: 'sf_' + String(n).padStart(3, '0'),
      name, nameLower: name.toLowerCase(),
      brand: '', source: 'verified', barcode: '',
      per100: Object.assign({ kcal, protein, carbs, fat, fiber: 0, satfat: 0, sugar: 0, addedsugar: 0, sodium: 0, chol: 0, potassium: 0, alcohol: 0 }, extras || {}),
      units: [{ name: 'g', g: 1 }, { name: 'oz', g: 28.35 }].concat(units || []),
      defaultUnit: (units && units[0]) ? units[0].name : 'g',
      defaultQty: (units && units[0]) ? 1 : 100,
      basis: basis || null,
      favorite: false, trusted: true, hidden: false,
      created: '2026-01-01T00:00:00.000Z', updated: '2026-01-01T00:00:00.000Z',
      lastUsed: null, useCount: 0
    });
  }

  window.STARTER_FOODS = [
    // Proteins
    f('Chicken breast, boneless skinless, raw', 120, 22.5, 0, 2.6, { sodium: 45, chol: 73, potassium: 334 }, [{ name: 'breast (174 g)', g: 174 }], 'raw'),
    f('Chicken breast, grilled', 165, 31, 0, 3.6, { sodium: 74, chol: 85, potassium: 256 }, [{ name: 'breast (120 g)', g: 120 }], 'cooked'),
    f('Chicken thigh, skinless, cooked', 179, 24.6, 0, 8.2, { satfat: 2.3, sodium: 95, chol: 133 }, [{ name: 'thigh (85 g)', g: 85 }], 'cooked'),
    f('Ground beef 90/10, raw', 176, 20, 0, 10, { satfat: 4.1, sodium: 66, chol: 65, potassium: 315 }, [{ name: 'serving (113 g)', g: 113 }], 'raw'),
    f('Ground beef 90/10, cooked', 217, 26.1, 0, 11.7, { satfat: 4.6, sodium: 76, chol: 86 }, [{ name: 'serving (85 g)', g: 85 }], 'cooked'),
    f('Ground beef 80/20, cooked', 254, 25.8, 0, 15.9, { satfat: 6.1, sodium: 79, chol: 89 }, [{ name: 'serving (85 g)', g: 85 }], 'cooked'),
    f('Ground turkey 93/7, cooked', 203, 27.1, 0, 10.4, { satfat: 2.7, sodium: 91, chol: 104 }, [{ name: 'serving (85 g)', g: 85 }], 'cooked'),
    f('Salmon, Atlantic, cooked', 206, 22.1, 0, 12.4, { satfat: 2.5, sodium: 61, chol: 63, potassium: 384 }, [{ name: 'fillet (150 g)', g: 150 }], 'cooked'),
    f('Tuna, canned in water, drained', 116, 25.5, 0, 0.8, { sodium: 247, chol: 42 }, [{ name: 'can (142 g)', g: 142 }]),
    f('Shrimp, cooked', 99, 24, 0.2, 0.3, { sodium: 111, chol: 189 }, [{ name: '6 large (60 g)', g: 60 }], 'cooked'),
    f('Tilapia, cooked', 128, 26.2, 0, 2.7, { sodium: 56, chol: 57 }, [{ name: 'fillet (87 g)', g: 87 }], 'cooked'),
    f('Pork tenderloin, cooked', 143, 26.2, 0, 3.5, { satfat: 1.2, sodium: 55, chol: 80 }, [{ name: 'serving (85 g)', g: 85 }], 'cooked'),
    f('Egg, whole, large', 143, 12.6, 0.7, 9.5, { satfat: 3.1, sodium: 142, chol: 372, potassium: 138 }, [{ name: 'egg (50 g)', g: 50 }], 'raw'),
    f('Egg whites, liquid', 52, 10.9, 0.7, 0.2, { sodium: 166, potassium: 163 }, [{ name: 'cup (243 g)', g: 243 }, { name: 'tbsp (15 g)', g: 15 }]),
    f('Tofu, firm', 78, 9.4, 2.3, 4.2, { fiber: 0.9, sodium: 12, potassium: 178 }, [{ name: 'serving (85 g)', g: 85 }]),
    f('Whey protein powder', 375, 75, 12.5, 5, { sugar: 5, sodium: 350, chol: 125 }, [{ name: 'scoop (32 g)', g: 32 }]),
    // Dairy
    f('Greek yogurt, nonfat, plain', 59, 10.2, 3.6, 0.4, { sugar: 3.2, sodium: 36, potassium: 141 }, [{ name: 'cup (227 g)', g: 227 }, { name: 'container (170 g)', g: 170 }]),
    f('Greek yogurt, 2%, plain', 73, 9.9, 3.9, 1.9, { satfat: 1.2, sugar: 3.6, sodium: 34 }, [{ name: 'cup (227 g)', g: 227 }]),
    f('Cottage cheese, 2%', 84, 11, 4.3, 2.3, { satfat: 1.4, sugar: 4.1, sodium: 321 }, [{ name: 'cup (226 g)', g: 226 }]),
    f('Milk, 2%', 50, 3.3, 4.8, 2, { satfat: 1.2, sugar: 4.9, sodium: 39, potassium: 150 }, [{ name: 'cup (244 g)', g: 244 }]),
    f('Milk, whole', 61, 3.2, 4.8, 3.3, { satfat: 1.9, sugar: 5, sodium: 38, potassium: 143 }, [{ name: 'cup (244 g)', g: 244 }]),
    f('Milk, skim', 34, 3.4, 5, 0.1, { sugar: 5, sodium: 42, potassium: 156 }, [{ name: 'cup (245 g)', g: 245 }]),
    f('Cheddar cheese', 404, 22.9, 3.1, 33.3, { satfat: 18.9, sodium: 654, chol: 99 }, [{ name: 'slice (28 g)', g: 28 }, { name: 'cup shredded (113 g)', g: 113 }]),
    f('Mozzarella, part-skim', 254, 24.3, 3, 15.9, { satfat: 10.1, sodium: 619, chol: 64 }, [{ name: 'oz (28 g)', g: 28 }]),
    f('Butter, salted', 717, 0.9, 0.1, 81.1, { satfat: 51.4, sodium: 643, chol: 215 }, [{ name: 'tbsp (14 g)', g: 14 }, { name: 'tsp (5 g)', g: 5 }]),
    // Grains & starches
    f('White rice, cooked', 130, 2.7, 28.2, 0.3, { fiber: 0.4, sodium: 1, potassium: 35 }, [{ name: 'cup (158 g)', g: 158 }], 'cooked'),
    f('Brown rice, cooked', 122, 2.7, 25.4, 1, { fiber: 1.6, sodium: 4, potassium: 86 }, [{ name: 'cup (195 g)', g: 195 }], 'cooked'),
    f('White rice, dry', 365, 7.1, 79.9, 0.7, { fiber: 1.3, sodium: 5 }, [{ name: 'cup (185 g)', g: 185 }], 'raw'),
    f('Oats, dry rolled', 379, 13.2, 67.7, 6.5, { fiber: 10.1, sugar: 1, sodium: 6, potassium: 362 }, [{ name: 'cup (81 g)', g: 81 }, { name: 'half cup (40 g)', g: 40 }], 'raw'),
    f('Pasta, cooked', 158, 5.8, 30.9, 0.9, { fiber: 1.8, sodium: 1, potassium: 44 }, [{ name: 'cup (140 g)', g: 140 }], 'cooked'),
    f('Pasta, dry', 371, 13, 74.7, 1.5, { fiber: 3.2, sodium: 6 }, [{ name: 'serving (56 g)', g: 56 }], 'raw'),
    f('Bread, whole wheat', 247, 12.3, 41.4, 3.4, { fiber: 6.8, sugar: 5.6, sodium: 450, addedsugar: 4 }, [{ name: 'slice (32 g)', g: 32 }]),
    f('Bread, white', 266, 8.9, 49.2, 3.3, { fiber: 2.7, sugar: 5.7, sodium: 477, addedsugar: 5 }, [{ name: 'slice (28 g)', g: 28 }]),
    f('Bagel, plain', 257, 10.1, 50.5, 1.5, { fiber: 2.2, sugar: 8, sodium: 430 }, [{ name: 'bagel (105 g)', g: 105 }]),
    f('Tortilla, flour, 8 inch', 306, 8.2, 50.4, 7.7, { fiber: 3, sodium: 736 }, [{ name: 'tortilla (49 g)', g: 49 }]),
    f('Potato, baked, with skin', 93, 2.5, 21.2, 0.1, { fiber: 2.2, sugar: 1.2, sodium: 10, potassium: 535 }, [{ name: 'medium (173 g)', g: 173 }], 'cooked'),
    f('Sweet potato, baked', 90, 2, 20.7, 0.2, { fiber: 3.3, sugar: 6.5, sodium: 36, potassium: 475 }, [{ name: 'medium (114 g)', g: 114 }], 'cooked'),
    f('Quinoa, cooked', 120, 4.4, 21.3, 1.9, { fiber: 2.8, sodium: 7, potassium: 172 }, [{ name: 'cup (185 g)', g: 185 }], 'cooked'),
    // Legumes
    f('Black beans, canned, drained', 91, 6, 16.6, 0.3, { fiber: 6.9, sodium: 384, potassium: 297 }, [{ name: 'half cup (86 g)', g: 86 }, { name: 'can (240 g)', g: 240 }]),
    f('Chickpeas, canned, drained', 139, 7.3, 22.4, 2.6, { fiber: 6.2, sodium: 246, potassium: 213 }, [{ name: 'half cup (82 g)', g: 82 }]),
    f('Lentils, cooked', 116, 9, 20.1, 0.4, { fiber: 7.9, sodium: 2, potassium: 369 }, [{ name: 'cup (198 g)', g: 198 }], 'cooked'),
    f('Peanut butter', 588, 25.1, 19.6, 50.4, { fiber: 5, satfat: 10.1, sugar: 9.2, sodium: 486, potassium: 649 }, [{ name: 'tbsp (16 g)', g: 16 }]),
    f('Almonds', 579, 21.2, 21.6, 49.9, { fiber: 12.5, satfat: 3.8, sugar: 4.4, sodium: 1, potassium: 733 }, [{ name: 'handful (28 g)', g: 28 }]),
    // Fruits
    f('Apple, with skin', 52, 0.3, 13.8, 0.2, { fiber: 2.4, sugar: 10.4, potassium: 107 }, [{ name: 'medium (182 g)', g: 182 }]),
    f('Banana', 89, 1.1, 22.8, 0.3, { fiber: 2.6, sugar: 12.2, potassium: 358 }, [{ name: 'medium (118 g)', g: 118 }]),
    f('Orange', 47, 0.9, 11.8, 0.1, { fiber: 2.4, sugar: 9.4, potassium: 181 }, [{ name: 'medium (131 g)', g: 131 }]),
    f('Strawberries', 32, 0.7, 7.7, 0.3, { fiber: 2, sugar: 4.9, potassium: 153 }, [{ name: 'cup (152 g)', g: 152 }]),
    f('Blueberries', 57, 0.7, 14.5, 0.3, { fiber: 2.4, sugar: 10, potassium: 77 }, [{ name: 'cup (148 g)', g: 148 }]),
    f('Grapes', 69, 0.7, 18.1, 0.2, { fiber: 0.9, sugar: 15.5, potassium: 191 }, [{ name: 'cup (151 g)', g: 151 }]),
    f('Avocado', 160, 2, 8.5, 14.7, { fiber: 6.7, satfat: 2.1, sugar: 0.7, potassium: 485 }, [{ name: 'half (100 g)', g: 100 }, { name: 'whole (200 g)', g: 200 }]),
    // Vegetables
    f('Broccoli, cooked', 35, 2.4, 7.2, 0.4, { fiber: 3.3, sugar: 1.4, sodium: 41, potassium: 293 }, [{ name: 'cup (156 g)', g: 156 }], 'cooked'),
    f('Spinach, raw', 23, 2.9, 3.6, 0.4, { fiber: 2.2, sodium: 79, potassium: 558 }, [{ name: 'cup (30 g)', g: 30 }], 'raw'),
    f('Carrots, raw', 41, 0.9, 9.6, 0.2, { fiber: 2.8, sugar: 4.7, sodium: 69, potassium: 320 }, [{ name: 'medium (61 g)', g: 61 }, { name: 'cup chopped (128 g)', g: 128 }], 'raw'),
    f('Green beans, cooked', 35, 1.9, 7.9, 0.3, { fiber: 3.2, sugar: 3.6, potassium: 146 }, [{ name: 'cup (125 g)', g: 125 }], 'cooked'),
    f('Bell pepper', 26, 1, 6, 0.3, { fiber: 2.1, sugar: 4.2, potassium: 211 }, [{ name: 'medium (119 g)', g: 119 }]),
    f('Tomato', 18, 0.9, 3.9, 0.2, { fiber: 1.2, sugar: 2.6, sodium: 5, potassium: 237 }, [{ name: 'medium (123 g)', g: 123 }]),
    f('Cucumber, with peel', 15, 0.7, 3.6, 0.1, { fiber: 0.5, sugar: 1.7, potassium: 147 }, [{ name: 'cup sliced (104 g)', g: 104 }]),
    f('Onion', 40, 1.1, 9.3, 0.1, { fiber: 1.7, sugar: 4.2, potassium: 146 }, [{ name: 'medium (110 g)', g: 110 }]),
    f('Mixed salad greens', 17, 1.5, 3.3, 0.2, { fiber: 2.1, potassium: 230 }, [{ name: 'cup (36 g)', g: 36 }]),
    // Fats & condiments
    f('Olive oil', 884, 0, 0, 100, { satfat: 13.8 }, [{ name: 'tbsp (13.5 g)', g: 13.5 }, { name: 'tsp (4.5 g)', g: 4.5 }]),
    f('Mayonnaise', 680, 1, 0.6, 74.9, { satfat: 11.8, sodium: 635, chol: 42 }, [{ name: 'tbsp (13.8 g)', g: 13.8 }]),
    f('Salsa', 29, 1.5, 6.7, 0.2, { fiber: 1.9, sugar: 4, sodium: 711 }, [{ name: 'tbsp (16 g)', g: 16 }, { name: 'quarter cup (65 g)', g: 65 }]),
    f('Ketchup', 101, 1, 27.4, 0.1, { sugar: 21.3, addedsugar: 18, sodium: 907 }, [{ name: 'tbsp (17 g)', g: 17 }]),
    f('Honey', 304, 0.3, 82.4, 0, { sugar: 82.1, addedsugar: 82 }, [{ name: 'tbsp (21 g)', g: 21 }]),
    // Beverages / misc
    f('Orange juice', 45, 0.7, 10.4, 0.2, { sugar: 8.4, potassium: 200 }, [{ name: 'cup (248 g)', g: 248 }]),
    f('Beer, regular', 43, 0.5, 3.6, 0, { alcohol: 3.9 }, [{ name: 'can 12 oz (356 g)', g: 356 }]),
    f('Wine, red', 85, 0.1, 2.6, 0, { alcohol: 10.6 }, [{ name: 'glass 5 oz (147 g)', g: 147 }]),
    f('Dark chocolate, 70-85%', 598, 7.9, 45.9, 42.6, { fiber: 10.9, satfat: 24.5, sugar: 24, addedsugar: 24, potassium: 715 }, [{ name: 'square (10 g)', g: 10 }, { name: 'bar (100 g)', g: 100 }]),
    f('Ice cream, vanilla', 207, 3.5, 23.6, 11, { satfat: 6.8, sugar: 21.2, addedsugar: 17, sodium: 80, chol: 44 }, [{ name: 'half cup (66 g)', g: 66 }]),
    f('Potato chips', 536, 7, 52.9, 34.6, { fiber: 4.8, satfat: 4.3, sodium: 527, potassium: 1196 }, [{ name: 'oz (28 g)', g: 28 }])
  ];
})();
