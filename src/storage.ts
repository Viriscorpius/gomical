import { openDB } from "idb";
import { createClient } from "@supabase/supabase-js";
import seed from "../public/schedule.json";
import { areaId, type Schedule } from "./model";
const db = openDB("gomical", 1, {
  upgrade(db) {
    db.createObjectStore("preferences");
    db.createObjectStore("schedules");
  },
});
export const readPreference = async <T>(key: string, fallback: T): Promise<T> =>
  (await (await db).get("preferences", key)) ?? fallback;
export const savePreference = async (key: string, value: unknown) => {
  await (await db).put("preferences", value, key);
};
export async function loadSchedule(): Promise<{
  schedule: Schedule;
  offline: boolean;
}> {
  let schedule = seed as Schedule;
  const cached = (await (await db).get("schedules", areaId)) as
    Schedule | undefined;
  if (
    cached &&
    cached.verified_at &&
    (!schedule.verified_at || cached.verified_at > schedule.verified_at)
  )
    schedule = cached;
  const url = import.meta.env.VITE_SUPABASE_URL,
    key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const { data, error } = await createClient(url, key).rpc(
        "get_published_schedule",
        { requested_area: areaId },
      );
      if (error) throw error;
      if (data) {
        schedule = data as Schedule;
        await (await db).put("schedules", schedule, areaId);
      }
    } catch {
      return { schedule, offline: true };
    }
  }
  await (await db).put("schedules", schedule, areaId);
  return { schedule, offline: !navigator.onLine };
}
