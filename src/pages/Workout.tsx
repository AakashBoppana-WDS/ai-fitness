import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { generateWorkout, completeWorkout } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { motion, AnimatePresence } from "framer-motion";
import { Dumbbell, Home, Loader2, CheckCircle2, Star, ChevronRight } from "lucide-react";
import { useEffect } from "react";

const environments = [
  { id: "gym", label: "Full Gym", icon: "🏋️", desc: "All equipment available" },
  { id: "home_gym", label: "Home Gym", icon: "🏠", desc: "Basic home setup" },
  { id: "dumbbells", label: "Dumbbells Only", icon: "💪", desc: "Pair of dumbbells" },
  { id: "bands", label: "Resistance Bands", icon: "🔴", desc: "Band exercises only" },
  { id: "bodyweight", label: "Bodyweight", icon: "🧘", desc: "No equipment needed" },
];

export default function Workout() {
  const { user } = useAuth();
  const [selectedEnv, setSelectedEnv] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [currentWorkout, setCurrentWorkout] = useState<any>(null);
  const [workouts, setWorkouts] = useState<any[]>([]);
  const [completing, setCompleting] = useState(false);
  const [completionResult, setCompletionResult] = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("workouts")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10)
      .then(({ data }) => setWorkouts(data || []));
  }, [user]);

  const handleGenerate = async () => {
    if (!selectedEnv) return;
    setGenerating(true);
    try {
      const workout = await generateWorkout(selectedEnv);
      setCurrentWorkout(workout);
      setWorkouts((prev) => [workout, ...prev]);
      toast({ title: "Workout Generated!", description: workout.name });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const handleComplete = async () => {
    if (!currentWorkout) return;
    setCompleting(true);
    try {
      const result = await completeWorkout({
        workout_id: currentWorkout.id,
        completion_percent: 100,
        rating: 5,
      });
      setCompletionResult(result);
      toast({ title: "🎉 Workout Complete!", description: `+${result.xp_earned} XP earned!` });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-12 pb-4">
        <h1 className="text-2xl font-bold">Workout</h1>
        <p className="text-sm text-muted-foreground">Generate or start a workout</p>
      </header>

      <main className="space-y-6 px-5">
        <AnimatePresence mode="wait">
          {completionResult ? (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-8"
            >
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full gradient-xp glow-primary">
                <Trophy className="h-10 w-10 text-white" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Workout Complete!</h2>
              <p className="text-amber-400 text-xl font-bold mb-1">+{completionResult.xp_earned} XP</p>
              <p className="text-muted-foreground text-sm mb-1">Level {completionResult.level} • Streak: {completionResult.streak}d</p>
              <p className="text-muted-foreground text-sm">Recovery: {completionResult.recovery_score}%</p>
              <div className="flex gap-1 justify-center mt-3">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className={`h-5 w-5 ${s <= completionResult.performance_rating ? "text-amber-400 fill-amber-400" : "text-muted"}`} />
                ))}
              </div>
              <Button
                className="mt-6 gradient-primary text-primary-foreground"
                onClick={() => { setCompletionResult(null); setCurrentWorkout(null); }}
              >
                New Workout
              </Button>
            </motion.div>
          ) : currentWorkout ? (
            <motion.div key="workout" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
              <Card className="glass-card glow-primary">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Dumbbell className="h-5 w-5 text-primary" />
                    {currentWorkout.name}
                  </CardTitle>
                  <div className="flex gap-2 mt-1">
                    <span className="text-xs rounded-full bg-primary/20 text-primary px-2 py-0.5">{currentWorkout.environment}</span>
                    <span className="text-xs rounded-full bg-secondary px-2 py-0.5">{currentWorkout.difficulty}</span>
                    <span className="text-xs rounded-full bg-secondary px-2 py-0.5">{currentWorkout.estimated_duration}min</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(currentWorkout.exercises || []).map((ex: any, i: number) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-center justify-between rounded-xl bg-secondary/50 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium">{ex.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {ex.sets} × {ex.reps} • Rest: {ex.rest} • RPE {ex.rpe}
                        </p>
                      </div>
                      <span className="text-xs text-primary">{ex.muscle_group}</span>
                    </motion.div>
                  ))}

                  <Button
                    className="w-full mt-4 gradient-primary text-primary-foreground"
                    onClick={handleComplete}
                    disabled={completing}
                  >
                    {completing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                    Complete Workout
                  </Button>
                  <Button variant="ghost" className="w-full" onClick={() => setCurrentWorkout(null)}>
                    Back to Selection
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <motion.div key="select" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {/* Environment Selection */}
              <h2 className="text-base font-semibold mb-3">Select Environment</h2>
              <div className="space-y-2">
                {environments.map((env) => (
                  <button
                    key={env.id}
                    onClick={() => setSelectedEnv(env.id)}
                    className={`w-full flex items-center gap-4 rounded-xl p-4 transition-all ${
                      selectedEnv === env.id
                        ? "glass-card glow-primary border-primary/50"
                        : "bg-secondary/30 hover:bg-secondary/60"
                    }`}
                  >
                    <span className="text-2xl">{env.icon}</span>
                    <div className="text-left">
                      <p className="text-sm font-medium">{env.label}</p>
                      <p className="text-xs text-muted-foreground">{env.desc}</p>
                    </div>
                  </button>
                ))}
              </div>

              <Button
                className="w-full mt-4 gradient-primary text-primary-foreground"
                onClick={handleGenerate}
                disabled={!selectedEnv || generating}
              >
                {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Dumbbell className="mr-2 h-4 w-4" />}
                {generating ? "Generating..." : "Generate AI Workout"}
              </Button>

              {/* Recent Workouts */}
              {workouts.length > 0 && (
                <div className="mt-8">
                  <h2 className="text-base font-semibold mb-3">Recent Workouts</h2>
                  <div className="space-y-2">
                    {workouts.map((w) => (
                      <button
                        key={w.id}
                        onClick={() => setCurrentWorkout(w)}
                        className="w-full flex items-center justify-between rounded-xl bg-secondary/30 px-4 py-3 hover:bg-secondary/60 transition-all"
                      >
                        <div className="flex items-center gap-3 text-left">
                          <Dumbbell className="h-4 w-4 text-primary" />
                          <div>
                            <p className="text-sm font-medium">{w.name}</p>
                            <p className="text-xs text-muted-foreground">{w.environment} • {new Date(w.created_at).toLocaleDateString()}</p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <BottomNav />
    </div>
  );
}

function Trophy(props: any) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}
