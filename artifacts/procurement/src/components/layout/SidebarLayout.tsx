import { ReactNode, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useGetTenantProfile } from "@workspace/api-client-react";
import { Button, Badge } from "@/components/ui";
import {
  LayoutDashboard,
  Building2,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  Settings,
  FileText,
  Store,
  ClipboardList,
  ChevronDown,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

const BASE = import.meta.env.BASE_URL;

export function SidebarLayout({ children }: { children: ReactNode }) {
  const { user, logout, isSuperadmin, isAdmin, isGA } = useAuth();
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const hasTenant = !!user?.tenantId;

  const { data: profile } = useGetTenantProfile({
    query: { enabled: hasTenant, retry: false, staleTime: 5 * 60 * 1000 },
  });

  const tenantLogoPath: string | null = (profile as any)?.logoPath ?? null;
  const tenantLogoUrl = tenantLogoPath ? `${BASE}api/storage${tenantLogoPath}` : null;

  const procurementItems = [
    { name: "Documents", href: "/documents", icon: FileText, visible: true },
    { name: "Vendors", href: "/vendors", icon: Store, visible: true },
  ];

  const managementItems = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard, visible: true },
    { name: "Tenants", href: "/tenants", icon: Building2, visible: isSuperadmin },
    { name: "Users", href: "/users", icon: Users, visible: !isGA },
    { name: "Roles", href: "/roles", icon: ShieldCheck, visible: true },
    { name: "Audit Logs", href: "/audit-logs", icon: ClipboardList, visible: !isGA },
  ];

  const settingsItems = [
    { name: "Company Profile", href: "/settings/profile", icon: Building2, visible: !isGA },
    { name: "Letterheads", href: "/settings/letterheads", icon: FileText, visible: !isGA },
    { name: "Document Templates", href: "/settings/templates", icon: FileText, visible: !isGA },
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" || location === "/dashboard" : location === href || location.startsWith(href + "/");

  const NavLink = ({ item }: { item: typeof managementItems[0] }) => (
    <Link
      key={item.name}
      href={item.href}
      onClick={() => setIsMobileOpen(false)}
      className={cn(
        "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200 group relative overflow-hidden",
        isActive(item.href)
          ? "text-white bg-white/10 shadow-inner"
          : "text-blue-200 hover:text-white hover:bg-white/5"
      )}
    >
      {isActive(item.href) && (
        <motion.div
          layoutId="sidebar-active"
          className="absolute left-0 top-0 bottom-0 w-1 bg-accent rounded-r-full"
        />
      )}
      <item.icon className={cn("h-5 w-5 shrink-0", isActive(item.href) ? "text-accent" : "text-blue-300 group-hover:text-blue-100")} />
      {item.name}
    </Link>
  );

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Logo / Brand */}
      <div className="flex items-center gap-3 px-6 py-8">
        {tenantLogoUrl ? (
          <img src={tenantLogoUrl} alt="Company logo" className="h-10 w-10 rounded-xl shadow-sm object-contain bg-white p-0.5" />
        ) : (
          <img src={`${BASE}images/logo.png`} alt="Logo" className="h-10 w-10 rounded-xl shadow-sm object-cover bg-white" />
        )}
        <div>
          <h1 className="text-xl font-display font-bold text-white leading-none tracking-wide">
            Procure<span className="text-accent">X</span>
          </h1>
          <p className="text-xs text-blue-200 mt-1">Control System</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 px-4 overflow-y-auto">
        {/* Procurement Section */}
        <div className="mb-2">
          <p className="px-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-blue-300/60">
            Procurement
          </p>
          {procurementItems.filter(i => i.visible).map((item) => (
            <NavLink key={item.name} item={item} />
          ))}
        </div>

        {/* Management Section */}
        <div className="pt-2">
          <p className="px-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-blue-300/60">
            Management
          </p>
          {managementItems.filter(i => i.visible).map((item) => (
            <NavLink key={item.name} item={item} />
          ))}
        </div>

        {/* Settings Section */}
        {settingsItems.some(i => i.visible) && (
          <div className="pt-2">
            <p className="px-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-blue-300/60">
              Settings
            </p>
            {settingsItems.filter(i => i.visible).map((item) => (
              <NavLink key={item.name} item={item} />
            ))}
          </div>
        )}
      </nav>

      {/* User Card */}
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
              <div className="absolute top-4 right-4">
                <Button variant="ghost" size="icon" onClick={() => setIsMobileOpen(false)} className="text-white hover:bg-white/10">
                  <X className="h-5 w-5" />
                </Button>
              </div>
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
            {tenantLogoUrl ? (
              <img src={tenantLogoUrl} alt="Company logo" className="h-8 w-8 rounded-lg object-contain bg-white border" />
            ) : (
              <img src={`${BASE}images/logo.png`} alt="Logo" className="h-8 w-8 rounded-lg object-cover" />
            )}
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
