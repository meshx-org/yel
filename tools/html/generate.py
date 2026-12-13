#!/usr/bin/env python3
"""Generates yel's HTML widget set, examples/widgets/html.yel (module html of yel:widgets), from
the WHATWG HTML Living Standard and WAI-ARIA: every element of HTML's index, each with its
attributes typed as the standard gives their values, the event handlers it defines, and the ARIA
role and aria-* attributes HTML lets every element have.

The sources, each pinned below:
- HTML: one commit of the standard (a commit snapshot: COMMIT), read from its index (§ Index:
  the elements, attributes and event handler content attributes tables), its void elements and
  its input type keywords; and its custom data attributes (§ 3.2.6.6), every element's data-*.
- ARIA: WAI-ARIA 1.2, the W3C Recommendation (a dated URL: ARIA), read from its states and
  properties (each aria-* attribute, typed by its value type) and its roles (role, of those
  neither abstract nor deprecated).
Nothing else goes in but CSS Shadow Parts' part and exportparts (EXTRA_GLOBALS), which any
element may have.

  tools/html/generate.py                     fetch both, write html.yel
  tools/html/generate.py --spec <file>       read a copy of the HTML snapshot instead (offline)
  tools/html/generate.py --aria <file>       read a copy of WAI-ARIA instead (offline)
  tools/html/generate.py --commit <sha>      another commit of the standard (update COMMIT too)
  tools/html/generate.py --check             write nothing: exit 1 when html.yel is not what
                                             would be written
  tools/html/generate.py --report            print what is left out, and why

Python 3, its standard library only.
"""

import argparse
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

# The commit of whatwg/html the file is generated from, and its date (both in the header).
COMMIT = "a3fea36bb0ae016b07c9acc9a99ba2224d4f3969"
COMMIT_DATE = "2026-12-12"
SNAPSHOT = "https://html.spec.whatwg.org/commit-snapshots/{commit}/"

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "examples/widgets/html.yel"
GRAMMAR = ROOT / "compiler/grammar.yel"

# The columns a line of yel takes, at most (as yelc fmt writes it).
LINE = 100

# WAI-ARIA, the version pinned (in the header): HTML lets every element have its role and its
# aria-* attributes (§ 3.2.8), which ARIA defines.
ARIA = "https://www.w3.org/TR/2023/REC-wai-aria-1.2-20230606/"
ARIA_VERSION = "WAI-ARIA 1.2 (W3C Recommendation, 2023-06-06)"

# An aria-* attribute's yel type, by ARIA's value type (one of keywords: its values, as its table
# of values has them; a list of tokens, IDs or text: a string).
ARIA_TYPES = {
    "integer": "s32",
    "number": "f64",
    "string": "string",
    "idref": "string",
    "idref_list": "string",
    "token_list": "string",
}
ARIA_KEYWORDS = ("true-false", "true-false-undefined", "tristate", "token")

# Attributes outside HTML and ARIA that any element may have: CSS Shadow Parts' part and
# exportparts (a list of names, and of name pairs).
EXTRA_GLOBALS = {"exportparts": "string", "part": "string"}

# What a handler is given, by the event (the host's event-payload's cases, yel:ui/events', those
# an event of HTML's carries; any other event gives the event-payload itself).
PAYLOADS = {
    **{e: "events.click-event" for e in (
        "click", "dblclick", "auxclick", "contextmenu", "mousedown", "mouseup", "mouseenter",
        "mouseleave", "mousemove", "mouseout", "mouseover",
    )},
    **{e: "events.key-event" for e in ("keydown", "keyup", "keypress")},
    **{e: "events.input-change" for e in ("input", "change")},
}
DEFAULT_PAYLOAD = "events.event-payload"

# What yel:ui adds to every element, the host's: what it gives when dragged and takes when
# something is dropped on it or pasted into it (yel:ui/content), what it is told of each, and of a
# transfer of its (yel:ui/transfers). What is dropped or pasted comes as on.receive, not as HTML's
# drop or paste.
HOST_FIELDS = [
    ("accepts", "content.accepts"),
    ("offers", "content.offer"),
]
HOST_EVENTS = [
    ("receive", "content.receive-event"),
    ("offered", "option<content.operation>"),
    ("transfer", "transfers.status"),
]


