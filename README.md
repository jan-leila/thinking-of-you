# Thinking of You

A Pebble watchapp that shows a heart, and under it a message someone sent you. It is a clone of
[Thinking of You](https://apps.repebble.com/thinking-of-you_aa7f7d5bb2524351bb31ac7c) that needs no companion
watchface: a push to your link opens the app on the watch.

- **Your link:** the app registers for push with the phone app and shows the resulting URL in its settings page. Whoever has the link can send to your watch, from anything that can make an HTTP POST. A push without text shows the default message "Thinking of you". With ntfy, just opening `<your link>/trigger` in a browser (a GET) sends that, so it can be a bookmark; ntfy's `?message=...` adds your own text.
- **On the watch:** the message is drawn under the heart (a long message gets a smaller heart and font; at most 160 bytes are shown). **SELECT** clears it.
- **Settings:** vibration on arrival, and a preview message that is shown on the watch when you save.

Push needs [Gravel](https://github.com/jan-leila/gravel) with its UnifiedPush support (`Pebble.getPushEndpoint` and the `push` event): pick a UnifiedPush app such as ntfy and allow "Push messages" for Thinking of You under Settings > Apps > Watch App Permissions. On other phone apps the watchapp runs, but its settings page says that it cannot receive pushes.

## Layout

| path | what |
|---|---|
| `src/c/main.c` | the watch app (Pebble SDK glue) |
| `src/c/toy_layout.c` | where the heart and the text go on each screen; pure C, tested on the host |
| `src/common/` | phone logic without the Pebble runtime: `settings.js`, `protocol.js` (phone ⇄ watch messages), `session.js` (push registration, pushes, settings) |
| `src/pkjs/index.js` | PebbleKit JS glue; `ui-fixture.js` is the canned entry the screenshot script builds with |
| `config/config-page.html` | the settings page; `tools/build-config.js` bundles it into `src/pkjs/config-page.js` (generated, not committed) so the phone opens it as a `data:` URI |

## Build

```
nix-shell                       # pebble.nix pinned with npins (see shell.nix)
pebble sdk install 4.9.169      # once
pebble build                    # -> build/thinking-of-you.pbw (also regenerates src/pkjs/config-page.js from config/)
pebble install --emulator basalt
```

`node tools/make-icon.js` redraws `resources/icon.png`.

## Tests

| part | test | command (inside nix-shell) |
|---|---|---|
| settings model | `test/settings.test.js` | `node tools/run-tests.js settings` |
| phone ⇄ watch protocol, session | `test/protocol.test.js`, `test/session.test.js` | `node tools/run-tests.js protocol session` |
| settings page (headless Chromium) | `test/config-page.test.js` | `node tools/run-tests.js config-page` |
| settings page screenshots (visual regression) | `test/settings-screenshots/baseline/` | `node tools/settings-screenshots.js [--update] [--only REGEX] [light\|dark]` |
| watch layout (host gcc) | `test/c/test_toy_layout.c` | `node tools/run-tests.js c-layout` |
| watch screenshots in the emulator (visual regression) | `test/screenshots/baseline/` | `tools/screenshots.sh [--update] [platform...]` |
| integration (real `src/pkjs/index.js`, fake Pebble runtime) | `test/pkjs-glue.test.js` | `node tools/run-tests.js pkjs-glue` |
| end to end in the emulator | `tools/test-app-emulator.sh [platform]` | |

`node tools/run-tests.js` runs every `test/*.test.js`; suites whose tools are missing (gcc, chromium) skip themselves. The two screenshot tools and the end-to-end script are run by hand: they need the emulator or compare images, and are not part of CI.

The emulator's phone side has no push API, so a real push is only testable on a phone running Gravel.

## Releases

Each push to the `release` branch builds `thinking-of-you.pbw` and publishes it as a GitHub release `v<version>` (version from `package.json`), with the asset `thinking-of-you-v<version>.pbw` (`.github/workflows/release.yml`). If that release already exists the run stops without building. After a release, the workflow commits a minor version bump to `main` (`tools/bump-version.js`).

To release: `git push origin main:release`.
