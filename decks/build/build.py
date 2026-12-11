#!/usr/bin/env python3
"""Validate cards.tsv against the source data and write deck CSVs + review sheet."""
import sys, json, glob, csv, collections, os, re
data, cards_path, sel_path, outdir = sys.argv[1:5]
os.makedirs(outdir, exist_ok=True)

sent_lemmas = {}
sent_forms = {}
for path in sorted(glob.glob(f"{data}/ud/*.conllu")):
    text, toks = None, []
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        if line.startswith("# text = "): text = line[9:]
        elif not line:
            if text:
                sent_lemmas.setdefault(text, set()).update(l for _, l in toks)
                d = sent_forms.setdefault(text, {})
                for f, l in toks: d.setdefault(l, f)
            text, toks = None, []
        elif not line.startswith("#"):
            c = line.split("\t")
            if "-" not in c[0] and "." not in c[0]: toks.append((c[1], c[2]))
tez = {l.split("\t", 1)[0] for l in open(f"{data}/tezaurs/wordlists/entries.txt", encoding="utf-8")}
sel = json.load(open(sel_path, encoding="utf-8"))
selected = sel["func"] + sel["content"]

rows = []
for n, line in enumerate(open(cards_path, encoding="utf-8"), 1):
    p = line.rstrip("\n").split("\t")
    p += [""] * (5 - len(p))
    assert len(p) == 5, f"line {n}: {len(p)} fields"
    rows.append(p)

errors = []
if [r[0] for r in rows] != [s["lemma"] for s in selected]:
    a, b = [r[0] for r in rows], [s["lemma"] for s in selected]
    errors.append(f"lemma list mismatch: only in cards {set(a)-set(b)}, only in selection {set(b)-set(a)}, lengths {len(a)}/{len(b)}")
use = collections.Counter()
POS = {"NOUN": "noun", "VERB": "verb", "AUX": "verb", "ADJ": "adjective", "ADV": "adverb", "NUM": "number",
       "PRON": "pronoun", "DET": "pronoun", "ADP": "preposition", "CCONJ": "conjunction", "SCONJ": "conjunction",
       "PART": "particle", "INTJ": "interjection"}
out = []
for (lemma, gloss, ex, tr, flag), s in zip(rows, selected):
    if lemma not in tez: errors.append(f"{lemma}: not in Tezaurs")
    if not re.fullmatch(r"[a-zāčēģīķļņšūž]+", lemma): errors.append(f"{lemma}: odd characters")
    if not gloss.strip(): errors.append(f"{lemma}: empty gloss")
    if ex:
        if ex not in sent_lemmas: errors.append(f"{lemma}: example not verbatim in treebank: {ex}")
        elif lemma not in sent_lemmas[ex]: errors.append(f"{lemma}: example does not contain the word: {ex}")
        if not tr: errors.append(f"{lemma}: example without translation")
        use[ex] += 1
    elif tr: errors.append(f"{lemma}: translation without example")
    note = POS[s["pos"]]
    if s["pos"] == "NOUN" and s["gender"]:
        note += ", " + {"Masc": "masculine", "Fem": "feminine"}[s["gender"]]
    form = sent_forms[ex][lemma] if ex else ""
    if ex and not re.search(r"(?<!\w)" + re.escape(form) + r"(?!\w)", ex): errors.append(f"{lemma}: form {form} not found in example")
    out.append({"front": lemma, "back": gloss, "example_lv": ex, "example_en": tr, "note": note, "example_form": form, "flag": flag})
for ex, k in use.items():
    if k > 2: errors.append(f"example used {k} times: {ex}")
dup = [l for l, k in collections.Counter(r["front"] for r in out).items() if k > 1]
if dup: errors.append(f"duplicate fronts: {dup}")
print("errors:", len(errors)); [print("  ", e) for e in errors]
if errors: sys.exit(1)

decks = [("01-basics", out[:60]), ("02-core-1", out[60:160]), ("03-core-2", out[160:260]), ("04-core-3", out[260:360])]
cols = ["front", "back", "example_lv", "example_en", "note", "example_form"]
review = []
for name, cards in decks:
    with open(f"{outdir}/{name}.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f); w.writerow(cols)
        for c in cards: w.writerow([c[k] for k in cols])
    for c in cards:
        if c["flag"]: review.append([name, c["front"], c["back"], c["example_lv"], c["example_en"], c["flag"], ""])
    print(name, len(cards), "cards,", sum(1 for c in cards if c["flag"]), "flagged,", sum(1 for c in cards if not c["example_lv"]), "without example")
with open(f"{outdir}/review-flagged.csv", "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f); w.writerow(["deck", "front", "back", "example_lv", "example_en", "what_to_check", "correction"])
    w.writerows(review)
print("review rows:", len(review), "| sentences used twice:", sum(1 for k in use.values() if k == 2))
