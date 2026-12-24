import { randomBytes } from "node:crypto";
import { newHash, checkPassword, maxHashJobs } from "../src/modules/auth/password";

async function benchmark() {
  const sample = randomBytes(32).toString("base64url");
  const encoded = await newHash(sample);
  if (!await checkPassword(encoded, sample)) throw Error();
  for (const concurrency of [1, maxHashJobs]) {
    const times: number[] = [];
    for (let i = 0; i < 12; i++) {
      const start = performance.now();
      const results = await Promise.all(Array.from({length: concurrency}, () => checkPassword(encoded, sample)));
      if (!results.every(Boolean)) throw Error();
      times.push(Math.round(performance.now() - start));
    }
    times.sort((a,b) => a-b);
    console.log({ concurrency, batches: times.length, medianBatchMs: (times[5]+times[6])/2,
      maxBatchMs: times.at(-1), peakRssKiB: process.resourceUsage().maxRSS });
  }
}
benchmark().catch(() => { console.error("Lỗi kiểm tra Argon2id."); process.exitCode = 1; });
