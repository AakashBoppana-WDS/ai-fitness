import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { BottomNav } from "@/components/BottomNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { motion } from "framer-motion";
import { Dumbbell, Flame, Trophy, Heart, TrendingUp, Zap } from "lucide-react";

export default function Dashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [fatigue, setFatigue] = useState<any>(null);
  const [recentCompletions, setRecentCompletions] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("profiles").select("*").eq("user_id", user.id).single(),
      supabase.from("fatigue_states").select("*").eq("user_id", user.id).single(),
      supabase.from("workout_completions").select("*, workouts(name)").eq("user_id", user.id).order("completed_at", { ascending: false }).limit(5),
    ]).then(([p, f, c]) => {
      setProfile(p.data);
      setFatigue(f.data);
      setRecentCompletions(c.data || []);
    });
  }, [user]);

  const xpProgress = profile ? ((profile.total_xp % 500) / 500) * 100 : 0;

  const stats = [
    { icon: Trophy, label: "Level", value: profile?.level || 1, color: "text-yellow-400" },
    { icon: Zap, label: "Total XP", value: profile?.total_xp || 0, color: "text-amber-400" },
    { icon: Flame, label: "Streak", value: `${profile?.streak_days || 0}d`, color: "text-orange-400" },
    { icon: Heart, label: "Recovery", value: `${fatigue?.recovery_score || 80}%`, color: "text-emerald-400" },
  ];

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-12 pb-6">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-sm text-muted-foreground">Welcome back</p>
          <h1 className="text-2xl font-bold">{profile?.display_name || "Athlete"}</h1>
        </motion.div>
      </header>

      <main className="space-y-6 px-5">
        {/* XP Bar */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="glass-card glow-primary overflow-hidden">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-xp">
                    <Trophy className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Level {profile?.level || 1}</p>
                    <p className="text-xs text-muted-foreground">{profile?.total_xp || 0} XP</p>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">{Math.round(xpProgress)}% to next level</span>
              </div>
              <Progress value={xpProgress} className="h-2" />
            </CardContent>
          </Card>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.05 }}
            >
              <Card className="glass-card">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                    <div>
                      <p className="text-lg font-bold">{stat.value}</p>
                      <p className="text-xs text-muted-foreground">{stat.label}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Recovery Card */}
        {fatigue && fatigue.burnout_risk > 40 && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <Card className="glass-card border-destructive/30">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <Heart className="h-5 w-5 text-destructive" />
                  <div>
                    <p className="text-sm font-medium">Recovery Alert</p>
                    <p className="text-xs text-muted-foreground">
                      Burnout risk at {Math.round(fatigue.burnout_risk)}%. Consider a rest day.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Recent Activity */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <Card className="glass-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {recentCompletions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No workouts yet. Start your first one!
                </p>
              ) : (
                recentCompletions.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl bg-secondary/50 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Dumbbell className="h-4 w-4 text-primary" />
                      <div>
                        <p className="text-sm font-medium">{c.workouts?.name || "Workout"}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(c.completed_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-amber-400">+{c.xp_earned} XP</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>
      </main>

      <BottomNav />
    </div>
  );
}
