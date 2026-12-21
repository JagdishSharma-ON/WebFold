import { describe, expect, it } from "vitest";
import {
  createFolderSchema,
  createLinkSchema,
  logInSchema,
  pinSchema,
  preferencesSchema,
  signUpSchema,
  urlSchema,
  usernameSchema,
} from "@/lib/validation";

describe("username validation", () => {
  it("normalises to lowercase", () => {
    expect(usernameSchema.parse("  Ana  ")).toBe("ana");
    expect(usernameSchema.parse("ANA")).toBe("ana");
  });

  it("rejects short, long and punctuated names", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("a".repeat(25)).success).toBe(false);
    expect(usernameSchema.safeParse("-leading").success).toBe(false);
    expect(usernameSchema.safeParse("has space").success).toBe(false);
    expect(usernameSchema.safeParse("emoji😀").success).toBe(false);
  });

  it("accepts dots, dashes and underscores", () => {
    expect(usernameSchema.parse("ana.b_c-1")).toBe("ana.b_c-1");
  });
});

describe("PIN validation", () => {
  it("requires exactly five characters", () => {
    expect(pinSchema.safeParse("1234").success).toBe(false);
    expect(pinSchema.safeParse("123456").success).toBe(false);
    expect(pinSchema.safeParse("12345").success).toBe(true);
    expect(pinSchema.safeParse("Ab!9z").success).toBe(true);
  });

  it("rejects spaces", () => {
    expect(pinSchema.safeParse("12 45").success).toBe(false);
  });

  it("is case sensitive and never trimmed", () => {
    expect(pinSchema.parse("AbC12")).toBe("AbC12");
  });
});

describe("auth payloads", () => {
  it("requires the confirmation PIN to match on sign up", () => {
    expect(signUpSchema.safeParse({ username: "ana", pin: "abc12", confirmPin: "abc12" }).success).toBe(true);
    const mismatch = signUpSchema.safeParse({ username: "ana", pin: "abc12", confirmPin: "xyz98" });
    expect(mismatch.success).toBe(false);
  });

  it("validates log in payloads", () => {
    expect(logInSchema.safeParse({ username: "ANA", pin: "abc12" }).success).toBe(true);
    expect(logInSchema.safeParse({ username: "ana", pin: "abc" }).success).toBe(false);
    expect(logInSchema.safeParse({ pin: "abc12" }).success).toBe(false);
  });
});

describe("URL validation", () => {
  it("adds a scheme when missing", () => {
    expect(urlSchema.parse("example.com")).toBe("https://example.com");
    expect(urlSchema.parse("http://example.com")).toBe("http://example.com");
  });

  it("rejects non http(s) schemes", () => {
    expect(urlSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(urlSchema.safeParse("data:text/html,<script>").success).toBe(false);
    expect(urlSchema.safeParse("file:///etc/passwd").success).toBe(false);
  });

  it("rejects strings without a hostname", () => {
    expect(urlSchema.safeParse("just words").success).toBe(false);
  });
});

describe("resource payloads", () => {
  it("validates folder input", () => {
    expect(createFolderSchema.safeParse({ name: "School" }).success).toBe(true);
    expect(createFolderSchema.safeParse({ name: "" }).success).toBe(false);
    expect(createFolderSchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
    expect(createFolderSchema.safeParse({ name: "Ok", color: "blue" }).success).toBe(false);
  });

  it("validates link input and defaults", () => {
    const parsed = createLinkSchema.parse({
      folderId: "11111111-1111-4111-8111-111111111111",
      name: "Notes",
      url: "notes.pdf",
    });
    expect(parsed.url).toBe("https://notes.pdf");
    expect(parsed.iconType).toBe("auto");
    expect(createLinkSchema.safeParse({ folderId: "nope", name: "x", url: "https://a.co" }).success).toBe(false);
  });

  it("validates preference values", () => {
    expect(preferencesSchema.safeParse({ animationStyle: "bubbly" }).success).toBe(true);
    expect(preferencesSchema.safeParse({ animationStyle: "none" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ cornerRadius: 41 }).success).toBe(false);
    expect(preferencesSchema.safeParse({ borderStyle: "sparkly" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ folderLayout: "masonry" }).success).toBe(false);
  });
});
