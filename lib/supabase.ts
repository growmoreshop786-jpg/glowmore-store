import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes("YOUR_PROJECT_ID") &&
    !supabaseAnonKey.includes("YOUR_SUPABASE_ANON_KEY")
);

const globalForSupabase = globalThis as typeof globalThis & {
  __glowmoreSupabaseClient?: SupabaseClient | null;
};

function createSingletonSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }

  if (globalForSupabase.__glowmoreSupabaseClient) {
    return globalForSupabase.__glowmoreSupabaseClient;
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  if (typeof window !== "undefined") {
    globalForSupabase.__glowmoreSupabaseClient = client;
  }

  return client;
}

export const supabase = createSingletonSupabaseClient();