// Server owner's rules only. No credentials or destinations in the public feed.
export async function alerts(feed, memory, env = process.env, send = fetch) {
  if (!env.INTEL_RULES) return;
  const rules = JSON.parse(env.INTEL_RULES);
  const targets = [];
  if (/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(env.DISCORD_WEBHOOK))
    targets.push(["discord", env.DISCORD_WEBHOOK, (text) => ({ content: text, allowed_mentions: { parse: [] } })]);
  if (/^\d+:[\w-]+$/.test(env.TELEGRAM_TOKEN) && env.TELEGRAM_CHAT)
    targets.push([
      "telegram",
      "https://api.telegram.org/bot" + env.TELEGRAM_TOKEN + "/sendMessage",
      (text) => ({ chat_id: env.TELEGRAM_CHAT, text }),
    ]);
  memory.sent ??= {};
  for (const [id, rule] of Object.entries(rules)) {
    const book = feed.books?.data[id];
    if (!book?.ask || Date.now() - book.at > 900000) continue;
    const state = book.ask <= rule.low ? "ниже порога" : book.ask >= rule.high ? "выше порога" : "";
    for (const [service, url, body] of targets) {
      const key = service + ":" + id;
      if (!state) {
        delete memory.sent[key];
        continue;
      }
      if (memory.sent[key] === state) continue;
      const text =
        id + " · " + book.ask + " пл. · " + state + " https://warframe.market/ru/items/" + encodeURIComponent(id.split(":")[0]);
      try {
        const response = await send(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body(text)),
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) memory.sent[key] = state;
        else console.warn(service, response.status);
      } catch {
        console.warn(service, "delivery failed");
      }
    }
  }
}
