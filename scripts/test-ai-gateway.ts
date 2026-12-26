/**
 * MULTI-AI GATEWAY TEST SUITE (offline — no real provider keys needed).
 *
 * Covers:
 *   1. Key vault: AES-256-GCM round-trip, tamper detection, masking
 *   2. Registry seeding: 12 providers, create-if-missing idempotency
 *   3. Failover e2e with local mock OpenAI-compatible servers:
 *        mock-a (always 429) -> mock-b (always 200 with usage)
 *        => gateway must switch, mark QUOTA_EXCEEDED + cooldown on a,
 *           mark ACTIVE on b, and log usage rows for BOTH attempts
 *   4. Cooldown: second gateway call must skip mock-a entirely
 *   5. Paid guard: trial-tier provider (isFreeTier=false, unapproved) is
 *      excluded from the chain even when enabled+keyed; included only
 *      after explicit approvePaid
 *   6. All-providers-fail path returns ok=false with per-attempt detail
 *   7. Cleanup: deletes ONLY the mock_* rows this suite created
 *
 * Run: npx tsx scripts/test-ai-gateway.ts
 */
import { createServer, type Server } from "node:http";
import { prisma } from "../src/lib/prisma";
import {
  encryptSecret,
  decryptSecret,
  maskKey,
  vaultReady,
} from "../src/lib/ai/vault";
import { seedProviders, gatewayChat, resolveChain } from "../src/lib/ai/gateway";

let failures = 0;
function ok(label: string, pass: boolean, detail = "") {
  console.log(`  ${pass ? "PASS" : "FAIL"}  ${label}${detail ? " — " + detail : ""}`);
  if (!pass) failures++;
}

// ---------------- mock OpenAI-compatible servers ----------------

function startMock(mode: "quota" | "ok" | "server"): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        res.setHeader("Content-Type", "application/json");
        if (mode === "quota") {
          res.statusCode = 429;
          res.end(JSON.stringify({ error: { message: "Rate limit reached for free tier" } }));
          return;
        }
        if (mode === "server") {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: { message: "upstream exploded" } }));
          return;
        }
        let promptTokens = 10;
        try {
          const parsed = JSON.parse(body || "{}") as { messages?: { content?: string }[] };
          promptTokens = Math.max(1, Math.ceil((parsed.messages ?? []).map((m) => m.content ?? "").join(" ").length / 4));
        } catch { /* default */ }
        res.end(
          JSON.stringify({
            choices: [{ message: { role: "assistant", content: "OK" } }],
            usage: { prompt_tokens: promptTokens, completion_tokens: 1, total_tokens: promptTokens + 1 },
          })
        );
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

async function makeProvider(key: string, baseUrl: string, opts: { free?: boolean; role?: string } = {}) {
  await prisma.aiProvider.upsert({
    where: { key },
    create: {
      key,
      name: `Mock ${key}`,
      protocol: "openai",
      baseUrl,
      model: "mock-model-1",
      enabled: true,
      role: opts.role ?? "fallback",
      priority: 10,
      status: "INACTIVE",
      isFreeTier: opts.free ?? true,
      freeNotes: "test mock",
      encKey: encryptSecret("sk-mock-test-key-123456"),
      keyHint: maskKey("sk-mock-test-key-123456"),
    },
    update: {
      baseUrl,
      enabled: true,
      role: opts.role ?? "fallback",
      isFreeTier: opts.free ?? true,
      paidApproved: false,
      encKey: encryptSecret("sk-mock-test-key-123456"),
      config: null,
    },
  });
}

async function cleanupMocks(keys: string[]) {
  await prisma.aiUsageLog.deleteMany({ where: { providerKey: { in: [...keys, "none"] } } });
  await prisma.aiProvider.deleteMany({ where: { key: { in: keys } } });
}

