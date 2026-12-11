#!/usr/bin/env python3
"""Apply curation rules to candidates.json and print the working list."""
import sys, json
d = json.load(open(sys.argv[1], encoding="utf-8"))
wn = {x["word"]: [l["wordNetWord"] for l in x["links"]]
      for x in json.load(open(sys.argv[2], encoding="utf-8"))}

# Dropped by hand: feminine duplicates of a listed masculine form, interjections that
# are not words to learn, mis-lemmatised forms, crude or film-genre vocabulary that the
# subtitle corpus over-represents, and near-duplicates of a word already in the list.
DROP = {
    "mana", "kura", "nekāda", "ak", "o", "klau", "it", "priekš", "lūk",
    "redze", "šejiene", "kuriene", "pasacīt", "mīla", "priekša", "tiesa",
    "velns", "sūds", "nogalināt", "ierocis", "kapteinis", "aģents", "dolārs",
    "bumba", "cietums", "kuģis", "karš", "komanda", "kungs", "kundze", "dāma",
    "asins", "nomirt", "vara", "klients", "zelts", "pēda", "ļaudis", "izbeigt",
}
func = [r for r in d["func"] if r["lemma"] not in DROP][:60]
content = [r for r in d["content"] if r["lemma"] not in DROP][:300]
sel = {"func": func, "content": content}
json.dump(sel, open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
start, end = int(sys.argv[4]), int(sys.argv[5])
allr = func + content
for i, r in enumerate(allr[start:end], start):
    g = {"Masc": "m", "Fem": "f"}.get(r["gender"], "")
    print(f"{i}|{r['lemma']}|{r['pos']}{' ' + g if g else ''}|wn={','.join(wn.get(r['lemma'], []))}")
    for e in r["examples"][:3]:
        print("    ", e["text"])
print(len(func), len(content))
