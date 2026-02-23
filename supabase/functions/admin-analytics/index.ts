import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    // Check admin role
    const { data: roles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin");

    if (!roles || roles.length === 0) throw new Error("Admin access required");

    const { endpoint } = await req.json();

    if (endpoint === "users") {
      const { data: profiles } = await supabaseAdmin.from("profiles").select("*");
      return new Response(JSON.stringify(profiles || []), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (endpoint === "analytics") {
      const [completions, xpTx, fatigue] = await Promise.all([
        supabaseAdmin.from("workout_completions").select("*", { count: "exact" }),
        supabaseAdmin.from("xp_transactions").select("*", { count: "exact" }),
        supabaseAdmin.from("fatigue_states").select("*"),
      ]);

      return new Response(JSON.stringify({
        total_completions: completions.count || 0,
        total_xp_transactions: xpTx.count || 0,
        avg_recovery: fatigue.data?.length
          ? Math.round(fatigue.data.reduce((s, f) => s + f.recovery_score, 0) / fatigue.data.length)
          : 0,
        high_risk_users: (fatigue.data || []).filter(f => f.burnout_risk > 60).length,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (endpoint === "xp-distribution") {
      const { data: profiles } = await supabaseAdmin.from("profiles").select("display_name, total_xp, level");
      return new Response(JSON.stringify(profiles || []), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (endpoint === "high-risk-users") {
      const { data: fatigue } = await supabaseAdmin
        .from("fatigue_states")
        .select("user_id, recovery_score, burnout_risk");
      const highRisk = (fatigue || []).filter(f => f.burnout_risk > 60 || f.recovery_score < 40);
      
      // Get profile info for high risk users
      const userIds = highRisk.map(h => h.user_id);
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("user_id, display_name, total_xp")
        .in("user_id", userIds.length > 0 ? userIds : ["none"]);

      const merged = highRisk.map(h => ({
        ...h,
        profile: (profiles || []).find(p => p.user_id === h.user_id),
      }));

      return new Response(JSON.stringify(merged), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown endpoint" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Admin error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
