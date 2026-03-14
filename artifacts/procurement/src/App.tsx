import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import NotFound from "@/pages/not-found";

import Login from "@/pages/Login";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import Tenants from "@/pages/Tenants";
import Users from "@/pages/Users";
import Roles from "@/pages/Roles";
import CompanyProfile from "@/pages/CompanyProfile";
import Letterheads from "@/pages/Letterheads";
import Vendors from "@/pages/Vendors";
import Documents from "@/pages/Documents";
import DocumentForm from "@/pages/DocumentForm";
import DocumentDetail from "@/pages/DocumentDetail";
import RevisionForm from "@/pages/RevisionForm";
import DocumentPDF from "@/pages/DocumentPDF";
import DocumentTemplates from "@/pages/DocumentTemplates";
import AuditLogs from "@/pages/AuditLogs";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({
  component: Component,
  superadminOnly = false,
  adminOrAbove = false,
}: {
  component: any;
  superadminOnly?: boolean;
  adminOrAbove?: boolean;
}) {
  const { user, isLoading, isSuperadmin, isAdmin } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-4 border-primary border-t-accent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (superadminOnly && !isSuperadmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center">
        <h1 className="text-4xl font-display font-bold text-primary mb-2">Access Denied</h1>
        <p className="text-muted-foreground">You do not have permission to view this page.</p>
      </div>
    );
  }

  if (adminOrAbove && !isSuperadmin && !isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center">
        <h1 className="text-4xl font-display font-bold text-primary mb-2">Access Denied</h1>
        <p className="text-muted-foreground">Admin or Superadmin access required.</p>
      </div>
    );
  }

  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/">
        {() => <ProtectedRoute component={Dashboard} />}
      </Route>
      <Route path="/dashboard">
        {() => <ProtectedRoute component={Dashboard} />}
      </Route>
      <Route path="/tenants">
        {() => <ProtectedRoute component={Tenants} superadminOnly />}
      </Route>
      <Route path="/users">
        {() => <ProtectedRoute component={Users} adminOrAbove />}
      </Route>
      <Route path="/roles">
        {() => <ProtectedRoute component={Roles} />}
      </Route>
      <Route path="/settings/profile">
        {() => <ProtectedRoute component={CompanyProfile} adminOrAbove />}
      </Route>
      <Route path="/settings/letterheads">
        {() => <ProtectedRoute component={Letterheads} adminOrAbove />}
      </Route>
      <Route path="/settings/templates">
        {() => <ProtectedRoute component={DocumentTemplates} adminOrAbove />}
      </Route>
      <Route path="/vendors">
        {() => <ProtectedRoute component={Vendors} />}
      </Route>
      <Route path="/documents">
        {() => <ProtectedRoute component={Documents} />}
      </Route>
      <Route path="/documents/new">
        {() => <ProtectedRoute component={DocumentForm} />}
      </Route>
      <Route path="/documents/:id/edit">
        {() => <ProtectedRoute component={DocumentForm} />}
      </Route>
      <Route path="/documents/:id/revisions/:revId">
        {() => <ProtectedRoute component={RevisionForm} />}
      </Route>
      <Route path="/documents/:id/pdf">
        {() => <ProtectedRoute component={DocumentPDF} />}
      </Route>
      <Route path="/documents/:id">
        {() => <ProtectedRoute component={DocumentDetail} />}
      </Route>
      <Route path="/audit-logs">
        {() => <ProtectedRoute component={AuditLogs} adminOrAbove />}
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
