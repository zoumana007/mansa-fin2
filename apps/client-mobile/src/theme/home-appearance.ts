export const homePhotoTreatments = ["natural", "cinematic", "monochrome"] as const;
export type HomePhotoTreatment = (typeof homePhotoTreatments)[number];
export interface HomePhotoFraming {
  zoom: number;
  x: number;
  y: number;
  treatment: HomePhotoTreatment;
}
export type HomeAppearance =
  { kind: "obsidian" | "sahel" } | ({ kind: "photo"; uri: string } & HomePhotoFraming);
export type StoredHomeAppearance =
  { kind: "obsidian" | "sahel" } | ({ kind: "photo"; file: string } & HomePhotoFraming);
export const defaultHomeAppearance: HomeAppearance = { kind: "obsidian" };
export const defaultHomeFraming: HomePhotoFraming = { zoom: 1, x: 0, y: 0, treatment: "natural" };
export const homePhotoName = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png)$/;
export const maxHomePhotoBytes = 8 * 1024 * 1024;

export function parseHomeAppearance(raw: string | null): StoredHomeAppearance {
  if (raw === null) return { kind: "obsidian" };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { kind: "obsidian" };
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    value.version !== 1 ||
    !("kind" in value)
  )
    return { kind: "obsidian" };
  if (value.kind === "sahel") return { kind: "sahel" };
  if (
    value.kind === "photo" &&
    "file" in value &&
    typeof value.file === "string" &&
    homePhotoName.test(value.file) &&
    "zoom" in value &&
    typeof value.zoom === "number" &&
    value.zoom >= 1 &&
    value.zoom <= 2.5 &&
    "x" in value &&
    typeof value.x === "number" &&
    value.x >= -1 &&
    value.x <= 1 &&
    "y" in value &&
    typeof value.y === "number" &&
    value.y >= -1 &&
    value.y <= 1 &&
    "treatment" in value &&
    typeof value.treatment === "string" &&
    homePhotoTreatments.some((mode) => mode === value.treatment)
  )
    return {
      kind: "photo",
      file: value.file,
      zoom: value.zoom,
      x: value.x,
      y: value.y,
      treatment: value.treatment as HomePhotoTreatment,
    };
  return { kind: "obsidian" };
}

export function homePhotoExtension(bytes: Uint8Array) {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return "png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
  throw new Error("Choisissez une photo JPEG ou PNG.");
}

export function homePhotoFrame({ zoom, x, y }: HomePhotoFraming) {
  const size = 100 * zoom;
  const margin = (size - 100) / 2;
  return { size, x: (x - 1) * margin, y: (y - 1) * margin };
}
