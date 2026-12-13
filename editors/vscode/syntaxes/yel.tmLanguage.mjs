// yel2's TextMate grammar (VS Code's highlighting), written out as yel.tmLanguage.json beside it:
//
//   node editors/vscode/syntaxes/yel.tmLanguage.mjs    (npm run grammar)
//
// VS Code does not use the Tree-sitter grammar (editors/tree-sitter-yel), so this one follows it by
// regular expressions: comments, strings (their {expr} interpolations, a C template's only before
// a name or a "("), chars, regex literals (where a value starts), numbers, keywords (a contextual
// one a name where it is one: module: func, x.type, type: string), declarations' names, the types
// of what declares one (parameters, fields, lets, results, casts, generics' arguments), views' tags,
// attributes and handlers. A name written in capitals is a constant's. Views are read as the
// compiler reads them: a view's (or a widget's) fields (name: T = value;), then its element, whose
// items are attributes (name: value, style.x: v, on.event: { … }), text, elements, if and for.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// a name: kebab-case, %name a keyword's word as a name (%in)
const ID = String.raw`%?[A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*`;
// where a name starts (not inside one, not a member's after a dot) and where it ends (total-count is
// one name: the - of a name's next part is its own)
const START = String.raw`(?<![\w%.])`;
const END = String.raw`(?![\w]|-\w)`;
const word = (words) => `${START}(?:${words.join("|")})${END}`;
// not a name's (module: func, type: string) nor a call's or a case's (from(…), yield(x))
const NOT_NAMED = String.raw`(?!\s*:(?!:)|\()`;

// the keywords a regex may follow (a lookbehind's alternatives, each of one length)
const REGEX_AFTER = ["return", "in", "if", "else", "match", "wait", "start", "yield", "is", "as", "let"]
  .map((keyword) => String.raw`\b${keyword}\s`)
  .join("|");

const PRIMITIVES = ["bool", "s8", "s16", "s32", "s64", "u8", "u16", "u32", "u64", "f32", "f64", "char", "string"];
// the types that take arguments (compiler/grammar.yel's type-args): no other name takes a <
const BUILTIN_GENERICS = ["list", "map", "set", "option", "result", "tuple", "stream", "future", "seq", "writer"];

