import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { axes, compare } from "./api";
import type { Card, Event, Inputs, Side } from "./api";
import examples from "../../samples/inputs.json";
import "./style.css";

const empty = { task: "", prompt_a: "", prompt_b: "" };
const sides = ["A", "B"] as const;
const descriptions = {
  accuracy: "Correctness and adherence to the task.",
  quality: "Clarity, completeness, and usefulness.",
  efficiency: "Directness and proportionate detail."
};
const paths = {
  pulse: "M2 13h5l3-8 4 14 3-8 2 2h3",
  layers: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  play: "m8 4 11 8-11 8z",
  moon: "M20.8 13.2A9 9 0 0 1 10.8 3.1a9 9 0 1 0 10 10.1Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
  sliders: "M3 7h7m5 0h6M3 17h12m4 0h2M10 4v6m5 4v6",
  check: "m4 12 5 5L20 6",
  scale: "M12 3v17m-5 1h10 M3 7l9-2 9 2 M6 8l-4 7h8z M18 8l-4 7h8z",
  chip: "M6 6h12v12H6z M9 2v4m6-4v4m-6 12v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
type Phase = "idle" | "generating" | "judging" | "complete" | "incomplete";
type Answers = Partial<Record<Side, { output?: string; error?: string }>>;
const phaseNames: Record<Phase, string> = { idle: "Ready", generating: "Running", judging: "Judging", complete: "Complete", incomplete: "Incomplete" };

function Monitor({ phase, answers, card, blind }: { phase: Phase; answers: Answers; card: Card | null; blind: boolean }) {
  const completed = Object.values(answers).filter(x => x.output).length;
  const steps = [
    ["Shared task", phase === "idle" ? "Awaiting submission" : "Submitted", phase !== "idle"],
    ["Candidate agents", phase === "idle" ? "Two isolated calls" : `${completed} of 2 outputs received`, completed === 2],
    [blind ? "Blind judge" : "Judge", card ? `Presentation order · ${card.order.join(" then ")}` : blind ? "Randomized answer order" : "Fixed order · A then B", !!card],
    ["Scorecard", card ? "Verdict delivered" : phase === "incomplete" ? "Unavailable" : "Scores and verdict", !!card]
  ] as const;
  return <aside className="rail"><section className="monitor">
    <div className="panel-title"><Icon name="pulse" /><h2>Run monitor</h2></div>
    <div className="status" role="status"><i className={phase} />{phaseNames[phase]}</div>
    <ol>{steps.map(([title, detail, done], i) => <li key={title} className={done ? "done" : ""}>
      <span className="node">{done ? <Icon name="check" /> : <span />}</span>
      <div><strong>{title}</strong><small>{detail}</small></div>
      {((phase === "generating" && i === 1) || (phase === "judging" && i === 2)) && <i className="spinner" />}
    </li>)}</ol>
  </section><section id="rubric" className="box rubric">
    <div className="panel-title"><Icon name="scale" /><h2>Scoring rubric</h2></div>
    <dl>{axes.map(axis => <div key={axis}><dt>{axis}</dt><dd>{descriptions[axis]}</dd></div>)}</dl>
    <p>0–10 per axis · Equal weights</p>
  </section></aside>;
}

function Results({ answers, card, phase }: { answers: Answers; card: Card | null; phase: Phase }) {
  return <section id="results" className="results">
    <div className="results-head"><h2>Comparison results</h2><span>{Object.values(answers).filter(x => x.output).length} / 2 outputs</span></div>
    <div className="pair">{sides.map(side => {
      const answer = answers[side];
      return <article className="box output" key={side}><div className="panel-title"><span className={'tag '+side}>{side}</span><h3>Output {side}</h3></div>
        {answer?.output ? <pre dir="auto">{answer.output}</pre> : <p className={answer?.error ? "error-text" : "muted"}>{answer?.error ?? (phase === "generating" ? "Generating answer…" : "Awaiting candidate output.")}</p>}
      </article>;
    })}</div>
    {card && <article className="box score"><div className="results-head"><h2>Judge’s scorecard</h2><b className="win">{card.winner === "tie" ? "Tie" : `Prompt ${card.winner} wins`}</b></div>
      <table><thead><tr><th>Criterion</th><th>Output A</th><th>Output B</th></tr></thead>
      <tbody>{axes.map(axis => <tr key={axis}><th>{axis}</th>{sides.map(side => <td key={side}>{card.scores[side][axis]} / 10</td>)}</tr>)}</tbody>
      <tfoot><tr><th>Total</th>{sides.map(side => <td key={side}>{Object.values(card.scores[side]).reduce((a,b) => a+b,0)} / 30</td>)}</tr></tfoot></table>
      <h3>Verdict</h3><p>{card.verdict}</p>
      {card.blind_judge && <p className="order-note" role="note">The blind judge saw anonymous responses and may discuss them in a different order. It read Output {card.order[0]} first and Output {card.order[1]} second.</p>}
    </article>}
  </section>;
}

function App() {
  const [inputs, setInputs] = useState<Inputs>(empty);
  const [blind, setBlind] = useState(true);
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [answers, setAnswers] = useState<Answers>({});
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState("");
  const [model, setModel] = useState("");
  const example = useRef(0);
  const busy = phase === "generating" || phase === "judging";
  const locked = phase !== "idle";
  useEffect(() => {
    fetch("/api/config").then(r => r.json()).then(d => setModel(d.model)).catch(() => {});
  }, []);
  function receive(e: Event) {
    switch (e.stage) {
      case "generating": setModel(e.model); break;
      case "candidate": setAnswers(old => ({ ...old, [e.label]: { output: e.output, error: e.error } })); break;
      case "judging": setPhase("judging"); break;
      case "incomplete": setPhase("incomplete"); setError(e.error); break;
      case "complete": setCard(e.scorecard); setPhase("complete"); break;
    }
  }
  function edit() { setPhase("idle"); setAnswers({}); setCard(null); setError(""); }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    for (const [field, value] of Object.entries(inputs)) {
      if (!value.trim()) {
        setError(`Enter ${field === "task" ? "a shared task" : field.replace("_", " ").toUpperCase()} before running the comparison.`);
        document.getElementById(field)?.focus(); return;
      }
    }
    setError(""); setPhase("generating");
    try { await compare({ ...inputs, blind_judge: blind }, receive); }
    catch (e) { setError(e instanceof Error ? e.message : "Connection interrupted. Please try again."); setPhase("incomplete"); }
  }
  function field(id: keyof Inputs, placeholder: string) {
    return <textarea id={id} dir="auto" required readOnly={locked} value={inputs[id]} placeholder={placeholder}
      onChange={event => { setInputs({ ...inputs, [id]: event.target.value }); setError(""); }} />;
  }
  return <>
    <header><div className="bar"><a className="brand" href="#workspace" aria-label="PrompTrial workspace"><i className="logo">∿</i>PrompTrial</a>
      <div className="header-controls"><span className="provider"><Icon name="chip" />Gemini API</span>
        <button type="button" className="sample theme-toggle" aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? "sun" : "moon"} />Dark mode</button>
      </div></div></header>
    <main id="workspace">
      <div className="heading"><div><h1>Prompt arena<span>.</span></h1><p>Compare two prompts on the same task and inspect the judge’s verdict.</p></div>
        {model && <div className="model"><Icon name="chip" /><span>{model}</span></div>}</div>
      <div className="layout"><form className="box form" onSubmit={submit} noValidate>
        <div className="form-head"><div className="panel-title"><Icon name="sliders" /><h2>Comparison setup</h2></div>
        <button type="button" className="sample" disabled={locked} onClick={() => { setInputs(examples[example.current++ % examples.length]); setError(""); }}><Icon name="layers" />Load example</button></div>
        <div className="fields"><label htmlFor="task">Shared task</label>
          {field("task", "What should both agents accomplish?")}
          <div className="pair">{sides.map(side => {
            const id = side === "A" ? "prompt_a" : "prompt_b";
            return <div className={'candidate '+side} key={side}><label htmlFor={id}><span className={'tag '+side}>{side}</span>Prompt {side}</label>
              {field(id, side === "A" ? "Enter the first system prompt…" : "Enter a competing system prompt…")}</div>;
          })}</div></div>
        <div className="actions"><label className="blind"><input type="checkbox" role="switch" checked={blind} disabled={locked} onChange={event => setBlind(event.target.checked)} />Blind judge</label>
          {locked && !busy ? <button key="edit" className="run" type="button" onClick={edit}><Icon name="sliders" />Edit inputs</button> :
          <button key="submit" type="submit" className="run" disabled={busy}><Icon name="play" />{busy ? "Running comparison…" : "Run comparison"}</button>}</div>
        {error && <p role="alert" className="alert">{error}</p>}
      </form><Monitor phase={phase} answers={answers} card={card} blind={blind} /></div>
      <Results phase={phase} answers={answers} card={card} />
    </main>
  </>;
}
createRoot(document.getElementById("root")!).render(<App />);
