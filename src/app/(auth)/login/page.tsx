"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, KeyRound } from "lucide-react";
import { toast } from "sonner";
import AuthShell from "@/components/auth/auth-shell";
import { useI18n } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api-client";

type LoginResponse = {
  twoFactorRequired: boolean;
  otpRequired?: boolean;
  devCode?: string;
  user?: { fullName: string; role: string };
};

function LoginForm() {
  const router = useRouter();
  const { t } = useI18n();
  const params = useSearchParams();
  const next = params.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<"credentials" | "twofactor">("credentials");
  const [otp, setOtp] = useState("");

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post<LoginResponse>("/api/auth/login", { email, password });
      if (data.twoFactorRequired) {
        setStage("twofactor");
        // Local builds without an SMS gateway fill the code for the developer.
        if (data.devCode) setOtp(data.devCode);
        toast.info(t("Two-factor code sent"), { description: t("Enter the 6 digit code for this device.") });
        return;
      }
      toast.success(t("Signed in"), { description: data.user?.fullName });
      // replace() already asks the server for the target route. A second
      // refresh() rendered the whole dashboard twice and doubled the wait.
      router.replace(next ?? (data.user?.role === "ADMIN" ? "/admin" : data.user?.role === "AGENT" ? "/agent" : "/dashboard"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Sign in failed. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function verifyTwoFactor(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post<{ user: { role: string; fullName: string } }>("/api/auth/2fa", {
        email,
        code: otp,
      });
      toast.success(t("Verified"), { description: data.user.fullName });
      router.replace(next ?? (data.user.role === "ADMIN" ? "/admin" : data.user.role === "AGENT" ? "/agent" : "/dashboard"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Verification failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">
          {stage === "twofactor" ? t("Two-factor verification") : t("Sign in")}
        </h1>
        <p className="mt-1.5 text-sm text-white/89">
          {stage === "twofactor"
            ? t("Enter the 6 digit code to finish signing in.")
            : t("Use the email and password on your RAQAMI account.")}
        </p>
      </div>

      {stage === "credentials" ? (
        <form onSubmit={signIn} className="space-y-4">
          <Field label={t("Email address")} htmlFor="email">
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("Enter your email address")}
            />
          </Field>
          <Field label={t("Password")} htmlFor="password">
            <PasswordInput
              id="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("Enter your password")}
            />
          </Field>

          {error && (
            <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
          )}

          <div className="flex items-center justify-end text-xs">
            <Link href="/forgot-password" className="text-mint/80 hover:text-mint">
              {t("Forgot password?")}
            </Link>
          </div>

          <Button type="submit" className="w-full" size="lg" loading={busy}>
            {t("Sign in")} <ArrowRight className="h-4 w-4" />
          </Button>

          <p className="text-center text-xs text-white/88">
            {t("New to RAQAMI?")}{" "}
            <Link href="/register" className="font-semibold text-mint hover:underline">
              {t("Create an account")}
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={verifyTwoFactor} className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-3">
            <KeyRound className="h-4 w-4 text-mint" />
            <div className="min-w-0 flex-1 text-xs">
              <p className="text-white/94">{t("Code sent to the registered device")}</p>
              <p className="truncate text-white/86">{email}</p>
            </div>
          </div>
          <Field label={t("6 digit code")} htmlFor="otp">
            <Input
              id="otp"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder={t("Enter the 6 digit code")}
              className="text-center font-mono text-lg tracking-[0.5em]"
            />
          </Field>
          {error && (
            <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
          )}
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            {t("Verify and continue")}
          </Button>
          <button type="button" onClick={() => setStage("credentials")} className="w-full text-xs text-white/88 hover:text-mint">
            {t("Back to sign in")}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="skeleton h-72 rounded-2xl" />}>
      <LoginForm />
    </Suspense>
  );
}
