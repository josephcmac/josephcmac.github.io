#!/usr/bin/env python3
"""Build the static lecture pages and course indexes from blog/lectures/.

Requires Python 3 and Pandoc 3. Run from the repository root:
    python3 tools/build-lecture-pages.py --pandoc pandoc
Then run node tools/version-marks.mjs. The Markdown files remain the sources.
"""
import argparse
import html
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
LECTURES = ROOT / "blog/lectures"
BASE = "https://josephcmac.github.io"
COURSE = ROOT / "blog/statistics-in-the-age-of-ai.html"

# Part titles and interface text are localised. The scripts themselves are in English.
LOCALES = {'en': (['The Terrain', 'How the Work Is Done', 'Design', 'Analysis', 'The Practice', 'The Program'],
        'Part',
        'Lecture',
        'Guide',
        '(in construction)',
        'Lecture scripts are in construction and will be written in English.',
        'A six-part course on statistical reasoning, study design, analysis and professional practice.'),
 'pt': (['O Terreno', 'Como se Faz o Trabalho', 'Planeamento', 'Análise', 'A Prática', 'O Programa'],
        'Parte',
        'Aula',
        'Guia',
        '(in construction)',
        'Os guiões das aulas estão em construção e serão escritos em inglês.',
        'Um curso em seis partes sobre raciocínio estatístico, planeamento de estudos, análise e prática '
        'profissional.'),
 'fr': (['Le terrain', 'Comment le travail se fait', 'Conception', 'Analyse', 'La pratique', 'Le programme'],
        'Partie',
        'Leçon',
        'Guide',
        '(in construction)',
        'Les scripts des leçons sont en cours de rédaction et seront en anglais.',
        'Un cours en six parties sur le raisonnement statistique, les plans d’études, l’analyse et la '
        'pratique professionnelle.'),
 'es': (['El terreno', 'Cómo se hace el trabajo', 'Diseño', 'Análisis', 'La práctica', 'El programa'],
        'Parte',
        'Lección',
        'Guía',
        '(in construction)',
        'Los guiones están en construcción y se escribirán en inglés.',
        'Un curso en seis partes sobre razonamiento estadístico, diseño de estudios, análisis y práctica '
        'profesional.'),
 'it': (['Il terreno', 'Come si svolge il lavoro', 'Progettazione', 'Analisi', 'La pratica', 'Il programma'],
        'Parte',
        'Lezione',
        'Guida',
        '(in construction)',
        'I testi delle lezioni sono in preparazione e saranno scritti in inglese.',
        'Un corso in sei parti sul ragionamento statistico, la progettazione degli studi, l’analisi e la '
        'pratica professionale.'),
 'de': (['Das Terrain', 'Wie die Arbeit abläuft', 'Versuchsplanung', 'Analyse', 'Die Praxis', 'Das Programm'],
        'Teil',
        'Lektion',
        'Leitfaden',
        '(in construction)',
        'Die Lektionsskripte sind in Arbeit und werden auf Englisch verfasst.',
        'Ein Kurs in sechs Teilen über statistisches Denken, Studienplanung, Analyse und Berufspraxis.'),
 'he': (['השטח', 'כיצד העבודה נעשית', 'תכנון', 'ניתוח', 'העבודה המקצועית', 'התוכנית'],
        'חלק',
        'שיעור',
        'מדריך',
        '(in construction)',
        'תסריטי השיעורים בהכנה וייכתבו באנגלית.',
        'קורס בשישה חלקים על חשיבה סטטיסטית, תכנון מחקרים, ניתוח ועבודה מקצועית.'),
 'ar': (['المجال', 'كيف يُنجز العمل', 'التصميم', 'التحليل', 'الممارسة', 'البرنامج'],
        'الجزء',
        'المحاضرة',
        'الدليل',
        '(in construction)',
        'نصوص المحاضرات قيد الإنشاء وستُكتب باللغة الإنجليزية.',
        'دورة من ستة أجزاء عن التفكير الإحصائي وتصميم الدراسات والتحليل والممارسة المهنية.'),
 'zh': (['领域概览', '工作如何进行', '设计', '分析', '专业实践', '学习计划'],
        '部分',
        '讲',
        '指南',
        '(in construction)',
        '讲稿正在编写，将使用英语。',
        '课程分为六部分，涵盖统计推理、研究设计、分析和专业实践。'),
 'ja': (['全体像', '仕事の進め方', '設計', '分析', '実務', '学習計画'],
        '部',
        '講',
        'ガイド',
        '(in construction)',
        '講義原稿は準備中で、英語で執筆されます。',
        '統計的推論、研究設計、分析、専門実務を扱う全6部の講座です。')}
LANGS = {"en": "en-GB", "pt": "pt-PT", "fr": "fr-FR", "es": "es-ES", "it": "it-IT", "de": "de-DE", "he": "he-IL", "ar": "ar", "zh": "zh-CN", "ja": "ja-JP"}
ROMAN = ["I", "II", "III", "IV", "V", "VI"]