# ---- reading the standard's HTML


class Cell:
    """A table cell: its text, the <code>s in it (each its text and its link) and its links."""

    def __init__(self):
        self.text = []
        self.codes = []
        self.links = []

    def plain(self):
        return re.sub(r"\s+", " ", "".join(self.text)).strip()

    def __repr__(self):
        return f"Cell({self.plain()!r})"


class Tables(HTMLParser):
    """Each table of the document as rows of cells (the standard leaves out </tr>, </td>, </th>),
    the text of an MDN annotation in one left out."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []  # (attributes, caption, rows)
        self.stack = []  # tables open, innermost last
        self.skip = 0  # depth in an annotation (<div class="mdn-anno …">)
        self.code = None  # the <code> open: [text, link]
        self.caption = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if self.skip:
            if tag == "div":
                self.skip += 1
            return
        if tag == "div" and "mdn-anno" in (attrs.get("class") or ""):
            self.skip = 1
            return
        if tag == "table":
            self.stack.append((attrs, [], []))
        if not self.stack:
            return
        rows = self.stack[-1][2]
        if tag == "caption":
            self.caption = []
        elif tag == "tr":
            rows.append([])
        elif tag in ("td", "th") and rows:
            rows[-1].append(Cell())
        elif tag == "code":
            self.code = ["", None]
        elif tag == "a" and self.cell():
            href = attrs.get("href")
            self.cell().links.append(href)
            if self.code is not None and self.code[1] is None:
                self.code[1] = href

    def handle_endtag(self, tag):
        if self.skip:
            if tag == "div":
                self.skip -= 1
            return
        if tag == "table" and self.stack:
            attrs, caption, rows = self.stack.pop()
            self.tables.append((attrs, "".join(caption).strip(), rows))
        elif tag == "caption" and self.stack and self.caption is not None:
            self.stack[-1][1].extend(self.caption)
            self.caption = None
        elif tag == "code" and self.code is not None:
            if self.cell():
                self.cell().codes.append((self.code[0].strip(), self.code[1]))
            self.code = None

    def handle_data(self, data):
        if self.skip or not self.stack:
            return
        if self.caption is not None:
            self.caption.append(data)
            return
        if self.cell():
            self.cell().text.append(data)
        if self.code is not None:
            self.code[0] += data

    def cell(self):
        if not self.stack or not self.stack[-1][2] or not self.stack[-1][2][-1]:
            return None
        return self.stack[-1][2][-1][-1]


def table(tables, caption=None, id=None):
    for attrs, cap, rows in tables:
        if (caption and cap == caption) or (id and attrs.get("id") == id):
            # (the header row's cells are <th>s too: the rows after it)
            return [row for row in rows[1:] if row]
    raise SystemExit(f"generate: the standard has no table {caption or id}")


def section(document, start, end):
    """The document from the heading of that id to the next heading of its level."""
    at = document.find(f"<h2 id={start}")
    if at < 0:
        raise SystemExit(f"generate: the standard has no section {start}")
    to = document.find(end, at + 10)
    return document[at:to]


# ---- the standard's tables, read


def void_elements(document):
    """The standard's void elements (§ 13.1.2: "Void elements: area, base, …")."""
    at = document.find("<dfn id=void-elements")
    if at < 0:
        raise SystemExit("generate: the standard defines no void elements")
    # (its <dd>, up to the next kind's <dt>: the template element, raw text elements, …)
    end = document.find("<dt>", at)
    found = re.findall(r"<code[^>]*><a href=#the-([a-z0-9]+)-element>", document[at:end])
    if not found:
        raise SystemExit("generate: no void elements found")
    return set(found)


def input_types(tables):
    """input's type's keywords (§ 4.10.5: the table of input type keywords), in its order."""
    return [row[0].codes[0][0] for row in table(tables, id="attr-input-type-keywords")]


