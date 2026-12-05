#!/usr/bin/env python3
"""formular.py: macht Kästchen und Datumsfelder im Bericht-PDF anklickbar, setzt Sprunglinks und Lesezeichen und prüft die Seitenzahl.

    python3 formular.py bericht.pdf [erwartete_seiten]

Der Renderer setzt unsichtbare Marker (QQCB01QQ = Kästchen, QQDT01QQ = Datumsfeld) in das HTML.
Dieses Skript sucht sie im PDF, legt dort Formularfelder an und entfernt die Marker.
Ausgedruckt bleiben es normale Kästchen und Linien zum Ausfüllen mit Stift.
Benötigt: pip install pymupdf
"""
import re
import sys

import pymupdf

pfad = sys.argv[1]
erwartet = int(sys.argv[2]) if len(sys.argv) > 2 else None
doc = pymupdf.open(pfad)
kaestchen = datum = 0

for seite in doc:
    treffer = []
    for wort in seite.get_text("words"):
        m = re.fullmatch(r"QQ(CB|DT)(\d+)QQ", wort[4])
        if m:
            treffer.append((m.group(1), m.group(2), pymupdf.Rect(wort[:4])))
    for art, nr, r in treffer:
        seite.add_redact_annot(r, fill=False)
    if treffer:
        seite.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
    for art, nr, r in treffer:
        w = pymupdf.Widget()
        if art == "CB":
            groesse = 11.3  # 4 mm, wie .cb im CSS
            w.field_type = pymupdf.PDF_WIDGET_TYPE_CHECKBOX
            w.field_name = f"aufgabe_{nr}"
            w.rect = pymupdf.Rect(r.x0, r.y0, r.x0 + groesse, r.y0 + groesse)
            w.border_width = 0
            w.field_value = False
            kaestchen += 1
        else:
            w.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
            w.field_name = f"erledigt_am_{nr}"
            w.rect = pymupdf.Rect(r.x0, r.y0 - 1, r.x0 + 62, r.y0 + 11)  # 22 mm breit, wie .datum
            w.text_fontsize = 8
            w.border_width = 0
            datum += 1
        seite.add_widget(w)

# Sprunglinks: benannte Ziele in direkte Seitensprünge umwandeln, damit sie in jedem PDF-Programm funktionieren
links = 0
for seite in doc:
    for l in seite.get_links():
        if l.get("kind") == pymupdf.LINK_NAMED or l.get("nameddest"):
            ziel = l.get("page", -1)
            if ziel is None or ziel < 0:
                continue
            seite.delete_link(l)
            seite.insert_link({"kind": pymupdf.LINK_GOTO, "from": l["from"], "page": ziel, "to": pymupdf.Point(0, 0), "zoom": 0})
            links += 1

# Lesezeichen (Seitenleiste im PDF-Programm), eins pro Kapitel
toc, gesehen = [], set()
for i, seite in enumerate(doc):
    m = re.search(r"Kapitel (\d+) · ([^\n]+)", seite.get_text())
    if m and m.group(1) not in gesehen:
        gesehen.add(m.group(1))
        toc.append([1, f"{m.group(1)}. {m.group(2).strip()}", i + 1])
doc.set_toc(toc)
titel = re.search(r"Website-Check ([^\n]+)", doc[0].get_text())
autor = sys.argv[3] if len(sys.argv) > 3 else ""
doc.set_metadata({**doc.metadata, "title": titel.group(0).strip() if titel else "Website-Check", "author": autor})

doc.save(pfad + ".tmp", garbage=3, deflate=True)
doc.close()
import os
os.replace(pfad + ".tmp", pfad)
seiten = pymupdf.open(pfad).page_count
hinweis = ""
if erwartet and seiten != erwartet:
    hinweis = f"  ACHTUNG: {seiten} Seiten statt {erwartet}. Ein Kapitel läuft über, Inhaltsverzeichnis stimmt dann nicht."
print(f"Formular: {kaestchen} Kästchen, {datum} Datumsfelder, {links} Sprunglinks, {len(toc)} Lesezeichen, {seiten} Seiten.{hinweis}")
