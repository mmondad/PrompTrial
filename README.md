*This project has been created as part of the 42 curriculum by mmondad, hes-safi.*

# PrompTrial

## Description

PrompTrial compares two system prompts on one shared task. A React dashboard shows both raw responses as they arrive, then a Judge scores the answers and explains its choice. A comparison lives in memory for the current run. Three recorded scorecards are available for review. [Sample runs](samples/recorded-runs.md)

## Instructions

Use Python 3.11 or newer, Node.js 22, npm, and a Gemini API key with access to `gemini-3.5-flash-lite`. Run the following commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
```

Create a `.env` file in the repository root with the entries below. Replace the placeholder with your own key. Git ignores this file. FastAPI reads it at startup, and exported environment variables take precedence. Get a key from [Google AI Studio](https://aistudio.google.com/apikey).

```dotenv
KEY=your_gemini_api_key
MODEL=gemini-3.5-flash-lite
```

Start the server after building the frontend.

```sh
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

1. Open [the local dashboard](http://127.0.0.1:8000).
2. Enter a shared task and a different system prompt in each candidate field. **Load example** fills all three fields and cycles through the sample inputs.
3. Select **Run comparison**. The run monitor tracks progress. **Comparison results** shows the raw answers side by side and the scorecard below them.
4. Select **Edit inputs** to clear the results and prepare another run with the same or revised text.

For frontend development, leave FastAPI on port 8000 and run `npm --prefix frontend run dev` in a second terminal. Open the URL Vite prints. Vite proxies `/api` to FastAPI. The production build runs from FastAPI alone.

### Verification

```sh
.venv/bin/python -m unittest discover -s tests -v
```

The offline tests check candidate isolation, blind label mapping, input validation and failure handling. To repeat the three recorded examples with the configured Gemini project, run the command below. It prints the inputs and actual responses for each run and uses up to nine Gemini calls. Scores can vary between runs.

```sh
.venv/bin/python -m samples.record
```

## How the comparison works

FastAPI validates the fields and starts two concurrent Gemini HTTP calls. Each receives its own system prompt and the same user task. All three roles use one server-side API key and the configured model. Once both answers arrive, the orchestrator presents them in the selected order. The Judge receives its own rubric, the task, and those two answers. The orchestrator validates the Judge’s JSON and maps the scores, verdict references and winner back to A and B. The browser receives progress over the original HTTP response. The implementation is in [the orchestrator](backend/arena.py).

If a candidate fails, the surviving answer stays visible and the monitor explains which output is missing. If judging fails, both answers stay available. The server distinguishes rate limits, exhausted quota, network timeouts and access errors.

## Scoring rubric

| Axis | What the Judge evaluates |
| --- | --- |
| Accuracy | Correct facts and calculations, and compliance with the shared task. |
| Quality | A clear, complete answer useful to the intended reader. |
| Efficiency | Directness and an appropriate amount of detail for the task. |

Each axis receives an integer from 0 to 10. Zero means the answer fails that criterion, five means it partially meets it, and ten means it fully meets it. The three axes have equal weight. The higher total out of 30 wins. Equal totals produce a tie. The server checks the score ranges, the presence of a verdict and the Judge’s winner against the totals before displaying a scorecard.

## Judge reliability

A judge can favor the first answer it reads. The **Blind judge** switch defaults to on. In this mode the server randomly assigns the answers to Output 1 and Output 2, giving each candidate an equal chance to appear first. A note beneath the verdict reveals the order the Judge saw. Switch blind judging off before submitting to present Output A first and Output B second with their original labels. Both modes keep the candidates’ system prompts private from the Judge.

We chose one randomized judging pass because it fits the three-call design and makes the mapping easy to demonstrate. Judging both possible orders could reveal disagreement within a single run, at the cost of an extra provider request and an aggregation rule. A single randomized pass can still exhibit position bias. The train example in the recorded runs also shows how a Judge can reward a detailed explanation even when the task asks for a simple answer.

## Team and AI use

mmondad and hes-safi worked cooperatively across the frontend, orchestration, Judge design, verification and documentation. The team selected the provider, model, architecture and blind judging method. Codex assisted with interpreting the subject, drafting the React and FastAPI code and Judge instructions, testing the pipeline, and preparing the README. Groq generated the candidate answers and Judge verdicts in the recorded comparisons.

## Resources

- For the evidence on position bias in pairwise LLM judging, see [Zheng et al., *Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena*](https://arxiv.org/abs/2306.05685).
- For the schema constraints used by the Judge, see [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output).
- For the configured model and its supported capabilities, see [Google’s Gemini model directory](https://ai.google.dev/gemini-api/docs/models).
