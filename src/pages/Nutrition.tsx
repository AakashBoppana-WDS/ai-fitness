import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { BottomNav } from "@/components/BottomNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getNutritionPlan } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { Apple, Flame, Loader2, Plus, Beef, Wheat, Droplets } from "lucide-react";

export default function Nutrition() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [logging, setLogging] = useState(false);
  const [logForm, setLogForm] = useState({ calories: "", protein: "", carbs: "", fats: "", meal_type: "meal" });

  useEffect(() => {
    loadPlan();
  }, [user]);

  const loadPlan = async () => {
    try {
      const data = await getNutritionPlan();
      setPlan(data);
    } catch (err: any) {
      if (err.message?.includes("weight")) {
        toast({ title: "Setup needed", description: "Set your weight in Profile first." });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setLogging(true);
    try {
      await supabase.from("nutrition_logs").insert({
        user_id: user.id,
        calories: parseInt(logForm.calories) || 0,
        protein: parseFloat(logForm.protein) || 0,
        carbs: parseFloat(logForm.carbs) || 0,
        fats: parseFloat(logForm.fats) || 0,
        meal_type: logForm.meal_type,
      });
      toast({ title: "Meal logged!" });
      setLogForm({ calories: "", protein: "", carbs: "", fats: "", meal_type: "meal" });
      loadPlan();
    } catch {
      toast({ title: "Error logging meal", variant: "destructive" });
    } finally {
      setLogging(false);
    }
  };

  const macros = plan?.macros;

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-12 pb-4">
        <h1 className="text-2xl font-bold">Nutrition</h1>
        <p className="text-sm text-muted-foreground">AI-powered nutrition intelligence</p>
      </header>

      <main className="space-y-5 px-5">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : macros ? (
          <>
            {/* Calorie Target */}
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="glass-card glow-primary">
                <CardContent className="p-5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary">
                      <Flame className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold">{macros.target_calories}</p>
                      <p className="text-xs text-muted-foreground">Daily target (kcal)</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-secondary/50 p-3 text-center">
                      <Beef className="h-4 w-4 mx-auto mb-1 text-red-400" />
                      <p className="text-lg font-bold">{macros.protein}g</p>
                      <p className="text-[10px] text-muted-foreground">Protein</p>
                    </div>
                    <div className="rounded-xl bg-secondary/50 p-3 text-center">
                      <Wheat className="h-4 w-4 mx-auto mb-1 text-amber-400" />
                      <p className="text-lg font-bold">{macros.carbs}g</p>
                      <p className="text-[10px] text-muted-foreground">Carbs</p>
                    </div>
                    <div className="rounded-xl bg-secondary/50 p-3 text-center">
                      <Droplets className="h-4 w-4 mx-auto mb-1 text-blue-400" />
                      <p className="text-lg font-bold">{macros.fats}g</p>
                      <p className="text-[10px] text-muted-foreground">Fats</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Recommendations */}
            {plan.needs_refeed && (
              <Card className="glass-card border-warning-orange/30">
                <CardContent className="p-4">
                  <p className="text-sm font-medium text-amber-400">⚡ Refeed Recommended</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Your calorie average is low. Consider eating at maintenance ({macros.maintenance_calories} kcal) today.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Carb Cycling */}
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Carb Cycling Schedule</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-1">
                  {(plan.carb_cycling || []).map((d: any) => (
                    <div key={d.day} className={`rounded-lg p-2 text-center ${d.type === "high_carb" ? "bg-primary/20" : "bg-secondary/50"}`}>
                      <p className="text-[10px] font-medium">{d.day}</p>
                      <p className="text-[10px] text-muted-foreground">{d.type === "high_carb" ? "High" : "Low"}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Log Meal */}
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Plus className="h-4 w-4" /> Log Meal
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleLog} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label className="text-xs">Calories</Label><Input type="number" value={logForm.calories} onChange={e => setLogForm(p => ({...p, calories: e.target.value}))} placeholder="kcal" /></div>
                    <div><Label className="text-xs">Protein (g)</Label><Input type="number" value={logForm.protein} onChange={e => setLogForm(p => ({...p, protein: e.target.value}))} placeholder="g" /></div>
                    <div><Label className="text-xs">Carbs (g)</Label><Input type="number" value={logForm.carbs} onChange={e => setLogForm(p => ({...p, carbs: e.target.value}))} placeholder="g" /></div>
                    <div><Label className="text-xs">Fats (g)</Label><Input type="number" value={logForm.fats} onChange={e => setLogForm(p => ({...p, fats: e.target.value}))} placeholder="g" /></div>
                  </div>
                  <Button type="submit" className="w-full gradient-primary text-primary-foreground" disabled={logging}>
                    {logging && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Log Meal
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        ) : (
          <div className="text-center py-12">
            <Apple className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">Set your weight in Profile to get your nutrition plan.</p>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
