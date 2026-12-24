export const DEFAULT_TOWNS_732 = [
  "Howell",
  "Lakewood",
  "Freehold",
  "Toms River",
  "Brick",
  "Jackson",
  "Wall",
  "Manalapan",
  "Marlboro",
  "Old Bridge",
] as const;

export const DEFAULT_CATEGORIES = [
  "plumber",
  "electrician",
  "hair salon",
  "landscaper",
  "auto repair",
  "bakery",
  "HVAC",
  "dentist",
  "pet groomer",
  "tax preparer",
] as const;

export function normalizeTown(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isLikelyNjTown(value: string): boolean {
  const town = normalizeTown(value).toLowerCase();
  if (!town) return false;
  if (town.includes("nj") || town.includes("new jersey")) return true;
  return DEFAULT_TOWNS_732.some((item) => item.toLowerCase() === town);
}

export function nextSweepTarget(index: number): {
  town: string;
  category: string;
  nextIndex: number;
} {
  const towns = DEFAULT_TOWNS_732;
  const categories = DEFAULT_CATEGORIES;
  const total = towns.length * categories.length;
  const safe = ((index % total) + total) % total;
  const town = towns[safe % towns.length];
  const category = categories[Math.floor(safe / towns.length) % categories.length];
  return { town, category, nextIndex: safe + 1 };
}
