// GENERATED VERBATIM FROM specs/14-prompts.md — edit the spec first, then `npm run prompts` (tests/agents/prompts.test.ts checks they match).
import "server-only";

export const PROMPT = "Answer each context question using earlier meetings of the same project, the project's existing commitments and the people directory. Search before answering. Every answer must cite at least one segment (with an exact quote) or commitment ID. If you cannot find a supported answer, set `answer` to null and say what you searched.\nOutput: `{ \"facts\": [{ \"question\", \"answer\", \"citations\": [...], \"certainty\" }], \"notes\": \"\" }`.";
