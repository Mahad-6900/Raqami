"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { toast } from "sonner";
import AuthShell from "@/components/auth/auth-shell";
import { useI18n } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api-client";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [stage, setStage] = useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post<{ devResetCode?: string }>("/api/auth/forgot-password", { email });
      setStage("reset");
      setDevCode(data.devResetCode ?? null);
      if (data.devResetCode) setCode(data.devResetCode);
      toast.success(t("Reset code sent"), { description: t("Check your inbox for the 6 digit code.") });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not send the reset code."));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("/api/auth/reset-password", { email, code, password });
      setStage("done");
      toast.success(t("Password updated"), { description: t("All old sessions were signed out.") });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not reset the password."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <Link href="/login" className="mb-6 inline-flex items-center gap-1.5 text-xs text-white/88 hover:text-mint">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("Back to sign in")}
      </Link>

      {stage === "done" ? (
        <div className="rounded-2xl border border-emerald/25 bg-emerald/6 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-mint" />
          <h1 className="mt-3 font-display text-2xl font-bold text-white">{t("Password updated")}</h1>
          <p className="mt-2 text-sm text-white/89">
            {t("Your password changed and every previous session was revoked. Sign in with the new password.")}
          </p>
          <Button className="mt-5 w-full" onClick={() => router.push("/login")}>
            {t("Continue to sign in")}
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald/25 bg-emerald/8 text-mint">
              <Mail className="h-4.5 w-4.5" style={{ height: 18, width: 18 }} />
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white">{t("Reset your password")}</h1>
            <p className="mt-1.5 text-sm text-white/89">
              {stage === "request"
                ? t("Enter your email and we will send a 6 digit reset code.")
                : t("Enter the code and choose a new password.")}
            </p>
          </div>

          {stage === "request" ? (
            <form onSubmit={requestCode} className="space-y-4">
              <Field label={t("Email address")} htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("Enter your email address")}
                />
              </Field>
              {error && <p className="text-xs text-red-300">{error}</p>}
              <Button type="submit" className="w-full" size="lg" loading={busy}>
                {t("Send reset code")}
              </Button>
            </form>
          ) : (
            <form onSubmit={resetPassword} className="space-y-4">
              {devCode && process.env.NODE_ENV !== "production" && (
                <p className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-xs text-soft/80">
                  {t("Local development code:")} <strong className="font-mono">{devCode}</strong>
                </p>
              )}
              <Field label={t("Reset code")} htmlFor="code">
                <Input
                  id="code"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder={t("Enter the 6 digit code")}
                  className="text-center font-mono text-lg tracking-[0.5em]"
                />
              </Field>
              <Field label={t("New password")} htmlFor="password" hint={t("At least 8 characters.")}>
                <PasswordInput
                  id="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("Enter a new password")}
                />
              </Field>
              {error && <p className="text-xs text-red-300">{error}</p>}
              <Button type="submit" className="w-full" size="lg" loading={busy}>
                {t("Update password")}
              </Button>
            </form>
          )}
        </>
      )}
    </AuthShell>
  );
}
