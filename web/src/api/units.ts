import type { Unit } from "@/data/units";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function fetchUnits(): Promise<Unit[]> {
  const response = await fetch(`${API_URL}/api/units`);

  if (!response.ok) {
    throw new Error(`Failed to load units: ${response.status}`);
  }

  return response.json();
}
