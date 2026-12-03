export type Side = "A" | "B";
export const axes = ["accuracy", "quality", "efficiency"] as const;
export type Axis = typeof axes[number];
export interface Inputs { task: string; prompt_a: string; prompt_b: string }
export interface Card {
  blind_judge: boolean;
  scores: Record<Side, Record<Axis, number>>;
  winner: Side | "tie";
  verdict: string;
  order: Side[];
}
export type Event =
  | { stage: "generating"; model: string }
  | { stage: "candidate"; label: Side; output?: string; error?: string }
  | { stage: "judging" }
  | { stage: "complete"; scorecard: Card }
  | { stage: "incomplete"; error: string };

export async function compare(inputs: Inputs & { blind_judge: boolean }, receive: (event: Event) => void) {
  const response = await fetch("/api/runs", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(inputs), signal: AbortSignal.timeout(240_000)
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))).detail;
    throw new Error(typeof detail === "string" ? detail : `The comparison could not start (HTTP ${response.status}).`);
  }
  if (!response.body) throw new Error("The server returned an empty response.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += value ?? "";
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      if (done && buffer.trim()) lines.push(buffer);
      for (const line of lines.filter(line => line.trim())) {
        const event: Event = JSON.parse(line);
        receive(event);
        if (event.stage === "complete" || event.stage === "incomplete") finished = true;
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  if (!finished) throw new Error("The connection closed before the comparison finished.");
}
