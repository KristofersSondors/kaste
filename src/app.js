(() => {
  const dropzone = document.getElementById('dropzone');
  const addFilesBtn = document.getElementById('addFilesBtn');
  const tourTriggerBtn = document.getElementById('tourTriggerBtn');
  const settingsToggleBtn = document.getElementById('settingsToggleBtn');
  const settingsDrawer = document.getElementById('settingsDrawer');
  const settingsBackdrop = document.getElementById('settingsBackdrop');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const queueWrap = document.getElementById('queueWrap');
  const queueTitle = document.getElementById('queueTitle');
  const queueList = document.getElementById('queueList');
  const mergePdfsBtn = document.getElementById('mergePdfsBtn');
  const clearQueueBtn = document.getElementById('clearQueueBtn');
  const actionBar = document.getElementById('actionBar');
  const summaryText = document.getElementById('summaryText');
  const convertAllBtn = document.getElementById('convertAllBtn');

  const tourBackdrop = document.getElementById('tourBackdrop');
  const tourSpotlight = document.getElementById('tourSpotlight');
  const tourStepBadge = document.getElementById('tourStepBadge');
  const tourTitle = document.getElementById('tourTitle');
  const tourDesc = document.getElementById('tourDesc');
  const tourChips = document.getElementById('tourChips');
  const tourDots = document.getElementById('tourDots');
  const tourSkipBtn = document.getElementById('tourSkipBtn');
  const tourBackBtn = document.getElementById('tourBackBtn');
  const tourNextBtn = document.getElementById('tourNextBtn');

  const qualityRange = document.getElementById('qualityRange');
  const qualityValue = document.getElementById('qualityValue');
  const maxWidthSelect = document.getElementById('maxWidthSelect');
  const stripExifCheck = document.getElementById('stripExifCheck');
  const videoPresetSelect = document.getElementById('videoPresetSelect');
  const stripPdfMetaCheck = document.getElementById('stripPdfMetaCheck');
  const outputFolderPath = document.getElementById('outputFolderPath');
  const chooseFolderBtn = document.getElementById('chooseFolderBtn');
  const resetFolderBtn = document.getElementById('resetFolderBtn');
  const toastEl = document.getElementById('toast');

  const FORMAT_OPTIONS = {
    image: [
      { value: 'webp', label: 'WebP' },
      { value: 'avif', label: 'AVIF' },
      { value: 'jpg', label: 'JPG' },
      { value: 'png', label: 'PNG' },
      { value: 'pdf', label: 'PDF' },
    ],
    video: [
      { value: 'mp4', label: 'MP4 (H.264)' },
      { value: 'webm', label: 'WebM (VP9)' },
      { value: 'gif', label: 'GIF' },
      { value: 'mp3', label: 'MP3 (Audio)' },
    ],
    pdf: [
      { value: 'pdf-compress', label: 'Optimize PDF' },
    ],
  };

  const state = {
    items: [],
    isRunning: false,
    outputDir: null,
    toastTimer: null,
  };

  function showToast(msg, ms = 2600) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, ms);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function addFilePaths(paths) {
    if (!paths || paths.length === 0) return;
    const inspected = await window.kasteAPI.inspectFiles(paths);
    if (inspected.length === 0) {
      showToast('No supported images, videos, or PDFs found');
      return;
    }

    let added = 0;
    for (const f of inspected) {
      if (state.items.some((it) => it.inputPath === f.inputPath)) continue;
      state.items.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...f,
        status: 'ready', // ready | running | done | error
        progress: 0,
        outputPath: null,
        outputSize: null,
        error: null,
      });
      added += 1;
    }

    if (added > 0) {
      render();
    }
  }

  function render() {
    const hasItems = state.items.length > 0;
    dropzone.classList.toggle('compact', hasItems);
    queueWrap.hidden = !hasItems;

    const pdfCount = state.items.filter((i) => i.kind === 'pdf').length;
    mergePdfsBtn.hidden = pdfCount < 2 || state.isRunning;

    queueTitle.textContent = `${state.items.length} ${state.items.length === 1 ? 'file' : 'files'}`;

    const pendingCount = state.items.filter((i) => i.status === 'ready' || i.status === 'error').length;
    convertAllBtn.disabled = state.isRunning || pendingCount === 0;
    convertAllBtn.textContent = state.isRunning
      ? 'Converting…'
      : pendingCount > 0
      ? `Convert ${pendingCount === state.items.length ? 'all' : pendingCount}`
      : 'All converted';

    // Summary
    const doneItems = state.items.filter((i) => i.status === 'done' && i.outputSize != null);
    if (doneItems.length > 0) {
      const totalIn = doneItems.reduce((acc, i) => acc + i.size, 0);
      const totalOut = doneItems.reduce((acc, i) => acc + i.outputSize, 0);
      const saved = totalIn - totalOut;
      const pct = totalIn > 0 ? Math.round((saved / totalIn) * 100) : 0;
      summaryText.textContent =
        saved > 0
          ? `${doneItems.length} converted · Saved ${formatBytes(saved)} (${pct}%)`
          : `${doneItems.length} converted · ${formatBytes(totalOut)} total`;
    } else if (hasItems) {
      const totalSize = state.items.reduce((acc, i) => acc + i.size, 0);
      summaryText.textContent = `Ready · ${formatBytes(totalSize)} queued`;
    } else {
      summaryText.textContent = 'Files never leave your computer.';
    }

    queueList.innerHTML = '';
    for (const item of state.items) {
      const row = document.createElement('div');
      row.className = 'queue-item';

      const badge = document.createElement('div');
      badge.className = 'kind-badge';
      badge.textContent = item.kind === 'image' ? 'IMG' : item.kind === 'video' ? 'VID' : 'PDF';

      const main = document.createElement('div');
      main.className = 'item-main';

      const nameEl = document.createElement('div');
      nameEl.className = 'item-name';
      nameEl.textContent = item.name;
      nameEl.title = item.inputPath;

      const subEl = document.createElement('div');
      subEl.className = 'item-sub';

      if (item.status === 'done') {
        const diff = item.size - item.outputSize;
        const pct = item.size > 0 ? Math.round((diff / item.size) * 100) : 0;
        const sizeSpan = document.createElement('span');
        sizeSpan.textContent = `${formatBytes(item.size)} → ${formatBytes(item.outputSize)}`;
        subEl.appendChild(sizeSpan);

        if (pct > 0) {
          const pill = document.createElement('span');
          pill.className = 'savings-pill';
          pill.textContent = `-${pct}%`;
          subEl.appendChild(pill);
        }
      } else if (item.status === 'error') {
        const errSpan = document.createElement('span');
        errSpan.className = 'error-pill';
        errSpan.textContent = item.error || 'Failed';
        subEl.appendChild(errSpan);
      } else if (item.status === 'running') {
        subEl.textContent = `Converting… ${item.progress}%`;
      } else {
        subEl.textContent = `${item.ext} · ${formatBytes(item.size)}`;
      }

      main.appendChild(nameEl);
      main.appendChild(subEl);

      if (item.status === 'running') {
        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        fill.style.width = `${item.progress}%`;
        track.appendChild(fill);
        main.appendChild(track);
      }

      const formatWrap = document.createElement('div');
      formatWrap.className = 'item-format';
      const select = document.createElement('select');
      select.disabled = state.isRunning;
      const opts = FORMAT_OPTIONS[item.kind] || [];
      opts.forEach((opt) => {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === item.targetFormat) o.selected = true;
        select.appendChild(o);
      });
      select.addEventListener('change', () => {
        item.targetFormat = select.value;
        if (item.status === 'done') {
          item.status = 'ready';
          item.progress = 0;
          render();
        }
      });
      formatWrap.appendChild(select);

      const actions = document.createElement('div');
      actions.className = 'item-actions';

      if (item.status === 'done' && item.outputPath) {
        const showBtn = document.createElement('button');
        showBtn.className = 'btn btn-secondary btn-xs';
        showBtn.textContent = 'Show';
        showBtn.addEventListener('click', () => window.kasteAPI.showInFolder(item.outputPath));
        actions.appendChild(showBtn);
      }

      const removeBtn = document.createElement('button');
      removeBtn.className = 'btn btn-text btn-xs';
      removeBtn.textContent = '✕';
      removeBtn.title = 'Remove';
      removeBtn.disabled = state.isRunning;
      removeBtn.addEventListener('click', () => {
        state.items = state.items.filter((x) => x.id !== item.id);
        render();
      });
      actions.appendChild(removeBtn);

      row.appendChild(badge);
      row.appendChild(main);
      row.appendChild(formatWrap);
      row.appendChild(actions);
      queueList.appendChild(row);
    }
  }

  async function runConvertAll() {
    if (state.isRunning) return;
    const targets = state.items.filter((i) => i.status === 'ready' || i.status === 'error');
    if (targets.length === 0) return;

    state.isRunning = true;
    render();

    let okCount = 0;
    for (const item of targets) {
      item.status = 'running';
      item.progress = 5;
      item.error = null;
      render();

      const res = await window.kasteAPI.convertFile({
        id: item.id,
        inputPath: item.inputPath,
        targetFormat: item.targetFormat,
        quality: Number(qualityRange.value),
        maxWidth: Number(maxWidthSelect.value),
        stripMetadata: item.kind === 'pdf' ? stripPdfMetaCheck.checked : stripExifCheck.checked,
        videoPreset: videoPresetSelect.value,
        outputDir: state.outputDir,
      });

      if (res && res.ok) {
        item.status = 'done';
        item.progress = 100;
        item.outputPath = res.outputPath;
        item.outputSize = res.outputSize;
        okCount += 1;
      } else {
        item.status = 'error';
        item.error = (res && res.error) || 'Conversion failed';
      }
      render();
    }

    state.isRunning = false;
    render();
    if (okCount > 0) {
      showToast(`Converted ${okCount} ${okCount === 1 ? 'file' : 'files'}`);
    }
  }

  async function runMergePdfs() {
    const pdfs = state.items.filter((i) => i.kind === 'pdf').map((i) => i.inputPath);
    if (pdfs.length < 2) return;

    state.isRunning = true;
    render();
    const res = await window.kasteAPI.mergePdfs({
      inputPaths: pdfs,
      stripMetadata: stripPdfMetaCheck.checked,
      outputDir: state.outputDir,
    });
    state.isRunning = false;
    render();

    if (res && res.ok) {
      showToast(`Merged ${pdfs.length} PDFs (${formatBytes(res.outputSize)})`);
      window.kasteAPI.showInFolder(res.outputPath);
    } else {
      showToast((res && res.error) || 'PDF merge failed');
    }
  }

  // Live progress updates from Electron main
  window.kasteAPI.onProgress(({ id, percent }) => {
    const item = state.items.find((i) => i.id === id);
    if (item && item.status === 'running') {
      item.progress = percent;
      render();
    }
  });

  // Drag & drop across the whole window
  ['dragenter', 'dragover'].forEach((evtName) => {
    window.addEventListener(evtName, (e) => {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evtName) => {
    window.addEventListener(evtName, (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
    });
  });

  window.addEventListener('drop', async (e) => {
    const files = Array.from(e.dataTransfer.files || []);
    const paths = files.map((f) => window.kasteAPI.getPathForFile(f)).filter(Boolean);
    await addFilePaths(paths);
  });

  async function handleBrowse() {
    const paths = await window.kasteAPI.pickFiles();
    await addFilePaths(paths);
  }

  dropzone.addEventListener('click', handleBrowse);
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleBrowse();
    }
  });
  addFilesBtn.addEventListener('click', handleBrowse);

  clearQueueBtn.addEventListener('click', () => {
    if (state.isRunning) return;
    state.items = [];
    render();
  });

  convertAllBtn.addEventListener('click', runConvertAll);
  mergePdfsBtn.addEventListener('click', runMergePdfs);

  qualityRange.addEventListener('input', () => {
    qualityValue.textContent = `${qualityRange.value}%`;
  });

  chooseFolderBtn.addEventListener('click', async () => {
    const dir = await window.kasteAPI.pickOutputFolder();
    if (dir) {
      state.outputDir = dir;
      outputFolderPath.textContent = dir;
      outputFolderPath.title = dir;
      resetFolderBtn.hidden = false;
    }
  });

  resetFolderBtn.addEventListener('click', () => {
    state.outputDir = null;
    outputFolderPath.textContent = 'Same as original';
    outputFolderPath.title = '';
    resetFolderBtn.hidden = true;
  });

  // =========================================================================
  // Settings Drawer (hidden by default on open)
  // =========================================================================

  function setSettingsOpen(open) {
    settingsDrawer.hidden = !open;
    settingsBackdrop.hidden = !open;
    settingsToggleBtn.classList.toggle('active', open);
  }

  settingsToggleBtn.addEventListener('click', () => {
    setSettingsOpen(settingsDrawer.hidden);
  });
  closeSettingsBtn.addEventListener('click', () => setSettingsOpen(false));
  settingsBackdrop.addEventListener('click', () => setSettingsOpen(false));

  // =========================================================================
  // Classic Step-by-Step Tutorial (Next / Back / Skip)
  // =========================================================================

  const TOUR_STORAGE_KEY = 'kaste_tour_completed_v1';
  const TOUR_STEPS = [
    {
      title: 'Drop your files here',
      desc: 'Drag and drop any image, video, or PDF directly into this area — or click it to browse. Everything runs 100% offline on your PC.',
      target: () => dropzone,
    },
    {
      title: 'Choose what to convert to',
      desc: 'Once files are added, each row gets its own format dropdown so you can pick the exact output format per file:',
      chips: [
        ['Images (PNG, JPG, WebP…)', '→ WebP, AVIF, JPG, PNG, PDF'],
        ['Videos (WebM, MP4, MOV…)', '→ MP4, WebM, GIF, MP3'],
        ['PDF Documents', '→ Optimize size or Merge 2+ PDFs'],
      ],
      target: () => (queueWrap.hidden ? dropzone : queueWrap),
    },
    {
      title: 'Adjust quality in Settings',
      desc: 'Click Settings in the top-right anytime to control image quality, max width, EXIF/GPS stripping, video compression, and output folder.',
      target: () => settingsToggleBtn,
    },
    {
      title: 'Convert & open your files',
      desc: 'Click Convert all when ready. You will see live progress, exact % space saved, and a Show button to jump straight to your converted file.',
      target: () => actionBar,
    },
  ];

  let tourIndex = 0;

  function positionSpotlight(el) {
    if (!el) {
      tourSpotlight.hidden = true;
      tourBackdrop.classList.remove('has-spotlight');
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      tourSpotlight.hidden = true;
      tourBackdrop.classList.remove('has-spotlight');
      return;
    }
    const pad = 6;
    tourSpotlight.style.top = `${Math.max(4, rect.top - pad)}px`;
    tourSpotlight.style.left = `${Math.max(4, rect.left - pad)}px`;
    tourSpotlight.style.width = `${rect.width + pad * 2}px`;
    tourSpotlight.style.height = `${rect.height + pad * 2}px`;
    tourSpotlight.hidden = false;
    tourBackdrop.classList.add('has-spotlight');
  }

  function renderTourStep() {
    const step = TOUR_STEPS[tourIndex];
    tourStepBadge.textContent = `Step ${tourIndex + 1} of ${TOUR_STEPS.length}`;
    tourTitle.textContent = step.title;
    tourDesc.textContent = step.desc;

    if (step.chips && step.chips.length > 0) {
      tourChips.innerHTML = '';
      step.chips.forEach(([left, right]) => {
        const row = document.createElement('div');
        row.className = 'tour-chip-row';
        const l = document.createElement('span');
        l.textContent = left;
        const r = document.createElement('span');
        r.textContent = right;
        row.appendChild(l);
        row.appendChild(r);
        tourChips.appendChild(row);
      });
      tourChips.hidden = false;
    } else {
      tourChips.hidden = true;
    }

    tourDots.innerHTML = '';
    TOUR_STEPS.forEach((_, idx) => {
      const dot = document.createElement('span');
      dot.className = 'tour-dot' + (idx === tourIndex ? ' active' : '');
      tourDots.appendChild(dot);
    });

    tourBackBtn.hidden = tourIndex === 0;
    tourNextBtn.textContent = tourIndex === TOUR_STEPS.length - 1 ? 'Got it' : 'Next';
    positionSpotlight(step.target());
  }

  function openTour() {
    setSettingsOpen(false);
    tourIndex = 0;
    tourBackdrop.hidden = false;
    renderTourStep();
  }

  function closeTour() {
    tourBackdrop.hidden = true;
    tourSpotlight.hidden = true;
    tourBackdrop.classList.remove('has-spotlight');
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {}
  }

  tourTriggerBtn.addEventListener('click', openTour);
  tourSkipBtn.addEventListener('click', closeTour);
  tourBackBtn.addEventListener('click', () => {
    if (tourIndex > 0) {
      tourIndex -= 1;
      renderTourStep();
    }
  });
  tourNextBtn.addEventListener('click', () => {
    if (tourIndex < TOUR_STEPS.length - 1) {
      tourIndex += 1;
      renderTourStep();
    } else {
      closeTour();
    }
  });

  window.addEventListener('resize', () => {
    if (!tourBackdrop.hidden) {
      renderTourStep();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!tourBackdrop.hidden) closeTour();
      else if (!settingsDrawer.hidden) setSettingsOpen(false);
    }
  });

  render();

  // Show the quick tutorial automatically on first launch
  try {
    if (!localStorage.getItem(TOUR_STORAGE_KEY)) {
      setTimeout(openTour, 260);
    }
  } catch {}
})();
