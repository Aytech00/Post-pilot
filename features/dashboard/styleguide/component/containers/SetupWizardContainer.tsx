/** @format */
"use client";

import { useRouter } from "next/navigation";
import StyleGuideForm, { StyleGuideData } from "../forms/styleguideform";
import {  saveStyleGuideApi } from "@/features/dashboard/styleguide/services/styleGuideStorage";

export default function SetupWizardContainer() {
  const router = useRouter();

  const handleSubmit = async (data: StyleGuideData) => {
    await saveStyleGuideApi(data); 
    router.push("/dashboard");
  };

  return <StyleGuideForm mode="wizard" onSubmit={handleSubmit} />;
}
