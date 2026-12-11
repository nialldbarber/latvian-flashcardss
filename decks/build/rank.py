#!/usr/bin/env python3
"""Rank Latvian lemmas by conversational frequency and pick example sentences.

Inputs (all from GitHub):
  ud/*.conllu            UD Latvian LVTB: manually verified lemmas, POS, gender
  lv_50k.txt             OpenSubtitles word-form frequencies
  tezaurs/wordlists/entries.txt  Tezaurs headword list
Output: candidates.json
"""
import sys, json, glob, math, re, collections

data = sys.argv[1]
out = sys.argv[2]

FUNC = {"PRON", "DET", "ADP", "CCONJ", "SCONJ", "PART", "AUX", "INTJ"}
CONTENT = {"NOUN", "VERB", "ADJ", "ADV", "NUM"}

# ---- Tezaurs headwords
tez = collections.defaultdict(set)
with open(f"{data}/tezaurs/wordlists/entries.txt", encoding="utf-8") as f:
    for line in f:
        p = line.rstrip("\n").split("\t")
        if len(p) >= 4:
            tez[p[0]].add((p[2], p[3]))

# ---- UD
form_lemma = collections.defaultdict(collections.Counter)  # form -> (lemma,pos) counts
lemma_ud = collections.Counter()
gender = collections.defaultdict(collections.Counter)
sents = []  # (text, [(form, lemma, pos)], sent_id)
for path in sorted(glob.glob(f"{data}/ud/*.conllu")):
    text, sid, toks = None, None, []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if line.startswith("# text = "):
                text = line[9:]
            elif line.startswith("# sent_id = "):
                sid = line[12:]
            elif not line:
                if text and toks:
                    sents.append((text, toks, sid))
                text, sid, toks = None, None, []
            elif not line.startswith("#"):
                c = line.split("\t")
                if "-" in c[0] or "." in c[0]:
                    continue
                form, lemma, pos, feats = c[1], c[2], c[3], c[5]
                toks.append((form, lemma, pos))
                if pos in ("PUNCT", "SYM", "X", "PROPN"):
                    continue
                form_lemma[form.lower()][(lemma, pos)] += 1
                lemma_ud[(lemma, pos)] += 1
                m = re.search(r"Gender=(\w+)", feats)
                if pos == "NOUN" and m:
                    gender[lemma][m.group(1)] += 1

# ---- subtitle frequency -> lemma frequency
freq = collections.Counter()
with open(f"{data}/lv_50k.txt", encoding="utf-8") as f:
    for line in f:
        p = line.split()
        if len(p) != 2:
            continue
        form, n = p[0].lower(), int(p[1])
        dist = form_lemma.get(form)
        if not dist:
            continue
        tot = sum(dist.values())
        for key, k in dist.items():
            freq[key] += n * k / tot

ranked = [(k, v) for k, v in freq.most_common() if lemma_ud[k] >= 3]
rank_of = {}
for i, (k, _) in enumerate(ranked):
    rank_of.setdefault(k[0], i)

def ok_lemma(lemma, pos):
    if not re.fullmatch(r"[a-zāčēģīķļņšūž]+", lemma):
        return False
    return lemma in tez

func, content = [], []
seen = set()
for (lemma, pos), v in ranked:
    if lemma in seen or not ok_lemma(lemma, pos):
        continue
    if pos in FUNC and len(func) < 90:
        func.append((lemma, pos, v)); seen.add(lemma)
    elif pos in CONTENT and len(content) < 420:
        content.append((lemma, pos, v)); seen.add(lemma)

# ---- example sentences
def sent_ok(text, toks):
    words = [t for t in toks if t[2] != "PUNCT"]
    if not (3 <= len(words) <= 8):
        return False
    if not text[0].isupper() or text[-1] not in ".?!":
        return False
    if re.search(r"[0-9\"“”„«»()\[\]:;–—…/]|\.\.", text):
        return False
    if any(t[2] in ("PROPN", "X", "SYM") for t in toks):
        return False
    return True

good = [(t, k, s) for t, k, s in sents if sent_ok(t, k)]

def difficulty(toks):
    rs = [math.log(2 + rank_of.get(l, 20000)) for _, l, p in toks if p != "PUNCT"]
    return sum(rs) / len(rs)

by_lemma = collections.defaultdict(list)
for t, k, s in good:
    d = difficulty(k)
    for lemma in {l for _, l, p in k if p != "PUNCT"}:
        by_lemma[lemma].append((d, t, s))

res = {"func": [], "content": []}
for name, lst in (("func", func), ("content", content)):
    for lemma, pos, v in lst:
        cands = sorted(set(by_lemma.get(lemma, [])))[:4]
        g = gender[lemma].most_common(1)[0][0] if gender.get(lemma) else ""
        res[name].append({
            "lemma": lemma, "pos": pos, "freq": round(v), "ud_count": lemma_ud[(lemma, pos)],
            "gender": g, "tezaurs": sorted(tez[lemma]),
            "examples": [{"text": t, "id": s} for _, t, s in cands],
        })
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(sents), "sentences;", len(good), "usable short ones")
print("func", len(res["func"]), "content", len(res["content"]))
print("no example:", sum(1 for n in res for r in res[n] if not r["examples"]))
