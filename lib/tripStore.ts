import { createClient } from "@supabase/supabase-js";
import { ExpenseItem, RouteStop, TripMember } from "./tripsplitEngine";

export interface TripRecord {
  id: string;
  joinCode: string;
  name: string;
  currency: string;
  isClosed: boolean;
  members: TripMember[];
  stops: RouteStop[];
  expenses: ExpenseItem[];
}

const LOCAL_PREFIX = "tripsplit_record_";

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function loadTrip(
  tripId: string,
  fallback: TripRecord
): Promise<TripRecord> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("id", tripId)
        .maybeSingle();

      if (!error && data) {
        return {
          id: data.id,
          joinCode: data.join_code,
          name: data.name,
          currency: data.currency,
          isClosed: Boolean(data.is_closed),
          members: (data.members ?? []) as TripMember[],
          stops: (data.stops ?? []) as RouteStop[],
          expenses: (data.expenses ?? []) as ExpenseItem[],
        };
      }
    } catch {
      // fallback to localStorage
    }
  }

  if (typeof window !== "undefined") {
    const raw = window.localStorage.getItem(`${LOCAL_PREFIX}${tripId}`);
    if (raw) {
      try {
        return JSON.parse(raw) as TripRecord;
      } catch {
        // ignore malformed cache
      }
    }
  }

  return fallback;
}

export async function saveTrip(record: TripRecord): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      `${LOCAL_PREFIX}${record.id}`,
      JSON.stringify(record)
    );
  }

  const supabase = getSupabaseClient();
  if (!supabase) return;

  try {
    await supabase.from("trips").upsert(
      {
        id: record.id,
        join_code: record.joinCode,
        name: record.name,
        currency: record.currency,
        is_closed: record.isClosed,
        members: record.members,
        stops: record.stops,
        expenses: record.expenses,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  } catch {
    // localStorage already updated
  }
}