def keyword_list(text):
    """The keywords of an enumerated attribute's value (`"ltr"; "rtl"; "auto"`: each, the empty
    string as ""), or None: a value that is not one of a list."""
    text = text.rstrip("*").strip()
    items = [item.strip() for item in text.split(";")]
    # (a list may end in a ;)
    if len(items) > 1 and items[-1] == "":
        items.pop()
    keywords = []
    for item in items:
        quoted = re.fullmatch(r'"([^"]*)"', item)
        if quoted:
            keywords.append(quoted.group(1))
        elif item == "the empty string":
            keywords.append("")
        else:
            return None
    return keywords if len(keywords) > 1 or keywords[0] != "" else None


# (a number of one kind, in a range or not: "Valid non-negative integer between 0 and 8"; one
# that may also be a keyword, "… or "any"", is a string)
INTEGER = re.compile(r"Valid (non-negative )?integer( greater than zero| between \d+ and \d+)?")
FLOAT = re.compile(r"Valid floating-point number( greater than zero)?")


def value_type(cell, input_kinds):
    """An attribute's yel type, by its value in the standard's table of attributes."""
    text = cell.plain().rstrip("*").strip()
    if text.startswith("Boolean attribute"):
        return "bool"
    if INTEGER.fullmatch(text):
        return "s32"
    if FLOAT.fullmatch(text):
        return "f64"
    if text == "input type keyword":
        return union(input_kinds)
    keywords = keyword_list(text)
    if keywords is not None:
        return union(keywords)
    return "string"


def union(keywords):
    seen = []
    for keyword in keywords:
        if keyword not in seen:
            seen.append(keyword)
    return " | ".join(f'"{keyword}"' for keyword in seen)


def element_names(cell, known=None, qualified=False):
    """The HTML elements a cell names: its <code>s linked within the standard (MathML's math and
    SVG's svg link to theirs), each an element's name (of those known, when given). qualified: a
    cell of the table of attributes, each element linked to the attribute's definition for it;
    one linked to an element only qualifies another ("source (in picture)")."""
    names = []
    for text, link in cell.codes:
        if not link or not link.startswith("#") or not re.fullmatch(r"[a-z][a-z0-9]*", text):
            continue
        if qualified and re.fullmatch(r"#the-.*-element", link):
            continue
        if known is None or text in known:
            names.append(text)
    return names


