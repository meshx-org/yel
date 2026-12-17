# Typed data handles (design)

Status: proposed, not built. Written 2026-12-07.

A view can draw a list, tree or table whose rows the host fills: the guest writes one row as a
template, names the fields where values go, and the host stamps the template once per record. The
guest never reads a value. This design makes that typed in yel: the rows have a record type, the
template is checked against it, and a field reference can't be misused or escape its template.

## Where things stand

- **yel-solid** has it untyped. `field('title')` is a branded string (`packages/yel-core/src/field.ts`)
  that the renderer lowers to `yel:ui/dom`'s `attribute-value::%field(string)`, and the host
  resolves it per record (meshx-shell `apps/shell-next/src/yel/template.ts`). Nothing checks a field's
  name, and a field used outside a template is sent anyway.
- **yel has no way to say it.** A widget attribute is a string, bool, s32, f64, `dom.color`,
  `content.offer` or `content.accepts` (`compiler/lower.yel`, `attribute-case`), so a view can only
  ever send `%str`, never `%field`. Axiom's two handle sections (Items (handle), Tree (handle)) and
  one table of its Components page can't be ported (meshx-shell `apps/axiom-yel`).
- **Handles come from two places today.**
  - *Granted by the host, by name.* `List { handle: "items" }`; the shell decides on the server
    which handles a page gets (`apps/shell-next/src/handles.ts`: for now every guest gets two demo
    handles, `items` and `files`). A grant is records with no schema, and a field the records lack
    draws empty.
  - *The guest's own.* `meshx:data/handle`'s `data-handle.new(name)`, written with `replace`,
    `insert`, `set` and `remove` (rows are `list<tuple<string, string>>`); each one a guest opens
    becomes bindable by name. Sheets-yel (`src/model/rows.yel`) and Cloud-yel
    (`src/store/page-log.yel`) use it.

## Goals

- A template is checked against its rows' type: a misspelled field is a compile error.
- A field reference is opaque: it can't be read, formatted, compared or branched on, because the
  guest doesn't have the value.
- It can't escape: it exists only inside a template and flows only down, through props, into
  attributes.
- A view can be reused inside and outside a template (Axiom's `ItemRow` is drawn from a static list
  and from a handle).
- No new keywords or syntax: built-in types and forms yel already has.

Not a goal: per-row logic (a badge shown only when `row.done`). That needs expressions the host
evaluates, a separate and larger feature.

## The design

### Rows have a type

An ordinary record type, shared by whoever fills the handle and whoever draws it:

```
type item-row = { id: string, to: string, icon: string, title: string, subtitle: string };
```

Fields are `string` in the first version, since `meshx:data` carries rows as string pairs. Typed
field values (bool, numbers) need the WIT to carry them (see query-backed handles below).

### Three built-in types

yel has generic funcs and built-in generic types (`list`, `map`, `option`) but no user-defined
generic types, so these are compiler-known, as `list` is:

- `handle<T>`: a handle whose rows are `T` (a record of WIT-able fields).
- `bound<T>`: a value of type `T` that only the host has: a row inside a template is a
  `bound<item-row>`, and a field of it, `row.title`, a `bound<string>` (projection by field).
- `bindable<T>`: short for `T | bound<T>`, the type of a prop or attribute that takes either a value
  or a binding.

### Getting a handle

```
// granted by the host: a capability asked for by name, as store.open is
@(once) let items: result<handle<item-row>, handles.problem> = handles.bind<item-row>("items");

// the guest's own: rows written with the type the template reads
@(once) let grid: handle<cell-row> = handle<cell-row>.new("grid");
grid.replace([{ id: "a1", text: "42" },]);
```

- **Granted:** the compiler checks the template against `item-row`; whether the host's records have
  those fields can only be known when the page runs, so `bind` checks the grant's fields and fails
  (`not-granted`, or a missing field named) instead of drawing empty rows. The split is `x:Bind`'s:
  compile time against the declared type, run time that the real data matches it.
- **Own:** fully static. `replace(rows: list<T>)` is typed; the compiler converts `T` to the WIT's
  string pairs.
- **Query-backed (later):** a handle over a `meshx:query` query, run by the host:
  `wait client.bind<page-row>({ table: "pages_page", select: ["id", "title"], ... })`. The store's
  `describe` reports each column's type, so the host can check `page-row` against the real schema,
  and typed field values have a source. It needs a store-side operation, so it isn't in the first
  version.

### Drawing one: `for` over a handle

```
List { label: "Items"  emptyLabel: "No items"  isEmphasized: true
    for row in items {
        ItemRow { value: row.id  to: row.to  icon: row.icon  title: row.title  subtitle: row.subtitle }
    }
}
```

Over a `list`, `for` is a guest loop: the guest has every value and builds every row, as today. Over
a `handle<T>`, the same `for` is lowered to one row template, which the host stamps per record, and
`row` is a `bound<T>`. Moving a list from local data to a handle changes the collection's type, not
the template. A container's `handle:` attribute is set by the lowering from the `for`; it isn't
written by hand.

