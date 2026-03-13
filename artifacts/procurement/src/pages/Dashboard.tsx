import { useGetDashboardStats } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Card } from "@/components/ui";
import { Building2, Users, ShieldAlert, UserCheck } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";

export default function Dashboard() {
  const { data: stats, isLoading } = useGetDashboardStats();
  const { user, isSuperadmin } = useAuth();

  const cards = [
    {
      title: "Total Tenants",
      value: stats?.totalTenants || 0,
      icon: Building2,
      color: "bg-blue-500",
      visible: isSuperadmin
    },
    {
      title: "Active Tenants",
      value: stats?.activeTenants || 0,
      icon: Building2,
      color: "bg-emerald-500",
      visible: isSuperadmin
    },
    {
      title: "Total Users",
      value: stats?.totalUsers || 0,
      icon: Users,
      color: "bg-purple-500",
      visible: true
    },
    {
      title: "Active Users",
      value: stats?.activeUsers || 0,
      icon: UserCheck,
      color: "bg-indigo-500",
      visible: true
    },
    {
      title: "Admin Users",
      value: stats?.totalAdmins || 0,
      icon: ShieldAlert,
      color: "bg-orange-500",
      visible: true
    },
    {
      title: "GA Users",
      value: stats?.totalGA || 0,
      icon: Users,
      color: "bg-teal-500",
      visible: true
    },
  ];

  return (
    <SidebarLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-primary">Dashboard</h1>
        <p className="text-muted-foreground mt-2 text-lg">
          Welcome back, <span className="font-semibold text-foreground">{user?.name}</span>. Here's what's happening.
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} className="p-6 h-32 animate-pulse bg-muted/50" />
          ))}
        </div>
      ) : (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {cards.filter(c => c.visible).map((card, idx) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: idx * 0.1 }}
            >
              <Card className="p-6 flex items-center gap-6 overflow-hidden relative group">
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-white shadow-lg ${card.color} group-hover:scale-110 transition-transform duration-300`}>
                  <card.icon className="w-8 h-8" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-1">{card.title}</p>
                  <h3 className="text-4xl font-display font-bold text-foreground">{card.value}</h3>
                </div>
                <div className={`absolute -right-8 -bottom-8 w-32 h-32 rounded-full opacity-10 blur-2xl ${card.color}`} />
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}
    </SidebarLayout>
  );
}