class Spec:
    """What the standard says of its elements, their attributes and their events."""

    def __init__(self, document):
        index = section(document, "index", "<h2 ")
        parser = Tables()
        parser.feed(index)
        tables = parser.tables
        whole = Tables()
        whole.feed(document[document.find("id=attr-input-type-keywords") - 200:][:200_000])
        self.input_kinds = input_types(whole.tables)
        self.void = void_elements(document)
        self.left_out = []

        # (the elements: each row one, or several of one kind, h1 to h6)
        self.elements = {}
        for row in table(tables, caption="List of elements"):
            names = element_names(row[0])
            if not names:
                self.left_out.append(f"element {row[0].plain()}: not HTML's own (its own standard's)")
                continue
            for name in names:
                self.elements[name] = {
                    "about": row[1].plain(),
                    "children": row[4],
                    "attributes": [text for text, link in row[5].codes],
                    "interface": row[6].plain(),
                }

        # (the attributes: name, the elements it is of (or every element's) and its value)
        self.globals = {}
        self.attributes = {}  # (element, name) -> yel type
        for row in table(tables, id="attributes-1"):
            name = row[0].plain()
            kind = value_type(row[3], self.input_kinds)
            whose = row[1]
            if "HTML elements" in whose.plain():
                self.globals.setdefault(name, kind)
            for element in element_names(whose, self.elements, qualified=True):
                self.attributes[(element, name)] = kind
            # (one of no element of the standard: told)
            if (
                not element_names(whose, self.elements, qualified=True)
                and "HTML elements" not in whose.plain()
                and name not in self.globals
            ):
                self.left_out.append(f"attribute {name} of {whose.plain()}: not of an HTML element")

        # (the event handlers: every element's, and body's, the Window's)
        self.events = []  # every element's
        self.element_events = {}  # element -> its own
        for row in table(tables, id="ix-event-handlers"):
            attribute = row[0].plain()
            if not attribute.startswith("on"):
                continue
            event = attribute[2:]
            if "HTML elements" in row[1].plain():
                self.events.append(event)
            for element in element_names(row[1], self.elements, qualified=True):
                self.element_events.setdefault(element, []).append(event)
        # (one every element has, as § 8.1.8.2 defines it, the index leaves out: onabort; the
        # webkit-prefixed, legacy names of others, left out)
        for whose, attribute in re.findall(r"<dfn data-dfn-for=([^ >]+) id=handler-(on[a-z]+) ", document):
            event = attribute[2:]
            if "HTMLElement" not in whose.split(",") or event in self.events:
                continue
            if event.startswith("webkit"):
                self.left_out.append(f"event handler {attribute}: a legacy name")
                continue
            self.left_out.append(f"event handler {attribute}: not in the index's table; taken")
            self.events.append(event)

    def parts(self, element):
        """What an element holds, when the standard names its children one by one (and the
        script-supporting elements): those, by name; else None, anything (a content category,
        text or transparent)."""
        cell = self.elements[element]["children"]
        text = cell.plain()
        if text in ("empty", ""):
            return None
        named = element_names(cell, self.elements)
        # (anything else in the cell than elements and the script-supporting ones: a category)
        rest = text
        for name in named:
            rest = re.sub(rf"\b{name}\b", "", rest, count=1)
        rest = rest.replace("script-supporting elements", "")
        if re.sub(r"[\s;,*†]|\bor\b|\band\b|\bzero\b|\bmore\b|\bone\b", "", rest):
            return None
        held = list(named)
        if "script-supporting elements" in text:
            held += ["script", "template"]
        out = []
        for name in held:
            if name in self.elements and name not in out:
                out.append(name)
        return out or None


class Aria:
    """What WAI-ARIA says of its attributes (each state and property: aria-*) and its roles."""

    def __init__(self, document):
        self.attributes = {}  # aria-name -> yel type
        self.roles = []
        self.left_out = []
        # (each <section> of the document up to the next one: a role's, a state's, a property's)
        starts = [m.start() for m in re.finditer(r'<section class="', document)] + [len(document)]
        for at, end in zip(starts, starts[1:]):
            chunk = document[at:end]
            head = re.match(r'<section class="([^"]*)" id="([^"]*)"', chunk)
            if not head:
                continue
            classes, name = head.group(1).split(), head.group(2)
            # (one deprecated says so first: "[Deprecated in ARIA 1.1] Indicates …")
            deprecated = "deprecated" in classes or re.search(r"\[Deprecated in ARIA [\d.]+\]", chunk[:4000])
            if ("state" in classes or "property" in classes) and name.startswith("aria-"):
                if deprecated:
                    self.left_out.append(f"attribute {name}: deprecated in ARIA")
                    continue
                self.attributes[name] = self.value_type(name, chunk)
            elif "role" in classes:
                if re.search(r'class="role-abstract">\s*True', chunk):
                    continue
                if deprecated:
                    self.left_out.append(f"role {name}: deprecated in ARIA")
                    continue
                self.roles.append(name)
        if not self.attributes or not self.roles:
            raise SystemExit("generate: no ARIA states, properties or roles found")

    def value_type(self, name, chunk):
        found = re.search(r'class="(?:state|property)-value"[^>]*>\s*<a href="#valuetype_([a-z_-]+)"', chunk)
        if not found:
            raise SystemExit(f"generate: ARIA's {name} has no value type")
        kind = found.group(1)
        if kind in ARIA_TYPES:
            if kind == "token_list":
                self.left_out.append(f"attribute {name}: a list of tokens; a string")
            return ARIA_TYPES[kind]
        if kind not in ARIA_KEYWORDS:
            raise SystemExit(f"generate: ARIA's {name} is of a value type not known: {kind}")
        values = []
        for cell in re.findall(r'<th class="value-name"[^>]*>(.*?)</th>', chunk, re.S):
            # ("false (default):": the value alone)
            text = re.sub(r"<[^>]+>", "", cell).replace("(default)", "").strip().rstrip(":").strip()
            values.append(text)
        if not values:
            raise SystemExit(f"generate: ARIA's {name} has no values")
        return union(values)


