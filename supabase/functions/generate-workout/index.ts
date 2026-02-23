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

    const { environment, type } = await req.json();

    // Fetch user context
    const [profileRes, fatigueRes, recentWorkoutsRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("user_id", user.id).single(),
      supabase.from("fatigue_states").select("*").eq("user_id", user.id).single(),
      supabase.from("workouts").select("name, muscle_groups, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(7),
    ]);

    const profile = profileRes.data;
    const fatigue = fatigueRes.data;
    const recentWorkouts = recentWorkoutsRes.data || [];

    const env = environment || profile?.environment_preference || "gym";
    const recentMuscles = recentWorkouts
      .filter((w: any) => {
        const diff = Date.now() - new Date(w.created_at).getTime();
        return diff < 48 * 60 * 60 * 1000; // 48 hours
      })
      .flatMap((w: any) => w.muscle_groups || []);

    const prompt = `Generate a ${env} workout for a user with these specs:
- Goal: ${profile?.goal || "general_fitness"}
- Experience: ${profile?.experience || "beginner"}  
- Split: ${profile?.split_preference || "full_body"}
- Duration: ${profile?.session_duration || 45} minutes
- Recovery score: ${fatigue?.recovery_score || 80}/100
- Burnout risk: ${fatigue?.burnout_risk || 0}%
- Recently trained muscles (avoid): ${recentMuscles.join(", ") || "none"}
- Environment: ${env}
- Type: ${type || "strength"}

RULES:
- If recovery < 50, reduce intensity/volume by 30%
- If burnout risk > 60%, suggest active recovery instead
- No identical workout names from recent: ${recentWorkouts.map((w: any) => w.name).join(", ")}
- For bodyweight: no equipment exercises only
- For dumbbells: only dumbbell exercises
- For bands: only resistance band exercises`;

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a professional fitness workout generator. Return structured workout data only." },
          { role: "user", content: prompt },
        ],
        tools: [{
          type: "function",
          function: {
            name: "create_workout",
            description: "Create a structured workout plan",
            parameters: {
              type: "object",
              properties: {
                name: { type: "string", description: "Workout name" },
                exercises: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      name: { type: "string" },
                      sets: { type: "number" },
                      reps: { type: "string" },
                      rest: { type: "string" },
                      rpe: { type: "number" },
                      notes: { type: "string" },
                      muscle_group: { type: "string" },
                    },
                    required: ["name", "sets", "reps", "rest", "rpe", "muscle_group"],
                  },
                },
                muscle_groups: { type: "array", items: { type: "string" } },
                estimated_duration: { type: "number" },
                difficulty: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
              },
              required: ["name", "exercises", "muscle_groups", "estimated_duration", "difficulty"],
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "create_workout" } },
      }),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error("AI gateway error");
    }

    const aiData = await aiResponse.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("Failed to generate workout");

    const workout = JSON.parse(toolCall.function.arguments);

    // Save to DB
    const { data: savedWorkout, error: saveError } = await supabase.from("workouts").insert({
      user_id: user.id,
      name: workout.name,
      type: type || "ai_generated",
      environment: env,
      muscle_groups: workout.muscle_groups,
      exercises: workout.exercises,
      estimated_duration: workout.estimated_duration,
      difficulty: workout.difficulty,
    }).select().single();

    if (saveError) throw saveError;

    return new Response(JSON.stringify(savedWorkout), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Workout generation error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
