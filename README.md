# Apple Screenshot Framer

Frame screenshots in your browser and export full-resolution PNGs. You can start immediately with a built-in phone or use an official bezel PSD from Apple. Screenshots and PSDs stay in the current tab.

**[Open Screenshot Framer](https://atfinke.github.io/apple-screenshot-framer/)**

![Screenshot Framer showing a sample lock screen, device finishes, and canvas settings](docs/screenshot.png)

## Frame a screenshot

1. Drop one or more PNG or JPEG screenshots anywhere, browse your device, or paste an image. Adding your first screenshot replaces the sample.
2. Choose **Built-in** to use an adjustable phone frame. Pick a cutout style and a finish, or choose **No frame** to use the original image alone. The frame adapts to the image dimensions and orientation.
3. Adjust the background, padding, and shadow under **Canvas**. Use the reset arrow to return to transparent output with no extra margin. Zoom and focus mode only affect the preview.
4. **Copy** places the selected PNG on your clipboard. **Export** downloads one PNG or a ZIP of the entire batch. Use the arrow keys to review multiple screenshots. Save your work before closing or refreshing the tab.

## Use Apple's bezels

1. Under **Frame**, choose **Apple PSD**. The picker suggests a model using the screenshot dimensions. Several models share a resolution, so check the selection before clicking **Get DMG**.
2. Open the disk image on a Mac. Import the PSD files or drop the Photoshop folder into the editor. One download can include multiple devices. The editor prefers the selected model and screenshot orientation when opening a folder. You can also import an existing PSD on another device.
3. Pick a bezel whose screen size matches your screenshot exactly. If several PSDs are loaded, **Find matching bezel** checks them for the selected image. You can switch frames without losing screenshots. Every screenshot must match the active bezel to export the batch.
4. Enable **Status bar** if the PSD provides one. With the default canvas settings, the output uses the original hardware layer dimensions.

For iPhone Duo, use a fully open inner screen or an outer screen PSD. The editor skips partially open templates that require perspective effects.

The built-in frames are drawn with Canvas. Apple bezel files are supplied by the user. The sample lock screen uses an original AI-generated illustration of Mount Fuji.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Clipboard access requires a secure context such as localhost or HTTPS.

```sh
npm test
npm run lint
npm run build
```

The GitHub Pages workflow builds and deploys on pushes to `main`.

The original version was built with OpenAI GPT-5.4 via Codex.
