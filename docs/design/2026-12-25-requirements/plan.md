# Plan

1. Parse a `gherkin` fence into tree nodes (`packages/pages/src/requirements.ts`). A write rejects
   a bad one with its line; a stored one that does not parse stays code.
2. Make each rule, note, scenario and step a comment piece; mark changes line by line.
3. Draw it on the web and in the app, folding with the thread's fold store.
4. Document it in the help tool, `DESIGN.md` and the user docs.
