# 02 – Real LLM parse (step A: "what I understood")

**Depends on:** 01, plus the API key.

## Tasks
- [ ] `lib/llm.ts`: one server-only OpenAI client (official `openai` SDK); model from `LLM_MODEL_PARSE`; key from `OPENAI_API_KEY`.
- [ ] Step A prompt + JSON schema (see SPEC §6) using OpenAI Structured Outputs (`response_format: json_schema`, strict); validate the response with Zod.
- [ ] Replace the stub in `/api/meals/parse`; keep the stub as a fallback when there is no key (dev/test).
- [ ] UI shows name, quantity + unit, preparation, variant, and a grouping by dish ("salad").
- [ ] Hebrew + English + mixed input; item names come back in the input's language, plus `name_en`.
- [ ] RTL: `dir="auto"` on the textarea and list rows.
- [ ] Fixture tests: about 10 sample meals in each language (including the salad example) → expected item names and counts.

## Acceptance criteria
- "1 cup of water, salad of 5 tomatoes, 3 cucumber, 1 onion, 1 tbsp oil" → 5 items, correct quantities, the salad items grouped, oil type flagged as unknown.
- "כוס מים, סלט של 5 עגבניות, 3 מלפפונים, בצל, כף שמן" gives the same structure, with Hebrew names, laid out correctly right to left.
- p50 latency under about 3 s.
- The key never appears in client bundles.