const grammar = {
  $schema: "https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json",
  name: "Yel",
  scopeName: "source.yel",
  fileTypes: ["yel"],
  patterns: [{ include: "#code" }],
  repository: {
    code: {
      patterns: [
        { include: "#comment" },
        { include: "#attribute" },
        { include: "#literal" },
        { include: "#package" },
        { include: "#include" },
        { include: "#function-declaration" },
        { include: "#record-declaration" },
        { include: "#variant-declaration" },
        { include: "#enum-declaration" },
        { include: "#type-alias" },
        { include: "#const-declaration" },
        { include: "#let-typed" },
        { include: "#module-declaration" },
        { include: "#view-declaration" },
        { include: "#widget-declaration" },
        { include: "#result-type" },
        { include: "#cast" },
        { include: "#keyword" },
        { include: "#generic" },
        { include: "#name" },
        { include: "#operator" },
        { include: "#punctuation" },
      ],
    },

    comment: {
      match: "(//).*$",
      name: "comment.line.double-slash.yel",
      captures: { 1: { name: "punctuation.definition.comment.yel" } },
    },

    // @(private), @(private="file"), @c(name = "...", gives = "s"), @(container(Tab, Row))
    attribute: {
      begin: String.raw`(@)(${ID})?(\()`,
      beginCaptures: {
        // (as Odin's grammar has them: the @ a keyword's, the names in it attributes')
        1: { name: "keyword.control.attribute.yel" },
        2: { name: "entity.other.attribute-name.yel" },
        3: { name: "punctuation.definition.attribute.begin.yel" },
      },
      end: String.raw`\)`,
      endCaptures: { 0: { name: "punctuation.definition.attribute.end.yel" } },
      name: "meta.attribute.yel",
      patterns: [
        { include: "#comment" },
        // its strings are C's, as written: no interpolation
        { match: String.raw`"(?:[^"\\]|\\.)*"`, name: "string.quoted.double.yel" },
        { include: "#number" },
        { include: "#boolean" },
        { begin: String.raw`\(`, end: String.raw`\)`, patterns: [{ include: "#attribute-name" }, { include: "#punctuation" }] },
        { include: "#attribute-name" },
        { include: "#operator" },
        { include: "#punctuation" },
      ],
    },
    "attribute-name": { match: ID, name: "entity.other.attribute-name.yel" },
    literal: {
      patterns: [
        { include: "#multiline-string" },
        { include: "#c-string" },
        { include: "#string" },
        { include: "#char" },
        { include: "#regex" },
        { include: "#directive" },
        { include: "#tuple-index" },
        { include: "#number" },
        { include: "#boolean" },
      ],
    },

    escape: { match: String.raw`\\(?:u\{[0-9a-fA-F]+\}|.)`, name: "constant.character.escape.yel" },

    // {expr}, {x:>8}: an expression, a format after its colon
    interpolation: {
      begin: String.raw`\{`,
      beginCaptures: { 0: { name: "punctuation.section.interpolation.begin.yel" } },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.interpolation.end.yel" } },
      contentName: "meta.embedded.line.yel",
      patterns: [
        { match: String.raw`(:)([^{}:"\n]*)(?=\})`, captures: { 1: { name: "punctuation.separator.format.yel" }, 2: { name: "constant.other.format-spec.yel" } } },
        { include: "#braces" },
        { include: "#code" },
      ],
    },
    // a closure's or a record's braces in an interpolation: its } not the interpolation's
    braces: {
      begin: String.raw`\{`,
      beginCaptures: { 0: { name: "punctuation.section.braces.begin.yel" } },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      patterns: [{ include: "#braces" }, { include: "#code" }],
    },

    // a string, {expr} interpolated (its line breaks are text: "a\nb" may be written over two lines)
    string: {
      begin: '"',
      beginCaptures: { 0: { name: "punctuation.definition.string.begin.yel" } },
      end: '"',
      endCaptures: { 0: { name: "punctuation.definition.string.end.yel" } },
      name: "string.quoted.double.yel",
      patterns: [{ include: "#escape" }, { include: "#interpolation" }],
    },

    // """...""": lines of text
    "multiline-string": {
      begin: '"""',
      beginCaptures: { 0: { name: "punctuation.definition.string.begin.yel" } },
      end: '"""',
      endCaptures: { 0: { name: "punctuation.definition.string.end.yel" } },
      name: "string.quoted.triple.yel",
      patterns: [{ include: "#escape" }, { include: "#interpolation" }],
    },

    // c"...": C's text, a { an interpolation's only before a name or a "(" (lines of it too)
    "c-string": {
      begin: 'c"',
      beginCaptures: { 0: { name: "punctuation.definition.string.begin.yel" } },
      end: '"',
      endCaptures: { 0: { name: "punctuation.definition.string.end.yel" } },
      name: "string.quoted.double.c.yel",
      patterns: [{ include: "#escape" }, { begin: String.raw`\{(?=[A-Za-z_(])`, end: String.raw`\}`, beginCaptures: { 0: { name: "punctuation.section.interpolation.begin.yel" } }, endCaptures: { 0: { name: "punctuation.section.interpolation.end.yel" } }, contentName: "meta.embedded.line.yel", patterns: [{ include: "#braces" }, { include: "#code" }] }],
    },

    char: {
      match: String.raw`'(?:\\u\{[0-9a-fA-F]+\}|\\[^\n]|[^'\\\n])'`,
      name: "string.quoted.single.char.yel",
    },

    // /pattern/flags where a value starts, as yelc's lexer has it: after an operator or an opening
    // bracket, a keyword that a value follows (return, if, match, wait, …), or a line's start;
    // elsewhere (after a name, a number, a string, a closing bracket) a / divides
    regex: {
      match: String.raw`(?<=[=(,:\[{!&|;<>+*%^-]|[=(,:\[{!&|;<>+*%^-]\s|=>|=>\s|${REGEX_AFTER}|^)(/)((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\[\n])+)(/)([A-Za-z]*)`,
      captures: {
        1: { name: "punctuation.definition.string.begin.yel" },
        2: { name: "string.regexp.yel" },
        3: { name: "punctuation.definition.string.end.yel" },
        4: { name: "keyword.other.regex-flags.yel" },
      },
      name: "string.regexp.yel",
    },

    // #file, #line, #caller-location, #children
    directive: { match: String.raw`#[a-zA-Z][a-zA-Z0-9_-]*`, name: "support.constant.directive.yel" },

    number: {
      match: String.raw`(?<![\w])(?:0x[0-9a-fA-F_]+|0o[0-7_]+|0b[01_]+|[0-9][0-9_]*(?:\.[0-9][0-9_]*)?(?:[eE][+-]?[0-9]+)?)(?![\w])`,
      name: "constant.numeric.yel",
    },

    // t.0, (a, b).1: a tuple's field, after a name's or a bracket's dot (t.0.1 is two fields)
    "tuple-index": { match: String.raw`(?<=[\w)\]]\.)[0-9]+(?![\w])`, name: "constant.numeric.yel" },

    boolean: { match: word(["true", "false"]), name: "constant.language.boolean.yel" },

    // package ns:name@1.0.0;
    package: {
      match: String.raw`${START}(package)\s+([a-z][a-z0-9-]*:[a-z][a-z0-9-]*(?:@[0-9][0-9A-Za-z.+-]*)?)`,
      captures: { 1: { name: "keyword.other.package.yel" }, 2: { name: "entity.name.namespace.yel" } },
    },

    // from "yel:ui" include dom, json as j;
    include: {
      begin: String.raw`${START}(from)(?=\s*")`,
      beginCaptures: { 1: { name: "keyword.other.import.yel" } },
      end: ";",
      endCaptures: { 0: { name: "punctuation.terminator.yel" } },
      patterns: [
        { include: "#comment" },
        { include: "#string" },
        { match: word(["include", "as"]), name: "keyword.other.import.yel" },
        { match: ID, name: "entity.name.namespace.yel" },
        { include: "#punctuation" },
      ],
    },

    // name: async extern func<T>(parameters): a func's name and its parameters (its result is
    // #result-type's, its body the code's)
    "function-declaration": {
      begin: String.raw`${START}(${ID})\s*(:)\s*((?:(?:async|extern)\s+)*)(func)${END}\s*(?:(<)([^>]*)(>))?\s*(\()`,
      beginCaptures: {
        1: { name: "entity.name.function.yel" },
        2: { name: "punctuation.separator.colon.yel" },
        3: { name: "storage.modifier.yel" },
        4: { name: "storage.type.function.yel" },
        5: { name: "punctuation.definition.typeparameters.begin.yel" },
        6: { patterns: [{ match: ID, name: "entity.name.type.parameter.yel" }, { include: "#punctuation" }] },
        7: { name: "punctuation.definition.typeparameters.end.yel" },
        8: { name: "punctuation.definition.parameters.begin.yel" },
      },
      end: String.raw`\)`,
      endCaptures: { 0: { name: "punctuation.definition.parameters.end.yel" } },
      name: "meta.function.yel",
      patterns: [{ include: "#comment" }, { include: "#attribute" }, { include: "#parameter" }, { include: "#punctuation" }],
    },

    // name: T, name: T = default
    parameter: {
      begin: String.raw`(${ID})\s*(:)`,
      beginCaptures: { 1: { name: "variable.parameter.yel" }, 2: { name: "punctuation.separator.colon.yel" } },
      end: String.raw`(?=[,)])`,
      patterns: [
        {
          begin: "=(?!>)",
          beginCaptures: { 0: { name: "keyword.operator.assignment.yel" } },
          end: String.raw`(?=[,)])`,
          patterns: [{ include: "#parens" }, { include: "#code" }],
        },
        { include: "#type" },
      ],
    },
    parens: {
      begin: String.raw`\(`,
      beginCaptures: { 0: { name: "punctuation.section.parens.begin.yel" } },
      end: String.raw`\)`,
      endCaptures: { 0: { name: "punctuation.section.parens.end.yel" } },
      patterns: [{ include: "#parens" }, { include: "#code" }],
    },

    // record name { fields }, resource name { fields }
    "record-declaration": {
      begin: String.raw`${START}(record|resource)\s+(${ID})\s*(\{)`,
      beginCaptures: {
        1: { name: "storage.type.record.yel" },
        2: { name: "entity.name.type.record.yel" },
        3: { name: "punctuation.section.braces.begin.yel" },
      },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      name: "meta.record.yel",
      patterns: [{ include: "#comment" }, { include: "#attribute" }, { include: "#field-type" }, { include: "#punctuation" }],
    },

    // a field's name: its type (a record's, an anonymous record type's)
    "field-type": {
      begin: String.raw`(${ID})\s*(:)`,
      beginCaptures: { 1: { name: "variable.other.property.yel" }, 2: { name: "punctuation.separator.colon.yel" } },
      end: String.raw`(?=[,}])`,
      patterns: [{ include: "#type" }],
    },

    // variant name { case, case(T) }
    "variant-declaration": {
      begin: String.raw`${START}(variant)\s+(${ID})\s*(\{)`,
      beginCaptures: {
        1: { name: "storage.type.variant.yel" },
        2: { name: "entity.name.type.variant.yel" },
        3: { name: "punctuation.section.braces.begin.yel" },
      },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      name: "meta.variant.yel",
      patterns: [
        { include: "#comment" },
        { include: "#attribute" },
        {
          begin: String.raw`(${ID})\s*(\()`,
          beginCaptures: { 1: { name: "variable.other.enummember.yel" }, 2: { name: "punctuation.section.parens.begin.yel" } },
          end: String.raw`\)`,
          endCaptures: { 0: { name: "punctuation.section.parens.end.yel" } },
          patterns: [{ include: "#type" }],
        },
        { match: ID, name: "variable.other.enummember.yel" },
        { include: "#punctuation" },
      ],
    },

    // enum name { case }, flags name { flag }
    "enum-declaration": {
      begin: String.raw`${START}(enum|flags)\s+(${ID})\s*(\{)`,
      beginCaptures: {
        1: { name: "storage.type.enum.yel" },
        2: { name: "entity.name.type.enum.yel" },
        3: { name: "punctuation.section.braces.begin.yel" },
      },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      name: "meta.enum.yel",
      patterns: [
        { include: "#comment" },
        { include: "#attribute" },
        { match: ID, name: "variable.other.enummember.yel" },
        { include: "#punctuation" },
      ],
    },

    // type name = distinct T;
    "type-alias": {
      begin: String.raw`${START}(type)\s+(${ID})\s*(=)\s*(?:(distinct)${END})?`,
      beginCaptures: {
        1: { name: "storage.type.type.yel" },
        2: { name: "entity.name.type.alias.yel" },
        3: { name: "keyword.operator.assignment.yel" },
        4: { name: "storage.modifier.yel" },
      },
      end: ";",
      endCaptures: { 0: { name: "punctuation.terminator.yel" } },
      patterns: [{ include: "#type" }],
    },

    // const NAME: T = value;
    "const-declaration": {
      patterns: [
        {
          begin: String.raw`${START}(const)\s+(${ID})\s*(:)`,
          beginCaptures: {
            1: { name: "storage.type.const.yel" },
            2: { name: "variable.other.constant.yel" },
            3: { name: "punctuation.separator.colon.yel" },
          },
          end: "(?==)",
          patterns: [{ include: "#type" }],
        },
        {
          match: String.raw`${START}(const)\s+(${ID})`,
          captures: { 1: { name: "storage.type.const.yel" }, 2: { name: "variable.other.constant.yel" } },
        },
      ],
    },

    // let name: T = value; (a global, a local, a view's derived field, a race's arm: let n: s32 =>)
    "let-typed": {
      begin: String.raw`${START}(let)\s+(${ID})\s*(:)(?!:)`,
      beginCaptures: {
        1: { name: "storage.type.let.yel" },
        2: { name: "variable.other.yel" },
        3: { name: "punctuation.separator.colon.yel" },
      },
      end: "(?=[=;])",
      patterns: [{ include: "#type" }],
    },

    // module name { }
    "module-declaration": {
      match: String.raw`${START}(module)\s+(${ID})(?=\s*\{)`,
      captures: { 1: { name: "storage.type.module.yel" }, 2: { name: "entity.name.namespace.yel" } },
    },

    // view Name { fields; its element }
    "view-declaration": {
      begin: String.raw`${START}(view)\s+(${ID})\s*(\{)`,
      beginCaptures: {
        1: { name: "storage.type.view.yel" },
        2: { name: "entity.name.type.view.yel" },
        3: { name: "punctuation.section.braces.begin.yel" },
      },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      name: "meta.view.yel",
      patterns: [{ include: "#comment" }, { include: "#view-field" }, { include: "#view-element" }, { include: "#punctuation" }],
    },

    // widget Name: Base, … { attributes; events }
    "widget-declaration": {
      begin: String.raw`${START}(widget)\s+(${ID})(?:\s*(:)([^{]*))?\s*(\{)`,
      beginCaptures: {
        1: { name: "storage.type.widget.yel" },
        2: { name: "entity.name.type.widget.yel" },
        3: { name: "punctuation.separator.colon.yel" },
        4: { patterns: [{ match: ID, name: "entity.other.inherited-class.yel" }, { include: "#punctuation" }] },
        5: { name: "punctuation.section.braces.begin.yel" },
      },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      name: "meta.widget.yel",
      patterns: [{ include: "#comment" }, { include: "#view-field" }, { include: "#punctuation" }],
    },

    // a view's (or a widget's) field: @(private) name: T = value;, @(once) let name: T = value;,
    // on.name: func(T);, a widget's name: T;
    "view-field": {
      begin: String.raw`((?:@\([^)]*\)\s*)*)(?:(let)\s+)?(?:(on)(\.))?(${ID})\s*(:)(?!:)`,
      beginCaptures: {
        1: { patterns: [{ include: "#attribute" }] },
        2: { name: "storage.type.let.yel" },
        3: { name: "keyword.other.on.yel" },
        4: { name: "punctuation.accessor.yel" },
        5: { name: "variable.other.property.yel" },
        6: { name: "punctuation.separator.colon.yel" },
      },
      end: ";",
      endCaptures: { 0: { name: "punctuation.terminator.yel" } },
      patterns: [
        {
          begin: "=(?!>)",
          beginCaptures: { 0: { name: "keyword.operator.assignment.yel" } },
          end: "(?=;)",
          patterns: [{ include: "#parens" }, { include: "#brackets" }, { include: "#braces" }, { include: "#code" }],
        },
        { include: "#type" },
      ],
    },

    // Tag { items }, module.View { props }: an element (any name before its {, where an item starts)
    "view-element": {
      begin: String.raw`${START}(?:(${ID})(\.))?(${ID})\s*(\{)`,
      beginCaptures: {
        1: { name: "entity.name.namespace.yel" },
        2: { name: "punctuation.accessor.yel" },
        3: { name: "entity.name.tag.yel" },
        4: { name: "punctuation.section.braces.begin.yel" },
      },
      end: String.raw`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
      name: "meta.element.yel",
      patterns: [{ include: "#view-items" }],
    },

    // what an element holds: attributes, text, elements, if, for, #children
    "view-items": {
      patterns: [
        { include: "#comment" },
        { include: "#view-if" },
        { include: "#view-for" },
        { match: word(["else"]), name: "keyword.control.yel" },
        // (the items of an if's, an else's or a for's block)
        {
          begin: String.raw`\{`,
          beginCaptures: { 0: { name: "punctuation.section.braces.begin.yel" } },
          end: String.raw`\}`,
          endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
          patterns: [{ include: "#view-items" }],
        },
        { include: "#view-attribute" },
        { include: "#view-element" },
        { include: "#literal" },
        { include: "#punctuation" },
      ],
    },

    // if cond (its items' block after it)
    "view-if": {
      begin: String.raw`${START}(if)${END}`,
      beginCaptures: { 1: { name: "keyword.control.yel" } },
      end: String.raw`(?=\{)`,
      patterns: [{ include: "#parens" }, { include: "#brackets" }, { include: "#code" }],
    },

    // for item in items key(expr) (its items' block after it)
    "view-for": {
      begin: String.raw`${START}(for)\s+(${ID})\s+(in)${END}`,
      beginCaptures: { 1: { name: "keyword.control.yel" }, 2: { name: "variable.other.yel" }, 3: { name: "keyword.control.yel" } },
      end: String.raw`(?=\{)`,
      patterns: [
        { match: String.raw`${START}(key)(?=\s*\()`, name: "keyword.other.key.yel" },
        { include: "#parens" },
        { include: "#brackets" },
        { include: "#code" },
      ],
    },

    // name: value, style.pad.x: value, on.event: { params -> … } (up to a comma, the element's }
    // or the line's end, a value's brackets held open across lines)
    "view-attribute": {
      begin: String.raw`${START}(?:(?:(style)|(on))(\.))?(${ID}(?:\.${ID})*)\s*(:)(?!:)`,
      beginCaptures: {
        1: { name: "keyword.other.style.yel" },
        2: { name: "keyword.other.on.yel" },
        3: { name: "punctuation.accessor.yel" },
        4: { name: "entity.other.attribute-name.yel" },
        5: { name: "punctuation.separator.colon.yel" },
      },
      end: String.raw`(?=[,}]|$)`,
      patterns: [{ include: "#parens" }, { include: "#brackets" }, { include: "#braces" }, { include: "#code" }],
    },
    brackets: {
      begin: String.raw`\[`,
      beginCaptures: { 0: { name: "punctuation.section.brackets.begin.yel" } },
      end: String.raw`\]`,
      endCaptures: { 0: { name: "punctuation.section.brackets.end.yel" } },
      patterns: [{ include: "#parens" }, { include: "#brackets" }, { include: "#braces" }, { include: "#code" }],
    },

    // ) -> T: a func's result (a closure's -> is after its parameters' names, not a ")")
    "result-type": {
      begin: String.raw`(?<=\))\s*(->)`,
      beginCaptures: { 1: { name: "punctuation.separator.arrow.yel" } },
      end: String.raw`(?=[{;=]|$)`,
      patterns: [{ include: "#type" }],
    },

    // x as T, x as? T, x is T
    cast: {
      match: String.raw`${START}(as\?|as|is)${END}\s*((?:${ID}\s*\.\s*)?${ID}(?:<(?:[^<>]|<[^<>]*>)*>)?)?`,
      captures: {
        1: { name: "keyword.operator.cast.yel" },
        2: { patterns: [{ include: "#type" }] },
      },
    },

    keyword: {
      patterns: [
        { match: word(["if", "else", "match", "for", "in", "loop", "return", "break", "continue"]), name: "keyword.control.yel" },
        { match: word(["wait", "start", "yield"]) + NOT_NAMED, name: "keyword.control.async.yel" },
        { match: word(["func"]), name: "storage.type.function.yel" },
        { match: word(["let"]), name: "storage.type.let.yel" },
        { match: word(["async", "extern", "distinct", "readonly"]) + NOT_NAMED, name: "storage.modifier.yel" },
        { match: word(["record", "resource", "variant", "enum", "flags", "type", "const", "module", "view", "widget"]) + NOT_NAMED + String.raw`(?=\s+[%A-Za-z_])`, name: "storage.type.yel" },
        { match: word(["package"]) + NOT_NAMED, name: "keyword.other.package.yel" },
        { match: word(["from", "include"]) + NOT_NAMED, name: "keyword.other.import.yel" },
        { match: String.raw`${START}(?:as\?|as|is)${END}`, name: "keyword.operator.cast.yel" },
        { match: word(["never"]), name: "support.type.never.yel" },
      ],
    },

    "primitive-type": { match: word(PRIMITIVES), name: "support.type.primitive.yel" },

    // list<T>, map<K, V>, result<_, E>: one of the types that take arguments, then its arguments
    generic: {
      begin: String.raw`${START}(${BUILTIN_GENERICS.join("|")})(<)(?!<|=)(?=[^;{}]*>)`,
      beginCaptures: {
        1: { name: "support.type.builtin.yel" },
        2: { name: "punctuation.definition.typeparameters.begin.yel" },
      },
      end: String.raw`(>)|(?=[;{}])`,
      endCaptures: { 1: { name: "punctuation.definition.typeparameters.end.yel" } },
      patterns: [{ include: "#type" }],
    },

    // a type: what follows a declaration's colon, a func's ->, an as or an is
    type: {
      patterns: [
        { include: "#comment" },
        { include: "#generic" },
        { include: "#primitive-type" },
        { match: word(["func"]), name: "storage.type.function.yel" },
        { match: word(["async", "readonly"]), name: "storage.modifier.yel" },
        { match: word(["never"]), name: "support.type.never.yel" },
        { match: word(BUILTIN_GENERICS), name: "support.type.builtin.yel" },
        // func(T, U): its parameters' types
        {
          begin: String.raw`\(`,
          beginCaptures: { 0: { name: "punctuation.section.parens.begin.yel" } },
          end: String.raw`\)`,
          endCaptures: { 0: { name: "punctuation.section.parens.end.yel" } },
          patterns: [{ include: "#type" }],
        },
        // { name: T, … }: an anonymous record's type
        {
          begin: String.raw`\{`,
          beginCaptures: { 0: { name: "punctuation.section.braces.begin.yel" } },
          end: String.raw`\}`,
          endCaptures: { 0: { name: "punctuation.section.braces.end.yel" } },
          patterns: [{ include: "#comment" }, { include: "#field-type" }, { include: "#punctuation" }],
        },
        { include: "#string" },
        { include: "#char" },
        { include: "#number" },
        { include: "#boolean" },
        { match: String.raw`(${ID})(\.)(?=\s*%?[A-Za-z_])`, captures: { 1: { name: "entity.name.namespace.yel" }, 2: { name: "punctuation.accessor.yel" } } },
        { match: "->", name: "punctuation.separator.arrow.yel" },
        { match: String.raw`\.\.=?|[|&?]`, name: "keyword.operator.type.yel" },
        { match: String.raw`${START}_${END}`, name: "variable.language.wildcard.yel" },
        { match: ID, name: "entity.name.type.yel" },
        { include: "#punctuation" },
      ],
    },

    name: {
      patterns: [
        // a method's call (x.name(…)), a member (x.name, t.0), a call (name(…))
        { match: String.raw`(?<=\.)(${ID})(?=\()`, name: "entity.name.function.member.yel" },
        { match: String.raw`(?<=\.)(${ID})`, name: "variable.other.property.yel" },
        // a constant: in capitals (LIMIT, S64-MAX)
        { match: String.raw`${START}[A-Z][A-Z0-9_]*(?:-[A-Z0-9_]+)*${END}`, name: "variable.other.constant.yel" },
        { match: String.raw`${START}(${ID})(?=\()`, name: "entity.name.function.yel" },
        // a closure's parameters ({ x -> …}, { a, b: T -> … }): names before its ->
        {
          begin: String.raw`${START}(${ID})\s*(:)(?!:)(?!\s*->)(?=[^{};=]*->)`,
          beginCaptures: { 1: { name: "variable.parameter.yel" }, 2: { name: "punctuation.separator.colon.yel" } },
          end: String.raw`(?=,|->)`,
          patterns: [{ include: "#type" }],
        },
        { match: String.raw`${START}(${ID})(?=\s*(?:,[^{};=]*)?->)`, name: "variable.parameter.yel" },
        // a field's name: a record's ({ x: 1 })
        { match: String.raw`${START}(${ID})(?=\s*:(?!:))`, name: "variable.other.property.yel" },
        { match: String.raw`${START}_${END}`, name: "variable.language.wildcard.yel" },
        { include: "#primitive-type" },
        { match: ID, name: "variable.other.yel" },
      ],
    },

    operator: {
      patterns: [
        { match: "->", name: "punctuation.separator.arrow.yel" },
        { match: "=>", name: "punctuation.separator.arrow.fat.yel" },
        { match: String.raw`\.\.\.|\.\.=|\.\.`, name: "keyword.operator.range.yel" },
        { match: "==|!=|<=|>=", name: "keyword.operator.comparison.yel" },
        { match: String.raw`&&|\|\||!`, name: "keyword.operator.logical.yel" },
        { match: String.raw`[-+*/%]=`, name: "keyword.operator.assignment.compound.yel" },
        { match: "<<|>>|[&|^]", name: "keyword.operator.bitwise.yel" },
        { match: "<|>", name: "keyword.operator.comparison.yel" },
        { match: "=", name: "keyword.operator.assignment.yel" },
        { match: "[-+*/%]", name: "keyword.operator.arithmetic.yel" },
      ],
    },

    punctuation: {
      patterns: [
        { match: ";", name: "punctuation.terminator.yel" },
        { match: ",", name: "punctuation.separator.comma.yel" },
        { match: ":", name: "punctuation.separator.colon.yel" },
        { match: String.raw`\.`, name: "punctuation.accessor.yel" },
        { match: String.raw`[{}]`, name: "punctuation.section.braces.yel" },
        { match: String.raw`[()]`, name: "punctuation.section.parens.yel" },
        { match: String.raw`[\[\]]`, name: "punctuation.section.brackets.yel" },
      ],
    },
  },
};

const out = fileURLToPath(new URL("./yel.tmLanguage.json", import.meta.url));
writeFileSync(out, JSON.stringify(grammar, null, 2) + "\n");
console.log(`wrote ${out}`);
