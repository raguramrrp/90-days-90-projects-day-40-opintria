import { useEffect, useState } from "react";

const STORAGE_KEY = "opintria_compare_ids";
const EVENT_NAME = "opintria-compare-change";

export function getCompareIds(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === "number").slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function setCompareIds(ids: number[]): void {
  const clean = Array.from(new Set(ids)).slice(0, 3);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage limits
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function toggleCompareId(id: number): number[] {
  const cur = getCompareIds();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-3);
  setCompareIds(next);
  return next;
}

export function useCompareIds(): number[] {
  const [ids, setIds] = useState<number[]>(getCompareIds);

  useEffect(() => {
    const handler = () => setIds(getCompareIds());
    window.addEventListener(EVENT_NAME, handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(EVENT_NAME, handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  return ids;
}
