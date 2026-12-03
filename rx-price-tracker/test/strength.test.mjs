import { test } from "node:test";
import assert from "node:assert/strict";
import { strengthKey, strengthLabel } from "../lib/strength.mjs";

test("the same strength written three ways gives one key", () => {
  assert.equal(strengthKey("atorvastatin 20 MG Oral Tablet"), "20mg");
  assert.equal(strengthKey("ATORVASTATIN 20 MG TABLET"), "20mg");
  assert.equal(strengthKey("20mg"), "20mg");
});

test("combination strengths keep both numbers in order", () => {
  assert.equal(strengthKey("amlodipine 10 MG / benazepril hydrochloride 20 MG Oral Capsule"), "10/20mg");
  assert.equal(strengthKey("AMLODIPINE-BENAZEPRIL 10-20 MG"), "10/20mg");
  assert.equal(strengthKey("10mg-20mg"), "10/20mg");
  assert.equal(strengthKey("5-40mg"), "5/40mg");
});

test("NADAC's truncated unit is read as mg", () => {
  assert.equal(strengthKey("AMLODIPINE-BENAZEPRIL 2.5-10"), "2.5/10mg");
});

test("long-acting versions are kept apart from regular ones", () => {
  assert.equal(strengthKey("METOPROLOL SUCC ER 50 MG TAB"), "50mg|ER");
  assert.equal(strengthKey("24 HR metoprolol succinate 50 MG Extended Release Oral Tablet"), "50mg|ER");
  assert.equal(strengthKey("METOPROLOL TARTRATE 50 MG TAB"), "50mg");
});

test("liquids become a per-mL concentration", () => {
  assert.equal(strengthKey("ATORVALIQ 20 MG/5 ML SUSP"), "4mg/ml");
  assert.equal(strengthKey("atorvastatin 4 MG/ML Oral Suspension"), "4mg/ml");
});

test("pack sizes are not strengths", () => {
  assert.equal(strengthKey("ELIQUIS DVT-PE TREATMENT 30-DAY STARTER 5 MG PACK"), "5mg");
});

test("labels read naturally", () => {
  assert.equal(strengthLabel("10/20mg"), "10/20 mg");
  assert.equal(strengthLabel("50mg|ER"), "50 mg ER");
  assert.equal(strengthLabel("4mg/ml"), "4 mg per mL");
  assert.equal(strengthLabel("100mcg"), "100 mcg");
});
