import type { PhotoFolder, PhotoQuestion, PredictionQuestion, QuizQuestion } from "@/lib/hub/types";

export type SiteContent = {
  siteCopy: Record<string, string>;
  siteCopyUpdatedAt?: Record<string, number>;
  siteImages: Record<string, string>;
  siteImageUpdatedAt?: Record<string, number>;
  siteHidden: string[];
  hiddenPages: string[];
  heroImage: string;
  photoFolders: PhotoFolder[];
  gameQuestions?: Record<string, QuizQuestion[]>;
  photoQuestions?: PhotoQuestion[];
  predictionQuestions?: PredictionQuestion[];
  revision?: number;
};
