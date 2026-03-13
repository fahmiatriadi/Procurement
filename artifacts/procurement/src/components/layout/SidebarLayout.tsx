import { ReactNode, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button, Badge } from "@/components/ui";
import { 
  LayoutDashboard, 
  Building2, 
  Users, 
  ShieldCheck, 
  LogOut, 
  Menu,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

export function SidebarLayout({ children }: { children: ReactNode }) {
  const { user, logout, isSuperadmin } = useAuth();
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const navItems = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard, visible: true },
    { name: "Tenants", href: "/tenants", icon: Building2, visible: isSuperadmin },
    { name: "Users", href: "/users", icon: Users, visible: true },
    { name: "Roles", href: "/roles", icon: ShieldCheck, visible: true },
  ];

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-6 py-8">
        <img 
          src={`${import.meta.env.BASE_URL}images/logo.png`} 
          alt="Logo" 
          className="h-10 w-10 rounded-xl shadow-sm object-cover bg-white"
        />
        <div>
          <h1 className="text-xl font-display font-bold text-white leading-none tracking-wide">Procure<span className="text-accent">X</span></h1>
          <p className="text-xs text-blue-200 mt-1">Control System</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1.5 px-4">
        {navItems.filter(i => i.visible).map((item) => {
          const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link 
              key={item.name} 
              href={item.href}
              onClick={() => setIsMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200 group relative overflow-hidden",
                isActive 
                  ? "text-white bg-white/10 shadow-inner" 
                  : "text-blue-200 hover:text-white hover:bg-white/5"
              )}
            >
              {isActive && (
                <motion.div 
                  layoutId="sidebar-active"
                  className="absolute left-0 top-0 bottom-0 w-1 bg-accent rounded-r-full"
                />
              )}
              <item.icon className={cn("h-5 w-5", isActive ? "text-accent" : "text-blue-300 group-hover:text-blue-100")} />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 mt-auto">
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 mb-4">
          <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
          <p className="text-xs text-blue-200 truncate mb-3">{user?.email}</p>
          <div className="flex gap-2 mb-2 flex-wrap">
            <Badge variant="outline" className="border-accent/50 text-accent bg-accent/10 px-2 py-0">
              {user?.role?.name}
            </Badge>
            {user?.tenant && (
              <Badge variant="outline" className="border-white/20 text-white bg-white/10 px-2 py-0">
                {user.tenant.code}
              </Badge>
            )}
          </div>
        </div>
        <Button 
          variant="ghost" 
          className="w-full justify-start text-blue-200 hover:text-white hover:bg-white/10" 
          onClick={logout}
        >
          <LogOut className="mr-3 h-5 w-5" />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-72 flex-col bg-primary border-r border-primary/20 shadow-2xl z-20">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {isMobileOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            />
            <motion.aside 
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="fixed inset-y-0 left-0 z-50 w-72 bg-primary shadow-2xl md:hidden"
            >
              <SidebarContent />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between px-4 py-4 bg-white border-b border-border shadow-sm z-30">
          <div className="flex items-center gap-2">
            <img 
              src={`${import.meta.env.BASE_URL}images/logo.png`} 
              alt="Logo" 
              className="h-8 w-8 rounded-lg object-cover"
            />
            <span className="font-display font-bold text-primary">ProcureX</span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setIsMobileOpen(true)}>
            <Menu className="h-6 w-6 text-primary" />
          </Button>
        </header>

        <div className="flex-1 overflow-auto p-4 md:p-8 lg:p-10 relative">
          <div className="mx-auto max-w-6xl">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
