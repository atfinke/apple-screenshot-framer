import type { ScreenshotSize } from "./rendering";
import type { BezelFileOption } from "./files";

// A single Apple disk image can contain several devices. Use the Screen or
// mask bounds of the actual PSDs for suggestions, never for rendering.
function model(
  label: string,
  bundle: string,
  width: number,
  height: number,
  filename: string | RegExp = label + " - ",
) {
  return {
    id: label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-$/, ""),
    label,
    width,
    height,
    href: `https://devimages-cdn.apple.com/design/resources/download/Bezel-${bundle}.dmg`,
    matchesFile: (name: string) =>
      typeof filename === "string"
        ? name.toLowerCase().startsWith(filename.toLowerCase())
        : filename.test(name),
  };
}

export const APPLE_BEZEL_GROUPS = [
  {
    label: "iPhone",
    models: [
      model("iPhone 18 Pro", "iPhone-18", 1206, 2622),
      model("iPhone 18 Pro Max", "iPhone-18", 1320, 2868),
      model("iPhone Duo · Inner", "iPhone-Duo", 2007, 2853, /^iPhone Duo - .* - Inner Open /i),
      model("iPhone Duo · Outer", "iPhone-Duo", 1398, 2034, /^iPhone Duo - .* - Outer /i),
      model("iPhone Air", "iPhone-17", 1260, 2736),
      model("iPhone 17 Pro", "iPhone-17", 1206, 2622),
      model("iPhone 17 Pro Max", "iPhone-17", 1320, 2868),
      model("iPhone 17", "iPhone-17", 1206, 2622),
      model("iPhone 16 Pro", "iPhone-16", 1206, 2622),
      model("iPhone 16 Pro Max", "iPhone-16", 1320, 2868),
      model("iPhone 16 Plus", "iPhone-16", 1290, 2796),
      model("iPhone 16", "iPhone-16", 1179, 2556),
    ],
  },
  {
    label: "iPad",
    models: [
      model("iPad Pro 11″ (M5)", "iPad-Pro-(M5)", 1668, 2420, 'iPad Pro (M5) 11"'),
      model("iPad Pro 13″ (M5)", "iPad-Pro-(M5)", 2064, 2752, 'iPad Pro (M5) 13"'),
      model("iPad Air 11″ (M4)", "iPad-Air-(M4)", 1640, 2360, 'iPad Air 11" (M4)'),
      model("iPad Air 13″ (M4)", "iPad-Air-(M4)", 2048, 2732, 'iPad Air 13" (M4)'),
      model("iPad mini (A20 Pro)", "iPad-mini-(A20-Pro)", 1512, 2316),
      model("iPad (A16)", "iPad-(A16)", 1640, 2360),
    ],
  },
  {
    label: "Mac",
    models: [
      model(
        "MacBook Pro 14″ PROLED XDR",
        "MacBook-Pro-PROLED-XDR-Display",
        3024,
        1986,
        "MacBook Pro with PROLED XDR Display 14-inch",
      ),
      model(
        "MacBook Pro 16″ PROLED XDR",
        "MacBook-Pro-PROLED-XDR-Display",
        3472,
        2266,
        "MacBook Pro with PROLED XDR Display 16-inch",
      ),
      model("MacBook Pro 14″ (M5)", "MacBook-Pro-M5", 3024, 1964, "MacBook Pro M5 14-inch"),
      model("MacBook Pro 16″ (M5)", "MacBook-Pro-M5", 3456, 2234, "MacBook Pro M5 16-inch"),
      model("MacBook Air 13″ (M5)", "MacBook-Air-M5", 2560, 1664, "MacBook Air M5 13-inch"),
      model("MacBook Air 15″ (M5)", "MacBook-Air-M5", 2880, 1864, "MacBook Air M5 15-inch"),
      model("MacBook Neo", "MacBook-Neo", 2408, 1506),
      model("iMac 24″ (M4)", "iMac-M4", 4480, 2520, "iMac M4 24-inch"),
    ],
  },
  {
    label: "Apple Watch",
    models: [
      model("Apple Watch Ultra 4", "Apple-Watch-Ultra-4-2026", 422, 514, "AW Ultra 4 - "),
      model("Series 11 · 42 mm", "Apple-Watch-Series-11-2025", 374, 446, "Apple Watch S11 - 42mm"),
      model("Series 11 · 46 mm", "Apple-Watch-Series-11-2025", 416, 496, "Apple Watch S11 - 46mm"),
    ],
  },
  {
    label: "Displays & TV",
    models: [
      model("Studio Display XDR", "Studio-Displays", 5120, 2880, "Studio Display XDR "),
      model("Studio Display", "Studio-Displays", 5120, 2880, "Studio Display 2026 "),
      model("Apple TV 4K", "Apple-TV", 3840, 2160, "Apple TV - 4K"),
    ],
  },
];

const models = APPLE_BEZEL_GROUPS.flatMap((group) => group.models);
type DeviceModel = ReturnType<typeof model>;

export const otherDevices = {
  id: "other",
  label: "All Apple bezels",
  href: "https://developer.apple.com/design/resources/#product-bezels",
} as const;

function fits(model: DeviceModel, shot?: ScreenshotSize) {
  if (!shot) return false;
  return (
    (model.width === shot.width && model.height === shot.height) ||
    (/^(iPhone|iPad)/.test(model.label) && model.width === shot.height && model.height === shot.width)
  );
}

export function getAppleBezelSource(
  id: string,
  shot?: ScreenshotSize,
): DeviceModel | typeof otherDevices {
  if (id === otherDevices.id) return otherDevices;
  return models.find((m) => m.id === id) ?? models.find((m) => fits(m, shot)) ?? models[0];
}

// Partially open Duo files use perspective smart objects, not a flat screen.
export function isAngledDuo(name: string) {
  return /^iPhone Duo - .* - Inner Partially Open /i.test(name);
}

export function preferredBezel(options: BezelFileOption[], sourceId: string, shot?: ScreenshotSize) {
  const preferred = getAppleBezelSource(sourceId, shot);
  const orientation = shot && shot.width > shot.height ? /landscape/i : /portrait/i;
  const choose = (files: BezelFileOption[]) =>
    files.find((f) => orientation.test(f.file.name)) ?? files[0];
  const selected =
    "matchesFile" in preferred ? options.filter((f) => preferred.matchesFile(f.file.name)) : [];
  if (selected.length) return choose(selected);
  const compatible = models.filter((m) => fits(m, shot));
  const matches = options.filter((f) => compatible.some((m) => m.matchesFile(f.file.name)));
  return choose(matches.length ? matches : options);
}
