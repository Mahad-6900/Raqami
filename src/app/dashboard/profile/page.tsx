"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Camera,
  Fingerprint,
  KeyRound,
  Laptop,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import {
  Badge,
  Card,
  CardHeader,
  Skeleton,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  statusTone,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type ProfileData = {
  user: {
    fullName: string;
    email: string;
    phone: string | null;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    avatarUrl: string | null;
    createdAt: string;
  };
  profile: { city: string | null; address: string | null; occupation: string | null; cnic: string | null } | null;
  kyc: { status: string; cnic: string; fullName: string; dob: string | null; address: string | null; reviewNote: string | null; submittedAt: string } | null;
  wallet: { accountNumber: string; iban: string; currency: string; status: string; balanceMinor: string } | null;
  statements: Array<{ reference: string; date: string; description: string; amountMinor: string; direction: string }>;
};

type SessionsData = {
  currentSessionId: string;
  devices: Array<{ id: string; userAgent: string; ip: string | null; createdAt: string; expiresAt: string; current: boolean }>;
  history: Array<{ id: string; ip: string | null; userAgent: string | null; success: boolean; createdAt: string }>;
};

export default function ProfilePage() {
  const router = useRouter();
  const { t } = useI18n();
  const { data, loading, reload } = useApi<ProfileData>("/api/profile");
  const { data: sessions, reload: reloadSessions } = useApi<SessionsData>("/api/auth/sessions");

  const [form, setForm] = useState({ fullName: "", phone: "", city: "", address: "", occupation: "" });
  const [kycForm, setKycForm] = useState({ cnic: "", dob: "", address: "" });
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [pinForm, setPinForm] = useState({ currentPin: "", newPin: "" });
  const [twoFactor, setTwoFactor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const avatar = avatarPreview ?? data?.user.avatarUrl ?? null;

  function pickAvatar(file: File) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error(t("Choose a PNG, JPEG or WebP image."));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error(t("The image must be 4 MB or smaller."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = Math.min(512, Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        setAvatarPreview(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function saveAvatar() {
    if (!avatarPreview) return;
    setAvatarBusy(true);
    try {
      await api.patch("/api/profile", { action: "UPDATE_AVATAR", image: avatarPreview });
      toast.success(t("Profile photo updated"));
      setAvatarPreview(null);
      await reload(true);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save the photo.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    setAvatarBusy(true);
    try {
      await api.patch("/api/profile", { action: "REMOVE_AVATAR" });
      toast.success(t("Profile photo removed"));
      setAvatarPreview(null);
      if (fileRef.current) fileRef.current.value = "";
      await reload(true);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not remove the photo.");
    } finally {
      setAvatarBusy(false);
    }
  }

  useEffect(() => {
    if (data) {
      setForm({
        fullName: data.user.fullName,
        phone: data.user.phone ?? "",
        city: data.profile?.city ?? "",
        address: data.profile?.address ?? "",
        occupation: data.profile?.occupation ?? "",
      });
      setTwoFactor(data.user.twoFactorEnabled);
      if (data.kyc) {
        setKycForm({
          cnic: data.kyc.cnic ?? "",
          dob: data.kyc.dob ?? "",
          address: data.kyc.address ?? "",
        });
      }
    }
  }, [data]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch("/api/profile", { action: "UPDATE_PROFILE", ...form });
      toast.success(t("Profile updated"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save the profile.");
    } finally {
      setBusy(false);
    }
  }

  async function submitKyc(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch("/api/profile", { action: "SUBMIT_KYC", ...kycForm });
      toast.success(t("KYC submitted"), { description: t("Status is now pending review.") });
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not submit KYC.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch("/api/auth/security", { action: "CHANGE_PASSWORD", ...passwords });
      toast.success(t("Password changed"));
      setPasswords({ currentPassword: "", newPassword: "" });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not change the password.");
    } finally {
      setBusy(false);
    }
  }

  async function changePin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/api/auth/pin", {
        currentPin: pinForm.currentPin || undefined,
        newPin: pinForm.newPin,
      });
      toast.success(t("Transaction PIN updated"));
      setPinForm({ currentPin: "", newPin: "" });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not change the PIN.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle2fa(value: boolean) {
    setTwoFactor(value);
    try {
      await api.patch("/api/auth/security", { action: "TOGGLE_2FA", enabled: value });
      toast.success(value ? "Two-factor enabled" : "Two-factor disabled");
      await reload(true);
    } catch (err) {
      setTwoFactor(!value);
      toast.error(err instanceof ApiError ? err.message : "Could not update two-factor.");
    }
  }

  async function revoke(sessionId: string) {
    try {
      await api.patch("/api/auth/security", { action: "REVOKE_SESSION", sessionId });
      toast.success(t("Device signed out"));
      await reloadSessions(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not revoke the session.");
    }
  }

  async function freezeAccount() {
    if (!confirm("Freeze your wallet? Payments stop until support unfreezes it.")) return;
    try {
      await api.patch("/api/auth/security", { action: "FREEZE_ACCOUNT", reason: "Customer requested freeze from profile" });
      toast.success(t("Account freeze requested"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not freeze the account.");
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("Profile & security")} subtitle={t("Your details, KYC status, devices and account controls.")} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <Card className="p-5">
          <div className="flex flex-col items-center pb-4 text-center">
            <div className="relative">
              {avatar ? (
                <img
                  src={avatar}
                  alt={t("Profile picture preview")}
                  className="h-20 w-20 rounded-full border border-emerald/25 object-cover"
                />
              ) : (
                <span className="flex h-20 w-20 items-center justify-center rounded-full border border-emerald/25 bg-emerald/10 text-xl font-bold text-mint">
                  {data?.user.fullName.slice(0, 2).toUpperCase()}
                </span>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-ink bg-emerald text-white"
                aria-label={t("Choose a profile photo")}
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) pickAvatar(file);
                }}
              />
            </div>
            {avatarPreview && (
              <div className="mt-2 flex gap-2">
                <Button size="sm" loading={avatarBusy} onClick={saveAvatar}>
                  {t("Save photo")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAvatarPreview(null)}>
                  {t("Cancel")}
                </Button>
              </div>
            )}
            {!avatarPreview && data?.user.avatarUrl && (
              <button
                onClick={removeAvatar}
                disabled={avatarBusy}
                className="mt-2 inline-flex items-center gap-1 text-[10px] text-white/85 hover:text-red-300"
              >
                <Trash2 className="h-3 w-3" /> {t("Remove photo")}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3 border-t border-white/6 pt-4">
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-white">{data?.user.fullName}</p>
              <p className="truncate text-[11px] text-white/86">{data?.user.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone={statusTone(data?.kyc?.status ?? "PENDING")}>KYC {data?.kyc?.status ?? "NOT STARTED"}</Badge>
                {data?.user.emailVerified ? (
                  <Badge tone="emerald">{t("Email verified")}</Badge>
                ) : (
                  <Badge tone="amber">{t("Email unverified")}</Badge>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 text-[11px]">
            <div className="flex justify-between">
              <span className="text-white/85">{t("Account number")}</span>
              <span className="font-mono text-white/96">{data?.wallet?.accountNumber ?? "—"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-white/85">IBAN</span>
              <span className="truncate font-mono text-white/96">{data?.wallet?.iban ?? "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/85">{t("Balance")}</span>
              <span className="font-semibold text-white">{formatPKR(data?.wallet?.balanceMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/85">{t("Wallet status")}</span>
              <Badge tone={statusTone(data?.wallet?.status ?? "ACTIVE")}>{data?.wallet?.status}</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-white/85">{t("Member since")}</span>
              <span className="text-white/94">{data ? formatDateTime(data.user.createdAt) : "—"}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <Button variant="secondary" size="sm" className="w-full" onClick={() => window.print()}>
              {t("Download account summary")}
            </Button>
            <Button variant="danger" size="sm" className="w-full" onClick={freezeAccount}>
              <ShieldAlert className="h-3.5 w-3.5" /> {t("Request account freeze")}
            </Button>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-white/80">
            {t("Freezing stops wallet payments. Contact support to unfreeze the wallet.")}
          </p>
        </Card>

        <Card>
          <Tabs defaultValue="personal">
            <div className="px-4 pt-4">
              <TabsList>
                <TabsTrigger value="personal">{t("Personal")}</TabsTrigger>
                <TabsTrigger value="kyc">KYC</TabsTrigger>
                <TabsTrigger value="security">{t("Security")}</TabsTrigger>
                <TabsTrigger value="devices">{t("Devices")}</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="personal">
              <form onSubmit={saveProfile} className="space-y-3.5 p-5">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label={t("Full name")} htmlFor="fullName">
                    <Input id="fullName" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder={t("Enter your full name")} required />
                  </Field>
                  <Field label={t("Mobile number")} htmlFor="phone">
                    <Input id="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t("Enter your mobile number")} required />
                  </Field>
                  <Field label={t("City")} htmlFor="city">
                    <Input id="city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={t("Enter your city")} />
                  </Field>
                  <Field label={t("Occupation")} htmlFor="occupation">
                    <Input
                      id="occupation"
                      value={form.occupation}
                      onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                      placeholder={t("Enter your occupation")}
                    />
                  </Field>
                </div>
                <Field label={t("Address")} htmlFor="address">
                  <Input id="address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={t("Enter your address")} />
                </Field>
                <Field label={t("Email address")} htmlFor="email" hint={t("Contact support to change your email address.")}>
                  <Input id="email" value={data?.user.email ?? ""} disabled />
                </Field>
                <Button type="submit" loading={busy}>
                  <Save className="h-4 w-4" /> {t("Save changes")}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="kyc">
              <form onSubmit={submitKyc} className="space-y-3.5 p-5">
                <div className="flex items-center justify-between rounded-xl border border-white/8 bg-ink/40 px-3.5 py-3">
                  <div>
                    <p className="text-xs font-medium text-white">{t("Current KYC status")}</p>
                    <p className="text-[11px] text-white/86">
                      {data?.kyc?.reviewNote ?? t("Submit your CNIC and address for review.")}
                    </p>
                  </div>
                  <Badge tone={statusTone(data?.kyc?.status ?? "PENDING")}>{data?.kyc?.status ?? "NOT STARTED"}</Badge>
                </div>
                <Field label={t("CNIC number")} htmlFor="cnic" hint={t("Format: 42101-1234567-1")}>
                  <Input
                    id="cnic"
                    value={kycForm.cnic}
                    onChange={(e) => setKycForm({ ...kycForm, cnic: e.target.value })}
                    placeholder="42101-1234567-1"
                    required
                  />
                </Field>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label={t("Date of birth")} htmlFor="dob">
                    <Input
                      id="dob"
                      type="date"
                      value={kycForm.dob}
                      onChange={(e) => setKycForm({ ...kycForm, dob: e.target.value })}
                      required
                    />
                  </Field>
                  <Field label={t("Document")} htmlFor="doc" hint={t("Identity documents are checked during review")}>
                    <Input id="doc" value={t("CNIC front and back")} disabled />
                  </Field>
                </div>
                <Field label={t("Residential address")} htmlFor="kycAddress">
                  <Input
                    id="kycAddress"
                    value={kycForm.address}
                    onChange={(e) => setKycForm({ ...kycForm, address: e.target.value })}
                    placeholder={t("Enter your residential address")}
                    required
                  />
                </Field>
                <Button type="submit" loading={busy}>
                  <BadgeCheck className="h-4 w-4" /> {t("Submit for review")}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="security">
              <div className="space-y-4 p-5">
                <div className="rounded-xl border border-white/8 bg-ink/40 px-3.5 py-3">
                  <Switch checked={twoFactor} onCheckedChange={toggle2fa} label={t("Two-factor authentication")} />
                  <p className="mt-1.5 text-[11px] text-white/85">
                    {t("When on, signing in needs a 6 digit code after your password.")}
                  </p>
                </div>

                <form onSubmit={changePassword} className="space-y-3.5">
                  <p className="text-xs font-semibold text-white">{t("Change password")}</p>
                  <Field label={t("Current password")} htmlFor="currentPassword">
                    <Input
                      id="currentPassword"
                      type="password"
                      value={passwords.currentPassword}
                      onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                      placeholder={t("Enter your current password")}
                      required
                    />
                  </Field>
                  <Field label={t("New password")} htmlFor="newPassword" hint={t("At least 8 characters.")}>
                    <Input
                      id="newPassword"
                      type="password"
                      minLength={8}
                      value={passwords.newPassword}
                      onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                      placeholder={t("Enter a new password")}
                      required
                    />
                  </Field>
                  <Button type="submit" variant="secondary" loading={busy}>
                    <KeyRound className="h-4 w-4" /> {t("Update password")}
                  </Button>
                </form>

                <form onSubmit={changePin} className="space-y-3.5 rounded-xl border border-white/8 bg-ink/40 p-3.5">
                  <p className="text-xs font-semibold text-white">{t("Transaction PIN")}</p>
                  <p className="text-[11px] text-white/85">
                    {t("A wrong PIN five times locks PIN actions for 15 minutes.")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("Current PIN")} htmlFor="currentPin">
                      <Input
                        id="currentPin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinForm.currentPin}
                        onChange={(e) => setPinForm({ ...pinForm, currentPin: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                        placeholder="••••"
                      />
                    </Field>
                    <Field label={t("New PIN")} htmlFor="newPin" hint={t("Avoid 1234 and repeated digits.")}>
                      <Input
                        id="newPin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinForm.newPin}
                        onChange={(e) => setPinForm({ ...pinForm, newPin: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                        placeholder="••••"
                        required
                      />
                    </Field>
                  </div>
                  <Button type="submit" variant="secondary" loading={busy}>
                    <KeyRound className="h-4 w-4" /> {t("Update PIN")}
                  </Button>
                </form>

                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { icon: <Lock className="h-3.5 w-3.5" />, label: t("scrypt password hash") },
                    { icon: <Fingerprint className="h-3.5 w-3.5" />, label: t("4-digit transaction PIN") },
                    { icon: <ShieldCheck className="h-3.5 w-3.5" />, label: t("Refresh token rotation") },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center gap-2 rounded-xl border border-white/8 bg-ink/40 px-3 py-2 text-[10px] text-white/89"
                    >
                      <span className="text-mint">{item.icon}</span>
                      {item.label}
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="devices">
              <div className="p-5">
                <p className="text-xs font-semibold text-white">{t("Active devices")}</p>
                <div className="mt-2 space-y-2">
                  {sessions?.devices.map((d) => (
                    <div key={d.id} className="flex items-center gap-3 rounded-xl border border-white/8 bg-ink/40 px-3 py-2.5">
                      <span className="text-white/88">
                        {/iphone|android|mobile/i.test(d.userAgent) ? (
                          <Smartphone className="h-4 w-4" />
                        ) : (
                          <Laptop className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] text-white/96">{d.userAgent}</p>
                        <p className="text-[10px] text-white/84">
                          {d.ip} · {t("signed in")} {formatDateTime(d.createdAt)}
                        </p>
                      </div>
                      {d.current ? (
                        <Badge tone="emerald">{t("This device")}</Badge>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => revoke(d.id)}>
                          {t("Revoke")}
                        </Button>
                      )}
                    </div>
                  ))}
                  {!sessions?.devices.length && <p className="text-xs text-white/85">{t("No active devices.")}</p>}
                </div>

                <p className="mt-5 text-xs font-semibold text-white">{t("Login history")}</p>
                <div className="mt-2 divide-y divide-white/5">
                  {sessions?.history.slice(0, 6).map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                      <div className="min-w-0">
                        <p className="truncate text-white/94">{h.userAgent ?? t("Unknown device")}</p>
                        <p className="text-[10px] text-white/84">{h.ip}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-white/84">{formatDateTime(h.createdAt)}</span>
                        <Badge tone={h.success ? "emerald" : "red"}>{h.success ? t("Success") : t("Failed")}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("Recent statements")} subtitle={t("Download a full statement from the statements page")} action={
          <a href="/dashboard/statements" className="text-[11px] text-mint hover:underline">
            {t("Open statements")}
          </a>
        } />
        <div className="mt-3 divide-y divide-white/5">
          {data?.statements.map((s) => (
            <div key={s.reference} className="flex items-center justify-between gap-2 px-5 py-2.5 text-[11px]">
              <div className="min-w-0">
                <p className="truncate text-white/95">{s.description}</p>
                <p className="text-[10px] text-white/84">
                  {formatDateTime(s.date)} · {s.reference}
                </p>
              </div>
              <span className={s.direction === "CREDIT" ? "text-mint" : "text-white"}>
                {s.direction === "CREDIT" ? "+" : "−"}
                {formatPKR(s.amountMinor)}
              </span>
            </div>
          ))}
          {!data?.statements.length && <p className="px-5 py-6 text-center text-xs text-white/85">{t("No statements yet.")}</p>}
        </div>
      </Card>

    </div>
  );
}
