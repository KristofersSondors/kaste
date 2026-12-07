const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const sharp = require('sharp');
const rawFfmpegPath = require('ffmpeg-static');
const ffmpegPath = rawFfmpegPath.replace('app.asar', 'app.asar.unpacked');
const { PDFDocument } = require('pdf-lib');

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.tiff', '.tif', '.bmp']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v']);
const PDF_EXTS = new Set(['.pdf']);

function classifyFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (PDF_EXTS.has(ext)) return 'pdf';
  return 'unsupported';
}

function getDefaultTargetFormat(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const kind = classifyFile(filePath);
  if (kind === 'image') {
    return ext === '.webp' ? 'avif' : 'webp';
  }
  if (kind === 'video') {
    return ext === '.mp4' ? 'webm' : 'mp4';
  }
  if (kind === 'pdf') {
    return 'pdf-compress';
  }
  return '';
}

function resolveOutputPath(inputPath, targetExt, customOutputDir) {
  const dir = customOutputDir && fs.existsSync(customOutputDir)
    ? customOutputDir
    : path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  const cleanExt = targetExt.startsWith('.') ? targetExt : `.${targetExt}`;

  let candidate = path.join(dir, `${base}${cleanExt}`);
  if (path.resolve(candidate).toLowerCase() === path.resolve(inputPath).toLowerCase() || fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base}-kaste${cleanExt}`);
    let counter = 2;
    while (fs.existsSync(candidate)) {
      candidate = path.join(dir, `${base}-kaste-${counter}${cleanExt}`);
      counter += 1;
    }
  }
  return candidate;
}

async function convertImage({ inputPath, targetFormat, quality, maxWidth, stripMetadata, outputDir, onProgress }) {
  onProgress(15);
  const q = Math.min(100, Math.max(10, Number(quality) || 82));
  const mw = Number(maxWidth) || 0;

  if (targetFormat === 'pdf') {
    let pipeline = sharp(inputPath).rotate();
    if (mw > 0) {
      pipeline = pipeline.resize({ width: mw, withoutEnlargement: true });
    }
    const pngBuf = await pipeline.png().toBuffer();
    onProgress(60);

    const pdfDoc = await PDFDocument.create();
    const embedded = await pdfDoc.embedPng(pngBuf);
    const { width, height } = embedded.scale(1);
    const page = pdfDoc.addPage([width, height]);
    page.drawImage(embedded, { x: 0, y: 0, width, height });

    const outPath = resolveOutputPath(inputPath, 'pdf', outputDir);
    const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
    fs.writeFileSync(outPath, pdfBytes);
    onProgress(100);
    return outPath;
  }

  let pipeline = sharp(inputPath).rotate();
  if (mw > 0) {
    pipeline = pipeline.resize({ width: mw, withoutEnlargement: true });
  }
  if (!stripMetadata) {
    pipeline = pipeline.withMetadata();
  }

  onProgress(45);
  const ext = targetFormat === 'jpg' ? 'jpg' : targetFormat;
  const outPath = resolveOutputPath(inputPath, ext, outputDir);

  if (targetFormat === 'webp') {
    await pipeline.webp({ quality: q, effort: 5 }).toFile(outPath);
  } else if (targetFormat === 'avif') {
    await pipeline.avif({ quality: Math.max(15, Math.round(q * 0.78)), effort: 4 }).toFile(outPath);
  } else if (targetFormat === 'jpg') {
    await pipeline.jpeg({ quality: q, mozjpeg: true }).toFile(outPath);
  } else if (targetFormat === 'png') {
    await pipeline.png({ compressionLevel: 9, palette: q < 90, quality: q }).toFile(outPath);
  } else {
    throw new Error(`Unsupported image format: ${targetFormat}`);
  }

  onProgress(100);
  return outPath;
}

function parseTimeToSeconds(hhmmss) {
  const parts = hhmmss.split(':').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function convertVideo({ inputPath, targetFormat, videoPreset, stripMetadata, outputDir, onProgress }) {
  return new Promise((resolve, reject) => {
    const outPath = resolveOutputPath(inputPath, targetFormat, outputDir);
    const args = ['-y', '-i', inputPath];

    if (stripMetadata) {
      args.push('-map_metadata', '-1');
    }

    const preset = videoPreset || 'balanced';

    if (targetFormat === 'mp4') {
      const crf = preset === 'high' ? '18' : preset === 'compact' ? '28' : '23';
      args.push(
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', crf,
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-c:a', 'aac',
        '-b:a', preset === 'compact' ? '96k' : '128k'
      );
    } else if (targetFormat === 'webm') {
      const crf = preset === 'high' ? '24' : preset === 'compact' ? '38' : '32';
      args.push(
        '-c:v', 'libvpx-vp9',
        '-crf', crf,
        '-b:v', '0',
        '-deadline', 'good',
        '-cpu-used', '4',
        '-c:a', 'libopus',
        '-b:a', '96k'
      );
    } else if (targetFormat === 'gif') {
      const width = preset === 'compact' ? 640 : preset === 'high' ? 1080 : 800;
      const fps = preset === 'compact' ? 10 : preset === 'high' ? 15 : 12;
      args.push(
        '-vf',
        `fps=${fps},scale=min(${width}\\,iw):-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
        '-loop', '0'
      );
    } else if (targetFormat === 'mp3') {
      args.push('-vn', '-c:a', 'libmp3lame', '-q:a', '2');
    } else {
      reject(new Error(`Unsupported video format: ${targetFormat}`));
      return;
    }

    args.push(outPath);

    let totalDuration = 0;
    let stderrTail = '';
    onProgress(5);

    const proc = spawn(ffmpegPath, args, { windowsHide: true });

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderrTail = (stderrTail + text).slice(-1200);

      const durMatch = text.match(/Duration:\s*(\d+:\d+:\d+(?:\.\d+)?)/);
      if (durMatch) {
        totalDuration = parseTimeToSeconds(durMatch[1]);
      }

      const timeMatch = text.match(/time=(\d+:\d+:\d+(?:\.\d+)?)/);
      if (timeMatch && totalDuration > 0) {
        const current = parseTimeToSeconds(timeMatch[1]);
        const pct = Math.min(98, Math.max(8, Math.round((current / totalDuration) * 100)));
        onProgress(pct);
      }
    });

    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(outPath)) {
        onProgress(100);
        resolve(outPath);
      } else {
        reject(new Error(`FFmpeg failed (code ${code}): ${stderrTail.trim().split('\n').slice(-2).join(' ')}`));
      }
    });
  });
}

