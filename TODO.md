# Vid2Plot — project notes

## Graph formula export and sharing

- [x] Add an action that copies the selected formulas and opens a blank compatible graphing calculator; explain that users paste once because browsers cannot paste into another site automatically.
- [x] Generate portable Vid2Plot result links containing the selected formulas and setup in a compressed URL fragment, without the source video or a server/API key.
- [x] On shared-result links, show graph bounds and animation-slider setup, with copy/open actions and clear instructions for using the formulas.
- [x] Reject malformed or oversized share payloads with plain-language recovery guidance; clear an old generated link when the drawing changes.
- [x] Retain support for previously created share links while generating new links with the Vid2Plot prefix.

Validation for the sharing work: `npm run build`, `npm test`, and `git diff --check` passed; share UI selectors were checked for unique HTML elements.

## Existing graph links and formula files

- [x] Accept only HTTPS share links from the supported graphing-calculator host and valid calculator graph paths.
- [x] Explain how to open a shared graph and add its formulas to another graph.
- [x] Inspect local JSON and one-formula-per-line text files in the browser only; do not upload files or claim to open local graph-state JSON in the calculator.

## Beginner-friendly settings and video rendering

- [x] Add video-quality presets for original size, up to 720p, extra line detail, high quality, and quick/small output.
- [x] Add formula-export presets for medium, smaller formulas, wider drawings, more detail per picture, and longer clips.
- [x] Add the Ultra / Maximum preset using the source-reported frame count/rate and native pixel width, with no fixed frame-count cap; migrate older saved selections.
- [x] Add a Smoother full clip option that preserves duration while sampling at up to 8 FPS and capping drawing width at 640 pixels.
- [x] Add curve simplification so users can trade tiny bends/detail for simpler curves, independently of video rendering.
- [x] Use the source-reported frame rate without a fixed 120-FPS ceiling; explain uniform timestamp sampling for variable-frame-rate sources.
- [x] Show decoder/container reasons when a video cannot be opened so unsupported mobile browsers/codecs are diagnosable.
- [x] Keep source audio by default when present, preserve explicit choices, and explain whether audio will be retained.
- [x] Add a plain-language Keep tiny outlines option and warn that busy backgrounds may become noisier.
- [x] Add on-page steps for copying formulas, matching graph bounds, setting the animation slider, and playing the clip.
- [x] Use the selected video's native pixel width for full-source exports instead of the normal preset ceiling.
- [x] Split long exports into bounded formula sections while preserving one slider for the full animation.
- [x] Keep individual controls available; manual edits switch the matching preset to “My own”.
- [x] Save preset choices in browser-only settings and support reset/undo while preserving previously saved choices.

## Validation history

The project has previously passed `npm run build`, `npm test`, and `git diff --check`, including tests for a synthetic 2,700-frame export. Browser/device end-to-end coverage depends on a suitable local video and target device.
