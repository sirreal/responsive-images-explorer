# Responsive Images Explorer

Open [site/index.html](site/index.html) directly in a browser. Edit the values of an image’s `src`, `srcset` and `sizes` attributes. Change the viewport or simulated device pixel ratio. Select a candidate to highlight its source, or a comparison width to test it. Copy link saves the inputs in a URL fragment.

## Two ways to choose

The model parses the candidate list, evaluates common size conditions at the chosen width, then divides each width descriptor by that source size. For example, at 1024 CSS pixels, a 50vw source occupies 512 pixels. At 2×, the model looks for 1024 image pixels. It selects the smallest adequate density, or the highest available if all fall short. This policy is illustrative. The [HTML Standard](https://html.spec.whatwg.org/multipage/images.html) leaves selection to the browser.

The browser runs an eager image in a hidden viewport of the selected width and a fixed 800 px height. It uses **its own** device pixel ratio. The page replaces every candidate URL with a generated SVG Blob and rebuilds the descriptors. It maps `currentSrc` back to the original label. An independent 1024w SVG gives a rounded source size via `naturalWidth`. No user image is fetched. Only share links whose attribute values you intend to disclose.

The diagram illustrates the declared size relative to the viewport. Actual layout depends on the document. The model skips `auto` for eager images and defaults to 100vw. Try the auto example across browsers. Invalid markup, CSS escapes, complex math or unsupported media syntax can also produce different results. Rebuilt candidates cannot reproduce the original cache state, response formats, network, malformed URLs or preload behavior. This version examines a single image, without picture sources.

## Layout

- `site/` holds the published files. `sf.jsonc` tells Spacefast to publish only this folder, with no build or install step.
- `tests/` holds the unit tests and the browser checks.

## Tests

Run `node --test` from the repository root for the parser and sizing tests. They use only built-in modules. GitHub Actions runs them on every push to `main` and every pull request.

The browser checks drive Chromium, Firefox and WebKit through Playwright:

```sh
cd tests
npm ci
npx playwright install
node check-ui.cjs
node check-browser.cjs
```

Pass a web-platform-tests checkout as an argument to `check-browser.cjs` to compare the first accepted URL in the srcset fixtures.
