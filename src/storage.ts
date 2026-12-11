import { openDB } from "idb";
import { createClient } from "@supabase/supabase-js";
import { bundledSchedule } from "./data";
import { areaId, type Schedule } from "./model";
// Local-file browsers may restrict IndexedDB; retain the bundled schedule anyway.
async function openLocalDatabase() {
  try {
    return await openDB("gomical", 1, {
      upgrade(database) {
        database.createObjectStore("preferences");
        database.createObjectStore("schedules");
      },
    });
  } catch {
    return null;
  }
}
const db = openLocalDatabase();
export async function readPreference<T>(key: string, fallback: T): Promise<T> {
  const database = await db;
  return database
    ? ((await database.get("preferences", key)) ?? fallback)
    : fallback;
}
export async function savePreference(key: string, value: unknown) {
  const database = await db;
  if (database) await database.put("preferences", value, key);
}
export async function loadSchedule(
  addressId = areaId,
): Promise<{ schedule: Schedule; offline: boolean }> {
  let schedule = bundledSchedule(addressId);
  const database = await db;
  const cached = (await database?.get("schedules", addressId)) as
    Schedule | undefined;
  if (
    cached?.area_id === addressId &&
    cached.verified_at &&
    schedule.verified_at &&
    cached.verified_at > schedule.verified_at
  )
    schedule = cached;
  const url = import.meta.env.VITE_SUPABASE_URL,
    key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (url && key && schedule.coverage) {
    try {
      const { data, error } = await createClient(url, key).rpc(
        "get_published_schedule",
        { requested_area: addressId },
      );
      if (error) throw error;
      if (
        data &&
        data.area_id === addressId &&
        data.verified_at &&
        (!schedule.verified_at || data.verified_at >= schedule.verified_at)
      )
        schedule = data as Schedule;
    } catch {
      return { schedule, offline: true };
    }
  }
  await database?.put("schedules", schedule, addressId);
  return { schedule, offline: !navigator.onLine };
}