# ---- writing yel


def keywords():
    """yel's keywords (grammar.yel's is-keyword): an attribute of one is written %name."""
    source = GRAMMAR.read_text(encoding="utf-8")
    body = re.search(r"is-keyword: func\(word: string\) -> bool \{(.*?)\n    \}", source, re.S)
    if not body:
        raise SystemExit("generate: no is-keyword in compiler/grammar.yel")
    return set(re.findall(r'word == "([a-z]+)"', body.group(1)))


def yel_name(name, reserved):
    return f"%{name}" if name in reserved else name


def field_lines(fields, reserved):
    return [f"{yel_name(name, reserved)}: {kind};" for name, kind in fields]


def event_lines(events):
    return [f"on.{event}: func({PAYLOADS.get(event, DEFAULT_PAYLOAD)});" for event in events]


def comment(text, indent="    "):
    """A comment of that text, broken at LINE columns."""
    words = text.split()
    lines = []
    line = indent + "//"
    for word in words:
        if len(line) + 1 + len(word) > LINE and line != indent + "//":
            lines.append(line)
            line = indent + "//"
        line += " " + word
    lines.append(line)
    return lines


def widget(name, spec, own, events, parts, reserved):
    lines = comment(f"{name}: {spec.elements[name]['about']} ({spec.elements[name]['interface']})")
    if name in spec.void:
        container = ""
    elif parts:
        container = f"@(container({', '.join(parts)})) "
    else:
        container = "@(container) "
    head = f"    {container}widget {name}: HTMLElement"
    # (a line longer than yel's 100 columns, its parts one to a line: as yelc fmt writes it)
    if len(head) + 2 > LINE and parts:
        inner = f"        container({', '.join(parts)},)"
        if len(inner) > LINE:
            inner = "\n".join(["        container("] + [f"            {part}," for part in parts] + ["        )"])
        head = "\n".join(["    @(", inner, f"    ) widget {name}: HTMLElement"])
    body = field_lines(own, reserved) + event_lines(events)
    if not body:
        lines.append(f"{head} {{}}")
    else:
        lines.append(f"{head} {{")
        lines += [f"        {line}" for line in body]
        lines.append("    }")
    return "\n".join(lines)


