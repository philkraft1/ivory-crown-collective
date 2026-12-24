import { randomUUID } from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function leadDedupeKeys(input: {
  placeId?: string;
  phone?: string;
  name: string;
  address?: string;
}): string[] {
  const keys: string[] = [];
  if (input.placeId) keys.push(`place:${input.placeId}`);
  const phone = (input.phone || "").replace(/\D/g, "");
  if (phone.length >= 10) keys.push(`phone:${phone.slice(-10)}`);
  const nameAddress = `${normalizeKey(input.name)}|${normalizeKey(input.address || "")}`;
  if (nameAddress !== "|") keys.push(`na:${nameAddress}`);
  return keys;
}
