/** @format */

export type StyleGuideData = {
  tone: string;
  topics: string[];
  examples: string[];
  frequency: string; // keep as string to match <select>
  platforms: string[];
  customInstructions: string;
};

export type Mode = "wizard" | "edit";

export type Props = {
  mode: Mode;
  initialData?: Partial<StyleGuideData>;
  onSubmit?: (data: StyleGuideData) => void | Promise<void>;
  submitLabel?: string; // optional override for button text
};

export const DEFAULT_DATA: StyleGuideData = {
  tone: "",
  topics: [],
  examples: ["", "", ""],
  frequency: "3",
  platforms: [],
  customInstructions: "",
};
