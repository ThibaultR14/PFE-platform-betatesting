import { describe, expect, it } from "vitest";
import { parseAnswer, type AnswerableQuestion } from "./answers";
import { readWebAnswer } from "./web-answer";

const question = (
  type: AnswerableQuestion["type"],
  required = true,
  options: string[] | null = null,
): AnswerableQuestion => ({ type, prompt: "?", options, required, version: 1 });

const answer = (q: AnswerableQuestion, values: string[]) =>
  parseAnswer(q, readWebAnswer(q.type, values));

describe("readWebAnswer + parseAnswer", () => {
  it("TEXT : texte saisi, vide refusé si obligatoire, null sinon", () => {
    expect(answer(question("TEXT"), ["  Très bien "])).toEqual({ ok: true, value: "Très bien" });
    expect(answer(question("TEXT"), [""])).toEqual({ ok: false, error: "required" });
    expect(answer(question("TEXT", false), [])).toEqual({ ok: true, value: null });
  });

  it("RATING : note de 1 à 5, autre chose refusé", () => {
    expect(answer(question("RATING"), ["4"])).toEqual({ ok: true, value: 4 });
    expect(answer(question("RATING"), ["9"])).toEqual({ ok: false, error: "outOfRange" });
    expect(answer(question("RATING"), ["abc"])).toEqual({ ok: false, error: "outOfRange" });
    expect(answer(question("RATING"), [])).toEqual({ ok: false, error: "required" });
  });

  it("YESNO : oui ou non", () => {
    expect(answer(question("YESNO"), ["yes"])).toEqual({ ok: true, value: true });
    expect(answer(question("YESNO"), ["no"])).toEqual({ ok: true, value: false });
    expect(answer(question("YESNO", false), [])).toEqual({ ok: true, value: null });
  });

  it("SINGLE et MULTI : numéros des choix affichés", () => {
    const single = question("SINGLE", true, ["iPhone", "Android"]);
    expect(answer(single, ["1"])).toEqual({ ok: true, value: "Android" });
    expect(answer(single, ["5"])).toEqual({ ok: false, error: "outOfRange" });
    const multi = question("MULTI", true, ["Lent", "Confus", "Rien"]);
    expect(answer(multi, ["0", "2"])).toEqual({ ok: true, value: ["Lent", "Rien"] });
    expect(answer(multi, [])).toEqual({ ok: false, error: "required" });
  });
});