def read_index():
    parts = []
    for line in (LECTURES / "README.md").read_text().splitlines():
        if re.match(r"^### Part [IVX]+\.", line):
            parts.append([])
        match = re.match(r"^\| (\d+) \| \[(.+?)\]\(([^)]+\.md)\) \| (.+?) \|$", line)
        if match:
            number, title, filename, chapter = match.groups()
            parts[-1].append((int(number), title, filename, chapter))
    assert len(parts) == 6 and [row[0] for part in parts for row in part] == list(range(1, 47))
    return parts


def page_name(filename):
    return str(Path(filename).with_suffix(".html"))


def course_name(code):
    return "statistics-in-the-age-of-ai" + ("" if code == "en" else "." + code) + ".html"


def replace_summary(page, summary):
    match = re.search(r'<meta name="description" content="([^"]*)">', page)
    old = match.group(1)
    return page.replace(old, html.escape(summary, quote=True))


def is_pending(filename):
    return bool(re.search(r"(?m)^TODO\s*$", (LECTURES / filename).read_text()))

def update_course_pages(parts):
    for code in ["en"]:
        titles, part_label, lecture_label, guide, construction, note, summary = LOCALES[code]
        path = ROOT / "blog" / course_name(code)
        page = replace_summary(path.read_text(), summary)
        page = re.sub(r'                    <aside class="disclaimer-box" role="note">.*?</aside>\n', '', page, count=1, flags=re.S)
        nav = ['                <nav class="section course-outline" aria-labelledby="outline-heading">', '                    <h2 class="section-title" id="outline-heading">' + re.search(r'<h2 class="section-title" id="outline-heading">(.*?)</h2>', page).group(1) + '</h2>', '                    <div class="section-body prose">', '                        <ol>']
        for i, title in enumerate(titles, 1):
            heading = f"{part_label} {ROMAN[i-1]} · {title}"
            nav.append(f'                            <li><a href="#part-{i}">{html.escape(heading)}</a></li>')
        nav += ['                        </ol>', '                    </div>', '                </nav>']
        for i, rows in enumerate(parts, 1):
            heading = f"{part_label} {ROMAN[i-1]} · {titles[i-1]}"
            nav += ['', f'                <section class="section" id="part-{i}" aria-labelledby="part-{i}-heading">',
                    f'                    <h2 class="section-title" id="part-{i}-heading">{html.escape(heading)}</h2>',
                    '                    <div class="section-body prose">',
                    '                        <ol class="record-list course-lectures" role="list">']
            for number, title, filename, chapter in rows:
                label = html.escape(f"{lecture_label} {number}")
                status = f' <span class="text" lang="en-GB">{html.escape(construction)}</span>' if is_pending(filename) else ''
                nav.append(f'                            <li id="lecture-{number}"><strong>{label}</strong> · <a href="lectures/{page_name(filename)}" lang="en-GB" dir="ltr">{html.escape(title)}</a>{status}</li>')
            nav += ['                        </ol>', '                    </div>', '                </section>']
        replacement = "\n".join(nav) + "\n\n"
        page, count = re.subn(r'                <nav class="section course-outline".*?(?=                <nav class="article-footer-nav")', lambda _: replacement, page, count=1, flags=re.S)
        assert count == 1, path
        path.write_text(page)



def update_homepage():
    index = ROOT / "index.html"
    page = index.read_text()
    page, count = re.subn(
        r'(<p class="record-summary" data-i18n="blog.summary4">).*?(</p>)',
        lambda m: m[1] + "\n                                " + html.escape(LOCALES["en"][6]) + "\n                            " + m[2],
        page, count=1, flags=re.S,
    )
    assert count == 1
    index.write_text(page)
    messages = ROOT / "assets/js/messages.js"
    text = messages.read_text()
    for code, language in LANGS.items():
        if code == "en":
            continue
        start = text.index("    '" + language + "': {")
        end = text.index("\n    },", start)
        block = text[start:end]
        block, count = re.subn(
            r"(?m)^(        'blog.summary4': ).*,$",
            lambda m: m[1] + json.dumps(LOCALES[code][6], ensure_ascii=False) + ",",
            block, count=1,
        )
        assert count == 1, code
        text = text[:start] + block + text[end:]
    messages.write_text(text)


