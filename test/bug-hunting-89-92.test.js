const { test } = require("node:test");
const assert = require("node:assert/strict");
const { existsSync, readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");

// Issues #89 and #92: bug-hunting gains a red-capable feedback-loop gate,
// a minimisation step, ranked hypothesis batches with a bounded budget,
// tagged debug-log cleanup, a performance branch, conditional property-based
// evidence discovery, and explicit proactive hunt outcomes. These tests lock
// the new methodology and guard the retained contract (Three Iron Laws,
// five phases, Education guard, evidence language, defense-in-depth).

const ROOT = path.join(__dirname, "..");
const SKILL_DIR = path.join(ROOT, "skills/bug-hunting");
const PBT_REF = "references/property-based-testing.md";

function read(rel) {
	const full = path.join(SKILL_DIR, rel);
	assert.ok(existsSync(full), `${rel} must exist`);
	return readFileSync(full, "utf8");
}

// Lowercase, unify dashes, collapse whitespace: assertions target stable
// key phrases, not line wrapping or typography.
function norm(text) {
	return text.toLowerCase().replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ");
}

function markdownFiles() {
	const refs = readdirSync(path.join(SKILL_DIR, "references"))
		.filter((name) => name.endsWith(".md"))
		.map((name) => `references/${name}`);
	return ["SKILL.md", ...refs];
}

function includesAll(text, phrases, where) {
	const normalized = norm(text);
	for (const phrase of phrases) {
		assert.ok(normalized.includes(norm(phrase)), `${where} must mention "${phrase}"`);
	}
}

test("bug-hunting retains the Iron Laws, five phases, Education guard, and evidence language", () => {
	const skill = read("SKILL.md");
	const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(skill);
	assert.ok(frontmatter, "SKILL.md must keep YAML frontmatter");
	const keys = frontmatter[1].split("\n").map((line) => line.split(":")[0]);
	assert.deepEqual(keys, ["name", "description"]);

	for (const law of [
		"LAW 1: NO FIX WITHOUT CONFIRMED ROOT CAUSE",
		"LAW 2: NO CLAIM WITHOUT EVIDENCE",
		"LAW 3: FIX THE SOURCE, NOT THE SYMPTOM",
	]) {
		assert.ok(skill.includes(law), `${law} must survive`);
	}

	const phases = skill.match(/^### Phase \d+:.*$/gm);
	assert.deepEqual(phases, [
		"### Phase 0: Reconnaissance",
		"### Phase 1: Evidence Hunt",
		"### Phase 2: Blast Radius Mapping",
		"### Phase 3: Root Cause Trace",
		"### Phase 4: Resolution",
	], "exactly the five existing phases, no new phase");

	assert.ok(skill.includes("## Pocket Education"), "Education guard heading check must survive");
	assert.ok(skill.includes("npx -y pocketto-pi edu --json --contract 3"), "Education guard command must survive");
	assert.ok(skill.includes("## Evidence Language Rules"));
	assert.ok(skill.includes('| "almost certainly" |'));
	assert.ok(skill.includes("## Two Modes"));
});

test("#89: Phase 1 has a red-capable feedback-loop gate and a minimisation step", () => {
	const skill = read("SKILL.md");
	const phase1 = skill.slice(skill.indexOf("### Phase 1:"), skill.indexOf("### Phase 2:"));
	includesAll(phase1, ["red-capable", "deterministic", "fast", "agent-runnable", "already run"], "Phase 1");
	includesAll(phase1, ["no such command, no phase 3"], "Phase 1 reactive gate");
	includesAll(phase1, ["minimise"], "Phase 1");
	assert.ok(
		norm(skill).indexOf("minimise") < norm(skill).indexOf("### phase 3"),
		"minimisation must sit before root-cause tracing",
	);

	const evidence = read("references/evidence-collection.md");
	includesAll(evidence, [
		"failing test", "http script", "snapshot", "headless browser", "trace replay",
		"harness", "fuzz", "bisect", "differential", "hitl",
	], "evidence-collection feedback-loop construction list");
	includesAll(evidence, ["every remaining element is load-bearing", "reproduction rate"], "evidence-collection");
	assert.doesNotMatch(evidence, /## Reproducing Consistently/, "old reproduce-consistently section must be rewritten");
});

test("#89: Phase 3 forms 3-5 ranked falsifiable hypotheses with a two-batch budget", () => {
	const skill = read("SKILL.md");
	const tracing = read("references/root-cause-tracing.md");
	for (const [name, text] of [["SKILL.md", skill], ["root-cause-tracing.md", tracing]]) {
		includesAll(text, [
			"3-5 ranked, falsifiable hypotheses",
			"two batches",
			"inconclusive",
			"show the batch and continue unless the user objects",
		], name);
	}
	includesAll(tracing, ["if x is the cause, changing y makes it disappear"], "root-cause-tracing");
});

test("#89: debug logs are tagged and cleaned; perf regressions branch; no correct seam is a finding", () => {
	const skill = read("SKILL.md");
	const evidence = read("references/evidence-collection.md");
	for (const [name, text] of [["SKILL.md", skill], ["evidence-collection.md", evidence]]) {
		assert.ok(text.includes("[DEBUG-"), `${name} must use tagged debug logs`);
	}
	includesAll(evidence, ["grep", "baseline", "bisect"], "evidence-collection cleanup and perf branch");
	includesAll(skill, ["no correct seam"], "SKILL.md Phase 4");
});

test("#89: source is credited under MIT", () => {
	includesAll(read("references/evidence-collection.md"), ["mattpocock/skills", "diagnosing-bugs", "MIT", "v1.3.1"], "credit line");
});

test("#92: property-based testing reference exists and is loaded only conditionally", () => {
	const pbt = read(PBT_REF);
	includesAll(pbt, [
		"when to use", "when to skip", "contract", "not from the implementation",
		"invalid input", "shrink", "seed", "replay", "stateful",
		"fast-check", "hypothesis", "proptest", "rapid",
		"never install", "budget", "production data", "pocket education",
		"invalid property", "not proof of correctness",
	], "property-based-testing.md");

	const skill = read("SKILL.md");
	const lines = skill.split("\n").filter((line) => line.includes(PBT_REF));
	assert.ok(lines.length > 0, "SKILL.md must link the PBT reference");
	for (const line of lines) {
		assert.match(line, /\b(when|if)\b/i, `PBT reference must be loaded conditionally: ${line}`);
	}
});

test("#92: proactive hunts can end without a fabricated primary bug", () => {
	const skill = read("SKILL.md");
	includesAll(skill, [
		"## Proactive Hunt Outcomes",
		"confirmed findings",
		"no findings within the tested scope and budget",
		"inconclusive with blockers",
		"not proof of correctness",
		"phases 2-4 run only for a confirmed candidate",
		"a counterexample is not a root cause",
	], "SKILL.md");
	const phase1 = skill.slice(skill.indexOf("### Phase 1:"), skill.indexOf("### Phase 2:"));
	includesAll(phase1, ["contract-grounded property", "skip reason"], "Phase 1 proactive gate");
});

test("#92: blast radius is evidence-backed with no suspect quota", () => {
	for (const rel of ["SKILL.md", "references/blast-radius.md"]) {
		includesAll(read(rel), ["zero additional suspects is a valid result"], rel);
	}
	includesAll(read("references/blast-radius.md"), ["search log"], "blast-radius.md");
});

test("retired rules are gone from every bug-hunting file", () => {
	const retired = [
		"minimum 2", "2 additional suspects", "primary + 2 suspects",
		"form **one hypothesis**", "one hypothesis at a time", "hypothesis #4", "fix #4",
		"3+ hypotheses", "reproduce consistently", "do not fix until consistent",
		"never fix an unreproducible bug", "you cannot reproduce it, you cannot fix",
		"bug you cannot reproduce", "reproduces sometimes",
	];
	for (const rel of markdownFiles()) {
		const text = norm(read(rel));
		for (const phrase of retired) {
			assert.ok(!text.includes(norm(phrase)), `${rel} still contains retired phrase "${phrase}"`);
		}
	}
});

test("an architectural verdict is never derived from a hypothesis count alone", () => {
	const pattern = /architectur[^\n]*(hypothes|refuted)|(hypothes|refuted)[^\n]*architectur/i;
	for (const rel of ["SKILL.md", "references/root-cause-tracing.md"]) {
		for (const line of read(rel).split("\n")) {
			if (!pattern.test(line)) continue;
			assert.match(line, /evidence|\bnot\b/i, `${rel}: architecture tied to hypothesis count: ${line}`);
		}
	}
});