def generate(spec, aria, commit, date):
    reserved = keywords()
    aria_fields = [("role", union(aria.roles))] + sorted(aria.attributes.items())
    # (every element's: HTML's global attributes, CSS Shadow Parts' and ARIA's)
    global_fields = dict(spec.globals)
    global_fields.update(EXTRA_GLOBALS)
    global_fields.update(aria_fields)
    inner = lambda lines: [f"        {line}" for line in lines]
    base = (
        ["    // the global attributes, every element's, and the events of every element: their base,",
         "    // drawn by none",
         "    @(base) widget HTMLElement {"]
        + inner(field_lines(sorted(spec.globals.items()), reserved))
        + inner(["// custom data attributes: any name after data-, lowercase", "data-*: string;"])
        + inner(["// CSS Shadow Parts'"] + field_lines(sorted(EXTRA_GLOBALS.items()), reserved))
        + inner([f"// {ARIA_VERSION.split(' (')[0]}'s role and its states and properties"] + field_lines(aria_fields, reserved))
        + inner(event_lines(sorted(set(spec.events))))
        + inner(["// yel:ui's: what is dragged from it and dropped on it, and its transfers"]
                + field_lines(HOST_FIELDS, reserved)
                + [f"on.{event}: func({payload});" for event, payload in HOST_EVENTS])
        + ["    }"]
    )
    widgets = ["\n".join(base)]
    for name in sorted(spec.elements):
        element = spec.elements[name]
        own = []
        handlers = {f"on{event}" for event in spec.element_events.get(name, [])}
        # (its attributes: the table of elements', and the table of attributes' rows that name
        # it; one in one table only told)
        listed = set(element["attributes"]) - {"globals"} - handlers - set(global_fields)
        rows = {a for (whose, a) in spec.attributes if whose == name} - set(global_fields)
        for attribute in sorted(listed ^ rows):
            table = "elements" if attribute in listed else "attributes"
            spec.left_out.append(f"attribute {attribute} of {name}: only in the table of {table}; taken")
        for attribute in sorted(listed | rows):
            # (a global one is HTMLElement's; an event handler's, an event: on.name)
            if attribute in global_fields or attribute == "globals" or attribute in handlers:
                continue
            kind = spec.attributes.get((name, attribute))
            if kind is None:
                spec.left_out.append(f"attribute {attribute} of {name}: no row in the table of attributes; a string")
                kind = "string"
            own.append((attribute, kind))
        events = sorted(set(spec.element_events.get(name, [])) - set(spec.events))
        widgets.append(widget(name, spec, own, events, spec.parts(name), reserved))
    header = f"""// GENERATED by tools/html/generate.py from the WHATWG HTML Living Standard, commit
// {commit[:12]}{f" ({date})" if date else ""}, and {ARIA_VERSION}: do not edit.
// HTML's elements, each a widget (from "yel:widgets" include html;): its attributes, typed as the
// standard gives their values (a boolean attribute bool, an integer s32, a floating-point number
// f64, an enumerated one its keywords, the rest a string), and the events it defines, each given
// what the host's event-payload (yel:ui/events) has for it; those every element has (with data-*,
// ARIA's role and aria-*, typed by their value types, and yel:ui's content and transfers)
// declared once, by HTMLElement. @(container): one that is no void element; its parts, when the
// standard names its children one by one.

package yel:widgets@0.1.0;

from "yel:ui" include content, dom, events, transfers;

// HTML's elements, as the standard has them: a page of them is an HTML app. A trusted host draws
// them all; the sandboxed one (meshx-shell's) only yel-protocol's tag specs, with yel-host's
// allowlist's attributes
module html {{
"""
    return header + "\n\n".join(widgets) + "\n}\n"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "yel-html-generator"})
    with urllib.request.urlopen(request) as response:
        return response.read().decode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--spec", help="a copy of the snapshot, read instead of fetching it")
    parser.add_argument("--aria", help="a copy of WAI-ARIA, read instead of fetching it")
    parser.add_argument("--commit", default=COMMIT, help="the commit of whatwg/html")
    parser.add_argument("--date", default=None, help="that commit's date (the header's)")
    parser.add_argument("--out", default=str(OUTPUT), help="where to write it")
    parser.add_argument("--check", action="store_true", help="exit 1 when the file is stale")
    parser.add_argument("--report", action="store_true", help="print what is left out")
    args = parser.parse_args()
    read = lambda given, url: Path(given).read_text(encoding="utf-8") if given else fetch(url)
    document = read(args.spec, SNAPSHOT.format(commit=args.commit))
    date = args.date or (COMMIT_DATE if args.commit == COMMIT else "")
    spec = Spec(document)
    aria = Aria(read(args.aria, ARIA))
    text = generate(spec, aria, args.commit, date)
    if args.report:
        for line in spec.left_out + aria.left_out:
            print(line)
    out = Path(args.out)
    if args.check:
        if not out.exists() or out.read_text(encoding="utf-8") != text:
            print(f"stale: {out}", file=sys.stderr)
            sys.exit(1)
        return
    out.write_text(text, encoding="utf-8")
    print(f"wrote {out}: {len(spec.elements)} elements, {len(aria.attributes)} aria-* attributes, {len(aria.roles)} roles")


if __name__ == "__main__":
    main()
