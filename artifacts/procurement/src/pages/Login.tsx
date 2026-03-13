import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLogin, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button, Input, Label, Card } from "@/components/ui";
import { Shield, ArrowRight } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function Login() {
  const [_, setLocation] = useLocation();
  const queryClient = useQueryClient();
  
  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema)
  });

  const { mutate: login, isPending, error } = useLogin({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        setLocation("/");
      }
    }
  });

  const onSubmit = (data: LoginForm) => {
    login({ data });
  };

  return (
    <div className="min-h-screen w-full flex bg-background">
      {/* Left panel - Image */}
      <div className="hidden lg:flex flex-1 relative bg-primary items-center justify-center overflow-hidden">
        <img 
          src={`${import.meta.env.BASE_URL}images/login-bg.png`}
          alt="Enterprise Background" 
          className="absolute inset-0 w-full h-full object-cover opacity-60 mix-blend-overlay"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/50 to-transparent" />
        <div className="relative z-10 p-12 max-w-2xl text-white">
          <div className="inline-flex items-center justify-center p-3 bg-white/10 rounded-2xl backdrop-blur-md border border-white/20 mb-8">
            <img src={`${import.meta.env.BASE_URL}images/logo.png`} alt="Logo" className="w-12 h-12 rounded-xl object-cover bg-white" />
          </div>
          <h1 className="text-5xl font-display font-bold mb-6 leading-tight">Vendor & Procurement<br/>Control System</h1>
          <p className="text-xl text-blue-100 font-medium max-w-xl leading-relaxed">
            A secure, multi-tenant platform for managing your global supply chain, vendors, and purchasing workflows with absolute precision.
          </p>
        </div>
      </div>

      {/* Right panel - Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden flex items-center gap-3">
             <img src={`${import.meta.env.BASE_URL}images/logo.png`} alt="Logo" className="w-10 h-10 rounded-xl object-cover shadow-sm" />
             <span className="text-2xl font-display font-bold text-primary">ProcureX</span>
          </div>

          <Card className="p-8 sm:p-10 shadow-2xl shadow-primary/5 border-0 ring-1 ring-border/50">
            <div className="mb-8">
              <h2 className="text-3xl font-display font-bold text-primary tracking-tight">Welcome back</h2>
              <p className="text-muted-foreground mt-2">Sign in to access your dashboard.</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div>
                <Label htmlFor="email">Work Email</Label>
                <Input 
                  id="email" 
                  placeholder="name@company.com" 
                  {...register("email")} 
                  error={!!errors.email}
                />
                {errors.email && <p className="text-sm text-destructive mt-1.5">{errors.email.message}</p>}
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <Label htmlFor="password" className="mb-0">Password</Label>
                  <a href="#" className="text-sm font-medium text-accent hover:underline">Forgot password?</a>
                </div>
                <Input 
                  id="password" 
                  type="password" 
                  placeholder="••••••••" 
                  {...register("password")} 
                  error={!!errors.password}
                />
                {errors.password && <p className="text-sm text-destructive mt-1.5">{errors.password.message}</p>}
              </div>

              {error && (
                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex items-start gap-3">
                  <Shield className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                  <p className="text-sm text-destructive font-medium">
                    {(error as any)?.data?.message || error.message || "Invalid credentials. Please try again."}
                  </p>
                </div>
              )}

              <Button type="submit" variant="accent" size="lg" className="w-full text-base group" isLoading={isPending}>
                {!isPending && (
                  <>
                    Sign In
                    <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-8 pt-6 border-t border-border">
              <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">Demo Credentials</p>
              <div className="space-y-2 text-sm text-muted-foreground bg-secondary/50 p-4 rounded-xl">
                <div className="flex justify-between"><span className="font-medium text-foreground">Superadmin:</span> <span>superadmin@system.com</span></div>
                <div className="flex justify-between"><span className="font-medium text-foreground">Admin:</span> <span>admin@gsmtenant.com</span></div>
                <div className="flex justify-between"><span className="font-medium text-foreground">GA:</span> <span>ga@gsmtenant.com</span></div>
                <div className="pt-2 mt-2 border-t border-border/50 text-center font-medium">Password: password123</div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
