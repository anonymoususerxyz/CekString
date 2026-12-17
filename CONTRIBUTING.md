# Contributing to CekString

Reports in Indonesian and English are welcome. Please keep examples short and remove personal data, credentials, private app names and proprietary text.

## Reproduce a problem

Open an issue and include the CekString version, browser or Node.js version, a minimal source/translation pair, the actual result and what you expected. For issues with plural forms, include the target language. A small XML sample is more useful than a screenshot alone.

## Change the code

1. Start from the latest main branch. Install Node.js 20 or newer and run `npm ci --ignore-scripts`.
2. For a checker fix, add a failing example to `test.js`. Implement the change in `cekstring.js`. Both interfaces use this module.
3. For interface changes, edit `app.html`, `style.css` or `app.js`. Use text nodes for input and keep all processing local. The template must be built before use.
4. Run `npm test` and `npm run build`. Run `npm run test:web` with Chrome available. Check keyboard navigation and a narrow phone layout for visible changes.
5. Include test results in the pull request. Mention any tests you could not run. Keep unrelated changes separate.

## Maintainer checklist

- Reproduce reports against the latest release and check for duplicates. Discuss intentional locale differences with a speaker of the target language.
- Check suggested fixes against both the failing case and an unaffected language. Review changes involving uploaded text, XML parsing and dependencies carefully.
- Before publishing, confirm CI, update the version in the package, lockfile and UI, and build from a clean checkout.
- Open the generated HTML offline. Check the sample, the corrected version and a locally chosen pair. Verify the license notices and compare the uploaded file's SHA-256 with the build.
- Tag the tested commit, attach the single HTML file and explain new behavior and known limits. Keep real-world translation samples out of releases unless redistribution was approved.
