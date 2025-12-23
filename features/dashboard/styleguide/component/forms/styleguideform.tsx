/** @format */
"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronRight,
  ChevronLeft,
  Check,
  Sparkles,
  Settings,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import CustomButton from "@/shared/ui/custom/custom-btn";

export type StyleGuideData = {
  tone: string;
  topics: string[];
  examples: string[];
  frequency: string; // keep as string to match <select>
  platforms: string[];
  customInstructions: string;
};

type Mode = "wizard" | "edit";

type Props = {
  mode: Mode;
  initialData?: Partial<StyleGuideData>;
  onSubmit?: (data: StyleGuideData) => void | Promise<void>;
  submitLabel?: string; // optional override for button text
};

const DEFAULT_DATA: StyleGuideData = {
  tone: "",
  topics: [],
  examples: ["", "", ""],
  frequency: "3",
  platforms: [],
  customInstructions: "",
};

export default function StyleGuideForm({
  mode,
  initialData,
  onSubmit,
  submitLabel,
}: Props) {
  const [step, setStep] = useState(1);

  const [formData, setFormData] = useState<StyleGuideData>(() => ({
    ...DEFAULT_DATA,
    ...initialData,
    // merge arrays carefully if initialData provides them
    topics: initialData?.topics ?? DEFAULT_DATA.topics,
    examples: initialData?.examples ?? DEFAULT_DATA.examples,
    platforms: initialData?.platforms ?? DEFAULT_DATA.platforms,
  }));

  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalSteps = 4;

  const toneOptions = useMemo(
    () => [
      {
        value: "professional",
        label: "Professional",
        desc: "Formal and business-focused",
      },
      { value: "casual", label: "Casual", desc: "Friendly and conversational" },
      { value: "witty", label: "Witty", desc: "Clever and humorous" },
      {
        value: "educational",
        label: "Educational",
        desc: "Informative and teaching",
      },
      {
        value: "inspirational",
        label: "Inspirational",
        desc: "Motivating and uplifting",
      },
    ],
    []
  );

  const topicOptions = useMemo(
    () => [
      "Technology",
      "AI/ML",
      "Startups",
      "Programming",
      "Design",
      "Marketing",
      "Business",
      "Productivity",
      "Personal Growth",
      "Finance",
      "Health",
      "Travel",
    ],
    []
  );

  const platformOptions = useMemo(
    () => [
      { value: "twitter", label: "X (Twitter)" },
      { value: "linkedin", label: "LinkedIn" },
    ],
    []
  );

  const updateField = <K extends keyof StyleGuideData>(
    field: K,
    value: StyleGuideData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const toggleArrayItem = (field: "topics" | "platforms", value: string) => {
    setFormData((prev) => {
      const arr = prev[field];
      const next = arr.includes(value)
        ? arr.filter((v) => v !== value)
        : [...arr, value];
      return { ...prev, [field]: next };
    });
  };

  const updateExample = (index: number, value: string) => {
    setFormData((prev) => {
      const next = [...prev.examples];
      next[index] = value;
      return { ...prev, examples: next };
    });
  };

  const canProceed = () => {
    // used only in wizard mode
    switch (step) {
      case 1:
        return formData.tone.trim() !== "";
      case 2:
        return formData.topics.length > 0;
      case 3:
        return formData.examples.some((ex) => ex.trim() !== "");
      case 4:
        return formData.platforms.length > 0;
      default:
        return true;
    }
  };

  const nextStep = () => {
    if (step < totalSteps) setStep((s) => s + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep((s) => s - 1);
  };

  const handleSubmit = async () => {
    try {
      setIsSubmitting(true);
      await onSubmit?.(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---- Sections (reused in wizard + edit) ----
  const ToneSection = (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-gray-900 mb-2">
          Choose Your Tone
        </h2>
        <p className="text-gray-600 mb-6">How should your posts sound?</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {toneOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => updateField("tone", option.value)}
            className={`p-4 rounded-xl cursor-pointer text-left transition-all ${
              formData.tone === option.value
                ? "bg-purple-500 border-2 border-purple-400 text-white"
                : "bg-gray-50 border-2 border-gray-200 hover:border-purple-300"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div
                  className={`font-semibold text-sm ${
                    formData.tone === option.value
                      ? "text-white"
                      : "text-gray-900"
                  }`}
                >
                  {option.label}
                </div>
                <div
                  className={`text-xs mt-1 ${
                    formData.tone === option.value
                      ? "text-white/80"
                      : "text-gray-600"
                  }`}
                >
                  {option.desc}
                </div>
              </div>
              {formData.tone === option.value && (
                <Check className="w-4 h-4 text-white flex-shrink-0" />
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const TopicsSection = (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-gray-900 mb-2">
          Select Topics
        </h2>
        <p className="text-gray-600 mb-6">What do you want to post about?</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {topicOptions.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => toggleArrayItem("topics", topic)}
            className={`p-3 cursor-pointer rounded-xl text-sm font-medium transition-all ${
              formData.topics.includes(topic)
                ? "bg-purple-500 text-white"
                : "bg-gray-50 text-gray-700 border border-gray-200 hover:border-purple-300"
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      <div className="pt-2">
        <p className="text-gray-600 text-sm">
          Selected: {formData.topics.length} topics
        </p>
      </div>
    </div>
  );

  const ExamplesSection = (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-gray-900 mb-2">
          Example Posts
        </h2>
        <p className="text-gray-600 mb-6">
          Share 1–3 examples of your writing style
        </p>
      </div>

      <div className="space-y-4">
        {formData.examples.map((example, i) => (
          <div key={i}>
            <label className="text-gray-700 text-sm mb-2 block">
              Example {i + 1}{" "}
              {i === 0 && <span className="text-purple-500">*</span>}
            </label>
            <textarea
              value={example}
              onChange={(e) => updateExample(i, e.target.value)}
              placeholder="Write a sample post in your voice..."
              className="w-full p-4 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 placeholder:text-gray-400 focus:border-purple-500 focus:outline-none resize-none"
              rows={4}
            />
          </div>
        ))}
      </div>

      <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
        <div className="flex gap-2">
          <Sparkles className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
          <p className="text-gray-700 text-sm">
            The more examples you provide, the better AI can match your unique
            voice.
          </p>
        </div>
      </div>
    </div>
  );

  const PlatformsScheduleSection = (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-gray-900 mb-2">
          Platform & Schedule
        </h2>
        <p className="text-gray-600 mb-6">Where and how often to post</p>
      </div>

      <div>
        <label className="text-gray-700 text-sm mb-3 block">Platforms</label>
        <div className="grid grid-cols-2 gap-3">
          {platformOptions.map((platform) => (
            <button
              key={platform.value}
              type="button"
              onClick={() => toggleArrayItem("platforms", platform.value)}
              className={`p-4 rounded-xl text-left transition-all ${
                formData.platforms.includes(platform.value)
                  ? "bg-purple-500 border-2 border-purple-400 text-white"
                  : "bg-gray-50 border-2 border-gray-200 hover:border-purple-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-medium text-sm ${
                    formData.platforms.includes(platform.value)
                      ? "text-white"
                      : "text-gray-900"
                  }`}
                >
                  {platform.label}
                </span>
                {formData.platforms.includes(platform.value) && (
                  <Check className="w-4 h-4 text-white" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="text-gray-700 text-sm mb-3 block">
          Posts per day
        </label>
        <select
          value={formData.frequency}
          onChange={(e) => updateField("frequency", e.target.value)}
          className="w-full p-4 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:border-purple-500 focus:outline-none"
        >
          <option value="1">1 post per day</option>
          <option value="2">2 posts per day</option>
          <option value="3">3 posts per day</option>
          <option value="4">4 posts per day</option>
        </select>
      </div>

      <div>
        <label className="text-gray-700 text-sm mb-3 block">
          Additional Instructions (Optional)
        </label>
        <textarea
          value={formData.customInstructions}
          onChange={(e) => updateField("customInstructions", e.target.value)}
          placeholder="Any specific guidelines, hashtags to use, topics to avoid, etc."
          className="w-full p-4 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 placeholder:text-gray-400 focus:border-purple-500 focus:outline-none resize-none"
          rows={4}
        />
      </div>
    </div>
  );

  // ---- Layout differences between wizard and edit ----
  const WizardBody = (
    <>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-3xl font-bold text-gray-900">Setup Your Voice</h1>
          <span className="text-gray-500 text-sm">
            Step {step} of {totalSteps}
          </span>
        </div>

        <div className="flex gap-2">
          {[...Array(totalSteps)].map((_, i) => (
            <div
              key={i}
              className={`h-2 flex-1 rounded-full transition-all ${
                i + 1 <= step ? "bg-purple-500" : "bg-gray-200"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="min-h-[400px]">
        {step === 1 && ToneSection}
        {step === 2 && TopicsSection}
        {step === 3 && ExamplesSection}
        {step === 4 && PlatformsScheduleSection}
      </div>

      <div className="flex justify-between mt-8 pt-6 border-t border-gray-200">
        <button
          type="button"
          onClick={prevStep}
          disabled={step === 1}
          className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
            step === 1
              ? "opacity-0 pointer-events-none"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          <ChevronLeft className="w-5 h-5" />
          Back
        </button>

        {step < totalSteps ? (
          <button
            type="button"
            onClick={nextStep}
            disabled={!canProceed()}
            className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
              canProceed()
                ? "bg-purple-500 text-white hover:bg-purple-600"
                : "bg-gray-100 text-gray-400 cursor-not-allowed"
            }`}
          >
            Next
            <ChevronRight className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canProceed() || isSubmitting}
            className={`px-8 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
              canProceed() && !isSubmitting
                ? "bg-purple-600 text-white hover:bg-purple-700"
                : "bg-gray-100 text-gray-400 cursor-not-allowed"
            }`}
          >
            <Check className="w-5 h-5" />
            {isSubmitting ? "Saving..." : submitLabel ?? "Complete Setup"}
          </button>
        )}
      </div>
    </>
  );

  const EditBody = (
    <>
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Style Guide</h1>
          <p className="text-gray-600 mt-1">
            Update your voice, topics, and preferences. Changes will affect
            future generations.
          </p>
        </div>
        <CustomButton
          onClick={handleSubmit}
          isLoading={isSubmitting}
          leftIcon={<Settings className="w-5 h-5" />}
        >
          {submitLabel ?? "Save Changes"}
        </CustomButton>
      </div>

      <div className="space-y-10">
        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          {ToneSection}
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          {TopicsSection}
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          {ExamplesSection}
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-6">
          {PlatformsScheduleSection}
        </section>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className={`px-6 py-3 rounded-xl font-medium transition-all ${
              isSubmitting
                ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                : "bg-purple-600 text-white hover:bg-purple-700"
            }`}
          >
            {isSubmitting ? "Saving..." : submitLabel ?? "Save Changes"}
          </button>
        </div>
      </div>
    </>
  );

  // ---- Outer wrapper differences ----
  if (mode === "wizard") {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="w-full max-w-2xl">
          <div className="bg-white rounded-3xl p-8 border border-gray-200 shadow-lg">
            {WizardBody}
          </div>
        </div>
      </div>
    );
  }

  return <div className="space-y-6">{EditBody}</div>;
}
