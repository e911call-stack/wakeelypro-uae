import { describe, expect, it } from "vitest";
import {
  CATEGORY_QUESTIONS,
  answerQuestion,
  chooseCategory,
  confirmSummary,
  currentQuestion,
  editAnswer,
  initialCaseState,
  summaryLines,
} from "@/lib/case-check/flow";
import { parseRawClaims, verifyClaims, type RetrievedSource } from "@/lib/case-check/verify";

function fillAll(category: "tenancy" | "consumer" | "employment") {
  let s = chooseCategory(initialCaseState(), category);
  for (let i = 0; i < CATEGORY_QUESTIONS[category].length; i++) {
    s = answerQuestion(s, `answer ${i}`);
  }
  return s;
}

describe("case check flow", () => {
  it("asks the category first and rejects unknown categories", () => {
    const s0 = initialCaseState();
    expect(s0.stage).toBe("category");
    expect(chooseCategory(s0, "criminal").stage).toBe("category");
    expect(chooseCategory(s0, "tenancy").stage).toBe("questions");
  });

  it("asks one question at a time in the category's order", () => {
    let s = chooseCategory(initialCaseState(), "employment");
    expect(currentQuestion(s)?.id).toBe("contract");
    s = answerQuestion(s, "no written contract");
    expect(currentQuestion(s)?.id).toBe("start");
    expect(s.answers.contract).toBe("no written contract");
  });

  it("ignores empty answers instead of advancing", () => {
    const s = chooseCategory(initialCaseState(), "consumer");
    expect(answerQuestion(s, "   ")).toEqual(s);
  });

  it("moves to the summary after the last question and never skips it", () => {
    const s = fillAll("tenancy");
    expect(s.stage).toBe("summary");
    expect(currentQuestion(s)).toBeNull();
    expect(summaryLines(s, "en")).toHaveLength(CATEGORY_QUESTIONS.tenancy.length);
  });

  it("requires confirmation before analysis", () => {
    const s = fillAll("consumer");
    expect(s.stage).toBe("summary");
    expect(confirmSummary(s).stage).toBe("confirmed");
  });

  it("lets the user edit an answer in the summary", () => {
    const s = editAnswer(fillAll("tenancy"), "payment", "paid late by 5 days");
    expect(s.answers.payment).toBe("paid late by 5 days");
    expect(s.stage).toBe("summary");
  });

  it("rejects edits to unknown questions", () => {
    const s = fillAll("tenancy");
    expect(editAnswer(s, "not-a-question", "x")).toEqual(s);
  });
});

describe("citation verifier", () => {
  const sources: RetrievedSource[] = [
    { id: "S1", lawName: "قانون العمل الإماراتي", articleNumber: "المادة 32", status: "in_force" },
    { id: "S2", lawName: "قانون حماية المستهلك الإماراتي", articleNumber: "المادة 7", status: "repealed" },
  ];

  it("keeps a claim that cites a retrieved source and copies law and article from the record", () => {
    const { kept, dropped } = verifyClaims(
      [{ statement: "possible unpaid wages issue", sourceIds: ["s1"], confidence: "low", missingEvidence: ["payslips"] }],
      sources,
    );
    expect(dropped).toHaveLength(0);
    expect(kept[0].citations[0]).toEqual({
      lawName: "قانون العمل الإماراتي",
      articleNumber: "المادة 32",
      status: "in_force",
    });
    expect(kept[0].needsStatusCheck).toBe(false);
  });

  it("drops a claim that cites a source the retrieval never returned", () => {
    const { kept, dropped } = verifyClaims(
      [{ statement: "invented article", sourceIds: ["S9"], confidence: "medium", missingEvidence: [] }],
      sources,
    );
    expect(kept).toHaveLength(0);
    expect(dropped[0].reason).toBe("no_retrieved_source");
  });

  it("removing a source makes the claim that relied on it disappear", () => {
    const claims = [{ statement: "wage claim", sourceIds: ["S1"], confidence: "low" as const, missingEvidence: [] }];
    expect(verifyClaims(claims, sources).kept).toHaveLength(1);
    expect(verifyClaims(claims, [sources[1]]).kept).toHaveLength(0);
  });

  it("flags a claim whose cited provision is not in force", () => {
    const { kept } = verifyClaims(
      [{ statement: "consumer remedy", sourceIds: ["S2"], confidence: "low", missingEvidence: [] }],
      sources,
    );
    expect(kept[0].needsStatusCheck).toBe(true);
  });

  it("returns no claims for a malformed model reply", () => {
    expect(parseRawClaims("not json at all")).toEqual([]);
    expect(parseRawClaims('{"issues":"nope"}')).toEqual([]);
  });

  it("parses a well-formed reply wrapped in prose", () => {
    const raw = 'Here you go: {"issues":[{"statement":"x","sourceIds":["S1"],"confidence":"medium","missingEvidence":[]}]} thanks';
    const claims = parseRawClaims(raw);
    expect(claims).toHaveLength(1);
    expect(claims[0].confidence).toBe("medium");
  });
});
