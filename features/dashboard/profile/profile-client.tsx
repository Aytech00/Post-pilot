/** @format */
"use client";

import React, { useMemo, useState } from "react";
import {
  Camera,
  Mail,
  User,
  Building2,
  MapPin,
  Link2,
  Save,
} from "lucide-react";

export type ProfileData = {
  fullName: string;
  email: string;
  username: string;
  bio: string;
  website: string;
  company: string;
  role: string;
  location: string;
};

type Props = {
  initialProfile: ProfileData;
};

export default function ProfileClient({ initialProfile }: Props) {
  const [data, setData] = useState<ProfileData>(initialProfile);
  const [saving, setSaving] = useState(false);

  const initials = useMemo(() => {
    const parts = data.fullName.trim().split(" ").filter(Boolean);
    const a = parts[0]?.[0] ?? "U";
    const b = parts[1]?.[0] ?? "";
    return (a + b).toUpperCase();
  }, [data.fullName]);

  const update = (k: keyof ProfileData, v: string) =>
    setData((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      // UI-only for now (swap with API later)
      localStorage.setItem("postpilot_profile", JSON.stringify(data));
      alert("Profile saved!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left: Avatar / basic */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-purple-600 text-white flex items-center justify-center font-bold text-xl">
            {initials}
          </div>

          <div className="min-w-0">
            <p className="text-lg font-semibold text-gray-900 truncate">
              {data.fullName || "Your name"}
            </p>
            <p className="text-sm text-gray-600 truncate">{data.email}</p>
          </div>
        </div>

        <button
          type="button"
          className="mt-5 w-full px-4 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium inline-flex items-center justify-center gap-2"
        >
          <Camera className="w-4 h-4" />
          Change photo
        </button>

        <div className="mt-6 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-gray-700">
            <User className="w-4 h-4 text-gray-400" />
            <span className="font-medium">Username:</span>
            <span className="text-gray-900">{data.username || "—"}</span>
          </div>

          <div className="flex items-center gap-2 text-gray-700">
            <Building2 className="w-4 h-4 text-gray-400" />
            <span className="font-medium">Company:</span>
            <span className="text-gray-900">{data.company || "—"}</span>
          </div>

          <div className="flex items-center gap-2 text-gray-700">
            <MapPin className="w-4 h-4 text-gray-400" />
            <span className="font-medium">Location:</span>
            <span className="text-gray-900">{data.location || "—"}</span>
          </div>
        </div>

        <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-purple-50 border border-gray-200">
          <p className="text-sm font-semibold text-gray-900">Tip</p>
          <p className="text-sm text-gray-600 mt-1">
            Your profile helps personalize onboarding and workspace settings.
          </p>
        </div>
      </div>

      {/* Right: Form */}
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white border border-gray-200 rounded-2xl p-6">
          <h3 className="text-lg font-semibold text-gray-900">Personal info</h3>
          <p className="text-sm text-gray-600 mt-1">
            Update your name, username, and bio.
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Full name"
              value={data.fullName}
              onChange={(v) => update("fullName", v)}
            />
            <Field
              label="Username"
              value={data.username}
              onChange={(v) => update("username", v)}
            />

            <Field
              label="Email"
              value={data.email}
              onChange={(v) => update("email", v)}
              icon={<Mail className="w-4 h-4 text-gray-400" />}
            />

            <Field
              label="Website"
              value={data.website}
              onChange={(v) => update("website", v)}
              icon={<Link2 className="w-4 h-4 text-gray-400" />}
              placeholder="https://"
            />

            <div className="sm:col-span-2">
              <label className="text-sm font-medium text-gray-700">Bio</label>
              <textarea
                value={data.bio}
                onChange={(e) => update("bio", e.target.value)}
                rows={4}
                placeholder="Tell people a bit about you..."
                className="mt-2 w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm text-gray-900 placeholder:text-gray-400 resize-none"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-6">
          <h3 className="text-lg font-semibold text-gray-900">Work info</h3>
          <p className="text-sm text-gray-600 mt-1">
            Optional details that improve team/workspace experience.
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Company"
              value={data.company}
              onChange={(v) => update("company", v)}
              icon={<Building2 className="w-4 h-4 text-gray-400" />}
            />
            <Field
              label="Role"
              value={data.role}
              onChange={(v) => update("role", v)}
            />
            <Field
              label="Location"
              value={data.location}
              onChange={(v) => update("location", v)}
              icon={<MapPin className="w-4 h-4 text-gray-400" />}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
          <button
            type="button"
            className="px-5 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
            onClick={() => setData(initialProfile)}
          >
            Reset
          </button>

          <button
            type="button"
            onClick={save}
            disabled={saving}
            className={`px-5 py-3 rounded-xl font-medium transition-all inline-flex items-center justify-center gap-2 text-sm ${
              saving
                ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                : "bg-purple-600 text-white hover:bg-purple-700"
            }`}
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  icon,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-sm font-medium text-gray-700">{label}</label>
      <div className="relative mt-2">
        {icon ? (
          <div className="absolute left-3 top-1/2 -translate-y-1/2">{icon}</div>
        ) : null}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm text-gray-900 placeholder:text-gray-400 ${
            icon ? "pl-10" : ""
          }`}
        />
      </div>
    </div>
  );
}
