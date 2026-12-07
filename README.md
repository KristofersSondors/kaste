# Kaste

**Kaste** (*Latvian for "Box"*) is a 100% offline, minimal white drag-and-drop file converter and compressor for images, videos, and PDFs.

**[Download Kaste.exe (Windows Release)](https://github.com/KristofersSondors/kaste/releases/latest)**

<p align="center">
  <img src="./assets/demo.gif" alt="Kaste Demo" width="100%" />
</p>

## Features
- **Images (`Sharp`)**: Convert `PNG`, `JPG`, `WebP`, `AVIF`, `GIF`, `TIFF`, `BMP` → `WebP`, `AVIF`, `JPG`, `PNG`, or `PDF` with quality slider, max-width resize, and automatic EXIF & GPS stripping.
- **Videos (`FFmpeg` bundled offline)**: Convert `WebM`, `MP4`, `MOV`, `MKV`, `AVI` → `MP4 (H.264)`, `WebM (VP9)`, palette-optimized `GIF`, or `MP3` audio with live progress.
- **PDFs (`pdf-lib`)**: Optimize PDF streams, strip metadata, and merge 2+ PDFs into one file.
- **Clean UI**: Opens to a full-width dropzone with an on-demand **Settings** drawer and a built-in step-by-step **Guide**.

## Run from Source
```bash
npm install
npm start
```
