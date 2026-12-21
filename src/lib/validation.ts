import { z } from "zod";
import { DEFAULT_FOLDER_COLOR, DEFAULT_LINK_COLOR } from "./color";
import { ApiError } from "./errors";

/* -------------------------------------------------------------------------- */
/* Primitive schemas — shared by the forms (client) and the routes (server).   */
/* -------------------------------------------------------------------------- */

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export const usernameSchema = z
  .string({ error: "Choose a username." })
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters.")
  .max(24, "Username must be 24 characters or fewer.")
  .regex(
    /^[a-z0-9][a-z0-9_.-]*$/,
    "Use lowercase letters, numbers, dots, dashes or underscores (starting with a letter or number).",
  );

export const PIN_LENGTH = 5;

export const pinSchema = z
  .string({ error: "Enter your 5 character PIN." })
  .min(PIN_LENGTH, `PIN must be exactly ${PIN_LENGTH} characters.`)
  .max(PIN_LENGTH, `PIN must be exactly ${PIN_LENGTH} characters.`)
  .regex(/^\S+$/u, "PIN cannot contain spaces.");

export const colorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR, "Pick a colour in #rrggbb format.");

export const iconSchema = z
  .string()
  .trim()
  .min(1, "Icon cannot be empty.")
  .max(8, "Icons must be 8 characters or fewer.");

const plainText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

/** Accepts "example.com/x", "https://example.com" … and rejects unsafe schemes. */
export const urlSchema = z
  .string({ error: "Enter a URL." })
  .trim()
  .min(1, "Enter a URL.")
  .max(2048, "URL is too long.")
  .transform((value) => (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value) ? value : `https://${value}`))
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname.includes("."));
    } catch {
      return false;
    }
  }, "Enter a valid http(s) address, for example https://example.com.");

export const dataUrlSchema = z
  .string()
  .regex(/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/, "Upload a PNG, JPEG, WebP or GIF image.")
  .max(3_000_000, "That image is too large — keep uploads under 2 MB.");

/* -------------------------------------------------------------------------- */
/* Auth                                                                        */
/* -------------------------------------------------------------------------- */

export const signUpSchema = z
  .object({
    username: usernameSchema,
    pin: pinSchema,
    confirmPin: pinSchema.optional(),
  })
  .refine((value) => !value.confirmPin || value.confirmPin === value.pin, {
    message: "PINs do not match.",
    path: ["confirmPin"],
  });

export const logInSchema = z.object({
  username: usernameSchema,
  pin: pinSchema,
});

/* -------------------------------------------------------------------------- */
/* Folders & links                                                             */
/* -------------------------------------------------------------------------- */

export const createFolderSchema = z.object({
  name: plainText("Name", 60),
  parentId: z.uuid({ error: "Unknown parent folder." }).nullish(),
  color: colorSchema.default(DEFAULT_FOLDER_COLOR),
  icon: iconSchema.default("📁"),
});

export const updateFolderSchema = z
  .object({
    name: plainText("Name", 60).optional(),
    color: colorSchema.optional(),
    icon: iconSchema.optional(),
    parentId: z.uuid().nullish(),
  })
  .refine((value) => Object.keys(value).length > 0, "Nothing to update.");

export const createLinkSchema = z.object({
  folderId: z.uuid({ error: "Choose a folder for this link." }),
  name: plainText("Name", 80),
  url: urlSchema,
  color: colorSchema.default(DEFAULT_LINK_COLOR),
  icon: iconSchema.nullish(),
  iconType: z.enum(["auto", "emoji", "text", "favicon"]).default("auto"),
});

export const updateLinkSchema = z
  .object({
    name: plainText("Name", 80).optional(),
    url: urlSchema.optional(),
    color: colorSchema.optional(),
    icon: iconSchema.nullish(),
    iconType: z.enum(["auto", "emoji", "text", "favicon"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Nothing to update.");

export const reorderSchema = z.object({
  type: z.enum(["folders", "links", "tabs"]),
  parentId: z.uuid().nullish(),
  ids: z.array(z.uuid()).max(500, "Too many items to reorder."),
});

/* -------------------------------------------------------------------------- */
/* Preferences & profile                                                       */
/* -------------------------------------------------------------------------- */

export const preferencesSchema = z
  .object({
    backgroundColor: colorSchema,
    backgroundImage: dataUrlSchema.nullish(),
    backgroundBlur: z.number().int().min(0).max(32),
    borderStyle: z.enum(["matte", "glossy", "outline", "none"]),
    borderColor: colorSchema,
    borderAlpha: z.number().int().min(0).max(100),
    accentColor: colorSchema,
    cornerRadius: z.number().int().min(0).max(40),
    folderLayout: z.enum(["grid", "compact", "list"]),
    linkLayout: z.enum(["grid", "compact", "list"]),
    animationStyle: z.enum(["bubbly", "instant", "smooth"]),
  })
  .partial();

export const profileSchema = z.object({
  avatarUrl: dataUrlSchema.nullish(),
});

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "_";
    if (!fields[key]) fields[key] = issue.message;
  }
  throw new ApiError("VALIDATION_ERROR", "Please fix the highlighted fields.", { fields });
}

/** Reads and validates a JSON body, failing with a validation error instead of a crash. */
export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError("VALIDATION_ERROR", "Expected a JSON request body.");
  }
  try {
    return await request.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", "Request body is not valid JSON.");
  }
}
