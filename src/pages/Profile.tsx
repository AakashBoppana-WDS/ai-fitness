import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { BottomNav } from "@/components/BottomNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { User, LogOut, Save, Loader2, Shield } from "lucide-react";
import { Link } from "react-router-dom";

const goals = ["fat_loss", "muscle_gain", "general_fitness", "strength", "endurance", "maintenance"];
const experiences = ["beginner", "intermediate", "advanced"];
const environments = ["gym", "home_gym", "dumbbells", "bands", "bodyweight"];
const splits = ["full_body", "upper_lower", "push_pull_legs", "bro_split"];

export default function Profile() {
  const { user, signOut, isAdmin } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("*").eq("user_id", user.id).single()
      .then(({ data }) => setProfile(data));
  }, [user]);

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("profiles").update({
        display_name: profile.display_name,
        age: profile.age ? parseInt(profile.age) : null,
        gender: profile.gender,
        height: profile.height ? parseFloat(profile.height) : null,
        weight: profile.weight ? parseFloat(profile.weight) : null,
        body_fat: profile.body_fat ? parseFloat(profile.body_fat) : null,
        goal: profile.goal,
        experience: profile.experience,
        environment_preference: profile.environment_preference,
        split_preference: profile.split_preference,
        weekly_days: profile.weekly_days ? parseInt(profile.weekly_days) : 3,
        session_duration: profile.session_duration ? parseInt(profile.session_duration) : 45,
      }).eq("user_id", user!.id);

      if (error) throw error;
      toast({ title: "Profile updated!" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const update = (key: string, value: any) => setProfile((p: any) => ({ ...p, [key]: value }));

  if (!profile) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-12 pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Profile</h1>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <Link to="/admin">
              <Button variant="outline" size="icon" className="rounded-xl"><Shield className="h-4 w-4" /></Button>
            </Link>
          )}
          <Button variant="outline" size="icon" className="rounded-xl" onClick={signOut}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="space-y-5 px-5">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          {/* Basic Info */}
          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Basic Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div><Label className="text-xs">Display Name</Label><Input value={profile.display_name || ""} onChange={e => update("display_name", e.target.value)} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label className="text-xs">Age</Label><Input type="number" value={profile.age || ""} onChange={e => update("age", e.target.value)} /></div>
                <div><Label className="text-xs">Gender</Label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profile.gender || ""} onChange={e => update("gender", e.target.value)}>
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label className="text-xs">Height (cm)</Label><Input type="number" value={profile.height || ""} onChange={e => update("height", e.target.value)} /></div>
                <div><Label className="text-xs">Weight (kg)</Label><Input type="number" value={profile.weight || ""} onChange={e => update("weight", e.target.value)} /></div>
                <div><Label className="text-xs">Body Fat %</Label><Input type="number" value={profile.body_fat || ""} onChange={e => update("body_fat", e.target.value)} /></div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Training Preferences</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div><Label className="text-xs">Goal</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profile.goal || ""} onChange={e => update("goal", e.target.value)}>
                  {goals.map(g => <option key={g} value={g}>{g.replace(/_/g, " ")}</option>)}
                </select>
              </div>
              <div><Label className="text-xs">Experience</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profile.experience || ""} onChange={e => update("experience", e.target.value)}>
                  {experiences.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              <div><Label className="text-xs">Environment</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profile.environment_preference || ""} onChange={e => update("environment_preference", e.target.value)}>
                  {environments.map(e => <option key={e} value={e}>{e.replace(/_/g, " ")}</option>)}
                </select>
              </div>
              <div><Label className="text-xs">Split</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profile.split_preference || ""} onChange={e => update("split_preference", e.target.value)}>
                  {splits.map(s => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label className="text-xs">Days/Week</Label><Input type="number" min={1} max={7} value={profile.weekly_days || 3} onChange={e => update("weekly_days", e.target.value)} /></div>
                <div><Label className="text-xs">Session (min)</Label><Input type="number" min={15} max={120} value={profile.session_duration || 45} onChange={e => update("session_duration", e.target.value)} /></div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <Button className="w-full gradient-primary text-primary-foreground" onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Profile
        </Button>

        {/* Footer */}
        <div className="text-center pt-4 pb-4">
          <p className="text-xs text-muted-foreground">
            Designed by{" "}
            <a href="https://aakashboppana.netlify.app" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              Aakash Chowdary
            </a>
          </p>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}
