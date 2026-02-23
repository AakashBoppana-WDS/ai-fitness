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
    if (!authHeader) throw new Error("No authorization header");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const { message } = await req.json();
    if (!message || typeof message !== "string" || message.trim().length === 0) {
      throw new Error("Message is required");
    }
    if (message.length > 2000) throw new Error("Message too long (max 2000 chars)");

    // Save user message
    await supabase.from("chat_messages").insert({ user_id: user.id, role: "user", message: message.trim() });

    // Fetch context: profile, recent workouts, fatigue
    const [profileRes, workoutsRes, fatigueRes, recentChats] = await Promise.all([
      supabase.from("profiles").select("*").eq("user_id", user.id).single(),
      supabase.from("workouts").select("name, type, environment, muscle_groups, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
      supabase.from("fatigue_states").select("*").eq("user_id", user.id).single(),
      supabase.from("chat_messages").select("role, message").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
    ]);

    const profile = profileRes.data;
    const workouts = workoutsRes.data || [];
    const fatigue = fatigueRes.data;
    const history = (recentChats.data || []).reverse();

    const systemPrompt = `You are FitCoach AI, an expert fitness coach. You provide personalized workout, nutrition, and recovery advice.

USER CONTEXT:
- Goal: ${profile?.goal || "general fitness"}
- Experience: ${profile?.experience || "beginner"}
- Environment: ${profile?.environment_preference || "gym"}
- Weekly days: ${profile?.weekly_days || 3}
- Session duration: ${profile?.session_duration || 45} min
- Weight: ${profile?.weight || "unknown"} kg
- Recovery score: ${fatigue?.recovery_score || 80}/100
- Burnout risk: ${fatigue?.burnout_risk || 0}%
- Recent workouts: ${workouts.map(w => w.name).join(", ") || "none"}

RULES:
- Never provide medical diagnoses or prescriptions
- Always recommend consulting a doctor for injuries
- Be motivating but realistic
- Reference the user's actual data when relevant
- Keep responses concise and actionable`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...history.map((m: any) => ({ role: m.role, content: m.message })),
      { role: "user", content: message.trim() },
    ];

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: "google/gemini-3-flash-preview", messages, stream: true }),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited. Please try again shortly." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error("AI gateway error");
    }

    // We need to collect the full response to save to DB, but also stream to client
    // Use a TransformStream to tee the response
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    let fullResponse = "";

    (async () => {
      const reader = aiResponse.body!.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          
          // Extract content from SSE for DB storage
          for (const line of chunk.split("\n")) {
            if (line.startsWith("data: ") && line.slice(6).trim() !== "[DONE]") {
              try {
                const parsed = JSON.parse(line.slice(6));
                const content = parsed.choices?.[0]?.delta?.content;
                if (content) fullResponse += content;
              } catch {}
            }
          }
          
          await writer.write(value);
        }
      } finally {
        await writer.close();
        // Save assistant response to DB
        if (fullResponse) {
          await supabase.from("chat_messages").insert({
            user_id: user.id, role: "assistant", message: fullResponse,
          });
        }
      }
    })();

    return new Response(readable, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("Chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
