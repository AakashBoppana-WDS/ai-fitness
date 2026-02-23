import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { BottomNav } from "@/components/BottomNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { TrendingUp, Trophy, Dumbbell, Flame, Calendar } from "lucide-react";

export default function ProgressPage() {
  const { user } = useAuth();
  const [completions, setCompletions] = useState<any[]>([]);
  const [xpHistory, setXpHistory] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("workout_completions").select("*, workouts(name)").eq("user_id", user.id).order("completed_at", { ascending: false }).limit(30),
      supabase.from("xp_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      supabase.from("profiles").select("*").eq("user_id", user.id).single(),
    ]).then(([c, x, p]) => {
      setCompletions(c.data || []);
      setXpHistory(x.data || []);
      setProfile(p.data);
    });
  }, [user]);

  const totalWorkouts = completions.length;
  const avgCompletion = completions.length
    ? Math.round(completions.reduce((s, c) => s + (c.completion_percent || 0), 0) / completions.length)
    : 0;
  const totalXpEarned = xpHistory.reduce((s, x) => s + (x.amount || 0), 0);

  // Weekly chart data (last 7 days)
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const dayCompletions = completions.filter(c => c.completed_at?.slice(0, 10) === key);
    return { day: d.toLocaleDateString("en", { weekday: "short" }), count: dayCompletions.length };
  });
  const maxCount = Math.max(1, ...last7.map(d => d.count));

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-12 pb-4">
        <h1 className="text-2xl font-bold">Progress</h1>
        <p className="text-sm text-muted-foreground">Track your fitness journey</p>
      </header>

      <main className="space-y-5 px-5">
        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { icon: Dumbbell, label: "Workouts", value: totalWorkouts, color: "text-primary" },
            { icon: Trophy, label: "Total XP", value: totalXpEarned, color: "text-amber-400" },
            { icon: TrendingUp, label: "Avg %", value: `${avgCompletion}%`, color: "text-emerald-400" },
          ].map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className="glass-card">
                <CardContent className="p-3 text-center">
                  <stat.icon className={`h-5 w-5 mx-auto mb-1 ${stat.color}`} />
                  <p className="text-lg font-bold">{stat.value}</p>
                  <p className="text-[10px] text-muted-foreground">{stat.label}</p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Weekly Activity */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" /> Weekly Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-end justify-between gap-2 h-24">
                {last7.map((d, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t-md gradient-primary transition-all"
                      style={{ height: `${(d.count / maxCount) * 80}px`, minHeight: d.count ? "8px" : "2px", opacity: d.count ? 1 : 0.2 }}
                    />
                    <span className="text-[10px] text-muted-foreground">{d.day}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* XP History */}
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" /> XP History
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {xpHistory.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No XP earned yet.</p>
            ) : (
              xpHistory.slice(0, 10).map((x) => (
                <div key={x.id} className="flex items-center justify-between rounded-xl bg-secondary/50 px-4 py-2">
                  <div>
                    <p className="text-sm">{x.reason}</p>
                    <p className="text-[10px] text-muted-foreground">{new Date(x.created_at).toLocaleDateString()}</p>
                  </div>
                  <span className="text-sm font-bold text-amber-400">+{x.amount}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </main>

      <BottomNav />
    </div>
  );
}
