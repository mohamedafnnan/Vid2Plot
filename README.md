# Vid2Plot

**Website:** [Open Vid2Plot](https://mohamedafnnan.github.io/Vid2Plot/)

Vid2Plot turns videos into line-art videos or copy-ready graph formulas, entirely in your browser. Your video stays on your device; it is not uploaded.

Choose one of two outputs:

1. **A line-art video.** Vid2Plot traces the outlines in each frame and renders a downloadable MP4 or WebM. You can add a coordinate grid behind the drawing.
2. **Graph formulas.** Copy formulas compatible with a [browser graphing calculator](https://www.desmos.com/calculator). Export one still picture or an animated clip controlled by a slider.

## How it works

For every frame, Vid2Plot:

1. **Decodes** the frame with the browser's WebCodecs decoder (via [mediabunny](https://mediabunny.dev)).
2. **Detects edges** with an integer Canny detector: blur, gradient, thin the ridges, then keep strong edges and weak edges connected to them.
3. **Traces** edge pixels into polylines by following chains of pixels.
4. **Smooths and simplifies** each line so curves stay clean with fewer points.
5. **Draws and encodes** the lines in a worker, or exports them as graph formulas.

## Why it is fast

- **Parallel workers.** Video is split into chunks and traced by several workers. A separate worker draws and encodes, so the page stays responsive.
- **Local rendering.** The video is drawn directly onto a canvas. The graph-paper look is rendered locally; no graphing calculator runs during video rendering.
- **Repeated frames are skipped.** If a frame barely changes from the last one, Vid2Plot can reuse the previous trace. With **Variable frame rate** on, repeated frames are not re-encoded.
- **Memory-bounded.** Workers never run far ahead of the encoder.

## Using Vid2Plot

1. Open the page and choose a video (MP4, MOV, WebM, or MKV).
2. Choose a video-quality preset or adjust the settings. **Size** sets output resolution; **Detail ×** looks for smaller shapes; **Edge cutoff** removes faint lines; **Line width** and **Workers at once** control thickness and parallel processing. Optional settings include smooth curves, graph-paper grid, skipping repeated frames, variable frame rate, and keeping audio.
3. Click **Make a video** for a downloadable video, or **Make graph formulas** for a live Desmos graph and optional copy-ready formulas.

### Formula export

- **Current picture:** exports the previewed picture as point lists and `polygon()` expressions.
- **Whole clip:** exports an animated drawing. Paste the formulas into the compatible calculator, set the `f` slider from `1` to `K` with a step of `1`, and press play beside `f`. Long animations are divided into manageable formula sections while retaining one slider for the full clip.
- **Copy & Open calculator:** copies the selected formulas and opens a blank graph. Paste once into an empty expression line; browsers do not let Vid2Plot paste into another site automatically.
- **Live Desmos graph:** Desmos Graphing Calculator API v1.12 loads automatically when graph formulas are ready. The scrubber and **Play clip** button update the live graph one selected picture at a time. This is not a screenshot-to-video export.
- **Share link:** creates a Vid2Plot URL with compressed formulas and setup, without including the original video. It is a Vid2Plot result link, not a native graph link. After pasting, use the calculator's share option if you need a native graph link.
- **Smoother full clip:** keeps the source duration while sampling at up to 8 pictures per second and capping trace width at 640 pixels. It may be easier to play but skips some source frames and has less fine detail.
- **Ultra / Maximum:** uses the source-reported frame count and average frame rate at the source video width. It can create a very large graph that takes longer to paste, calculate, or animate. Variable-frame-rate clips are sampled at even timestamps.

The export traces outline curves; it does **not** recover the video's original equations or preserve its exact pixels, colors, or audio. A larger point budget and more outlines can keep more detail but may increase lag. **Curve simplification** controls small bends. Each generated list is capped at 9,800 points and long animations are split into sections. If a graph appears blank, use the displayed x/y bounds in its graph settings.

Share links carry formula text in the URL fragment, compressed where the browser supports it. Very large drawings may exceed the safe link-size limit; reduce the picture count, drawing width, or line detail and create a new link. Anyone with a share link can read and copy its formulas.

### Opening or importing existing graph work

Vid2Plot can inspect local JSON containing graph formulas, or text files with one formula per line. It only reads those files in your browser; it does not upload them or load graph-state JSON into the calculator. You can paste an accepted shared graph link into the link field to open it, or use the calculator's normal share/import workflow to add it to another graph. Images can be added through the calculator's image controls.

**Dithering is intentionally not a line-tracing option.** Floyd–Steinberg dithering creates dots to represent shades. The edge detector would trace those dots as many extra marks, making a detailed graph busier. The source aspect ratio is preserved automatically.

Frame tracing and outline simplification run in CPU workers. Video decoding may use browser or hardware acceleration when available, but tracing does not currently use WebGPU. The worker count starts from the browser-reported logical CPU count and is capped at 12 by default; the advanced control allows up to 32, but more workers can use extra memory, heat, and battery.

## Limits

- Requires browser **WebCodecs** support and a decoder for the chosen video codec. Mobile support depends on browser, OS version, and codec; try a compatible H.264 MP4 if a video will not open.
- Long or high-resolution videos use more memory because the finished file is built in memory.
- The browser determines the output codec (H.264 where available, otherwise VP9 or AV1).
- Clean line art usually traces best. Noisy, dark, or heavily textured video can produce busy results.

## Develop

```sh
npm ci
npm run dev
npm run build
npm test
```

The `.github/workflows/deploy.yml` workflow builds and publishes the site to GitHub Pages on every push to `main`.

### Desmos API setup

The embedded calculator needs `VITE_DESMOS_API_KEY` at build time. For local development, put it in `.env.local`; that file is ignored by Git. For GitHub Pages, add a repository Actions secret named `DESMOS_API_KEY`. The workflow passes it to Vite for the production build. A client-side Desmos key is visible to site visitors in the published page, so use only a key approved for this public embed and keep its value out of tracked files. If the secret is not set, the live calculator is unavailable but formula copying still works.

## Code map

| File | Role |
| --- | --- |
| `src/lib/edges.ts` | Integer Canny edge detector |
| `src/lib/trace.ts` | Edge pixels to simplified polylines |
| `src/lib/frame.ts` | Frame processor and repeated-frame check |
| `src/lib/draw.ts` | Local canvas renderer |
| `src/lib/graph-export.ts` | Graph formula export |
| `src/lib/graph-share.ts` | Compressed, validated Vid2Plot share-link payloads |
| `src/graph-share-ui.ts` | Copy/open calculator and shared-result UI |
| `src/embedded-calculator.ts` | Automatically loaded Desmos live graph and frame updates |
| `src/pipeline.worker.ts` | Decode a chunk of frames and trace them |
| `src/encode.worker.ts` | Draw frames in order and encode the video |
| `src/orchestrator.ts` | Worker pool, chunk scheduling, backpressure |
| `src/main.ts` | The interface |

## Credits

Inspired by an earlier open-source video-to-graph project from [heyngra](https://github.com/heyngra); this codebase is an independent rewrite with no code copied from it.
