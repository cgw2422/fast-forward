# Vendored OCR engine

These files are Tesseract.js and its English model, served from this origin so
the nutrition label scanner has no third-party runtime dependency, no API key
and no per-scan cost. The picture being read never leaves the device.

| File | What it is |
|---|---|
| `worker.min.js` | The tesseract.js web worker, copied from `node_modules/tesseract.js/dist`. |
| `tesseract-core-relaxedsimd-lstm.wasm.js` | WebAssembly core, relaxed-SIMD build. Preferred where supported. |
| `tesseract-core-simd-lstm.wasm.js` | SIMD build, for browsers without relaxed SIMD. |
| `tesseract-core-lstm.wasm.js` | Plain build, the last fallback — this is what keeps older iPhones working. |
| `eng.traineddata.gz` | The English model, from `tessdata_fast`. |

All three cores are needed: tesseract.js feature-detects the browser and asks
for whichever one it can run, so a missing variant is a 404 and a dead
scanner rather than a slower one.

The WebAssembly is embedded in each `.wasm.js`, so there are no separate
`.wasm` files to ship.

To update, bump `tesseract.js` in `package.json` and copy the files again:

    cp node_modules/tesseract.js/dist/worker.min.js public/tesseract/
    cp node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js \
       node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js \
       node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js \
       public/tesseract/

The model is not in the npm package. It comes from
`tessdata_fast` (Apache 2.0) and is gzipped in place:

    curl -sSL -o eng.traineddata \
      https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata
    gzip -9 eng.traineddata && mv eng.traineddata.gz public/tesseract/

Paths are set in `src/lib/ocr.ts`; the service worker caches this directory
after first use so the scanner works offline.
