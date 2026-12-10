import { canonicalTag, controlledTags, inferredRecipeTags, standardRecipeTags } from "./recipe-tags";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export type GroceryCategory =
  | "Produce"
  | "Meat & Fish"
  | "Dairy & Eggs"
  | "Bakery"
  | "Pantry"
  | "Frozen"
  | "Spices"
  | "Other";

export type IngredientRole = "required" | "optional" | "side";
export type RecipeVisibility = "global" | "household";
export type RecipeReaction = "love" | "like" | "okay" | "not_again";

export type RecipePopularitySummary = {
  loveCount: number;
  likeCount: number;
  okayCount: number;
  notAgainCount: number;
  ratingCount: number;
  householdCount: number;
  score: number;
};

export type Ingredient = {
  id: string;
  name: string;
  quantity?: number;
  unit?: string;
  category: GroceryCategory;
  note?: string;
  canonicalName?: string;
  originalLine?: string;
  confidence?: "high" | "medium" | "low";
  needsReview?: boolean;
  role?: IngredientRole;
  choiceGroup?: string;
  shoppingIncluded?: boolean;
  reviewed?: boolean;
  measurementSystem?: "metric" | "uk" | "us";
  packSize?: number;
  packUnit?: "g" | "ml";
  weightBasis?: "net" | "drained";
};

export type Recipe = {
  ingredientOptionsVersion?: number;
  confirmedTags?: string[];
  provenanceTags?: string[];
  householdTags?: string[];
  reviewAcknowledgements?: Record<string, string>;
  sourceText?: string;
  id: string;
  title: string;
  servings: number;
  mealTypes: MealSlot[];
  snackGroup?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  totalMinutes?: number;
  tags: string[];
  favorite: boolean;
  visibility?: RecipeVisibility;
  catalogSourceHouseholdId?: string;
  catalogEntryId?: string;
  ingredients: Ingredient[];
  instructions: string[];
  source?: string;
  sourceUrl?: string;
  photoDataUrl?: string;
  mealImageUrl?: string;
  mealImagePath?: string;
  notes?: string;
  suppressedAutoTags?: string[];
  importedFrom?: "manual" | "paste" | "url" | "photo";
  createdAt: string;
  updatedAt: string;
};

export type PlannedMeal = {
  id: string;
  date: string;
  slot: MealSlot;
  recipeId?: string;
  manualTitle?: string;
  peopleCount: number;
  notes?: string;
  producesLeftovers?: boolean;
  leftoverTargetDate?: string;
  selectedIngredientIds?: string[];
  shoppingInclusions?: Record<string, boolean>;
  extraSideIngredients?: Ingredient[];
  sidePortions?: number;
  portionSource?: "diners" | "manual";
  extraPortions?: number;
};

export type HouseholdDiner = { id: string; name: string; portions: number; usual: boolean; color?: string };
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type WeeklyDayDefault = { lunch?: string[]; dinner?: string[]; note?: string };
export type DinnerAttendance = {
  confirmed: boolean;
  portions: Record<string, number>;
  guests: number;
  sophiaEating: boolean;
  dinnerStatus?: "plan" | "out" | "none" | "leftovers";
};
export type SupplyCheck = {
  // Retain "some" only so older snapshots can request a fresh yes/no supply check.
  status: "need" | "enough" | "some";
  quantity?: number;
  unit?: string;
  requirement: string;
};
export type CompletedShopReview = {
  startDate: string;
  endDate: string;
  completedAt: string;
  items: { id: string; name: string; displayQuantity: string; checked: boolean }[];
  dashboardItemIds?: string[];
  dashboardRows?: ShoppingListItem[];
};

export type GuidedShop = {
  id: string;
  startDate: string;
  endDate: string;
  step: number;
  method: "checklist" | "asda" | "tesco";
  supplyChecks: Record<string, SupplyCheck>;
  basketChecks: Record<string, string>;
  excludedRecipeIds: string[];
  unplannedMeals?: PlannedMeal[];
  snackSelections?: { recipeId: string; servings: number; selectedIngredientIds?: string[] }[];
  finalizedSignature?: string;
  finalizedAt?: string;
  completedAt?: string;
};

export type AsdaProductSelection = {
  productUrl: string;
  productName: string;
  packSizeText?: string;
  packQuantity?: number;
  packUnit?: string;
  lastSeenAt: string;
};

export type ShoppingCorrection = { original: string; name: string; unit: string; quantity?: number };
export type ShoppingIngredientSource = ShoppingCorrection & {
  key: string;
  label: string;
  system?: Ingredient["measurementSystem"];
  packLabel?: string;
};

export type KitchenShoppingRequest = {
  name: string;
  displayQuantity: string;
  shopId?: string;
  bought?: boolean;
  removed?: boolean;
  lastEditId?: string;
};

export type ShoppingListItem = {
  id: string;
  shoppingRangeKey?: string;
  kitchenAfterShopId?: string;
  mergeKey?: string;
  splitGroupKey?: string;
  name: string;
  canonicalName?: string;
  quantity?: number;
  unit?: string;
  displayQuantity: string;
  category: GroceryCategory;
  sourceMeals: string[];
  sourceRecipeIds?: string[];
  sourceIngredients?: string[];
  ingredientSources?: ShoppingIngredientSource[];
  matchedParts?: ShoppingListItem[];
  conversionNotes?: string[];
  mergeWarnings?: string[];
  mergeSuggestion?: {
    aliasName: string;
    canonicalName: string;
    label: string;
  };
  canSplitMerge?: boolean;
  splitFromConsolidation?: boolean;
  canRestoreMerge?: boolean;
  checked: boolean;
  manual?: boolean;
  additional?: boolean;
  staple?: boolean;
  incompatible?: boolean;
};

export type StoreShoppingStatus = "opened" | "added" | "unavailable";

export type CommonExtraUsage = {
  name: string;
  count: number;
  lastAddedAt: string;
};

export type CommonExtraProfile = {
  usage: Record<string, CommonExtraUsage>;
  pinnedItems: string[];
  hiddenItems: string[];
  completedShops?: Record<string, { extraKeys: string[]; itemKeys: string[]; includedAt?: string }>;
  usageBaseline?: Record<string, CommonExtraUsage>;
  occasionalBaseline?: Record<string, string | undefined>;
  occasionalItems?: OccasionalItem[];
};

export type OccasionalItem = {
  id: string;
  name: string;
  intervalDays: number;
  lastAddedAt?: string;
};

export type AppSettings = {
  measurementSystem?: "metric" | "uk" | "us";
  householdName: string;
  defaultPeople: number;
  hiddenSlots: MealSlot[];
  stapleIngredients: string[];
  includeStaples: boolean;
  ingredientAliases: Record<string, string>;
  excludedShoppingIngredients?: string[];
  shoppingNameVariants: Record<string, string[]>;
  shoppingCategoryOverrides?: Record<string, GroceryCategory>;
  shoppingCorrections?: Record<string, ShoppingCorrection>;
  shoppingMatches?: Record<string, string>;
  commonExtraItems: string[];
  commonExtraProfiles: Record<string, CommonExtraProfile>;
  splitShoppingItems: Record<string, boolean>;
  diners?: HouseholdDiner[];
  weeklyDefaults?: Partial<Record<Weekday, WeeklyDayDefault>>;
};

export type ImportDraft = {
  verification?: import("./recipe-verification").Verification;
  inboxUrl?: string;
  confirmedTags?: string[];
  provenanceTags?: string[];
  householdTags?: string[];
  reviewAcknowledgements?: Record<string, string>;
  sourceText?: string;
  id: string;
  title: string;
  servings: number;
  mealTypes: MealSlot[];
  snackGroup?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  totalMinutes?: number;
  notes?: string;
  tags: string[];
  visibility?: RecipeVisibility;
  ingredients: Ingredient[];
  instructions: string[];
  source?: string;
  sourceUrl?: string;
  photoDataUrl?: string;
  mealImageUrl?: string;
  mealImagePath?: string;
  rawText?: string;
  suppressedAutoTags?: string[];
  warnings: string[];
  importedFrom: "manual" | "paste" | "url" | "photo";
};

export type AppState = {
  recipeInbox?: Record<string, true>;
  recipes: Recipe[];
  installedRecipePacks: string[];
  plannedMeals: PlannedMeal[];
  dayNotes: Record<string, string>;
  useUpIngredients: string[];
  shoppingChecks: Record<string, boolean>;
  hiddenShoppingItems: Record<string, boolean>;
  manualShoppingItems: ShoppingListItem[];
  kitchenShoppingRequests?: Record<string, KitchenShoppingRequest>;
  asdaProductLinks: Record<string, string>;
  asdaProductSelections: Record<string, AsdaProductSelection>;
  asdaShoppingStatus: Record<string, StoreShoppingStatus>;
  settings: AppSettings;
  dinnerAttendance?: Record<string, DinnerAttendance>;
  lunchAttendance?: Record<string, DinnerAttendance>;
  guidedShop?: GuidedShop;
  completedShopReviews?: Record<string, CompletedShopReview>;
};

export const mealSlots: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
const mealSlotSet = new Set<MealSlot>(mealSlots);

export const groceryCategories: GroceryCategory[] = [
  "Produce",
  "Meat & Fish",
  "Dairy & Eggs",
  "Bakery",
  "Pantry",
  "Frozen",
  "Spices",
  "Other"
];

export const defaultCommonExtraItems = [
  "Milk",
  "Bread",
  "Eggs",
  "Bananas",
  "Apples",
  "Onions",
  "Potatoes",
  "Cheese",
  "Yogurt",
  "Cereal",
  "Pasta",
  "Rice",
  "Coffee",
  "Tea bags",
  "Toilet roll",
  "Butter",
  "Oats",
  "Orange juice",
  "Crackers",
  "Berries"
];

export const defaultOccasionalItems: OccasionalItem[] = [
  { id: "bin-bags", name: "Bin bags", intervalDays: 56 },
  { id: "nappy-wipes", name: "Nappy wipes", intervalDays: 14 },
  { id: "toilet-roll", name: "Toilet roll", intervalDays: 28 },
  { id: "kitchen-roll", name: "Kitchen roll", intervalDays: 28 },
  { id: "washing-up-liquid", name: "Washing-up liquid", intervalDays: 42 },
  { id: "dishwasher-tablets", name: "Dishwasher tablets", intervalDays: 42 },
  { id: "laundry-detergent", name: "Laundry detergent", intervalDays: 42 },
  { id: "surface-cleaner", name: "Surface cleaner", intervalDays: 56 },
  { id: "toothpaste", name: "Toothpaste", intervalDays: 56 },
  { id: "hand-soap", name: "Hand soap", intervalDays: 42 }
];