async function main() {
  console.log("== 1. Key vault (AES-256-GCM) ==");
  process.env.AI_ENCRYPTION_KEY = "9b3c1f2e5d7a8c4b6e9f0a2d4c6b8e1f3a5d7c9e2b4f6a8c0d2e4f6a8b0c2d4e";
  ok("vaultReady", vaultReady());
  const secret = "sk-test-AIzaSyBE8nPretendKey-9931fK2";
  const ct = encryptSecret(secret);
  ok("ciphertext is not plaintext", !ct.includes(secret), ct.slice(0, 24) + "…");
  ok("round-trip decrypts", decryptSecret(ct) === secret);
  const tampered = ct.slice(0, -4) + (ct.endsWith("0000") ? "1111" : "0000");
  let tamperCaught = false;
  try { decryptSecret(tampered); } catch { tamperCaught = true; }
  ok("tampered ciphertext rejected (GCM auth)", tamperCaught);
  ok("mask hides material", maskKey(secret) === secret.slice(0, 3) + "…" + secret.slice(-4), maskKey(secret));

  console.log("\n== 2. Registry seeding ==");
  const r1 = await seedProviders();
  const count1 = await prisma.aiProvider.count();
  ok("12 providers seeded", count1 >= 12, `count=${count1}, created=${r1.created.length}`);
  const r2 = await seedProviders();
  const count2 = await prisma.aiProvider.count();
  ok("re-seed is idempotent (no duplicates)", r2.created.length === 0 && count2 === count1);
  const trial = await prisma.aiProvider.findUnique({ where: { key: "fireworks" } });
  ok("trial-tier provider starts unapproved", trial?.isFreeTier === false && trial?.paidApproved === false);

  console.log("\n== 3. Failover e2e (mock providers) ==");
  const a = await startMock("quota");
  const b = await startMock("ok");
  const s = await startMock("server");
  const MOCKS = ["mock-a", "mock-b", "mock-paid", "mock-fail"];
  try {
    await makeProvider("mock-a", a.url, { role: "primary" });
    await makeProvider("mock-b", b.url, { role: "fallback" });
    await makeProvider("mock-fail", s.url, { role: "fallback" });
    await makeProvider("mock-paid", b.url, { free: false, role: "fallback" });

    const logsBefore = await prisma.aiUsageLog.count();
    const res = await gatewayChat({
      messages: [{ role: "user", content: "Say OK" }],
      feature: "test",
      maxTokens: 16,
    });
    ok("gatewayChat succeeded via failover", res.ok && res.providerKey === "mock-b", `provider=${res.providerKey}`);
    ok("attempt order: a then b", res.attempts.length === 2 && res.attempts[0].providerKey === "mock-a" && res.attempts[1]?.providerKey === "mock-b");
    ok("mock-a error classified RATE_LIMIT", res.attempts[0]?.errorType === "RATE_LIMIT");
    ok("token usage captured", (res.usage?.total ?? 0) > 0, `${res.usage?.total} tokens`);
    const logsAfter = await prisma.aiUsageLog.count();
    ok("usage logged for both attempts", logsAfter - logsBefore === 2, `${logsBefore} -> ${logsAfter}`);

    const aRow = await prisma.aiProvider.findUnique({ where: { key: "mock-a" } });
    const bRow = await prisma.aiProvider.findUnique({ where: { key: "mock-b" } });
    ok("mock-a status=QUOTA_EXCEEDED", aRow?.status === "QUOTA_EXCEEDED");
    const cfg = JSON.parse(aRow?.config ?? "{}") as { cooldownUntil?: string };
    ok("mock-a cooldown set (~10min)", Boolean(cfg.cooldownUntil) && new Date(cfg.cooldownUntil!).getTime() > Date.now());
    ok("mock-b status=ACTIVE", bRow?.status === "ACTIVE" && bRow?.lastTestOk === true);

    console.log("\n== 4. Cooldown skips quota-exhausted provider ==");
    const res2 = await gatewayChat({ messages: [{ role: "user", content: "Say OK" }], feature: "test", maxTokens: 16 });
    ok("second call goes straight to mock-b", res2.ok && res2.attempts.length === 1 && res2.attempts[0].providerKey === "mock-b");

    console.log("\n== 5. Paid guard ==");
    await prisma.aiProvider.update({ where: { key: "mock-paid" }, data: { priority: 1, role: "primary", status: "ACTIVE" } });
    const chain1 = await resolveChain();
    ok("unapproved trial provider excluded from chain", !chain1.some((r) => r.key === "mock-paid"));
    await prisma.aiProvider.update({ where: { key: "mock-paid" }, data: { paidApproved: true, paidApprovedAt: new Date(), paidApprovedBy: "test" } });
    const chain2 = await resolveChain();
    ok("after approvePaid it joins the chain (first by priority)", chain2.some((r) => r.key === "mock-paid") && chain2[0]?.key === "mock-paid");

    console.log("\n== 6. All providers fail ==");
    await prisma.aiProvider.updateMany({ where: { key: { in: ["mock-a", "mock-b", "mock-paid"] } }, data: { enabled: false } });
    await prisma.aiProvider.update({ where: { key: "mock-fail" }, data: { enabled: true, config: null } });
    const res3 = await gatewayChat({ messages: [{ role: "user", content: "Say OK" }], feature: "test", maxTokens: 16 });
    ok("ok=false when everything fails", res3.ok === false && res3.attempts.length === 1 && res3.attempts[0]?.errorType === "SERVER");
    const failRow = await prisma.aiProvider.findUnique({ where: { key: "mock-fail" } });
    ok("server errors set 2min backoff", Boolean((JSON.parse(failRow?.config ?? "{}") as { errorUntil?: string }).errorUntil));
  } finally {
    console.log("\n== 7. Cleanup mock rows ==");
    await cleanupMocks(MOCKS);
    const left = await prisma.aiProvider.count({ where: { key: { startsWith: "mock-" } } });
    ok("mock provider rows removed", left === 0);
    a.server.close();
    b.server.close();
    s.server.close();
  }

  console.log(failures === 0 ? "\nRESULT: ALL GATEWAY TESTS PASSED" : `\nRESULT: ${failures} test(s) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main()
  .catch((e) => {
    console.error("SUITE ERROR:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
