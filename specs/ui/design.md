# Design

GitHub's Primer design system, because your eyes are already trained on GitHub's diffs.

- **`@primer/primitives`** for colors, spacing, and type as CSS variables, including GitHub's diff colors. Light and dark follow the system setting, or [Dormouse's theme](#dormouses-theme) inside it.
- **`@primer/octicons-react`** for icons: refresh, pin and mute, fold and unfold, and a PR's state in a review queue (merged, closed, checks, comments).
- No `@primer/react`. Buttons and badges are plain elements styled in `theme.css` with Primer's variables, and most of the UI is `<details>` sections and editors.

## One set of diff colors

By default Monaco and MDXEditor each have their own idea of what "added" and "removed" look like. Instead:

- Monaco gets a custom theme built from Primer's diff colors (`diffEditor.insertedTextBackground` and so on).
- The CSS for MDXEditor's `==insert==` and `~~delete~~` marks reads the same Primer variables.

So a deletion looks the same in code and in a spec. Monaco (`vs`/`vs-dark`) and MDXEditor (its `dark-theme` class) switch to dark together with Primer.

## Dormouse's theme

As a Dor Tool, pridm takes its background, text, lines, links, and buttons from Dormouse's theme, so it matches the panes around it. Dormouse puts the theme on `<html>` as `--vscode-*` variables and a `vscode-*` class, and updates them in place when you switch.

- **`theme.css` sets Primer's variables from them**, in one rule, and points MDXEditor's palette at the result. Components keep using Primer's names, and never read `--vscode-*`.
- **Grays are mixed from the theme's text and background**, not taken from its own muted and border colors, which a theme may leave unset.
- **Diffs keep GitHub's red and green**, and code keeps Monaco's syntax colors.
- **Monaco's theme is rebuilt** from the page's current colors whenever Dormouse's changes (`useMonacoTheme` in `theme.ts`).

## Categories

Categories have no colors. Red and green are kept for removed and added, and categories are told apart by their names.

- A category section's header is its name, file count, and +/−.
- A dashboard row lists each category's +/− as text: `spec +1200w −140w · prod +88 −31 · test +40 −2`. A category whose files are all markdown is counted in words.
