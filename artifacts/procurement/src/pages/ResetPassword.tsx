import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button, Input, Label, Card } from "@/components/ui";
import { ArrowLeft, CheckCircle, XCircle, Eye, EyeOff } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

export default function ResetPassword() {
  const [location] = useLocation();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const validationError =
    password.length > 0 && password.length < 8
      ? "Password must be at least 8 characters."
      : confirm.length > 0 && password !== confirm
      ? "Passwords do not match."
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || validationError || !password) return;
    setStatus("loading");
    setErrorMsg("");
    try {
      const res = await fetch(`${BASE}api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatus("success");
      } else {
        setErrorMsg(data.message ?? "Reset failed. The link may have expired.");
        setStatus("error");
      }
    } catch {
      setErrorMsg("Could not reach the server. Please try again.");
      setStatus("error");
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="p-8 max-w-md w-full text-center shadow-xl border-0 ring-1 ring-border/50">
          <XCircle className="w-14 h-14 text-destructive mx-auto mb-4" />
          <h2 className="text-xl font-bold text-primary mb-2">Invalid Reset Link</h2>
          <p className="text-muted-foreground mb-6">This password reset link is missing or malformed. Please request a new one.</p>
          <Link href="/forgot-password">
            <Button variant="accent" className="w-full">Request New Link</Button>
          </Link>
        </Card>
      </div>
    );
  }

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
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden flex items-center gap-3">
            <img src={`${BASE}images/logo.png`} alt="Logo" className="w-10 h-10 rounded-xl object-cover shadow-sm" />
            <span className="text-2xl font-display font-bold text-primary">ProcureX</span>
          </div>

          <Card className="p-8 sm:p-10 shadow-2xl shadow-primary/5 border-0 ring-1 ring-border/50">
            {status === "success" ? (
              <div className="text-center py-4">
                <CheckCircle className="w-14 h-14 text-green-500 mx-auto mb-4" />
                <h2 className="text-2xl font-display font-bold text-primary mb-2">Password updated!</h2>
                <p className="text-muted-foreground mb-6">Your password has been changed successfully. You can now sign in with your new password.</p>
                <Link href="/login">
                  <Button variant="accent" className="w-full gap-2">
                    <ArrowLeft className="w-4 h-4" />
                    Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                <div className="mb-8">
                  <h2 className="text-3xl font-display font-bold text-primary tracking-tight">Set new password</h2>
                  <p className="text-muted-foreground mt-2">Choose a strong password of at least 8 characters.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <Label htmlFor="password">New Password</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPw ? "text" : "password"}
                        placeholder="••••••••"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        required
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                      >
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="confirm">Confirm New Password</Label>
                    <Input
                      id="confirm"
                      type={showPw ? "text" : "password"}
                      placeholder="••••••••"
                      value={confirm}
                      onChange={e => setConfirm(e.target.value)}
                      required
                    />
                  </div>

                  {validationError && (
                    <p className="text-sm text-destructive">{validationError}</p>
                  )}

                  {status === "error" && (
                    <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20">
                      <p className="text-sm text-destructive font-medium">{errorMsg}</p>
                    </div>
                  )}

                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    className="w-full text-base"
                    isLoading={status === "loading"}
                    disabled={status === "loading" || !!validationError}
                  >
                    {status !== "loading" && "Update Password"}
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
