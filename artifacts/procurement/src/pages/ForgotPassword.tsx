import { useState } from "react";
import { Link } from "wouter";
import { Button, Input, Label, Card } from "@/components/ui";
import { ArrowLeft, Mail, CheckCircle } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "sent" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    setErrorMsg("");
    try {
      const res = await fetch(`${BASE}api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (res.ok || res.status === 404) {
        setStatus("sent");
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.message ?? "Something went wrong. Please try again.");
        setStatus("error");
      }
    } catch {
      setErrorMsg("Could not reach the server. Please try again.");
      setStatus("error");
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-background">
      <div className="hidden lg:flex flex-1 relative bg-primary items-center justify-center overflow-hidden">
        <img
          src={`${BASE}images/login-bg.png`}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-60 mix-blend-overlay"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/50 to-transparent" />
        <div className="relative z-10 p-12 max-w-2xl text-white">
          <div className="inline-flex items-center justify-center p-3 bg-white/10 rounded-2xl backdrop-blur-md border border-white/20 mb-8">
            <img src={`${BASE}images/logo.png`} alt="Logo" className="w-12 h-12 rounded-xl object-cover bg-white" />
          </div>
          <h1 className="text-5xl font-display font-bold mb-6 leading-tight">Vendor &amp; Procurement<br />Control System</h1>
          <p className="text-xl text-blue-100 font-medium max-w-xl leading-relaxed">
            Secure access to your global procurement workflows.
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden flex items-center gap-3">
            <img src={`${BASE}images/logo.png`} alt="Logo" className="w-10 h-10 rounded-xl object-cover shadow-sm" />
            <span className="text-2xl font-display font-bold text-primary">ProcureX</span>
          </div>

          <Card className="p-8 sm:p-10 shadow-2xl shadow-primary/5 border-0 ring-1 ring-border/50">
            {status === "sent" ? (
              <div className="text-center py-4">
                <CheckCircle className="w-14 h-14 text-green-500 mx-auto mb-4" />
                <h2 className="text-2xl font-display font-bold text-primary mb-2">Check your inbox</h2>
                <p className="text-muted-foreground mb-6 leading-relaxed">
                  If that email is registered, a password reset link has been sent. It will expire in 60 minutes.
                </p>
                <p className="text-sm text-muted-foreground mb-6">
                  Didn't receive it? Check your spam folder, or try again with the correct email address.
                </p>
                <Link href="/login">
                  <Button variant="outline" className="w-full gap-2">
                    <ArrowLeft className="w-4 h-4" />
                    Back to Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                <div className="mb-8">
                  <h2 className="text-3xl font-display font-bold text-primary tracking-tight">Forgot password?</h2>
                  <p className="text-muted-foreground mt-2">Enter your work email and we'll send you a reset link.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <Label htmlFor="email">Work Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        placeholder="name@company.com"
                        className="pl-10"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {status === "error" && (
                    <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-4 py-3">{errorMsg}</p>
                  )}

                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    className="w-full text-base"
                    isLoading={status === "loading"}
                    disabled={status === "loading"}
                  >
                    {status !== "loading" && "Send Reset Link"}
                  </Button>
                </form>

                <div className="mt-6 text-center">
                  <Link href="/login">
                    <button className="text-sm text-muted-foreground hover:text-primary flex items-center gap-1.5 mx-auto transition-colors">
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>
                  </Link>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