```
Tree { label: "Files"  isEmphasized: true  layers: true
    for row in files {
        Row { value: row.id  parent: row.parent  color: row.color  to: row.to
            HStack { Icon { name: row.icon }  Text { text: row.title } }
        }
    }
}
```

### Views say which props can be bound

```
view ItemRow {
    value: bindable<string> = "";
    title: bindable<string> = "";
    ...
    Item { value: value  to: to
        Icon { name: icon }
        Text { text: title }
    }
}
```

The static list passes `value: "alpha"`, the handle's template `value: row.id`: one view, both
uses. This is how `x:Bind` treats a user control in a template: the binding is written where the
item type is known and the control takes it through an ordinary property.

### The rules (each a compile error)

1. **Where a binding comes from:** only a `for` over a handle. A `bound<T>` can't be made anywhere
   else, so none exists outside a template.
2. **What it can do:** nothing but be given away. No formatting (`"{row.title}!"`), no comparison, no
   `if row.done`: it has no value on the guest's side.
3. **Where it can go:** down only: into a prop or attribute of `bindable<T>` (the same `T`). Not
   into a view's state, a func's parameter, a callback or a closure's capture. `compiler/escape.yel`
   already tracks where each value flows (readonly and moves are checked with it), so this is a rule
   over that analysis, not a new one.
4. **What a template's views may hold:** no state of their own (`@(private)` fields, `@(once)`
   lets). The host copies one template for every row, so a view's state would be shared by all of
   them.

### Lowering

- `lower.yel` learns `bound<T>` as a host type (beside `dom.color` and the content types) and
  `bindable<T>` attributes: the setter tells the cases apart at run time, sending
  `attribute-value::str(s)` or `attribute-value::%field(name)`. Today a union is refused unless all
  its members send one case; this generalises that.
- A text child that is a `bound<string>` is sent as its element's `text` attribute, as yel-solid
  sends a text node's binding.
- `for` over a `handle<T>` builds its body once, under the container, with `row`'s projections
  lowered to field names; the container's `handle` attribute is set from the handle's name.
- The widget generator (meshx-shell `scripts/generate-yel-widgets.mjs`) types the bindable widget
  attributes `bindable<string>`: `Item`'s `value`, `to`, `parent` and `color`, `Icon`'s `name`, `Text`'s
  `text`. TypeScript can't tell which props take a `Field` (it is a branded string), so it is a table,
  as `SENT_AS` is.

### On the host

- A grant carries its fields (names, later types), so `handles.bind<T>` can check them.
- `bind` is a call the guest makes (a `meshx:data` function taking the name and the fields `T`
  has), where today a handle is only named in an attribute.
- Nothing changes in how templates are drawn: `template.ts` already resolves `%field`.

## Prior art

- **WPF `{Binding}`**: an ordinary `Binding` object that any dependency property accepts; resolved
  against the inherited `DataContext`. No data context: the binding stays inactive and the
  property keeps its default (or `FallbackValue`); a bad path logs a binding error and falls back.
  Outside a template it binds to whatever context is inherited, quietly.
- **UWP/WinUI `x:Bind`, MAUI compiled bindings**: a template declares its item type
  (`x:DataType`) and paths are checked at compile time; faster too (no reflection). This design is
  that model, with yel's flow analysis added so a binding can't leave its template.

## Alternatives considered

- **Loose**: an opaque `field("name")` value and `string | field` attributes, no scope or flow
  rules; an unresolvable binding draws empty, as WPF falls back. Smallest, but a binding can be
  stored, passed up and used where it means nothing.
- **Scoped but untyped**: the loose version plus rules 1 and 3 (made only inside a handle-bound
  container, flowing only down). Sound about where a binding goes, not about its name.
- **A lexical check only** (a field allowed only lexically inside a handle-bound container):
  wrong, since views make the binding context the rendered tree's, not the source's: it would refuse
  a reusable row view.

## Open questions

- **Row events.** How the host tells a template's handler which row it came from (the row's id in
  the payload?) isn't checked yet; it decides how `on.click` inside a template is typed.
- **Stateless template views.** Rule 4 assumes the host copies one built template per record;
  confirm in `template.ts` before relying on it.
- **Typed values.** `meshx:data` rows are string pairs; typed fields need a WIT change or the
  query-backed source.
- **The Rust shell.** Its runtime links `meshx:data/handle`; whether it draws handle templates isn't
  checked.

## Plan

1. The types, the `for` lowering and rules 1, 2 and 4, with tests in `tests/packages/view` (views run
   natively against a `dom` that prints each op).
2. Rule 3 over `escape.yel`.
3. The widget generator's bindable table; Axiom's handle sections in yel.
4. Grants with fields and `handles.bind<T>` on the host.
5. Later: query-backed handles and typed values.
