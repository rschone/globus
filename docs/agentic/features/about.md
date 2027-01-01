# About dialog

[Index](../README.md). Files: `src/about.js`, `src/about.css`, `public/licences/`.

## What the user can do

Open "O aplikaci" at the bottom of the side panel: what the app is for, the authors, an invitation for ideas with links to GitHub, the sources with their licences, and notes on the plate arrows and record figures. Close with the button or Esc.

## How it works

`mountAbout(button)` builds a native modal `<dialog>` once and returns the focus to the button on close. `main.js` calls it before the data loads.

## Constraints and edge cases

- `AUTHORS` lists the names shown under "Autoři"; an empty array hides the section.
- The ideas section "Nápady a návrhy" links the [issues page](https://github.com/rschone/globus/issues) (writing there needs a GitHub account) and the [project](https://github.com/rschone/globus). The README invites ideas with the same issues link.
- `SOURCES` carries the licence notices. Add or change a data source there in the same change. Required notices keep their original English wording.
- The time zone files and the temperature and rain files are offered for download because ODbL requires share-alike for derived data. Moving them means updating the links.
- `public/licences/` holds copies of the three.js and font licences. Refresh them when updating those packages.
- This is the only place with the plates attribution; the map legend has none.

## Tests

None. Check in a browser at desktop and phone sizes.
