# Apple Screenshot Framer

Local-first browser tool for framing screenshots inside Apple device bezels.

**[Try it → atfinke.github.io/apple-screenshot-framer](https://atfinke.github.io/apple-screenshot-framer/)**

![Apple Screenshot Framer](docs/screenshot.png)

This project was built entirely by OpenAI GPT-5.4 via Codex.

## Run

```sh
npm install
npm run dev
```

Then open `http://127.0.0.1:5173/`.

## Usage

1. **Download the Apple Bezel DMG** — select your device in the sidebar and click "Download from Apple". Mount the `.dmg` when it finishes downloading.
2. **Import Bezel PSDs** — drag the `.psd` files from the mounted DMG into the sidebar (or click "Import Bezel PSDs" to browse). The app parses the PSD in-browser; nothing leaves your machine.
3. **Import screenshots** — drag PNG or JPEG screenshots into the drop zone. The app shows the required size for the selected bezel.
4. **Export** — click "Download" to save a single PNG or a ZIP of all framed screenshots.