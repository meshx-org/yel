; yel2's indentation for Neovim (nvim-treesitter's indentexpr): what a bracket opens is indented, its
; closing bracket back at the opener's line's level.

[
  (block)
  (field_list)
  (declaration_list)
  (variant_declaration)
  (enum_declaration)
  (flags_declaration)
  (view_body)
  (widget_declaration)
  (view_element)
  (view_if)
  (view_for)
  (anonymous_record_type)
  (record_expression)
  (closure_expression)
  (match_expression)
  (record_pattern)
  (list_expression)
  (parameters)
  (arguments)
  (tuple_expression)
  (tuple_pattern)
  (attribute_arguments)
] @indent.begin

[
  "}"
  "]"
  ")"
] @indent.branch @indent.end

(comment) @indent.auto

[
  (multiline_string)
  (c_string)
] @indent.ignore
