import { useListRoles } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Card, Badge } from "@/components/ui";
import { ShieldCheck } from "lucide-react";

export default function Roles() {
  const { data: roles, isLoading } = useListRoles();

  return (
    <SidebarLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-primary">System Roles</h1>
        <p className="text-muted-foreground mt-1 text-lg">
          View available system roles and their permissions.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {isLoading ? (
          [1, 2, 3].map(i => <Card key={i} className="h-48 animate-pulse bg-muted/50" />)
        ) : (
          roles?.map(role => (
            <Card key={role.id} className="p-8 hover:shadow-xl transition-shadow duration-300 relative overflow-hidden group border-l-4 border-l-accent">
              <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform duration-500">
                <ShieldCheck className="w-24 h-24" />
              </div>
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-4">
                  <h3 className="text-2xl font-bold text-foreground">{role.name}</h3>
                  <Badge variant="outline" className="uppercase tracking-widest text-[10px] font-bold">
                    {role.slug}
                  </Badge>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {role.description || getRoleDescription(role.slug)}
                </p>
              </div>
            </Card>
          ))
        )}
      </div>
    </SidebarLayout>
  );
}

function getRoleDescription(slug: string) {
  switch (slug) {
    case 'superadmin': return 'Full unrestricted access to all tenants, users, and system configurations.';
    case 'admin': return 'Administrative access limited to their specific tenant. Can manage tenant users and configuration.';
    case 'ga': return 'General Access. Standard user with read-only rights or specific operational workflows within their assigned tenant.';
    default: return 'Standard system role.';
  }
}
