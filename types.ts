
export interface GeneratedImage {
  id: string;
  url: string;
  videoUrl?: string;
  isVideoLoading?: boolean;
  prompt: string;
  audioTimestamp: string; // Ex: "00:15"
  timestamp: number;
  aspectRatio: string;
  style: string;
  overlayText?: string;
  descriptionText?: string;
  textStyle?: TextImpactStyle;
  isVariation?: boolean;
  parentId?: string;
}

export type ImageAspectRatio = "1:1" | "3:4" | "4:3" | "9:16" | "16:9";

export type ImageStyle = "REALISTIC" | "COMIC" | "CARTOON" | "CYBERPUNK" | "OIL_PAINTING";

export type TextImpactStyle = 
  "NEON" | "BOLD" | "GOLD" | "RETRO" | "GRAFFITI" | "CLEAN" | "GLITCH" | "CHROME" | "FIRE" | "CRYSTAL" | "HOLOGRAPHIC" | "ANIME" |
  "MINIMAL_PREMIUM" | "SALES_URGENCY" | "TRUST_SERIF" | "MODERN_MONO" | "BUBBLE_POP" | "LUXURY_ITALIC" | "GAMER_TECH" | "ORGANIC_HANDWRITTEN";

export enum AppState {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  ANALYZING = 'ANALYZING',
  GENERATING = 'GENERATING',
  VARIATION_MODE = 'VARIATION_MODE',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface ProcessingStatus {
  state: AppState;
  message: string;
  progress?: number;
}
