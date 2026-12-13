"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import AuthShell from "@/components/auth/auth-shell";
import { useI18n } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api-client";

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    pin: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post<{ accountNumber: string }>("/api/auth/register", form);
      toast.success(t("Account created"), { description: `${t("Account")} ${data.accountNumber}` });
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Registration failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">{t("Create your account")}</h1>
        <p className="mt-1.5 text-sm text-white/89">
          {t("Open a PKR wallet in one minute. Your balance starts at zero.")}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-3.5">
        <Field label={t("Full name")} htmlFor="fullName">
          <Input
            id="fullName"
            required
            minLength={3}
            autoComplete="name"
            value={form.fullName}
            onChange={(e) => update("fullName", e.target.value)}
            placeholder={t("Enter your full name")}
          />
        </Field>
        <Field label={t("Email address")} htmlFor="email">
          <Input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            placeholder={t("Enter your email address")}
          />
        </Field>
        <Field label={t("Mobile number")} htmlFor="phone">
          <Input
            id="phone"
            required
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => update("phone", e.target.value)}
            placeholder={t("Enter your mobile number")}
          />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label={t("Password")} htmlFor="password" hint={t("At least 8 characters, with a letter and a number.")}>
            <PasswordInput
              id="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              placeholder={t("Create a password")}
            />
          </Field>
          <Field label={t("Transaction PIN")} htmlFor="pin" hint={t("4 digits. Used to confirm payments.")}>
            <PasswordInput
              id="pin"
              inputMode="numeric"
              maxLength={4}
              required
              value={form.pin}
              onChange={(e) => update("pin", e.target.value.replace(/\D/g, ""))}
              placeholder={t("Create a 4 digit PIN")}
              className="font-mono tracking-[0.4em]"
            />
          </Field>
        </div>

        {error && (
          <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
        )}

        <Button type="submit" className="w-full" size="lg" loading={busy}>
          {t("Create account")} <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="mt-5 space-y-2">
        {[
          "PKR wallet with account number and IBAN",
          "Separate transaction PIN for every payment",
          "Assistant reads your data and never moves money",
        ].map((item) => (
          <p key={item} className="flex items-start gap-2 text-[11px] text-white/86">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" /> {t(item)}
          </p>
        ))}
      </div>

      <p className="mt-6 text-center text-xs text-white/88">
        {t("Already have an account?")}{" "}
        <Link href="/login" className="font-semibold text-mint hover:underline">
          {t("Sign in")}
        </Link>
      </p>
    </AuthShell>
  );
}
