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

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const { workout_id, completion_percent, rating, duration_minutes } = await req.json();

    if (!workout_id) throw new Error("workout_id required");

    // Verify workout ownership
    const { data: workout, error: workoutErr } = await supabase
      .from("workouts").select("*").eq("id", workout_id).eq("user_id", user.id).single();
    if (workoutErr || !workout) throw new Error("Workout not found or not yours");

    // Calculate XP
    const pct = Math.min(Math.max(completion_percent || 100, 0), 100);
    let xp = 50; // base
    if (pct >= 100) xp += 20; // full completion bonus
    if (rating && rating >= 4) xp += 10; // high rating bonus

    // Check streak
    const { data: recentCompletions } = await supabase
      .from("workout_completions")
      .select("completed_at")
      .eq("user_id", user.id)
      .order("completed_at", { ascending: false })
      .limit(7);

    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const hasYesterday = (recentCompletions || []).some((c: any) => {
      const d = new Date(c.completed_at);
      return d.toDateString() === yesterday.toDateString();
    });

    let newStreak = 1;
    if (hasYesterday) {
      const { data: profile } = await supabase.from("profiles").select("streak_days").eq("user_id", user.id).single();
      newStreak = (profile?.streak_days || 0) + 1;
      if (newStreak >= 7) xp += 25; // 7-day streak bonus
    }

    // Rating engine: calculate performance rating
    let perfRating = 3;
    if (pct >= 95) perfRating = 5;
    else if (pct >= 80) perfRating = 4;
    else if (pct >= 60) perfRating = 3;
    else if (pct >= 40) perfRating = 2;
    else perfRating = 1;

    // Save completion
    const { error: compError } = await supabase.from("workout_completions").insert({
      user_id: user.id,
      workout_id,
      completion_percent: pct,
      rating: rating || perfRating,
      xp_earned: xp,
      duration_minutes,
    });
    if (compError) throw compError;

    // Insert XP transaction
    await supabase.from("xp_transactions").insert({
      user_id: user.id,
      amount: xp,
      reason: `Workout: ${workout.name} (${pct}% complete)`,
    });

    // Update profile XP and streak
    const { data: currentProfile } = await supabase.from("profiles").select("total_xp, level").eq("user_id", user.id).single();
    const newXp = Math.max(0, (currentProfile?.total_xp || 0) + xp);
    const newLevel = Math.floor(newXp / 500) + 1;

    await supabase.from("profiles").update({
      total_xp: newXp,
      level: newLevel,
      streak_days: newStreak,
    }).eq("user_id", user.id);

    // Update fatigue state
    const muscleGroups = workout.muscle_groups || [];
    const { data: fatigue } = await supabase.from("fatigue_states").select("*").eq("user_id", user.id).single();
    
    const muscleLoad = fatigue?.muscle_load || {};
    for (const mg of muscleGroups) {
      muscleLoad[mg] = (muscleLoad[mg] || 0) + (pct / 100);
    }

    const weeklyVol = fatigue?.weekly_volume || {};
    const dayKey = new Date().toISOString().slice(0, 10);
    weeklyVol[dayKey] = (weeklyVol[dayKey] || 0) + 1;

    // Calculate recovery score (decreases with more training)
    const totalLoad = Object.values(muscleLoad).reduce((a: number, b: any) => a + (b as number), 0);
    const recoveryScore = Math.max(20, Math.min(100, 100 - totalLoad * 8));
    const burnoutRisk = Math.min(100, Math.max(0, totalLoad * 12));

    await supabase.from("fatigue_states").update({
      recovery_score: Math.round(recoveryScore),
      burnout_risk: Math.round(burnoutRisk),
      muscle_load: muscleLoad,
      weekly_volume: weeklyVol,
    }).eq("user_id", user.id);

    return new Response(JSON.stringify({
      xp_earned: xp,
      total_xp: newXp,
      level: newLevel,
      streak: newStreak,
      performance_rating: perfRating,
      recovery_score: Math.round(recoveryScore),
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Complete workout error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
