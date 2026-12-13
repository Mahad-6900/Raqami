import { translate } from "@/lib/i18n";

describe("language dictionary", () => {
  it("keeps English and Urdu available", () => {
    expect(translate("en", "Sign in")).toBe("Sign in");
    expect(translate("ur", "Sign in")).toBe("سائن ان");
  });

  it("translates the remaining operations and support screens", () => {
    expect(translate("ur", "Reconciliation history")).toBe("لیجر ملاپ کی تاریخ");
    expect(translate("ur", "Help centre")).toBe("مدد مرکز");
    expect(translate("ur", "Open RAQAMI Assistant")).toBe("RAQAMI اسسٹنٹ کھولیں");
  });

  it("fills template variables", () => {
    expect(translate("en", "Ticket {reference} created", { reference: "RQ-1" })).toBe("Ticket RQ-1 created");
    expect(translate("ur", "Ticket {reference} created", { reference: "RQ-1" })).toContain("RQ-1");
  });

  it("falls back to the English phrase for an unknown key", () => {
    expect(translate("ur", "A phrase that is not translated yet")).toBe("A phrase that is not translated yet");
  });
});
