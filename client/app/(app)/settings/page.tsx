"use client";

import { useRef, useState } from "react";
import { LogOut, Upload } from "lucide-react";
import CurrencySelect from "@/components/CurrencySelect";
import { useAuth } from "@/components/AuthProvider";
import ProfileAvatar from "@/components/ProfileAvatar";
import { apiRequest, type ProfileImageResponse } from "@/lib/api";

const inputClass =
  "w-full rounded-2xl border border-gray-200 bg-white px-5 py-4 text-base shadow-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/20";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_PROFILE_IMAGE_LENGTH = 400_000;

export default function SettingsPage() {
  const {
    user,
    profileImage,
    updateProfileImage,
    refreshUser,
    refreshNotificationCount,
    signOut,
  } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: user.name,
    phone: user.phone,
    address: user.address,
    currency: user.wallet?.currency ?? "USD",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setMessage(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("Choose an image smaller than 8 MB.");
      return;
    }

    setUploadingPhoto(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();

      const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not process this image");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const encodedImage = canvas.toDataURL("image/jpeg", 0.8);
      if (encodedImage.length > MAX_PROFILE_IMAGE_LENGTH) {
        throw new Error("This image could not be compressed enough. Choose another.");
      }

      const result = await apiRequest<ProfileImageResponse>(
        "/auth/me/profile-image",
        {
          method: "PUT",
          body: JSON.stringify({ profileImage: encodedImage }),
        },
      );
      updateProfileImage(result.profileImage);
      void refreshNotificationCount();
      setMessage("Profile photo updated.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not update profile photo",
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setUploadingPhoto(false);
    }
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      await apiRequest("/auth/me", {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      await refreshUser();
      void refreshNotificationCount();
      setMessage("Profile updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out");
      setSigningOut(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-sm">
        <ProfileAvatar
          name={user.name}
          profileImage={profileImage}
          className="h-20 w-20 text-2xl"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold">{user.name}</p>
          <p className="truncate text-sm text-gray-500">{user.email}</p>
          {user.role === "ADMIN" && (
            <p className="text-xs font-semibold text-link">Admin account</p>
          )}
        </div>
        <button
          type="button"
          disabled={uploadingPhoto}
          onClick={() => fileRef.current?.click()}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-pale text-navy disabled:opacity-60"
          aria-label={uploadingPhoto ? "Updating photo" : "Update profile photo"}
        >
          {uploadingPhoto ? (
            <span className="text-xs font-semibold">…</span>
          ) : (
            <Upload size={20} />
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => void handleAvatar(event)}
        />
      </section>

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-3xl bg-white p-5 shadow-sm"
      >
        <div>
          <label htmlFor="full-name" className="mb-2 block text-base font-semibold">
            Full name
          </label>
          <input
            id="full-name"
            className={inputClass}
            autoComplete="name"
            minLength={2}
            maxLength={100}
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </div>

        <div>
          <label htmlFor="phone" className="mb-2 block text-base font-semibold">
            Phone
          </label>
          <input
            id="phone"
            className={inputClass}
            type="tel"
            autoComplete="tel"
            minLength={7}
            maxLength={30}
            required
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
          />
        </div>

        <div>
          <label htmlFor="address" className="mb-2 block text-base font-semibold">
            Address
          </label>
          <input
            id="address"
            className={inputClass}
            autoComplete="street-address"
            minLength={3}
            maxLength={250}
            required
            value={form.address}
            onChange={(event) =>
              setForm({ ...form, address: event.target.value })
            }
          />
        </div>

        <div>
          <label className="mb-2 block text-base font-semibold">Currency</label>
          <CurrencySelect
            value={form.currency}
            onChange={(code) => setForm({ ...form, currency: code })}
          />
          <p className="mt-2 text-xs text-gray-500">
            You can change this anytime. The balance number stays the same using
            the 1:1 demo conversion; no real currency exchange occurs.
          </p>
          {form.currency === "JPY" &&
            (user.wallet?.balance ?? 0) % 100 !== 0 && (
              <p role="status" className="mt-2 text-xs text-amber-800">
                JPY uses whole-number amounts. Your current balance has a
                fractional amount, so change it to a whole-number balance before
                switching to JPY; nothing will be rounded automatically.
              </p>
            )}
        </div>

        {message && (
          <p role="status" className="rounded-2xl bg-green-50 p-4 text-green-800">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-full bg-navy py-4 text-lg font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </form>

      <button
        type="button"
        disabled={signingOut}
        onClick={() => void handleSignOut()}
        className="flex w-full items-center justify-center gap-3 rounded-full border border-gray-200 bg-white/60 py-4 text-lg font-semibold shadow-sm disabled:opacity-60"
      >
        <LogOut size={22} />
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