async function convertPdf({ inputPath, stripMetadata, outputDir, onProgress }) {
  onProgress(20);
  const bytes = fs.readFileSync(inputPath);
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });

  // Copy pages into a fresh document to drop unused/orphan objects
  const outDoc = await PDFDocument.create();
  const indices = srcDoc.getPageIndices();
  const copiedPages = await outDoc.copyPages(srcDoc, indices);
  copiedPages.forEach((p) => outDoc.addPage(p));
  onProgress(65);

  if (stripMetadata) {
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setSubject('');
    outDoc.setKeywords([]);
    outDoc.setProducer('');
    outDoc.setCreator('');
  } else {
    if (srcDoc.getTitle()) outDoc.setTitle(srcDoc.getTitle());
    if (srcDoc.getAuthor()) outDoc.setAuthor(srcDoc.getAuthor());
  }

  const outBytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  const outPath = resolveOutputPath(inputPath, 'pdf', outputDir);
  fs.writeFileSync(outPath, outBytes);
  onProgress(100);
  return outPath;
}

async function mergePdfs({ inputPaths, stripMetadata, outputDir }) {
  const merged = await PDFDocument.create();
  for (const p of inputPaths) {
    const bytes = fs.readFileSync(p);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    pages.forEach((pg) => merged.addPage(pg));
  }
  if (stripMetadata) {
    merged.setTitle('');
    merged.setAuthor('');
    merged.setProducer('');
    merged.setCreator('');
  }
  const dir = outputDir && fs.existsSync(outputDir) ? outputDir : path.dirname(inputPaths[0]);
  let outPath = path.join(dir, 'Kaste-merged.pdf');
  let i = 2;
  while (fs.existsSync(outPath)) {
    outPath = path.join(dir, `Kaste-merged-${i}.pdf`);
    i += 1;
  }
  const outBytes = await merged.save({ useObjectStreams: true });
  fs.writeFileSync(outPath, outBytes);
  return {
    outputPath: outPath,
    outputSize: fs.statSync(outPath).size,
  };
}

async function convertFile(job, onProgress = () => {}) {
  const kind = classifyFile(job.inputPath);
  const inputSize = fs.statSync(job.inputPath).size;
  let outputPath;

  if (kind === 'image') {
    outputPath = await convertImage({ ...job, onProgress });
  } else if (kind === 'video') {
    outputPath = await convertVideo({ ...job, onProgress });
  } else if (kind === 'pdf') {
    outputPath = await convertPdf({ ...job, onProgress });
  } else {
    throw new Error('Unsupported file type');
  }

  const outputSize = fs.statSync(outputPath).size;
  return {
    outputPath,
    inputSize,
    outputSize,
  };
}

module.exports = {
  classifyFile,
  getDefaultTargetFormat,
  convertFile,
  mergePdfs,
};
