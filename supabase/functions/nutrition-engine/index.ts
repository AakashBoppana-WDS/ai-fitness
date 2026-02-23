import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function calculateMacros(weight: number, goal: string, bodyFat?: number) {
  const w = Math.max(40, Math.min(200, weight));

  // Maintenance calories: weight × 30-34
  let multiplier = 32;
  if (goal === "muscle_gain") multiplier = 34;
  else if (goal === "fat_loss") multiplier = 28;
  else if (goal === "maintenance") multiplier = 31;
  
  const maintenance = w * multiplier;

  // Calorie targets
  let targetCalories = maintenance;
  if (goal === "fat_loss") targetCalories = Math.max(1200, maintenance - 500);
  else if (goal === "muscle_gain") targetCalories = maintenance + 300;

  // Protein: 1.6-2.2g/kg
  const proteinPerKg = goal === "muscle_gain" ? 2.2 : goal === "fat_loss" ? 2.0 : 1.6;
  const protein = Math.round(w * proteinPerKg);

  // Fat: 0.6-1g/kg
  const fatPerKg = goal === "fat_loss" ? 0.7 : 0.9;
  const fat = Math.round(w * fatPerKg);

  // Carbs: remainder
  const proteinCals = protein * 4;
  const fatCals = fat * 9;
  const carbs = Math.max(50, Math.round((targetCalories - proteinCals - fatCals) / 4));

  // Prevent extreme deficits
  const actualCalories = proteinCals + fatCals + carbs * 4;
  if (actualCalories < 1200) {
    return calculateMacros(weight, "maintenance", bodyFat);
  }

  return {
    maintenance_calories: Math.round(maintenance),
    target_calories: Math.round(targetCalories),
    protein,
    carbs,
    fats: fat,
    protein_per_kg: proteinPerKg,
    fat_per_kg: fatPerKg,
  };
}

function getCarbCycling(goal: string, weeklyDays: number) {
  // High carb on training days, low on rest days
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return days.map((day, i) => ({
    day,
    type: i < weeklyDays ? "high_carb" : "low_carb",
    carb_modifier: i < weeklyDays ? 1.2 : 0.7,
  }));
}

function checkRefeedNeeded(weeklyLogs: any[], targetCalories: number) {
  if (weeklyLogs.length < 5) return false;
  const avgCalories = weeklyLogs.reduce((sum, l) => sum + (l.calories || 0), 0) / weeklyLogs.length;
  // If avg is more than 300 below target for a week, suggest refeed
  return avgCalories < targetCalories - 300;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const { action } = await req.json();

    const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", user.id).single();
    if (!profile?.weight) {
      return new Response(JSON.stringify({ error: "Please set your weight in profile first" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_plan") {
      const macros = calculateMacros(profile.weight, profile.goal || "general_fitness", profile.body_fat);
      const carbCycling = getCarbCycling(profile.goal || "general_fitness", profile.weekly_days || 3);

      // Check recent logs for refeed
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const { data: recentLogs } = await supabase
        .from("nutrition_logs")
        .select("*")
        .eq("user_id", user.id)
        .gte("logged_at", weekAgo.toISOString())
        .order("logged_at", { ascending: false });

      const needsRefeed = checkRefeedNeeded(recentLogs || [], macros.target_calories);

      // Weight stall detection
      // If same weight for 2+ weeks with deficit, suggest adjustment
      const avgCalories = (recentLogs || []).length > 0
        ? (recentLogs || []).reduce((sum, l) => sum + (l.calories || 0), 0) / (recentLogs || []).length
        : 0;

      return new Response(JSON.stringify({
        macros,
        carb_cycling: carbCycling,
        needs_refeed: needsRefeed,
        weekly_avg_calories: Math.round(avgCalories),
        recent_logs: recentLogs || [],
        recommendations: needsRefeed
          ? ["Consider a refeed day at maintenance calories to boost metabolism"]
          : [],
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Nutrition error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
