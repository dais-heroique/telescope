import { afterEach, expect, it, vi } from "vitest";
import type { Account } from "./accounts";
import { mailEnabled, sendAlreadyRegistered } from "./mailer";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("envoie par Resend, et signale un refus sans planter", async () => {
  expect(mailEnabled()).toBe(false);
  vi.stubEnv("RESEND_API_KEY", "re_x");
  expect(mailEnabled()).toBe(true);
  const appel = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("{}"));
  vi.stubGlobal("fetch", appel);
  const compte = { id: "a", email: "delivered@resend.dev" } as Account;
  expect(await sendAlreadyRegistered(compte)).toBe(true);
  const [url, init] = appel.mock.calls[0]!;
  expect(url).toBe("https://api.resend.com/emails");
  expect(JSON.parse(init.body as string)).toMatchObject({ from: "Conforva <noreply@conforva.com>", to: ["delivered@resend.dev"], reply_to: "contact.conforva@gmail.com" });
  vi.stubGlobal("fetch", async () => Response.json({ message: "domaine non vérifié" }, { status: 403 }));
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  expect(await sendAlreadyRegistered(compte)).toBe(false);
  expect(log.mock.calls[0]!.join(" ")).toContain("domaine non vérifié");
});
