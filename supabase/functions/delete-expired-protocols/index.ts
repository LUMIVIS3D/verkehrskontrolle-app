import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Fallback-Trigger für die 72h-Löschung. Die eigentliche Löschlogik lebt in
// der SQL-Funktion public.delete_expired_protocols(), die primär von pg_cron
// alle 15 Minuten aufgerufen wird (siehe Migration 20260710120100).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl    = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const client         = createClient(supabaseUrl, serviceRoleKey);

    const { data: deleted, error } = await client.rpc("delete_expired_protocols");

    if (error) {
      throw new Error(`delete_expired_protocols failed: ${error.message}`);
    }

    console.log(`Deleted ${deleted ?? 0} expired protocols`);

    return new Response(
      JSON.stringify({ deleted: deleted ?? 0 }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("delete-expired-protocols error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
