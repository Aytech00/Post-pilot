/** @format */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/shared/ui/button";
import {
  getAiConfig,
  saveAiConfig,

  type AiProvider,
} from "@/features/dashboard/profile/ai/services/aiConfigApi";

export default function AiSettingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const next = useMemo(
    () => searchParams.get("next") || "/dashboard/queue",
    [searchParams]
  );

  const [provider, setProvider] = useState<AiProvider>("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [baseUrl, setBaseUrl] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        setSuccess(null);

          const res = await getAiConfig();
          
          
          
        if (!alive) return;
// console.log(res);
        if (res.config) {
          setProvider(res.config.provider);
          setModel(res.config.model);
          setBaseUrl(res.config.baseUrl ?? "");
          // never prefill apiKey
        }
      } catch (e: any) {
        if (!alive) return;
        setError(e?.message ?? "Failed to load AI config");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const onSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      if (!apiKey.trim()) {
        setError("API key is required to save.");
        return;
      }

      await saveAiConfig({
        provider,
        apiKey: apiKey.trim(),
        model,
        baseUrl: baseUrl.trim() ? baseUrl.trim() : undefined,
      });

      setSuccess("Saved successfully.");
      setApiKey(""); 
      router.push(next);
    } catch (e: any) {
      setError(e?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  

  return (
    <div className="bg-white border border-gray-200 p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">AI Config</h1>
        <p className="text-gray-600 text-sm mt-1">
          Add your AI provider key and preferred model. You pay your provider
          directly.
        </p>
      </div>

      {(error || success) && (
        <div
          className={`border p-3 text-sm ${
            error
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-green-200 bg-green-50 text-green-800"
          }`}
        >
          {error ?? success}
        </div>
      )}

      <div className="space-y-5 max-w-xl">
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-1">
            Provider
          </label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as AiProvider)}
            disabled={loading || saving || testing}
            className="w-full px-3 py-2.5 bg-gray-50 border border-gray-300 focus:border-purple-500 focus:outline-none text-sm"
          >
            <option value="openai">OpenAI</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-900 mb-1">
            API Key
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            disabled={loading || saving}
            className="w-full px-3 py-2.5 bg-gray-50 border border-gray-300 focus:border-purple-500 focus:outline-none text-sm"
          />
          <p className="text-xs text-gray-500 mt-1">
            Stored encrypted. We never show it back.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-900 mb-1">
            Model
          </label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            disabled={loading || saving || testing}
            className="w-full px-3 py-2.5 bg-gray-50 border border-gray-300 focus:border-purple-500 focus:outline-none text-sm"
          >
            <option value="gpt-4o-mini">GPT-4o Mini (recommended)</option>
            <option value="gpt-4.1-mini">GPT-4.1 Mini</option>
            <option value="gpt-4.1">GPT-4.1</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-900 mb-1">
            Base URL (optional)
          </label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            disabled={loading || saving || testing}
            className="w-full px-3 py-2.5 bg-gray-50 border border-gray-300 focus:border-purple-500 focus:outline-none text-sm"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <Button
            type="button"
            onClick={onSave}
            disabled={loading || saving || testing}
            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5"
          >
            {saving ? "Saving..." : "Save"}
          </Button>

          
        </div>
      </div>

      {loading && (
        <div className="text-sm text-gray-500">Loading config...</div>
      )}
    </div>
  );
}
