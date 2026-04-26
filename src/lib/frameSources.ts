export type FrameSetupStep = {
  id: "download-apple" | "import-bezels";
  title: string;
  description?: string;
  actionLabel: string;
};

export type AppleBezelSource = {
  id: string;
  label: string;
  href: string;
  directDownload: boolean;
};

export const APPLE_BEZEL_SOURCES: AppleBezelSource[] = [
  {
    id: "apple-tv",
    label: "Apple TV",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-Apple-TV.dmg",
    directDownload: true,
  },
  {
    id: "apple-watch-ultra-3-2025",
    label: "Apple Watch Ultra 3 (2025)",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-Apple-Watch-Ultra-3-2025.dmg",
    directDownload: true,
  },
  {
    id: "apple-watch-ultra-2-2024",
    label: "Apple Watch Ultra 2 (2024)",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-Apple-Watch-Ultra-2-2024.dmg",
    directDownload: true,
  },
  {
    id: "apple-watch-series-11",
    label: "Apple Watch Series 11",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-Apple-Watch-Series-11-2025.dmg",
    directDownload: true,
  },
  {
    id: "studio-displays",
    label: "Studio Displays",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-Studio-Displays.dmg",
    directDownload: true,
  },
  {
    id: "imac",
    label: "iMac",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iMac-M4.dmg",
    directDownload: true,
  },
  {
    id: "ipad-a16",
    label: "iPad (A16)",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iPad-(A16).dmg",
    directDownload: true,
  },
  {
    id: "ipad-air-m4",
    label: "iPad Air (M4)",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iPad-Air-(M4).dmg",
    directDownload: true,
  },
  {
    id: "ipad-mini-a17-pro",
    label: "iPad mini (A17 Pro)",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iPad-mini-(A17-Pro).dmg",
    directDownload: true,
  },
  {
    id: "ipad-pro-m5",
    label: "iPad Pro (M5)",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iPad-Pro-(M5).dmg",
    directDownload: true,
  },
  {
    id: "iphone-17",
    label: "iPhone 17",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iPhone-17.dmg",
    directDownload: true,
  },
  {
    id: "iphone-16",
    label: "iPhone 16",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-iPhone-16.dmg",
    directDownload: true,
  },
  {
    id: "macbook-air-m5",
    label: "MacBook Air M5",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-MacBook-Air-M5.dmg",
    directDownload: true,
  },
  {
    id: "macbook-pro-m5",
    label: "MacBook Pro M5",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-MacBook-Pro-M5.dmg",
    directDownload: true,
  },
  {
    id: "macbook-neo",
    label: "MacBook Neo",
    href: "https://devimages-cdn.apple.com/design/resources/download/Bezel-MacBook-Neo.dmg",
    directDownload: true,
  },
  {
    id: "other",
    label: "Other Apple Device",
    href: "https://developer.apple.com/design/resources/#product-bezels",
    directDownload: false,
  },
];

export const DEFAULT_APPLE_BEZEL_SOURCE_ID = "iphone-17";

export function getAppleBezelSource(id: string) {
  return (
    APPLE_BEZEL_SOURCES.find((source) => source.id === id) ??
    APPLE_BEZEL_SOURCES.find((source) => source.id === DEFAULT_APPLE_BEZEL_SOURCE_ID) ??
    APPLE_BEZEL_SOURCES[0]
  );
}

export const FRAME_SETUP_STEPS: FrameSetupStep[] = [
  {
    id: "download-apple",
    title: "Download Apple Bezels",
    description:
      "Apple does not let us distribute bezels so you need to provide them.",
    actionLabel: "Download from Apple",
  },
  {
    id: "import-bezels",
    title: "Configure Bezels",
    actionLabel: "Import Bezel PSDs",
  },
];
