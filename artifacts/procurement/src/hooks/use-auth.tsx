import { createContext, useContext, useEffect } from "react";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";

interface AuthContextType {
  user: any;
  isLoading: boolean;
  logout: () => void;
  isSuperadmin: boolean;
  isAdmin: boolean;
  isGA: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  
  const { data: user, isLoading, error } = useGetMe({
    query: {
      retry: false,
      staleTime: 5 * 60 * 1000,
    }
  });

  const { mutate: doLogout } = useLogout({
    mutation: {
      onSuccess: () => {
        queryClient.clear();
        setLocation("/login");
      }
    }
  });

  const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password"];
  useEffect(() => {
    if (error && !PUBLIC_PATHS.includes(location)) {
      setLocation("/login");
    }
  }, [error, location, setLocation]);

  const isSuperadmin = user?.role?.slug === "superadmin";
  const isAdmin = user?.role?.slug === "admin";
  const isGA = user?.role?.slug === "ga";

  return (
    <AuthContext.Provider value={{ 
      user, 
      isLoading, 
      logout: () => doLogout(),
      isSuperadmin,
      isAdmin,
      isGA
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
