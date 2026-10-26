import type { StyleOverride } from "./style";

export type GeneratedFormatId = "square" | "leaderboard" | "story";
export type FormatId =
  GeneratedFormatId | "rectangle" | "skyscraper" | "billboard" | "custom";

export type Size = { width: number; height: number };

export type ImageLayout = "background" | "side";
export type ImageFit = "cover" | "contain";
export type BannerImage = {
  id: string;
  layout: ImageLayout;
  // Percent of the banner the image takes when it sits next to the text.
  share?: number;
  // 100 = no zoom.
  zoom?: number;
  fit?: ImageFit;
};

export interface AdFormat {
  id: FormatId;
  label: string;
  width: number;
  height: number;
  maxHeadline: number;
  maxCta: number;
}

export interface Product {
  name: string;
  price: string;
  description: string;
}

export interface BrandRules {
  tone: string;
  bannedWords: string[];
  // Banned words translated into each selected language when the job is created.
  bannedByLanguage?: Record<string, string[]>;
}

export interface Copy {
  headline: string;
  cta: string;
}

export type Check = { ok: boolean; rule: string; detail?: string };

export type VariantStatus = "needs-review" | "flagged" | "approved";

export interface Variant {
  id: string;
  product: Product;
  language: string;
  format: FormatId;
  copy: Copy;
  checks: Check[];
  status: VariantStatus;
  // Who approved the variant and when. Cleared when the variant is edited.
  approvedBy?: string;
  approvedAt?: string;
  // Per-variant changes a designer made on top of the shared brand style.
  style?: StyleOverride;
  favorite?: boolean;
  // Only set when format is "custom".
  size?: Size;
  image?: BannerImage;
}

export interface Job {
  id: string;
  createdAt: string;
  rules: BrandRules;
  languages: string[];
  variants: Variant[];
  source: "claude" | "demo";
  // The signed-in person who generated the job.
  createdBy?: string;
}