function commonExtraKey(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function uniqueCommonExtraItems(items: string[]) {
  const seen = new Set<string>();

  return items
    .map((item) => item.trim().replace(/\s+/g, " "))
    .filter((item) => {
      const key = commonExtraKey(item);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function commonExtraProfile(settings: AppSettings, profileKey: string): CommonExtraProfile {
  const profile = settings.commonExtraProfiles?.[profileKey];
  return { ...profile, usage: profile?.usage ?? {}, pinnedItems: profile?.pinnedItems ?? [], hiddenItems: profile?.hiddenItems ?? [] };
}

export function commonExtraUsageForProfile(settings: AppSettings, profileKey: string, name: string) {
  return commonExtraProfile(settings, profileKey).usage[commonExtraKey(name)];
}

export function commonExtraItemsForProfile(settings: AppSettings, profileKey: string, limit = 20) {
  const profile = commonExtraProfile(settings, profileKey);
  const hiddenKeys = new Set(profile.hiddenItems.map(commonExtraKey));
  const pinnedKeys = new Set(profile.pinnedItems.map(commonExtraKey));
  const rankedUsage = Object.values(profile.usage).sort(
    (first, second) =>
      second.count - first.count ||
      second.lastAddedAt.localeCompare(first.lastAddedAt) ||
      first.name.localeCompare(second.name)
  );
  const candidates = uniqueCommonExtraItems([
    ...profile.pinnedItems,
    ...rankedUsage.map((item) => item.name),
    ...settings.commonExtraItems,
    ...defaultCommonExtraItems
  ]);

  return candidates
    .filter((item) => pinnedKeys.has(commonExtraKey(item)) || !hiddenKeys.has(commonExtraKey(item)))
    .sort((a, b) => (profile.usage[commonExtraKey(b)]?.count ?? 0) - (profile.usage[commonExtraKey(a)]?.count ?? 0))
    .slice(0, Math.max(0, limit));
}

export function recordManualExtraUsage(
  settings: AppSettings,
  profileKey: string,
  itemNames: string[],
  addedAt = new Date().toISOString()
) {
  const profile = commonExtraProfile(settings, profileKey);
  const usage = { ...profile.usage };

  uniqueCommonExtraItems(itemNames).forEach((name) => {
    const key = commonExtraKey(name);
    const current = usage[key];
    usage[key] = {
      name,
      count: (current?.count ?? 0) + 1,
      lastAddedAt: addedAt
    };
  });

  return {
    ...settings,
    commonExtraProfiles: {
      ...settings.commonExtraProfiles,
      [profileKey]: { ...profile, usage }
    }
  };
}

export function updateCommonExtraProfileChoices(settings: AppSettings, profileKey: string, nextItems: string[], limit = 20) {
  const currentItems = commonExtraItemsForProfile(settings, profileKey, limit);
  const normalizedItems = uniqueCommonExtraItems(nextItems);
  const nextKeys = new Set(normalizedItems.map(commonExtraKey));
  const currentKeys = new Set(currentItems.map(commonExtraKey));
  const profile = commonExtraProfile(settings, profileKey);
  const pinnedItems = uniqueCommonExtraItems([
    ...profile.pinnedItems.filter((item) => nextKeys.has(commonExtraKey(item))),
    ...normalizedItems.filter((item) => !currentKeys.has(commonExtraKey(item)))
  ]);
  const hiddenItems = uniqueCommonExtraItems([
    ...profile.hiddenItems.filter((item) => !nextKeys.has(commonExtraKey(item))),
    ...currentItems.filter((item) => !nextKeys.has(commonExtraKey(item)))
  ]);

  return {
    ...settings,
    commonExtraProfiles: {
      ...settings.commonExtraProfiles,
      [profileKey]: {
        ...profile,
        pinnedItems,
        hiddenItems
      }
    }
  };
}

export function occasionalItemsForProfile(settings: AppSettings, profileKey: string): OccasionalItem[] {
  const profile = commonExtraProfile(settings, profileKey);
  return (profile.occasionalItems ?? defaultOccasionalItems).map(item => ({
    ...item,
    lastAddedAt: item.lastAddedAt ?? profile.usage[commonExtraKey(item.name)]?.lastAddedAt
  }));
}

export function dueOccasionalItems(settings: AppSettings, profileKey: string, asOf = new Date().toISOString()) {
  const day = (value: string) => Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  const today = day(asOf);
  return occasionalItemsForProfile(settings, profileKey)
    .filter(item => !item.lastAddedAt || day(item.lastAddedAt) + item.intervalDays * 86400000 <= today)
    .sort((a, b) => {
      const due = (item: OccasionalItem) => item.lastAddedAt ? day(item.lastAddedAt) + item.intervalDays * 86400000 : 0;
      return due(a) - due(b);
    });
}

export function updateOccasionalItems(settings: AppSettings, profileKey: string, items: OccasionalItem[]) {
  const seen = new Set<string>();
  const occasionalItems = items.filter(item => {
    const key = commonExtraKey(item.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(item => ({
    ...item,
    name: item.name.trim(),
    intervalDays: Math.max(1, Math.round(Number(item.intervalDays) || 28))
  }));
  const profile = commonExtraProfile(settings, profileKey);
  return { ...settings, commonExtraProfiles: { ...settings.commonExtraProfiles, [profileKey]: { ...profile, occasionalItems } } };
}

// One editable inclusion record per shop. Exports never call this function.
export function recordCompletedShoppingList(
  settings: AppSettings,
  profileKey: string,
  rangeKey: string,
  items: Pick<ShoppingListItem, "name" | "manual" | "matchedParts">[],
  completedAt = new Date().toISOString()
) {
  if (!rangeKey) return settings;
  const profile = commonExtraProfile(settings, profileKey);
  const previous = profile.completedShops?.[rangeKey];
  const parts = items.flatMap(item => item.matchedParts ?? [item]);
  const extraKeys = uniqueCommonExtraItems(parts.filter(item => item.manual).map(item => item.name)).map(commonExtraKey).sort();
  const itemKeys = uniqueCommonExtraItems([...items, ...parts].map(item => item.name)).map(commonExtraKey).sort();
  if (previous && JSON.stringify([...previous.extraKeys].sort()) === JSON.stringify(extraKeys) && JSON.stringify([...previous.itemKeys].sort()) === JSON.stringify(itemKeys)) return settings;
  const records = { ...profile.completedShops };
  const baseline = profile.usageBaseline ?? Object.fromEntries(Object.entries(profile.usage).flatMap(([key, usage]) => {
    const recorded = Object.values(records).filter(record => record.extraKeys.includes(key)).length;
    return usage.count > recorded ? [[key, { ...usage, count: usage.count - recorded }]] : [];
  }));
  const occasional = occasionalItemsForProfile(settings, profileKey);
  const occasionalBaseline = profile.occasionalBaseline ?? Object.fromEntries(occasional.map(item => [commonExtraKey(item.name),
    Object.values(records).some(record => record.itemKeys.includes(commonExtraKey(item.name))) ? undefined : item.lastAddedAt]));
  // Older completions had no timestamps; keep their known inclusion date and counts.
  for (const [key, record] of Object.entries(records)) records[key] = { ...record, includedAt: record.includedAt ??
    (record.itemKeys.map(itemKey => profile.usage[itemKey]?.lastAddedAt ?? occasional.find(item => commonExtraKey(item.name) === itemKey)?.lastAddedAt ?? "").sort().at(-1) || completedAt) };
  records[rangeKey] = { extraKeys, itemKeys, includedAt: records[rangeKey]?.includedAt || completedAt };
  const usage: Record<string, CommonExtraUsage> = Object.fromEntries(Object.entries(baseline).map(([key, value]) => [key, { ...value }]));
  const names = Object.fromEntries([...items, ...parts].map(item => [commonExtraKey(item.name), item.name.trim()]));
  for (const record of Object.values(records)) for (const key of record.extraKeys) {
    const current = usage[key];
    usage[key] = { name: names[key] || profile.usage[key]?.name || key, count: (current?.count ?? 0) + 1,
      lastAddedAt: [current?.lastAddedAt ?? "", record.includedAt ?? ""].sort().at(-1)! };
  }
  const occasionalItems = occasional.map(item => ({ ...item, lastAddedAt: [occasionalBaseline[commonExtraKey(item.name)] ?? "",
    ...Object.values(records).filter(record => record.itemKeys.includes(commonExtraKey(item.name))).map(record => record.includedAt ?? "")].sort().at(-1) || undefined }));
  return {
    ...settings,
    commonExtraProfiles: {
      ...settings.commonExtraProfiles,
      [profileKey]: {
        ...profile, usage, usageBaseline: baseline, occasionalBaseline, occasionalItems, completedShops: records
      }
    }
  };
}

export const standardIngredientUnits = [
  "oz", "lb", "fl oz", "pt", "qt", "gal", "cup",
  "g",
  "kg",
  "ml",
  "l",
  "tsp",
  "tbsp",
  "item",
  "can",
  "jar",
  "bottle",
  "pack",
  "clove",
  "slice",
  "bunch",
  "sprig",
  "pinch",
  "handful",
  "head",
  "stalk",
  "sheet"
];

const autoMealTypeTags = ["vegetarian", "chicken", "duck", "pork", "beef", "fish"];
const autoTimeTags = ["under 30 mins", "30-60 mins", "over 60 mins"];
const automaticTagSet = new Set([...autoMealTypeTags, ...autoTimeTags, ...controlledTags]);

const slotLabels: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack"
};

const unitAliases: Record<string, string> = {
  grams: "g",
  gram: "g",
  g: "g",
  kg: "kg",
  kilogram: "kg",
  kilograms: "kg",
  ml: "ml",
  millilitre: "ml",
  millilitres: "ml",
  milliliter: "ml",
  milliliters: "ml",
  l: "l",
  litre: "l",
  litres: "l",
  liter: "l",
  liters: "l",
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  tbsp: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  oz: "oz",
  ounce: "oz",
  ounces: "oz",
  lb: "lb",
  lbs: "lb",
  pound: "lb",
  pounds: "lb",
  floz: "fl oz",
  "fl oz": "fl oz",
  "fluid ounce": "fl oz",
  "fluid ounces": "fl oz",
  pt: "pt",
  pts: "pt",
  pint: "pt",
  pints: "pt",
  qt: "qt",
  qts: "qt",
  quart: "qt",
  quarts: "qt",
  gal: "gal",
  gals: "gal",
  gallon: "gal",
  gallons: "gal",
  cup: "cup",
  cups: "cup",
  can: "can",
  cans: "can",
  tin: "can",
  tins: "can",
  pack: "pack",
  packs: "pack",
  packet: "pack",
  packets: "pack",
  clove: "clove",
  cloves: "clove",
  slice: "slice",
  slices: "slice",
  item: "item",
  items: "item",
  whole: "item",
  each: "item",
  ea: "item",
  piece: "item",
  pieces: "item",
  pc: "item",
  pcs: "item",
  jar: "jar",
  jars: "jar",
  bottle: "bottle",
  bottles: "bottle",
  bunch: "bunch",
  bunches: "bunch",
  sprig: "sprig",
  sprigs: "sprig",
  pinch: "pinch",
  pinches: "pinch",
  handful: "handful",
  handfuls: "handful",
  head: "head",
  heads: "head",
  stalk: "stalk",
  stalks: "stalk",
  sheet: "sheet",
  sheets: "sheet",
  fillet: "item",
  fillets: "item",
  bulb: "item",
  bulbs: "item"
};

const unitConversions: Record<string, { family: string; base: string; factor: number }> = {
  g: { family: "mass", base: "g", factor: 1 },
  kg: { family: "mass", base: "g", factor: 1000 },
  ml: { family: "volume", base: "ml", factor: 1 },
  l: { family: "volume", base: "ml", factor: 1000 },
  tsp: { family: "spoon", base: "tsp", factor: 1 },
  tbsp: { family: "spoon", base: "tsp", factor: 3 },
  oz: { family: "mass", base: "g", factor: 28.3495 },
  lb: { family: "mass", base: "g", factor: 453.592 },
  "fl oz": { family: "volume", base: "ml", factor: 28.4131 },
  pt: { family: "volume", base: "ml", factor: 568.261 },
  qt: { family: "volume", base: "ml", factor: 1136.52 },
  gal: { family: "volume", base: "ml", factor: 4546.09 },
  cup: { family: "volume", base: "ml", factor: 240 },
  can: { family: "count-can", base: "can", factor: 1 },
  jar: { family: "count-jar", base: "jar", factor: 1 },
  bottle: { family: "count-bottle", base: "bottle", factor: 1 },
  pack: { family: "count-pack", base: "pack", factor: 1 },
  clove: { family: "count-clove", base: "clove", factor: 1 },
  slice: { family: "count-slice", base: "slice", factor: 1 },
  bunch: { family: "count-bunch", base: "bunch", factor: 1 },
  sprig: { family: "count-sprig", base: "sprig", factor: 1 },
  pinch: { family: "count-pinch", base: "pinch", factor: 1 },
  handful: { family: "count-handful", base: "handful", factor: 1 },
  head: { family: "count-head", base: "head", factor: 1 },
  stalk: { family: "count-stalk", base: "stalk", factor: 1 },
  sheet: { family: "count-sheet", base: "sheet", factor: 1 },
  item: { family: "count-item", base: "item", factor: 1 }
};

const ingredientCleanupWords =
  /\b(sliced|chopped|diced|cubed|shredded|large|small|medium|optional|roughly|finely|peeled|crushed|grated|drained|rinsed|freshly|halved|quartered|thinly|thickly|washed|trimmed|deseeded|seeded|softened|melted|divided)\b/g;
const ingredientContainerWords =
  /\b(?:bunch(?:es)?|pack(?:s|ets)?|packet(?:s)?|can(?:s)?|tin(?:s)?|jar(?:s)?|bottle(?:s)?|bag(?:s)?|box(?:es)?|head(?:s)?|stalk(?:s)?|sprig(?:s)?|handful(?:s)?|clove(?:s)?|slice(?:s)?|fillet(?:s)?|bulb(?:s)?|sheet(?:s)?|pinch(?:es)?|piece(?:s)?|item(?:s)?)\b(?:\s+of\b)?/g;
const ingredientAmountWords = /\b(?:a|an|one|some|half(?![- ]fat)|quarter|third|dozen|remaining|leftover|approximately|approx|about)\b/g;
const ingredientMeasureWords =
  /\b(?:kg|kilograms?|g|grams?|ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|oz|ounces?|lb|lbs|pounds?|tsp|teaspoons?|tbsp|tablespoons?|cups?)\b/g;
const preservedCoreIngredientPhrases: Array<{ pattern: RegExp; token: string; value: string }> = [
  {
    pattern: /\b(?:chopped|diced|tinned|canned) tomatoes\b|\b(?:tin|can) of tomatoes\b/g,
    token: "__chopped_tomatoes__",
    value: "chopped tomatoes"
  },
  { pattern: /\b(?:minced beef|ground beef)\b/g, token: "__beef_mince__", value: "beef mince" },
  { pattern: /\b(?:minced pork|ground pork)\b/g, token: "__pork_mince__", value: "pork mince" }
];

const ingredientRejectPatterns = [
  /\b(subscribe|newsletter|sign up|login|log in|register|cookie|privacy|terms|advert|advertisement|sponsored|affiliate|copyright|all rights reserved)\b/i,
  /\b(comment|comments|review|reviews|rating|ratings|share|pin|print|save|jump to|skip to|read more|video|author|posted|updated)\b/i,
  /\b(calories|kcal|nutrition|nutritional|protein|carbohydrate|carbohydrates|fat|saturated|fibre|fiber|sodium|cholesterol)\b/i,
  /^(method|instructions|directions|preparation|prep|cook|total|notes|equipment|ingredients|serves|servings|yield)\b/i,
  /^(home|recipes|shop|menu|search|contact|about|privacy policy|terms of use)$/i
];

const ingredientValidationFoodWords =
  /\b(onion|garlic|tomato|tomatoes|potato|potatoes|carrot|pepper|peppers|lemon|lime|apple|banana|mushroom|broccoli|courgette|zucchini|avocado|ginger|herb|coriander|cilantro|parsley|basil|chicken|duck|beef|pork|fish|salmon|tuna|cod|haddock|trout|prawn|prawns|shrimp|bacon|sausage|egg|eggs|milk|cheese|yogurt|yoghurt|butter|cream|rice|pasta|flour|sugar|oil|vinegar|beans|lentils|stock|broth|oats|cereal|noodle|soy|honey|salt|pepper|paprika|cumin|cinnamon|oregano|thyme|chilli|chili|curry|bread|wrap|tortilla|peas|spinach|lettuce|cucumber|celery|chorizo|parmesan|cheddar|mozzarella)\b/i;

const ingredientAliasRules: Array<{
  canonicalName: string;
  patterns: RegExp[];
  preserve?: RegExp;
  possibleMerge?: {
    aliasName: string;
    canonicalName: string;
    label: string;
    warning: string;
  };
}> = [
  { canonicalName: "aubergine", patterns: [/\b(aubergines?|eggplants?)\b/] },
  { canonicalName: "courgette", patterns: [/\b(courgettes?|zucchini)\b/] },
  { canonicalName: "fresh coriander", patterns: [/\b(fresh coriander|cilantro)\b/] },
  {
    canonicalName: "spring onion",
    patterns: [/\b(spring onion|spring onions|scallion|scallions)\b/],
    possibleMerge: {
      aliasName: "spring onion",
      canonicalName: "onion",
      label: "Merge with onion",
      warning: "Spring onions are kept separate from onions. Merge if you usually buy them together."
    }
  },
  { canonicalName: "red onion", patterns: [/\b(red onion|red onions)\b/] },
  { canonicalName: "white onion", patterns: [/\b(white onion|white onions)\b/] },
  { canonicalName: "onion", patterns: [/\b(brown onion|brown onions|yellow onion|yellow onions|onion|onions)\b/] },
  { canonicalName: "garlic", patterns: [/\b(garlic clove|garlic cloves|garlic|garlic bulb|garlic bulbs)\b/] },
  { canonicalName: "chicken breast", patterns: [/\b(chicken breast|chicken breasts)\b/] },
  { canonicalName: "chicken thigh", patterns: [/\b(chicken thigh|chicken thighs)\b/] },
  { canonicalName: "duck breast", patterns: [/\b(duck breast|duck breasts)\b/] },
  { canonicalName: "beef mince", patterns: [/\b(beef mince|minced beef|ground beef)\b/] },
  { canonicalName: "pork mince", patterns: [/\b(pork mince|minced pork|ground pork)\b/] },
  { canonicalName: "sweet potato", patterns: [/\b(sweet potato|sweet potatoes)\b/] },
  { canonicalName: "new potato", patterns: [/\b(new potato|new potatoes)\b/] },
  { canonicalName: "baby potato", patterns: [/\b(baby potato|baby potatoes)\b/] },
  { canonicalName: "potato", patterns: [/\b(potato|potatoes)\b/] },
  { canonicalName: "chopped tomatoes", patterns: [/\b(chopped tomatoes|diced tomatoes|tinned tomatoes|canned tomatoes|tin of tomatoes|can of tomatoes)\b/] },
  { canonicalName: "cherry tomatoes", patterns: [/\b(cherry tomatoes)\b/] },
  { canonicalName: "tomato puree", patterns: [/\b(tomato puree|tomato purée|tomato paste)\b/] },
  { canonicalName: "tomato", patterns: [/\b(tomato|tomatoes|plum tomatoes)\b/] },
  { canonicalName: "red pepper", patterns: [/\b(red pepper|red peppers)\b/] },
  { canonicalName: "yellow pepper", patterns: [/\b(yellow pepper|yellow peppers)\b/] },
  { canonicalName: "green pepper", patterns: [/\b(green pepper|green peppers)\b/] },
  { canonicalName: "pepper", patterns: [/\b(bell pepper|bell peppers|pepper|peppers)\b/] },
  { canonicalName: "carrot", patterns: [/\b(carrot|carrots)\b/] },
  { canonicalName: "mushroom", patterns: [/\b(mushroom|mushrooms)\b/] },
  { canonicalName: "lemon", patterns: [/\b(lemon|lemons)\b/] },
  { canonicalName: "lime", patterns: [/\b(lime|limes)\b/] },
  { canonicalName: "egg noodles", patterns: [/\b(egg noodle|egg noodles)\b/] },
  { canonicalName: "egg", patterns: [/\b(egg|eggs)\b/] },
  { canonicalName: "coconut milk", patterns: [/\b(coconut milk)\b/] },
  { canonicalName: "oat milk", patterns: [/\b(oat milk)\b/] },
  { canonicalName: "almond milk", patterns: [/\b(almond milk)\b/] },
  { canonicalName: "semi skimmed milk", patterns: [/\b(semi skimmed milk|semi-skimmed milk)\b/] },
  { canonicalName: "whole milk", patterns: [/\b(whole milk)\b/] },
  { canonicalName: "skimmed milk", patterns: [/\b(skimmed milk)\b/] },
  { canonicalName: "milk", patterns: [/\b(milk)\b/] },
  { canonicalName: "unsalted butter", patterns: [/\b(unsalted butter)\b/] },
  { canonicalName: "salted butter", patterns: [/\b(salted butter)\b/] },
  { canonicalName: "butter", patterns: [/\b(butter)\b/] },
  { canonicalName: "yoghurt", patterns: [/\b(yogurt|yoghurt)\b/] },
  { canonicalName: "cheddar", patterns: [/\b(cheddar|cheddar cheese)\b/] },
  { canonicalName: "parmesan", patterns: [/\b(parmesan|parmesan cheese)\b/] },
  { canonicalName: "mozzarella", patterns: [/\b(mozzarella|mozzarella cheese)\b/] },
  { canonicalName: "olive oil", patterns: [/\b(olive oil|extra virgin olive oil)\b/] },
  { canonicalName: "vegetable oil", patterns: [/\b(vegetable oil|sunflower oil|rapeseed oil)\b/] },
  { canonicalName: "plain flour", patterns: [/\b(plain flour|all purpose flour|all-purpose flour)\b/] },
  { canonicalName: "self-raising flour", patterns: [/\b(self raising flour|self-raising flour)\b/] },
  { canonicalName: "caster sugar", patterns: [/\b(caster sugar|superfine sugar)\b/] },
  { canonicalName: "puff pastry", patterns: [/\b(puff pastry|ready rolled puff pastry|ready-rolled puff pastry)\b/] },
  { canonicalName: "flat rice noodles", patterns: [/\b(flat rice noodle|flat rice noodles)\b/] },
  { canonicalName: "rice noodles", patterns: [/\b(rice noodle|rice noodles)\b/] },
  { canonicalName: "udon noodles", patterns: [/\b(udon noodle|udon noodles)\b/] },
  { canonicalName: "noodles", patterns: [/\b(noodle|noodles)\b/] },
  { canonicalName: "basmati rice", patterns: [/\b(basmati rice)\b/] },
  { canonicalName: "long grain rice", patterns: [/\b(long grain rice)\b/] },
  { canonicalName: "jasmine rice", patterns: [/\b(jasmine rice)\b/] },
  { canonicalName: "rice", patterns: [/\b(rice)\b/] },
  { canonicalName: "tortelloni", patterns: [/\b(tortelloni|tortellini)\b/] },
  { canonicalName: "spaghetti", patterns: [/\b(spaghetti)\b/] },
  { canonicalName: "penne", patterns: [/\b(penne)\b/] },
  { canonicalName: "fusilli", patterns: [/\b(fusilli)\b/] },
  { canonicalName: "tagliatelle", patterns: [/\b(tagliatelle)\b/] },
  { canonicalName: "linguine", patterns: [/\b(linguine)\b/] },
  { canonicalName: "pasta", patterns: [/\b(pasta)\b/] },
  { canonicalName: "light soy sauce", patterns: [/\b(light soy sauce)\b/] },
  { canonicalName: "dark soy sauce", patterns: [/\b(dark soy sauce)\b/] },
  { canonicalName: "soy sauce", patterns: [/\b(soy sauce)\b/] },
  { canonicalName: "vegetable stock", patterns: [/\b(vegetable stock|vegetable stock cube|vegetable stock cubes)\b/] },
  { canonicalName: "chicken stock", patterns: [/\b(chicken stock|chicken stock cube|chicken stock cubes)\b/] },
  { canonicalName: "beef stock", patterns: [/\b(beef stock|beef stock cube|beef stock cubes)\b/] },
  { canonicalName: "stock", patterns: [/\b(stock cube|stock cubes|stock)\b/] }
];

export function createId(prefix = "id") {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

export function labelMealSlot(slot: MealSlot) {
  return slotLabels[slot];
}

export function labelRecipeMealType(slot: MealSlot) {
  return slot === "snack" ? "Other" : slotLabels[slot];
}

export function normalizeMealTypes(mealTypes?: MealSlot[], fallback: MealSlot = "dinner") {
  const normalized = (mealTypes ?? []).filter((slot): slot is MealSlot => mealSlotSet.has(slot));
  const unique = normalized.filter((slot, index, slots) => slots.indexOf(slot) === index);
  return unique.length > 0 ? unique : [fallback];
}

export function formatDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function startOfWeek(date: Date) {
  const copy = new Date(date);
  copy.setHours(12, 0, 0, 0);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function weekDates(weekStart: string) {
  const start = new Date(`${weekStart}T12:00:00`);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function normalizeIngredientName(name: string) {
  let normalized = name
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    // Strip preparation/serving clauses before punctuation loses their boundaries.
    .replace(/\s*\(from method\)$/g, " ")
    .replace(/\bplus (?:a (?:little|bit) )?more (?:for|to)\b.*$/g, " ")
    .replace(/\b(?:for (?:drizzling|scattering|sprinkling|decoration|frying|roasting)|as (?:a )?garnish)\b.*$/g, " ")
    .replace(/[,;]\s*(?:juice|zest|leaves?|seeds?) only\s*$/g, " ")
    .replace(/[,;]\s*(?:stone removed,? (?:and )?flesh scooped out|leaves and stalks separated|pressed)\s*$/g, " ")
    .replace(/\b(?:lengthways|lengthwise|crosswise)\b/g, " ")
    .replace(/\b(stock|broth)\b\s*,?\s+made up\b.*/g, "$1")
    .replace(/\b(cornflour|cornstarch)\s*,?\s+mixed with (?:a little |some )?(?:\d+\s*(?:ml|tbsp|tsp) (?:of )?)?(?:cold )?water\b.*$/g, "$1")
    .replace(/\b(lemons?|limes?|oranges?)\s*,?\s+(?:zest(?: finely)? grated|zested)(?:,? (?:and )?juice(?:d| reserved)?)?\b/g, "$1")
    .replace(/[,;]\s*(?:very )?ripe,?\s+(?=mashed)/g, " ")
    .replace(/[,;]\s*(?:roughly |lightly )?mashed(?: with a fork)?\s*$/g, " ")
    .replace(/\bmashed with a fork\b/g, " ")
    .replace(/\b(?:seeds?|(?:tough )?(?:stalks?|stems?)|skin|pips?|cores?|stones?|(?:pin )?bones?) (?:removed|discarded|scooped out)\b/g, " ")
    .replace(/\b(?:bashed|crumbled|torn|cored|juiced|zested)\b/g, " ")
    .replace(/[,;]\s*(?:reserving|reserve) (?:the |some of the )?(?:liquid|juice|oil)\b.*$/g, " ")
    .replace(/\b(?:plus extra|extra (?:for|to)|to serve|for serving|to garnish|for garnishing|for greasing|for dusting|for brushing|for the (?:topping|garnish))\b.*$/g, " ")
    .replace(/\b(?:shop[- ]bought|store[- ]bought|homemade)\s+or\s+(?:see|use|make)\b.*$/g, " ")
    .replace(/\b(?:see (?:below|above|note|page|recipe)|according to (?:pack|packet))\b.*$/g, " ")
    .replace(/\bcut into\b.*$/g, " ")
    .replace(/\b(?:lightly|well)?\s*(?:beaten|whisked)\b/g, " ")
    .replace(/\b(?:at )?room temperature\b|\b(?:thawed|defrosted)\b/g, " ")
    .replace(/\b(?:zested and juiced|zest and juice(?: of half)?|leaves picked|patted dry)\b/g, " ")
    .replace(/\b(?:shop[- ]bought|store[- ]bought)\b/g, " ")
    .replace(/\s+[-–—]\s*(?=$|[,;)])/g, " ")
    .replace(/[()]/g, " ")
    .replace(/[,.;:]/g, " ");

  preservedCoreIngredientPhrases.forEach(({ pattern, token }) => {
    normalized = normalized.replace(pattern, token);
  });

  normalized = normalized
    .replace(/\b\d+(?:\.\d+)?\s*(?:kg|g|ml|l|oz|lb|lbs|tsp|tbsp)\b/g, " ")
    .replace(/\b\d+(?:\.\d+)?(?:\s+\d+\/\d+)?\b/g, " ")
    .replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, " ")
    .replace(/\bx\b/g, " ")
    .replace(ingredientContainerWords, " ")
    .replace(ingredientAmountWords, " ")
    .replace(ingredientMeasureWords, " ")
    .replace(ingredientCleanupWords, "")
    .replace(/\s+/g, " ")
    .trim();

  preservedCoreIngredientPhrases.forEach(({ token, value }) => {
    normalized = normalized.replace(token, value);
  });

  return normalized.replace(/^of\s+/, "").replace(/\s+/g, " ").trim();
}

export function normalizeIngredientAliasKey(name: string) {
  return normalizeIngredientName(name)
    .replace(/\b(and|or|with|for|to taste)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalizeIngredientName(
  name: string,
  customAliases: Record<string, string> = {}
): {
  canonicalName: string;
  normalizedName: string;
  mergeWarning?: string;
  mergeSuggestion?: ShoppingListItem["mergeSuggestion"];
} {
  const normalizedName = normalizeIngredientAliasKey(name);
  if (!normalizedName) return { canonicalName: "other", normalizedName };

  const customCanonical = customAliases[normalizedName] ?? customAliases[singularizeIngredientName(normalizedName)];
  if (customCanonical) {
    return {
      canonicalName: normalizeIngredientAliasKey(customCanonical) || normalizedName,
      normalizedName
    };
  }

  for (const rule of ingredientAliasRules) {
    if (rule.patterns.some((pattern) => normalizedName.match(pattern)?.[0] === normalizedName)) {
      return {
        canonicalName: rule.canonicalName,
        normalizedName,
        mergeWarning: rule.possibleMerge?.warning,
        mergeSuggestion: rule.possibleMerge
      };
    }
  }

  return {
    canonicalName: singularizeIngredientName(normalizedName),
    normalizedName
  };
}

function singularizeIngredientName(name: string) {
  const preservedPhrases: Record<string, string> = {
    "__chopped_tomatoes__": "chopped tomatoes",
    "__cherry_tomatoes__": "cherry tomatoes",
    "__tinned_tomatoes__": "tinned tomatoes",
    "__canned_tomatoes__": "canned tomatoes",
    "__flat_rice_noodles__": "flat rice noodles",
    "__rice_noodles__": "rice noodles",
    "__egg_noodles__": "egg noodles",
    "__udon_noodles__": "udon noodles"
  };

  let normalized = name;
  Object.values(preservedPhrases).forEach((phrase, index) => {
    normalized = normalized.replace(new RegExp(`\\b${phrase}\\b`, "g"), Object.keys(preservedPhrases)[index]);
  });

  const singularized = normalized
    .replace(/\b([a-z]*berr|cherr)ies\b/g, "$1y")
    .replace(/\bchillies\b/g, "chilli")
    .replace(/\b(tomatoes)\b/g, "tomato")
    .replace(/\b(potatoes)\b/g, "potato")
    .replace(/\b(leaves)\b/g, "leaf")
    .replace(/\b(cloves)\b/g, "clove")
    .replace(/\b([a-z]{4,})s\b/g, (word, stem: string) => /[su]$/.test(stem) ? word : stem)
    .trim();

  return Object.entries(preservedPhrases).reduce((value, [token, phrase]) => value.replace(new RegExp(token, "g"), phrase), singularized);
}

export function validateIngredientLine(line: string, strict = false) {
  const cleaned = line.replace(/^[-*•]\s*/, "").trim();
  const reasons: string[] = [];

  if (!cleaned) reasons.push("Blank line");
  if (cleaned.length > 170) reasons.push("Too long to be a normal ingredient line");
  if (!/[a-zA-Z]/.test(cleaned)) reasons.push("No ingredient name found");
  // These product descriptions aren't Pinterest controls or nutrition panels.
  const pageText = cleaned.replace(/\b(?:pin bones?|(?:full|low|half|reduced|non|zero)[- ](?:fat|sodium)|fat[- ]free|high[- ]protein)\b/gi, " ");
  if (ingredientRejectPatterns.some((pattern) => pattern.test(pageText))) reasons.push("Looks like page text rather than an ingredient");
  if (/^[A-Z\s]{3,}$/.test(cleaned) && cleaned.split(/\s+/).length <= 4) reasons.push("Looks like a heading");

  const hasQuantityOrUnit = /^[-*•]?\s*(\d|[¼½¾⅓⅔⅛⅜⅝⅞])/.test(cleaned) || new RegExp(`\\b(${Object.keys(unitAliases).join("|")})\\b`, "i").test(cleaned);
  const hasFoodWord = ingredientValidationFoodWords.test(cleaned);
  const wordCount = cleaned.split(/\s+/).filter(Boolean).length;

  if (strict && !hasQuantityOrUnit && !hasFoodWord) reasons.push("No clear food, quantity, or unit found");
  if (strict && wordCount > 14 && !hasQuantityOrUnit) reasons.push("Too wordy for a reliable ingredient");
  if (strict && /[.!?]$/.test(cleaned) && !hasQuantityOrUnit) reasons.push("Looks like a sentence");

  return {
    valid: reasons.length === 0,
    reasons
  };
}

export function isLikelyIngredientLine(line: string, strict = false) {
  return validateIngredientLine(line, strict).valid;
}

export function normalizeUnit(unit?: string) {
  if (!unit) return "";
  const cleaned = unit.toLowerCase().replace(/[.]/g, "").trim();
  return unitAliases[cleaned] ?? cleaned;
}

export function ingredientIncludedInShopping(ingredient: Ingredient, excluded: string[] = []) {
  if (typeof ingredient.shoppingIncluded === "boolean") return ingredient.shoppingIncluded;
  const name = canonicalizeIngredientName(ingredient.name).canonicalName;
  if (/^(?:(?:tap|cold|hot|boiling|warm) )*water$/.test(name)) return false;
  return !excluded.some(value => canonicalizeIngredientName(value).canonicalName === name);
}

export function standardizeIngredientQuantity(quantity?: number, unit?: string) {
  const normalizedUnit = normalizeUnit(unit);
  if (typeof quantity !== "number") return { quantity, unit: normalizedUnit };

  const metricConversions: Record<string, { factor: number; unit: "g" | "ml" }> = {
    oz: { factor: 28.3495, unit: "g" },
    lb: { factor: 453.592, unit: "g" },
  };
  const conversion = metricConversions[normalizedUnit];
  if (!conversion) return { quantity, unit: normalizedUnit };

  const convertedQuantity = quantity * conversion.factor;
  return {
    quantity: Math.round(convertedQuantity * 10) / 10,
    unit: conversion.unit
  };
}

function readLeadingQuantity(value: string) {
  const match = value.match(/^((?:\d+\s+\d+\/\d+)|(?:\d+\/\d+)|(?:\d+(?:\.\d+)?)|[¼½¾⅓⅔⅛⅜⅝⅞])\s*(.*)$/);
  if (!match) return { quantity: undefined, rest: value.trim() };
  return {
    quantity: parseQuantity(match[1]),
    rest: match[2].trim()
  };
}

function splitIngredientUnit(rest: string, hasQuantity: boolean) {
  const words = rest.split(/\s+/).filter(Boolean);
  if (!hasQuantity || words.length < 2) return { unit: "", name: rest };

  const twoWordCandidate = words.slice(0, 2).join(" ").toLowerCase().replace(/[.]/g, "");
  const oneWordCandidate = words[0].toLowerCase().replace(/[.]/g, "");

  if (unitAliases[twoWordCandidate]) {
    return {
      unit: normalizeUnit(twoWordCandidate),
      name: words.slice(2).join(" ").trim()
    };
  }

  if (unitAliases[oneWordCandidate]) {
    return {
      unit: normalizeUnit(oneWordCandidate),
      name: words.slice(1).join(" ").trim()
    };
  }

  return { unit: "", name: rest };
}

export function parseTags(value: string) {
  return value
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean)
    .filter((tag, index, tags) => tags.indexOf(tag) === index);
}

export function isAutomaticRecipeTag(tag: string) {
  return automaticTagSet.has(canonicalTag(tag));
}

export function normalizeSuppressedAutomaticTags(tags?: string[]) {
  return (tags ?? [])
    .map(canonicalTag)
    .filter((tag) => automaticTagSet.has(tag))
    .filter((tag, index, allTags) => allTags.indexOf(tag) === index);
}

export function cleanOcrRecipeText(text: string) {
  return text
    .replace(/\r/g, "\n")
    .replace(/[|]+/g, " ")
    .replace(/[“”]/g, "\"")
    .replace(/[‘’]/g, "'")
    .replace(/[•·]/g, "\n")
    .replace(/\b(?:l|I)\s*(?:tbsp|tsp|cup|cups|g|kg|ml|l)\b/gi, (match) => match.replace(/^(?:l|I)/i, "1"))
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export function draftFromOcrText(text: string, fileName = "Recipe book import") {
  const cleanedText = cleanOcrRecipeText(text);
  const draft = parseRecipeText(cleanedText, "photo");
  const warnings = [...draft.warnings];

  if (cleanedText.length < 120) {
    warnings.push("Only a small amount of text was found. Check the crop or retake the photo.");
  }

  if (draft.ingredients.length < 2) {
    warnings.push("Ingredient extraction looks incomplete. Review against the photo before saving.");
  }

  return {
    ...draft,
    title: draft.title === "Imported recipe" ? fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ") : draft.title,
    tags: Array.from(new Set([...draft.tags, "photo import"])),
    rawText: cleanedText,
    sourceText: text,
    ingredients: draft.ingredients,
    warnings: Array.from(new Set([...warnings, "Nothing has been saved to the recipe library yet."]))
  };
}

export const inferAutomaticRecipeTags = inferredRecipeTags;

export function mergeAutomaticRecipeTags(
  manualTags: string[],
  recipe: Parameters<typeof standardRecipeTags>[1],
  suppressedAutoTags: string[] = []
) {
  return standardRecipeTags(manualTags, recipe, suppressedAutoTags);
}

export function inferRecipeMealTypes(recipe: Pick<Recipe, "title" | "tags" | "ingredients">) {
  const text = [recipe.title, ...recipe.tags, ...recipe.ingredients.map((ingredient) => ingredient.name)].join(" ").toLowerCase();
  const inferred: MealSlot[] = [];

  if (/\b(breakfast|brunch|oats|porridge|cereal|pancake|pancakes|granola|toast|smoothie|omelette|yoghurt|yogurt)\b/.test(text)) {
    inferred.push("breakfast");
  }

  if (/\b(lunch|sandwich|wrap|salad|soup|leftover|packed lunch|lunchbox)\b/.test(text)) {
    inferred.push("lunch");
  }

  if (/\b(snack|snacks|bites|dip|muffin|cookies|cookie|bar|bars)\b/.test(text) || /\b(starters?|appeti[sz]ers?|desserts?|puddings?|smoothies?)\b/i.test(recipe.title)) {
    inferred.push("snack");
  }

  if (/\b(dinner|tea|supper|roast|traybake|curry|pasta|stir fry|stir-fry|tacos|chilli|chili|stew|risotto)\b/.test(text)) {
    inferred.push("dinner");
  }

  return normalizeMealTypes(inferred, "dinner");
}

export function totalRecipeMinutes(recipe: Pick<Recipe, "prepMinutes" | "cookMinutes" | "totalMinutes">) {
  return recipe.totalMinutes ?? ((recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0));
}

export function completedTotalMinutes(recipe: Pick<Recipe, "prepMinutes" | "cookMinutes" | "totalMinutes">) {
  if (recipe.totalMinutes !== undefined) return recipe.totalMinutes;
  return recipe.prepMinutes !== undefined && recipe.cookMinutes !== undefined && recipe.prepMinutes >= 0 && recipe.cookMinutes >= 0
    ? recipe.prepMinutes + recipe.cookMinutes : undefined;
}

export function shoppingItemCategoryKey(item: Pick<ShoppingListItem, "name" | "canonicalName">, aliases: Record<string, string> = {}) {
  return canonicalizeIngredientName(item.canonicalName || item.name, aliases).canonicalName;
}

export function shoppingListIncludesExtra(items: ShoppingListItem[], name: string, aliases: Record<string, string> = {}) {
  const key = canonicalizeIngredientName(name, aliases).canonicalName;
  return Boolean(key) && items.some((item) =>
    [item.name, item.canonicalName, ...(item.sourceIngredients ?? [])].some((value) =>
      value && canonicalizeIngredientName(value, aliases).canonicalName === key
    )
  );
}

export function itemsForAsdaHelper(items: ShoppingListItem[], statuses: Record<string, StoreShoppingStatus>) {
  return items.filter((item) => !item.checked && statuses[item.id] !== "added");
}

export function inferCategory(name: string): GroceryCategory {
  const normal = normalizeIngredientName(name);
  const canonical = canonicalizeIngredientName(name).canonicalName;
  const searchable = `${normal} ${canonical}`;

  // Product type takes precedence over flavour: fish sauce isn't fresh fish.
  if (/\b(frozen|ice cream)\b/.test(searchable)) return "Frozen";
  if (/\b(stock|broth|bouillon|pesto|chutney|tahini|syrup|harissa|worcestershire|creamed coconut|coconut cream|cream of tartar)\b/.test(searchable)
    || /\b(?:peanut|almond|cashew|nut|sunflower seed) butter\b|\bbutter beans?\b/.test(searchable)
    || /\b(?:fish|oyster|soy|hoisin|bbq|barbecue|chilli|chili|tomato|pasta) sauce\b/.test(searchable)
    || /\b(?:tamarind|curry|korma|chilli|ginger|garlic) paste\b/.test(searchable)
    || /\b(?:chilli|chili|garlic|olive|sesame|basil) oil\b|\b(?:red|white) wine\b/.test(searchable)) return "Pantry";
  if (/\b(fresh (?:basil|mint|thyme|dill|rosemary|sage|oregano|chillies|chilli)|(?:red|green) chill(?:i|ies)|green beans?|fresh peas)\b/.test(searchable) && !/\b(flakes?|powder|dried|ground)\b/.test(searchable)) return "Produce";
  if (/\b(?:garlic powder|onion powder|(?:ground|dried) (?:ginger|coriander|mint|rosemary|marjoram|sage|parsley|garlic|dill)|(?:coriander|fennel|mustard) seeds?|garam masala|ras el hanout|turmeric|seasoning|nutmeg)\b/.test(searchable)) return "Spices";

  if (/\b(chicken|duck|beef|pork|fish|salmon|tuna|prawn|shrimp|turkey|bacon|sausage|lamb|ham|steak|mince|cod|haddock|trout|chorizo|pancetta|salami|mackerel|sea bass)\b/.test(searchable)) {
    return "Meat & Fish";
  }

  if (/\b(coconut milk|egg noodles?)\b/.test(searchable)) {
    return "Pantry";
  }

  if (/\b(milk|cheese|yogurt|yoghurt|butter|cream|egg|parmesan|cheddar|mozzarella|custard|feta|ricotta|halloumi|paneer|creme fraiche|mascarpone)\b/.test(searchable)) {
    return "Dairy & Eggs";
  }

  if (/\b(bread|flatbread|naan|paratha|bagel|wrap|tortilla|buns?|bread rolls?|pitta|pita|crumpet|croissant|muffin|cake|bap)\b/.test(searchable)) {
    return "Bakery";
  }

  if (/\bpeas\b/.test(searchable)) {
    return "Frozen";
  }

  if (/\b(salt|black pepper|white pepper|peppercorn|paprika|cumin|cinnamon|oregano|basil|thyme|chilli|chili|curry|spice)\b/.test(searchable)) {
    return "Spices";
  }

  if (/\b(chopped tomatoes|tinned tomatoes|canned tomatoes|tin of tomatoes|can of tomatoes|tomato puree|tomato purée|tomato paste|passata)\b/.test(searchable)) {
    return "Pantry";
  }

  if (/\b(chickpeas?|tagliatelle|lasagne|fusilli|spaghetti|penne|orzo|couscous|quinoa|barley|cornflour|cornstarch|oats|capers?|olives?|nuts|(?:pumpkin|sesame|sunflower) seeds?)\b/.test(searchable)) return "Pantry";
  if (/\b(spinach|kale|shallot|tomatoes|mint|sage|rosemary|dill|raspberry|strawberry|blueberry|blackberry|pomegranate|mango|kiwi|asparagus|salad|vegetable|chinese leaf)\b/.test(searchable) && !/\b(oil|dried)\b/.test(searchable)) return "Produce";
  if (
    /\b(onion|garlic|tomato|pepper|carrot|potato|lettuce|lemon|lime|apple|banana|mushroom|broccoli|courgette|zucchini|avocado|herb|coriander|cilantro|parsley|ginger|orange|pear|grape|berry|berries|cucumber|celery|leek|cabbage|cauliflower|sweetcorn|aubergine|eggplant|squash)\b/.test(
      searchable
    )
  ) {
    return "Produce";
  }

  if (/\b(rice|pasta|flour|sugar|oil|vinegar|bean|lentil|stock|broth|oat|cereal|noodle|soy sauce|honey|coffee|tea bags?|biscuit|cracker|ketchup|mayonnaise|mustard|jam|peanut butter)\b/.test(searchable)) {
    return "Pantry";
  }

  return "Other";
}

export function parseQuantity(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const unicodeFractions: Record<string, number> = {
    "¼": 0.25,
    "½": 0.5,
    "¾": 0.75,
    "⅓": 1 / 3,
    "⅔": 2 / 3,
    "⅛": 0.125,
    "⅜": 0.375,
    "⅝": 0.625,
    "⅞": 0.875
  };

  if (unicodeFractions[trimmed]) return unicodeFractions[trimmed];

  const mixed = trimmed.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  }

  const fraction = trimmed.match(/^(\d+)\/(\d+)$/);
  if (fraction) {
    return Number(fraction[1]) / Number(fraction[2]);
  }

  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? numeric : undefined;
}

export function parseIngredientLine(line: string, options: { strict?: boolean } = {}): Ingredient {
  const cleaned = line.replace(/^[-*•]\s*/, "").trim();
  const pack = cleaned.match(/^(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(g|ml)\s*(tins?|cans?|packs?|jars?|bottles?)?\s*(?:of\s+)?(.+)$/i);
  if (pack) return { ...parseIngredientLine(`${pack[1]} ${pack[4] || "pack"} ${pack[5]}`, options), originalLine: cleaned,
    packSize: Number(pack[2]), packUnit: pack[3].toLowerCase() as "g" | "ml", weightBasis: "net" };
  const parsedQuantity = readLeadingQuantity(cleaned);
  const parsedUnit = splitIngredientUnit(parsedQuantity.rest, typeof parsedQuantity.quantity === "number");
  const quantity = parsedQuantity.quantity;
  const unit = parsedUnit.unit || (typeof parsedQuantity.quantity === "number" ? "item" : "");
  const name = parsedUnit.name || parsedQuantity.rest || cleaned;
  const validation = validateIngredientLine(cleaned, options.strict);
  const canonical = canonicalizeIngredientName(name);
  const confidence =
    validation.valid && quantity && name.length > 2
      ? "high"
      : validation.valid && (quantity || ingredientValidationFoodWords.test(name))
        ? "medium"
        : "low";

  return {
    id: createId("ing"),
    name,
    quantity,
    unit,
    category: inferCategory(name),
    canonicalName: canonical.canonicalName,
    originalLine: cleaned,
    confidence,
    needsReview: confidence !== "high" || !validation.valid,
    role: /\boptional\b/i.test(cleaned) ? "optional" : "required"
  };
}

const sideHeading = /^(?:to serve|serve with|for serving|(?:(?:for the |optional )?side(?:s| dishes?)?))\s*:?$/i;
const sideSuffix = /(?:[,;]\s*|\s+)\(?(?:to serve|for serving|optional side|as (?:an optional |a )?side)\)?\.?$/i;
const sideFood = /\b(?:rice|naan|flatbreads?|parathas?|noodles|salad|pitta|pita|couscous|quinoa|potatoes|bread|broccoli|peas|pasta)\b/i;
const alternativeFood = /\b(?:tofu|tempeh|halloumi|paneer|turkey|lamb|chickpeas|aubergine|cauliflower|tahini|syrup|pesto|margarine|maple|raspberries|strawberries|cream|nuts|almonds|walnuts|mustard|tamari|ricotta|chard|water|fra[iî]che)\b/i;
const looksLikeFood = (s: string) => ingredientValidationFoodWords.test(s) || sideFood.test(s) || alternativeFood.test(s);

export function ingredientLinesWithRoles(lines: string[]) {
  const rows: { line: string; side: boolean }[] = [];
  let sides = false;
  for (const line of lines) {
    if (sideHeading.test(line)) { sides = true; continue; }
    if (/^(?:ingredients|main|storecupboard|for (?:the )?[\w -]+):?$/i.test(line)) { sides = false; continue; }
    rows.push({ line, side: sides || /^(?:serve with\b|to serve:)/i.test(line) || sideSuffix.test(line) });
  }
  return rows;
}

export function parseRecipeIngredients(lines: string[], method: string[], strict = false, trusted = false) {
  const ingredients: Ingredient[] = [];
  let skipped = 0;
  function append(raw: string, side: boolean, fromMethod = false) {
    const clean = raw.replace(/^[-*•]\s*/, "").replace(/^(?:to serve:\s*|serve with\s*:?\s*)/i, "")
      .replace(sideSuffix, "").trim();
    // Preparation alternatives (e.g. "chopped or grated") are not products.
    // Split only short, recognisable food phrases, keeping the source line intact.
    const expanded = clean.replace(/\s*\(from method\)$/i, "").replace(/\bchicken (breasts?) or (thighs?)\b/i, "chicken $1 or chicken $2")
      .replace(/\b(wholegrain|Dijon) or (wholegrain|Dijon) mustard\b/i, "$1 mustard or $2 mustard")
      .replace(/\b(green|Puy) or (green|Puy) lentils\b/i, "$1 lentils or $2 lentils")
      .replace(/\b(purple-sprouting|Tenderstem) or (purple-sprouting|Tenderstem) broccoli\b/i, "$1 broccoli or $2 broccoli")
      .replace(/\b(beef|lamb|pork|turkey) or (beef|lamb|pork|turkey) mince\b/i, "$1 mince or $2 mince")
      .replace(/\b(olive|neutral|vegetable|sunflower) or (olive|neutral|vegetable|sunflower) oil\b/i, "$1 oil or $2 oil")
      .replace(/\b(red|green) or (red|green) pesto\b/i, "$1 pesto or $2 pesto");
    const parts = expanded.split(/,?\s+or\s+/i);
    const simple = parts.length > 1 && parts.every(p => looksLikeFood(p.split(",")[0]) && !/^[\s]*(?:paste|serve) with\b|[;()]/i.test(p) && p.split(/\s+/).length <= 10);
    const items = (simple ? parts : [clean]).map(part => parseIngredientLine(part, { strict }));
    const group = simple ? items.map(row => row.name.split(",")[0].trim()).join(" / ") : undefined;
    items.forEach((row, index) => {
      const listed = fromMethod && ingredients.find(i => i.canonicalName === row.canonicalName);
      if (listed) {
        if (group && listed.role === "side" && !listed.choiceGroup) listed.choiceGroup = group;
        return;
      }
      if (index && row.quantity === undefined && items[0].quantity !== undefined && !items[0].packSize) {
        row.quantity = items[0].quantity; row.unit = items[0].unit;
        row.confidence = items[0].confidence; row.needsReview = items[0].needsReview;
      }
      ingredients.push({ ...row, role: side ? "side" : simple ? "optional" : row.role, choiceGroup: group, originalLine: raw });
    });
  }
  for (const { line, side } of ingredientLinesWithRoles(lines)) {
    if (!trusted && !isLikelyIngredientLine(line, strict) && !(side && looksLikeFood(line))) { skipped++; continue; }
    append(line, side);
  }
  // Only add simple named accompaniments, never the rest of a method sentence.
  for (const step of method) {
    const m = step.match(/(?:^|[.!?]\s+)serve with\s+([^.!?;]+)[.!?]?$/i);
    if (m && m[1].split(/\s+or\s+/i).every(s => /^(?:(?:plain|white|brown|fluffy|steamed|warm|cooked|basmati|green|crusty|new)\s+){0,3}(?:rice|naan|flatbreads?|parathas?|noodles|salad|pitta|couscous|quinoa|potatoes|bread|broccoli|peas|pasta)$/i.test(s))) append(m[1], true, true);
  }
  return { ingredients, skipped };
}

export function parseRecipeText(text: string, importedFrom: ImportDraft["importedFrom"], sourceUrl?: string): ImportDraft {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lowerLines = lines.map((line) => line.toLowerCase());
  const title =
    lines.find((line) => !/^(ingredients|method|directions|instructions|serves|servings)/i.test(line)) ||
    "Imported recipe";
  const servingsMatch = text.match(/\b(?:serves|servings)\s*:?\s*(\d+)/i);
  const servings = servingsMatch ? Number(servingsMatch[1]) : 4;
  const ingredientStart = lowerLines.findIndex((line) => /^ingredients:?$/.test(line));
  const methodStart = lowerLines.findIndex((line) => /^(method|directions|instructions):?$/.test(line));
  let inSides = false;
  const ingredientLines =
    ingredientStart >= 0
      ? lines.slice(ingredientStart + 1, methodStart > ingredientStart ? methodStart : undefined)
      : lines.slice(/^[-*•]?\s*[\d¼½¾⅓⅔⅛⅜⅝⅞]/.test(title) ? 0 : lines.indexOf(title) + 1, methodStart >= 0 ? methodStart : undefined)
          .filter(line => {
            if (sideHeading.test(line)) { inSides = true; return true; }
            if (/^(?:main|storecupboard|for (?:the )?[\w -]+):?$/i.test(line)) { inSides = false; return true; }
            return !/^\d+[.)]\s/.test(line) && (/^(?:[-*•]?\s*[\d¼½¾⅓⅔⅛⅜⅝⅞]|to serve:|serve with\b)/i.test(line)
              || ((inSides || sideSuffix.test(line) || /\sor\s/i.test(line)) && looksLikeFood(line)));
          });
  const methodLines =
    methodStart >= 0
      ? lines.slice(methodStart + 1)
      : lines.filter((line) => /^\d+[.)]\s+/.test(line)).map((line) => line.replace(/^\d+[.)]\s+/, ""));
  const { ingredients, skipped } = parseRecipeIngredients(ingredientLines, methodLines, importedFrom === "url");
  const warnings: string[] = [];
  if (skipped) warnings.push(`${skipped} source lines were not recognised as ingredients. Check the original source.`);

  if (!servingsMatch) warnings.push("Servings were not found, so the draft defaults to 4.");
  if (ingredients.length === 0) warnings.push("No clear ingredient list was detected. Add ingredients before saving.");
  if (ingredients.some((ingredient) => ingredient.confidence === "low" || ingredient.needsReview)) {
    warnings.push("Some ingredient quantities or units need review.");
  }

  return {
    id: createId("draft"),
    sourceText: text,
    title,
    servings,
    prepMinutes: textTime(text, "prep(?:aration)?"),
    cookMinutes: textTime(text, "cook(?:ing)?"),
    totalMinutes: textTime(text, "total"),
    mealTypes: inferRecipeMealTypes({ title, tags: [], ingredients }),
    tags: [],
    ingredients,
    instructions: methodLines.length > 0 ? methodLines : ["Add cooking instructions."],
    source: sourceUrl,
    sourceUrl,
    suppressedAutoTags: [],
    warnings,
    importedFrom
  };
}

function textTime(text: string, label: string) {
  const match = text.match(new RegExp(`\\b${label}(?:\\s+time)?\\s*:?\\s*((?:\\d+\\s*(?:hours?|hrs?|minutes?|mins?)\\s*)+)`, "i"));
  if (!match) return undefined;
  const hours = Number(match[1].match(/(\d+)\s*(?:hours?|hrs?)/i)?.[1] ?? 0);
  const minutes = Number(match[1].match(/(\d+)\s*(?:minutes?|mins?)/i)?.[1] ?? 0);
  return hours * 60 + minutes;
}

export function draftToRecipe(draft: ImportDraft): Recipe {
  const now = new Date().toISOString();

  return {
    ingredientOptionsVersion: 1,
    confirmedTags: draft.confirmedTags,
    provenanceTags: draft.provenanceTags,
    householdTags: draft.householdTags,
    reviewAcknowledgements: draft.reviewAcknowledgements,
    sourceText: draft.sourceText ?? draft.rawText,
    id: createId("recipe"),
    title: draft.title.trim() || "Untitled recipe",
    servings: Math.max(1, Number(draft.servings) || 4),
    mealTypes: normalizeMealTypes(draft.mealTypes),
    snackGroup: draft.snackGroup?.trim().replace(/\s+/g, " ") || undefined,
    prepMinutes: draft.prepMinutes,
    cookMinutes: draft.cookMinutes,
    totalMinutes: completedTotalMinutes(draft),
    notes: draft.notes,
    tags: draft.tags,
    favorite: false,
    visibility: draft.visibility ?? "household",
    ingredients: draft.ingredients.map((ingredient) => ({
      ...ingredient,
      id: ingredient.id || createId("ing"),
      category: ingredient.category || inferCategory(ingredient.name),
      canonicalName: ingredient.canonicalName || canonicalizeIngredientName(ingredient.name).canonicalName,
      needsReview: ingredient.needsReview ?? ingredient.confidence === "low",
      role: ingredient.role ?? "required"
    })),
    instructions: draft.instructions.filter(Boolean),
    source: draft.source?.trim() || draft.sourceUrl,
    sourceUrl: draft.sourceUrl,
    photoDataUrl: draft.photoDataUrl,
    mealImageUrl: draft.mealImageUrl,
    mealImagePath: draft.mealImagePath,
    suppressedAutoTags: normalizeSuppressedAutomaticTags(draft.suppressedAutoTags),
    importedFrom: draft.importedFrom,
    createdAt: now,
    updatedAt: now
  };
}

export function recipeToDraft(recipe: Recipe): ImportDraft {
  return {
    confirmedTags: recipe.confirmedTags,
    provenanceTags: recipe.provenanceTags,
    householdTags: recipe.householdTags,
    reviewAcknowledgements: recipe.reviewAcknowledgements,
    sourceText: recipe.sourceText,
    id: createId("draft"),
    title: recipe.title,
    servings: recipe.servings,
    mealTypes: normalizeMealTypes(recipe.mealTypes, inferRecipeMealTypes(recipe)[0]),
    snackGroup: recipe.snackGroup,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    totalMinutes: completedTotalMinutes(recipe),
    notes: recipe.notes,
    tags: recipe.tags,
    visibility: recipe.visibility ?? "household",
    ingredients: recipe.ingredients.map((ingredient) => ({ ...ingredient, canonicalName: canonicalizeIngredientName(ingredient.canonicalName || ingredient.name).canonicalName, role: ingredient.role ?? "required" })),
    instructions: [...recipe.instructions],
    source: recipe.source ?? recipe.sourceUrl,
    sourceUrl: recipe.sourceUrl,
    photoDataUrl: recipe.photoDataUrl,
    mealImageUrl: recipe.mealImageUrl,
    mealImagePath: recipe.mealImagePath,
    suppressedAutoTags: normalizeSuppressedAutomaticTags(recipe.suppressedAutoTags),
    warnings: [],
    importedFrom: recipe.importedFrom ?? "manual"
  };
}

export type PlannedRecipePortions = Pick<PlannedMeal, "peopleCount" | "selectedIngredientIds" | "extraSideIngredients" | "notes">;

export function ingredientChoiceGroups(ingredients: Ingredient[]) {
  const groups = new Map<string, Ingredient[]>();
  for (const row of ingredients) if (row.role === "optional") {
    const key = row.choiceGroup || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return Array.from(groups, ([key, options]) => ({ key, options }));
}

// Explicit alternatives need one ingredient even before a user opens the
// planner. Legacy optional extras without a group remain opt-in.
export function plannedChoiceIds(ingredients: Ingredient[], ids: string[] = []) {
  return ingredientChoiceGroups(ingredients).flatMap(({ key, options }) => {
    const picked = options.find(row => ids.includes(row.id)) ?? (key ? options[0] : undefined);
    return picked ? [picked.id] : [];
  });
}

// Sides are stored in quantities for the meal, not for the base recipe.
function forEachPlannedIngredient(recipe: Recipe, meal: PlannedRecipePortions, add: (ingredient: Ingredient, factor: number, side?: boolean) => void) {
  if (meal.peopleCount <= 0) return;
  const factor = meal.peopleCount / Math.max(1, recipe.servings);
  const choices = plannedChoiceIds(recipe.ingredients, meal.selectedIngredientIds);
  for (const ingredient of recipe.ingredients) {
    const included = ingredient.role === "optional" && ingredient.choiceGroup ? choices.includes(ingredient.id) : meal.selectedIngredientIds?.includes(ingredient.id);
    if ((ingredient.role ?? "required") === "required" || included) add(ingredient, factor);
  }
  for (const side of meal.extraSideIngredients ?? []) if (side.name.trim()) add(side, 1, true);
}

export function plannedRecipeIngredients(recipe: Recipe, meal: PlannedRecipePortions): Ingredient[] {
  const result: Ingredient[] = [];
  forEachPlannedIngredient(recipe, meal, (ingredient, factor) => result.push({
    ...ingredient, quantity: ingredient.quantity === undefined ? undefined : ingredient.quantity * factor
  }));
  return result;
}

export function cookingQuantity(value: number): string {
  const rounded = Number(value.toPrecision(14));
  // Keep useful fractions exact when their decimal representation repeats.
  if (String(rounded).split(".")[1]?.length > 6) {
    for (let denominator = 3; denominator <= 32; denominator++) {
      const numerator = Math.round(value * denominator);
      if (numerator && Math.abs(value * denominator - numerator) < 1e-10) return `${numerator}/${denominator}`;
    }
  }
  return String(rounded);
}

function scaleIngredient(ingredient: Ingredient, factor: number) {
  return {
    ...ingredient,
    quantity: typeof ingredient.quantity === "number" ? ingredient.quantity * factor : undefined,
    unit: normalizeUnit(ingredient.unit)
  };
}

function formatNumber(value: number) {
  if (Number.isInteger(value)) return `${value}`;
  if (value < 10) return `${Math.round(value * 10) / 10}`;
  return `${Math.round(value)}`;
}

export function displayQuantity(quantity?: number, unit?: string) {
  if (typeof quantity !== "number") return unit ? unit : "";
  const normalUnit = normalizeUnit(unit);

  if (normalUnit === "tsp") {
    return Math.abs(quantity % 3) < 0.001 ? `${formatNumber(quantity / 3)} tbsp` : `${formatNumber(quantity)} tsp`;
  }

  if (normalUnit === "g" && quantity >= 1000) {
    return `${formatNumber(quantity / 1000)} kg`;
  }

  if (normalUnit === "ml" && quantity >= 1000) {
    return `${formatNumber(quantity / 1000)} l`;
  }

  return `${formatNumber(quantity)}${normalUnit ? ` ${normalUnit}` : ""}`;
}

function conversionNote(originalQuantity?: number, originalUnit?: string, convertedQuantity?: number, convertedUnit?: string) {
  if (typeof originalQuantity !== "number" || typeof convertedQuantity !== "number") return "";
  const unit = normalizeUnit(originalUnit);
  if (!unit || ["g", "kg", "ml", "l", "tsp", "tbsp"].includes(unit)) return "";
  const converted = displayQuantity(convertedQuantity, convertedUnit);
  const original = displayQuantity(originalQuantity, unit);
  return `${original} converted to ${converted}`;
}

function isStaple(name: string, staples: string[]) {
  const normalName = normalizeIngredientName(name);
  return staples.some((staple) => normalName.includes(normalizeIngredientName(staple)));
}

export function shoppingConversion(unit: string, system?: Ingredient["measurementSystem"]) {
  if (!["cup", "fl oz", "pt", "qt", "gal", "tsp", "tbsp"].includes(unit)) return unitConversions[unit];
  if (!system) return ["tsp", "tbsp"].includes(unit) ? unitConversions[unit] : undefined;
  const factors = system === "us" ? { cup: 236.588, "fl oz": 29.5735, pt: 473.176, qt: 946.353, gal: 3785.41, tsp: 4.92892, tbsp: 14.7868 }
    : { cup: 250, "fl oz": 28.4131, pt: 568.261, qt: 1136.52, gal: 4546.09, tsp: 5, tbsp: 15 };
  return { family: "volume", base: "ml", factor: factors[unit as keyof typeof factors] };
}

export function convertShoppingAmount(amount: number | undefined, from: string, to: string, system?: Ingredient["measurementSystem"]) {
  if (amount === undefined || from === to) return amount;
  const a = shoppingConversion(normalizeUnit(from), system), b = shoppingConversion(normalizeUnit(to), system);
  return a && b && a.family === b.family ? Number((amount * a.factor / b.factor).toPrecision(12)) : undefined;
}

export function generateShoppingList(
  recipes: Recipe[],
  plannedMeals: PlannedMeal[],
  settings: AppSettings,
  shoppingChecks: Record<string, boolean>,
  hiddenShoppingItems: Record<string, boolean>,
  manualItems: ShoppingListItem[]
) {
  type Bucket = {
    key: string;
    mergeKey: string;
    splitGroupKey?: string;
    name: string;
    canonicalName: string;
    category: GroceryCategory;
    unitFamily?: string;
    baseUnit?: string;
    quantity?: number;
    sourceCount: number;
    sourceMeals: Set<string>;
    sourceRecipeIds: Set<string>;
    sourceIngredients: Set<string>;
    sources: Map<string, ShoppingIngredientSource>;
    conversionNotes: Set<string>;
    mergeWarnings: Set<string>;
    mergeSuggestion?: ShoppingListItem["mergeSuggestion"];
    canSplitMerge?: boolean;
    splitFromConsolidation?: boolean;
    incompatible?: boolean;
    staple: boolean;
  };

  const buckets = new Map<string, Bucket>();

  plannedMeals.forEach((meal) => {
    if (!meal.recipeId) return;
    const recipe = recipes.find((item) => item.id === meal.recipeId);
    if (!recipe) return;
    if (meal.peopleCount <= 0) return;
    const plannedRecipe = recipe;


    function addIngredientToBuckets(ingredient: Ingredient, ingredientFactor: number, side = false) {
      if (!(meal.shoppingInclusions?.[ingredient.id] ?? ingredientIncludedInShopping(ingredient, settings.excludedShoppingIngredients))) return;
      const sourceKey = JSON.stringify([side ? "side" : "recipe", side ? meal.id : plannedRecipe.id, ingredient.id]);
      const original = JSON.stringify([ingredient.name, ingredient.canonicalName, ingredient.quantity, ingredient.unit, ingredient.packSize, ingredient.packUnit, ingredient.weightBasis]);
      const saved = settings.shoppingCorrections?.[sourceKey];
      const edit = saved?.original === original ? saved : undefined;
      const input = edit ? { ...ingredient, canonicalName: edit.name, unit: edit.unit, quantity: edit.quantity,
        packSize: edit.unit === normalizeUnit(ingredient.unit) ? ingredient.packSize : undefined } : ingredient;
      const scaled = scaleIngredient(input, ingredientFactor);
      const savedShoppingName = scaled.canonicalName ? singularizeIngredientName(normalizeIngredientAliasKey(scaled.canonicalName)) : "";
      const canonical = savedShoppingName
        ? { canonicalName: savedShoppingName, normalizedName: savedShoppingName }
        : canonicalizeIngredientName(scaled.name, settings.ingredientAliases ?? {});
      const nameKey = canonical.canonicalName;
      const source: ShoppingIngredientSource = {
        key: sourceKey, original, name: nameKey, quantity: input.quantity, unit: scaled.unit,
        system: settings.measurementSystem ?? input.measurementSystem,
        label: side ? `${plannedRecipe.title} (side, ${meal.date})` : `${plannedRecipe.title} (serves ${plannedRecipe.servings})`,
        packLabel: input.packSize && input.packUnit ? `${input.packSize} ${input.packUnit} per ${scaled.unit}` : undefined
      };
      const packed = scaled.packSize && scaled.packUnit && ["can", "pack", "jar", "bottle"].includes(normalizeUnit(scaled.unit));
      const normalizedUnit = packed ? scaled.packUnit! : normalizeUnit(scaled.unit);
      if (packed && typeof scaled.quantity === "number") scaled.quantity *= scaled.packSize!;
      const conversion = shoppingConversion(normalizedUnit, source.system);
      const quantity = typeof scaled.quantity === "number" && conversion ? scaled.quantity * conversion.factor : scaled.quantity;
      const family = conversion?.family ?? (scaled.unit ? `raw-${scaled.unit}` : "no-unit");
      const baseUnit = conversion?.base ?? scaled.unit ?? "";
      const staple = isStaple(scaled.name, settings.stapleIngredients);
      const note = [conversionNote(scaled.quantity, normalizedUnit, quantity, baseUnit), scaled.weightBasis === "drained" ? "Drained weight; kept separate from net pack weight." : ""].filter(Boolean).join(" ");

      if (staple && !settings.includeStaples) return;

      const mergeKey = `${nameKey}::${family}${scaled.weightBasis === "drained" ? "::drained" : ""}`;
      const key = mergeKey;
      const existing = buckets.get(key);

      function addSourceToBucket(bucket: Bucket) {
        bucket.sourceCount += 1;
        bucket.sourceMeals.add(plannedRecipe.title);
        bucket.sourceRecipeIds.add(plannedRecipe.id);
        bucket.sourceIngredients.add(scaled.name);
        bucket.sources.set(sourceKey, source);
        if (note) bucket.conversionNotes.add(note);
      }

      if (existing && typeof existing.quantity === "number" && typeof quantity === "number") {
        existing.quantity += quantity;
        addSourceToBucket(existing);
      } else if (existing && typeof existing.quantity !== "number" && typeof quantity !== "number") {
        addSourceToBucket(existing);
      } else if (!existing) {
        buckets.set(key, {
          key,
          mergeKey,
          name: nameKey || scaled.name,
          canonicalName: nameKey,
          category: scaled.category,
          unitFamily: family,
          baseUnit,
          quantity,
          sourceCount: 1,
          sourceMeals: new Set([plannedRecipe.title]),
          sourceRecipeIds: new Set([plannedRecipe.id]),
          sourceIngredients: new Set([scaled.name]),
          sources: new Map([[sourceKey, source]]),
          conversionNotes: new Set(note ? [note] : []),
          mergeWarnings: new Set(),
          staple
        });
      } else {
        const separateKey = `${key}::${meal.id}::${ingredient.id}`;
        buckets.set(separateKey, {
          key: separateKey,
          mergeKey,
          name: nameKey || scaled.name,
          canonicalName: nameKey,
          category: scaled.category,
          unitFamily: family,
          baseUnit,
          quantity,
          sourceCount: 1,
          sourceMeals: new Set([plannedRecipe.title]),
          sourceRecipeIds: new Set([plannedRecipe.id]),
          sourceIngredients: new Set([scaled.name]),
          sources: new Map([[sourceKey, source]]),
          conversionNotes: new Set(note ? [note] : []),
          mergeWarnings: new Set(["This ingredient has another quantity or unit that could not be combined safely."]),
          incompatible: true,
          staple
        });
      }
    }

    forEachPlannedIngredient(plannedRecipe, meal, addIngredientToBuckets);
  });

  const generated = Array.from(buckets.values()).map<ShoppingListItem>((bucket) => {
    const id = `shop_${bucket.key}`;
    return {
      id,
      mergeKey: bucket.mergeKey,
      splitGroupKey: bucket.splitGroupKey,
      name: bucket.name,
      canonicalName: bucket.canonicalName,
      quantity: bucket.quantity,
      unit: bucket.baseUnit,
      displayQuantity: displayQuantity(bucket.quantity, bucket.baseUnit),
      category: bucket.category,
      sourceMeals: Array.from(bucket.sourceMeals),
      sourceRecipeIds: Array.from(bucket.sourceRecipeIds),
      sourceIngredients: Array.from(bucket.sourceIngredients),
      ingredientSources: Array.from(bucket.sources.values()),
      conversionNotes: Array.from(bucket.conversionNotes),
      mergeWarnings: Array.from(bucket.mergeWarnings),
      mergeSuggestion: undefined,
      canSplitMerge: false,
      splitFromConsolidation: bucket.splitFromConsolidation,
      canRestoreMerge: false,
      checked: shoppingChecks[id] ?? false,
      staple: bucket.staple,
      incompatible: bucket.incompatible
    };
  });

  return [...generated.filter((item) => !hiddenShoppingItems[item.id]), ...manualItems].map((item) => {
    const override = settings.shoppingCategoryOverrides?.[shoppingItemCategoryKey(item, settings.ingredientAliases)];
    return override && groceryCategories.includes(override) ? { ...item, category: override } : item;
  }).sort((a, b) => {
    const categorySort = groceryCategories.indexOf(a.category) - groceryCategories.indexOf(b.category);
    return categorySort || a.name.localeCompare(b.name);
  });
}

export function seedState(): AppState {
  const todayStart = formatDateKey(startOfWeek(new Date()));
  const days = weekDates(todayStart).map(formatDateKey);
  const now = new Date().toISOString();
  const recipes: Recipe[] = [
    {
      id: "recipe_lentil_ragu",
      title: "Lentil ragu with pasta",
      servings: 4,
      mealTypes: ["dinner"],
      prepMinutes: 10,
      cookMinutes: 35,
      tags: ["vegetarian", "batch cook"],
      favorite: true,
      ingredients: [
        { id: "ing_1", name: "red onion", quantity: 1, unit: "item", category: "Produce", confidence: "high" },
        { id: "ing_2", name: "carrots", quantity: 2, unit: "item", category: "Produce", confidence: "high" },
        { id: "ing_3", name: "dried lentils", quantity: 250, unit: "g", category: "Pantry", confidence: "high" },
        { id: "ing_4", name: "chopped tomatoes", quantity: 2, unit: "can", category: "Pantry", confidence: "high" },
        { id: "ing_5", name: "pasta", quantity: 400, unit: "g", category: "Pantry", confidence: "high" },
        { id: "ing_6", name: "olive oil", quantity: 1, unit: "tbsp", category: "Pantry", confidence: "high" }
      ],
      instructions: ["Soften onion and carrot.", "Add lentils and tomatoes, then simmer.", "Cook pasta and serve with the ragu."],
      importedFrom: "manual",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "recipe_traybake",
      title: "Lemon chicken traybake",
      servings: 4,
      mealTypes: ["dinner"],
      prepMinutes: 15,
      cookMinutes: 45,
      tags: ["family", "low effort"],
      favorite: false,
      ingredients: [
        { id: "ing_7", name: "chicken thighs", quantity: 8, unit: "item", category: "Meat & Fish", confidence: "high" },
        { id: "ing_8", name: "potatoes", quantity: 800, unit: "g", category: "Produce", confidence: "high" },
        { id: "ing_9", name: "lemon", quantity: 1, unit: "item", category: "Produce", confidence: "high" },
        { id: "ing_10", name: "garlic", quantity: 4, unit: "clove", category: "Produce", confidence: "high" },
        { id: "ing_11", name: "dried oregano", quantity: 2, unit: "tsp", category: "Spices", confidence: "high" }
      ],
      instructions: ["Toss everything on a tray.", "Roast until the chicken is cooked and the potatoes are crisp."],
      importedFrom: "manual",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "recipe_oats",
      title: "Apple cinnamon overnight oats",
      servings: 2,
      mealTypes: ["breakfast"],
      prepMinutes: 8,
      cookMinutes: 0,
      tags: ["breakfast", "make ahead"],
      favorite: true,
      ingredients: [
        { id: "ing_12", name: "oats", quantity: 120, unit: "g", category: "Pantry", confidence: "high" },
        { id: "ing_13", name: "milk", quantity: 300, unit: "ml", category: "Dairy & Eggs", confidence: "high" },
        { id: "ing_14", name: "apple", quantity: 1, unit: "item", category: "Produce", confidence: "high" },
        { id: "ing_15", name: "cinnamon", quantity: 1, unit: "tsp", category: "Spices", confidence: "high" }
      ],
      instructions: ["Mix oats, milk, grated apple, and cinnamon.", "Chill overnight."],
      importedFrom: "manual",
      createdAt: now,
      updatedAt: now
    }
  ];

  return {
    recipes,
    installedRecipePacks: [],
    plannedMeals: [
      {
        id: "meal_1",
        date: days[0],
        slot: "dinner",
        recipeId: "recipe_lentil_ragu",
        peopleCount: 4,
        producesLeftovers: true,
        leftoverTargetDate: days[1]
      },
      {
        id: "meal_2",
        date: days[1],
        slot: "breakfast",
        recipeId: "recipe_oats",
        peopleCount: 2
      },
      {
        id: "meal_3",
        date: days[2],
        slot: "dinner",
        recipeId: "recipe_traybake",
        peopleCount: 5
      }
    ],
    dayNotes: {},
    useUpIngredients: [],
    shoppingChecks: {},
    hiddenShoppingItems: {},
    manualShoppingItems: [],
    asdaProductLinks: {},
    asdaProductSelections: {},
    asdaShoppingStatus: {},
    settings: {
      householdName: "Home",
      defaultPeople: 4,
      hiddenSlots: [],
      stapleIngredients: ["salt", "black pepper", "olive oil", "plain flour", "sugar"],
      includeStaples: false,
      ingredientAliases: {},
      shoppingNameVariants: {},
      commonExtraItems: [...defaultCommonExtraItems],
      commonExtraProfiles: {},
      splitShoppingItems: {}
    }
  };
}