def render_lectures(parts, pandoc):
    rows = [row for part in parts for row in part]
    template = COURSE.read_text()
    shell = template[template.index('    <a href="#main-content"'):template.index('        <main id="main-content"')]
    # Lecture pages have a fixed English language and no language selector.
    shell = re.sub(
        r'                    <div class="setting is-pending" id="language-picker">.*?                    </div>\n',
        '                    <span class="lecture-language">English</span>\n',
        shell, flags=re.S,
    )
    shell = shell.replace('"../', '"../../')
    footer = template[template.index('        <footer class="site-footer">'):template.index('</body>')].replace('"../', '"../../')
    for number, title, filename, chapter in rows:
        source = (LECTURES / filename).read_text()
        heading, source = source.split('\n', 1)
        full_title = re.sub(r'^# Lecture \d+\. ', '', heading)
        body = subprocess.run([pandoc, "--from=gfm", "--to=html5", "--syntax-highlighting=none", "--wrap=none"], input=source, text=True, capture_output=True, check=True).stdout
        body = re.sub(r'<h2 id="script">Script</h2>\s*', '', body, count=1)
        body = re.sub(r'href="([^":#]+)\.md(#[^"]*)?"', lambda m: 'href="' + m[1] + '.html' + (m[2] or '') + '"', body)
        body = body.replace("<table>", '<table class="data-table">')
        body = re.sub(r'(<table(?:\s[^>]*)?>.*?</table>)', r'<div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table">\1</div>', body, flags=re.S)
        sections = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body)
        section_nav = " · ".join(f'<a href="#{anchor}">{label}</a>' for anchor, label in sections)
        part_number = next(i for i, part in enumerate(parts) if any(row[0] == number for row in part))
        links = [f'<a href="../statistics-in-the-age-of-ai.html">← Course outline</a>']
        if number > 1:
            links.append(f'<a href="{page_name(rows[number-2][2])}">← Lecture {number-1}</a>')
        if number < len(rows):
            links.append(f'<a href="{page_name(rows[number][2])}">Lecture {number+1} →</a>')
        nav = "\n                    ".join(links)
        status = "In construction" if is_pending(filename) else "Lecture script"
        section_nav = f'<nav class="lecture-sections" aria-label="On this page">{section_nav}</nav>' if len(sections) > 1 else ''
        url = f"{BASE}/blog/lectures/{page_name(filename)}"
        safe_title = html.escape(full_title)
        schema = json.dumps({"@context":"https://schema.org", "@type":"LearningResource", "name":full_title, "inLanguage":"en-GB", "url":url, "learningResourceType":"Lecture script"}, ensure_ascii=False, indent=4)
        page = f'''<!DOCTYPE html>
<html lang="en-GB">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Lecture {number}. {safe_title} | José Manuel Rodríguez Caballero</title>
    <meta name="description" content="Lecture {number} of Statistics in the Age of AI.">
    <link rel="canonical" href="{url}">
    <link rel="icon" href="../../assets/images/favicon.png" type="image/png" sizes="96x96">
    <meta name="theme-color" content="#ffffff">
    <script src="../../assets/js/lecture-theme.js"></script>
    <link rel="preload" href="../../assets/fonts/headline-bold.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="../../assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="../../assets/css/style.css">
    <link rel="stylesheet" href="../../assets/css/blog.css">
    <link rel="stylesheet" href="../../assets/css/course.css">
    <script type="application/ld+json">
{schema}
    </script>
</head>
<body>
{shell}        <main id="main-content" class="content-container" tabindex="-1">
            <article>
                <nav class="article-breadcrumb" aria-label="Breadcrumb">
                    <a href="../statistics-in-the-age-of-ai.html">← Course outline</a>
                </nav>
                <header class="article-header">
                    <h1>Lecture {number}. {safe_title}</h1>
                    <p class="article-meta">
                        <span>Part {ROMAN[part_number]} · {html.escape(LOCALES["en"][0][part_number])}</span>
                        <span>{status}</span>
                    </p>

                </header>
                {section_nav}
                <div class="prose lecture-prose">
{body}                </div>
                <nav class="article-footer-nav" aria-label="Lecture navigation">
                    {nav}
                </nav>
            </article>
        </main>

{footer}</body>
</html>
'''
        (LECTURES / page_name(filename)).write_text(page)


def update_sitemap(parts):
    path = ROOT / "sitemap.xml"
    sitemap = path.read_text()
    sitemap = re.sub(r'  <url>\s*<loc>https://josephcmac\.github\.io/blog/lectures/\d+[^<]*</loc>.*?</url>\n', '', sitemap, flags=re.S)
    entries = []
    for part in parts:
        for _, _, filename, _ in part:
            entries.append(f"  <url>\n    <loc>{BASE}/blog/lectures/{page_name(filename)}</loc>\n  </url>\n")
    path.write_text(sitemap.replace("</urlset>", "".join(entries) + "</urlset>"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pandoc", default="pandoc", help="Pandoc executable")
    args = parser.parse_args()
    parts = read_index()
    render_lectures(parts, args.pandoc)
    update_course_pages(parts)
    update_homepage()
    update_sitemap(parts)
    print("Built 46 lecture pages and updated the English course index and sitemap.")


if __name__ == "__main__":
    main()
