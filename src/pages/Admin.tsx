import { useEffect, useState } from "react";
import { BottomNav } from "@/components/BottomNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminData } from "@/lib/api";
import { motion } from "framer-motion";
import { Users, BarChart3, AlertTriangle, Trophy, Loader2 } from "lucide-react";

export default function Admin() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [highRisk, setHighRisk] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getAdminData("analytics"),
      getAdminData("users"),
      getAdminData("high-risk-users"),
    ]).then(([a, u, hr]) => {
      setAnalytics(a);
      setUsers(u);
      setHighRisk(hr);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-12 pb-4">
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <p className="text-sm text-muted-foreground">Platform analytics</p>
      </header>

      <main className="space-y-5 px-5">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { icon: Users, label: "Users", value: users.length, color: "text-primary" },
            { icon: BarChart3, label: "Completions", value: analytics?.total_completions || 0, color: "text-emerald-400" },
            { icon: Trophy, label: "Avg Recovery", value: `${analytics?.avg_recovery || 0}%`, color: "text-amber-400" },
            { icon: AlertTriangle, label: "High Risk", value: highRisk.length, color: "text-destructive" },
          ].map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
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

        {/* High Risk Users */}
        {highRisk.length > 0 && (
          <Card className="glass-card border-destructive/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive" /> High Risk Users
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {highRisk.map((u: any, i: number) => (
                <div key={i} className="flex items-center justify-between rounded-xl bg-secondary/50 px-4 py-2">
                  <span className="text-sm">{u.profile?.display_name || "User"}</span>
                  <div className="text-right">
                    <p className="text-xs text-destructive">Burnout: {Math.round(u.burnout_risk)}%</p>
                    <p className="text-xs text-muted-foreground">Recovery: {u.recovery_score}%</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Users List */}
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> All Users
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {users.map((u: any) => (
              <div key={u.id} className="flex items-center justify-between rounded-xl bg-secondary/50 px-4 py-2">
                <div>
                  <p className="text-sm font-medium">{u.display_name || "User"}</p>
                  <p className="text-[10px] text-muted-foreground">{u.goal} • {u.experience}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-amber-400">Lvl {u.level}</p>
                  <p className="text-[10px] text-muted-foreground">{u.total_xp} XP</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </main>

      <BottomNav />
    </div>
  );
}
