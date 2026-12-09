import type { Alert } from "./types";

const ADVICE_WORDS = /\b(buy|sell|buying|selling|invest|investment)\b|you should/i;

export function templateSummary(alerts: Alert[], holdingCount: number): string {
  const risk = alerts.filter((alert) => alert.severity === "risk").length;
  const watch = alerts.filter((alert) => alert.severity === "watch").length;
  const info = alerts.filter((alert) => alert.severity === "info").length;
  const top = alerts.find((alert) => alert.severity === "risk") ?? alerts.find((alert) => alert.severity === "watch");
  const lead = top ? `First item to read: ${top.reason}` : "No risk or watch alerts.";
  return `Checked ${holdingCount} tokens. ${risk} risk, ${watch} watch, ${info} info. ${lead}`;
}

export async function summarize(
  alerts: Alert[],
  holdingCount: number,
): Promise<{ text: string; source: "template" | "llm" }> {
  const template = templateSummary(alerts, holdingCount);
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!apiKey) return { text: template, source: "template" };

  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 180,
        messages: [
          {
            role: "system",
            content:
              "Summarize these wallet alerts in two short sentences for a beginner. Stay neutral. Do not predict prices. Do not tell the reader what to do with their money. Describe the alerts only.",
          },
          {
            role: "user",
            content: JSON.stringify(
              alerts.map((alert) => ({
                severity: alert.severity,
                symbol: alert.symbol,
                reason: alert.reason,
              })),
            ),
          },
        ],
      }),
    });
    if (!response.ok) return { text: template, source: "template" };
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const text = payload.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim() || ADVICE_WORDS.test(text)) {
      return { text: template, source: "template" };
    }
    return { text: text.trim(), source: "llm" };
  } catch {
    return { text: template, source: "template" };
  }
}
