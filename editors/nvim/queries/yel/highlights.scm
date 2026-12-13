; yel2's highlights for Neovim (Zed's, editors/zed/languages/yel/highlights.scm, in Neovim's capture
; names). A later pattern wins over an earlier one: the general first.

(identifier) @variable

; a name written in capitals (LIMIT, S64-MAX) is a constant's
((identifier) @constant
  (#lua-match? @constant "^[A-Z][A-Z0-9_%-]*$"))

(comment) @comment @spell

; ---- keywords

[
  "func"
] @keyword.function

[
  "let"
  "const"
  "module"
  "view"
  "widget"
  "on"
  "key"
  "style"
] @keyword

[
  "type"
  "record"
  "resource"
  "variant"
  "enum"
  "flags"
] @keyword.type

[
  "async"
  "extern"
  "distinct"
  "readonly"
] @keyword.modifier

[
  "package"
  "from"
  "include"
] @keyword.import

[
  "if"
  "else"
  "match"
] @keyword.conditional

[
  "for"
  "in"
  "loop"
  "break"
  "continue"
] @keyword.repeat

"return" @keyword.return

[
  "wait"
  "start"
  "yield"
] @keyword.coroutine

[
  "as"
  "as?"
  "is"
] @keyword.operator

; ---- literals

(boolean) @boolean
(directive) @constant.builtin
(regex) @string.regexp
(number) @number
(char) @character

[
  (string)
  (c_string)
  (multiline_string)
  (attribute_string)
] @string

(escape_sequence) @string.escape
(format_spec) @string.special

(interpolation
  [
    "{"
    "}"
  ] @punctuation.special)

; ---- types

(primitive_type) @type.builtin
(never_type) @type.builtin
(type_identifier) @type

(scoped_type
  module: (identifier) @module)

(record_declaration name: (identifier) @type.definition)
(variant_declaration name: (identifier) @type.definition)
(enum_declaration name: (identifier) @type.definition)
(flags_declaration name: (identifier) @type.definition)
(type_alias name: (identifier) @type.definition)
(view_declaration name: (identifier) @type.definition)

(type_parameters (identifier) @type)

(variant_case name: (identifier) @constructor)
(enum_case name: (identifier) @constructor)

; ---- declarations and names

(function_declaration name: (identifier) @function)
(const_declaration name: (identifier) @constant)
(module_declaration name: (identifier) @module)
(include_name name: (identifier) @module)
(include_name alias: (identifier) @module)
(package_name) @module

(parameter name: (identifier) @variable.parameter)
(closure_parameter name: (identifier) @variable.parameter)

(field_declaration name: (identifier) @variable.member)
(field_type name: (identifier) @variable.member)
(field_initializer name: (identifier) @variable.member)
(field_pattern name: (identifier) @variable.member)
(member_expression member: (identifier) @variable.member)

(call_expression function: (identifier) @function.call)
(call_expression
  function: (member_expression member: (identifier) @function.method.call))

(case_pattern name: (identifier) @constructor)
(wildcard_pattern) @character.special

; (as Odin's grammar has them: the @ a keyword's, the names in it attributes')
(attribute "@" @keyword)
(attribute name: (identifier) @attribute)
(attribute_argument name: (identifier) @attribute)

; ---- punctuation

[
  "="
  "+="
  "-="
  "*="
  "/="
  "%="
  "=="
  "!="
  "<"
  "<="
  ">"
  ">="
  "+"
  "-"
  "*"
  "/"
  "%"
  "!"
  "&&"
  "||"
  "&"
  "|"
  "^"
  "<<"
  ">>"
  ".."
  "..="
  "..."
  "->"
  "=>"
] @operator

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

[
  ","
  ";"
  ":"
  "."
] @punctuation.delimiter

; a type's angle brackets (list<T>, func<T>(...)) are brackets, not comparisons
(generic_type
  [
    "<"
    ">"
  ] @punctuation.bracket)

(type_parameters
  [
    "<"
    ">"
  ] @punctuation.bracket)

; ---- views: element tags, fields, attributes, handlers (on.event: { … }, a callback's on.name)

(view_tag) @tag
(view_field name: (identifier) @property)
(view_field derived: "let" name: (identifier) @variable)
(view_attribute name: (identifier) @tag.attribute)
(view_attribute namespace: "on" name: (identifier) @function)
(view_field callback: "on" name: (identifier) @function)
(widget_declaration name: (identifier) @type.definition)
(widget_declaration base: (identifier) @type)
(view_for pattern: (identifier) @variable)
