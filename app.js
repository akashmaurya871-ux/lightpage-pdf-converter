import * as pdfjsLib from './vendor/pdf.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.mjs', import.meta.url).href;

const fileInput = document.querySelector('#fileInput');
const dropzone = document.querySelector('#dropzone');
const queuePanel = document.querySelector('#queuePanel');
const fileList = document.querySelector('#fileList');
const fileCount = document.querySelector('#fileCount');
const clearBtn = document.querySelector('#clearBtn');
const convertBtn = document.querySelector('#convertBtn');
const quality = document.querySelector('#quality');
const backgroundColor = document.querySelector('#backgroundColor');
const customColor = document.querySelector('#customColor');
const customColorSetting = document.querySelector('#customColorSetting');
const progressPanel = document.querySelector('#progressPanel');
const progressText = document.querySelector('#progressText');
const progressPercent = document.querySelector('#progressPercent');
const progressBar = document.querySelector('#progressBar');
const notice = document.querySelector('#notice');
const files = [];
let busy = false;

function setNotice(message, tone = '') {
  notice.textContent = message;
  notice.className = `notice ${tone}`;
}

function formatSize(bytes) {
  return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}

function renderQueue() {
  queuePanel.hidden = files.length === 0;
  fileCount.textContent = String(files.length);
  convertBtn.disabled = busy || files.length === 0;
  clearBtn.disabled = busy;
  quality.disabled = busy;
  backgroundColor.disabled = busy;
  customColor.disabled = busy;
  fileList.replaceChildren();
  files.forEach((item, index) => {
    const li = document.createElement('li');
    const icon = document.createElement('span');
    icon.className = 'file-icon';
    icon.textContent = 'PDF';
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = item.file.name;
    name.title = item.file.name;
    const size = document.createElement('span');
    size.className = 'file-size';
    size.textContent = formatSize(item.file.size);
    const status = document.createElement('span');
    status.className = `file-status ${item.status === 'Done' ? 'done' : item.status === 'Error' ? 'error' : ''}`;
    status.textContent = item.status;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-file';
    remove.setAttribute('aria-label', `Remove ${item.file.name}`);
    remove.textContent = '×';
    remove.disabled = busy;
    remove.addEventListener('click', () => { files.splice(index, 1); renderQueue(); });
    li.append(icon, name, size);
    if (item.result) {
      const download = document.createElement('button');
      download.type = 'button';
      download.className = 'download-file';
      download.textContent = 'Download PDF';
      download.setAttribute('aria-label', `Download converted ${item.file.name}`);
      download.addEventListener('click', () => downloadPdf(item.result));
      li.append(download);
    } else {
      li.append(status);
    }
    li.append(remove);
    fileList.append(li);
  });
}

function addFiles(candidateFiles) {
  if (busy) return;
  let added = 0;
  for (const file of candidateFiles) {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') continue;
    if (files.some(item => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)) continue;
    files.push({ file, status: 'Ready' });
    added++;
  }
  renderQueue();
  setNotice(added ? `${files.length} PDF${files.length === 1 ? '' : 's'} ready. Your files stay on your device.` : 'Choose PDF files to continue.');
}

dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fileInput.click(); } });
fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
for (const eventName of ['dragenter', 'dragover']) dropzone.addEventListener(eventName, event => { event.preventDefault(); dropzone.classList.add('dragover'); });
for (const eventName of ['dragleave', 'drop']) dropzone.addEventListener(eventName, event => { event.preventDefault(); dropzone.classList.remove('dragover'); });
dropzone.addEventListener('drop', event => addFiles(event.dataTransfer.files));
clearBtn.addEventListener('click', () => { files.length = 0; progressPanel.hidden = true; renderQueue(); setNotice('Your files are processed in this browser. Nothing is uploaded.'); });
backgroundColor.addEventListener('change', () => { customColorSetting.hidden = backgroundColor.value !== 'custom'; });

function selectedBackground() {
  const hex = backgroundColor.value === 'custom' ? customColor.value : backgroundColor.value;
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}

function isDarkPage(data, width, height) {
  let dark = 0;
  let sampled = 0;
  for (const fy of [.08, .2, .35, .5, .65, .8, .92]) {
    for (const fx of [.08, .2, .35, .5, .65, .8, .92]) {
      const p = (Math.floor(fy * (height-1)) * width + Math.floor(fx * (width-1))) * 4;
      const luminance = .2126*data[p] + .7152*data[p+1] + .0722*data[p+2];
      if (luminance < 75) dark++;
      sampled++;
    }
  }
  return dark / sampled > .48;
}

function isColored(data, width, height, x, y) {
  if (x < 0 || x >= width || y < 0 || y >= height) return false;
  const p = (y * width + x) * 4;
  const r = data[p], g = data[p+1], b = data[p+2];
  return Math.max(r,g,b) > 105 && Math.max(r,g,b) - Math.min(r,g,b) > 65;
}

function isBrightNeutral(data, width, height, x, y) {
  if (x < 0 || x >= width || y < 0 || y >= height) return false;
  const p = (y * width + x) * 4;
  const r = data[p], g = data[p+1], b = data[p+2];
  return Math.min(r,g,b) > 150 && Math.max(r,g,b) - Math.min(r,g,b) < 25;
}

function findLargeColorBlock(data, width, height) {
  const dx = Math.max(1, Math.floor(width / 320));
  const dy = Math.max(1, Math.floor(height / 240));
  let left = width, right = 0, top = height, bottom = 0;
  let acceptedRows = 0;
  for (let y = 0; y < height; y += dy) {
    let count = 0, rowLeft = width, rowRight = 0;
    for (let x = 0; x < width; x += dx) {
      if (isColored(data, width, height, x, y)) { count++; rowLeft = Math.min(rowLeft, x); rowRight = Math.max(rowRight, x); }
    }
    if (count * dx / width > .25 && rowRight - rowLeft > width * .2) {
      acceptedRows++;
      left = Math.min(left, rowLeft); right = Math.max(right, rowRight);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  return acceptedRows * dy > height * .04 ? { left: Math.max(0,left-dx), right: Math.min(width-1,right+dx), top: Math.max(0,top-dy), bottom: Math.min(height-1,bottom+dy) } : null;
}

function findLightMarginRows(data, width, height) {
  const rows = new Uint8Array(height);
  const dx = Math.max(1, Math.floor(width / 120));
  for (let y = 0; y < height; y++) {
    let light = 0, count = 0;
    for (let x = 0; x < width; x += dx) { light += Number(isBrightNeutral(data,width,height,x,y)); count++; }
    if (light / count > .72) rows[y] = 1;
  }
  return rows;
}

function localColorPeak(data, width, height, x, y, current) {
  let peak = current;
  for (let dy = -4; dy <= 4; dy += 2) {
    const yy = y + dy;
    if (yy < 0 || yy >= height) continue;
    for (let dx = -4; dx <= 4; dx += 2) {
      const xx = x + dx;
      if (xx < 0 || xx >= width) continue;
      const p = (yy * width + xx) * 4;
      const r = data[p], g = data[p+1], b = data[p+2];
      const high = Math.max(r,g,b);
      if (high > peak && high - Math.min(r,g,b) > Math.max(10, high * .2)) peak = high;
    }
  }
  return peak;
}

function recolor(imageData, background) {
  const { data, width, height } = imageData;
  if (!isDarkPage(data, width, height)) {
    if (background.every(channel => channel === 255)) return false;
    for (let p = 0; p < data.length; p += 4) {
      const r = data[p], g = data[p+1], b = data[p+2];
      const high = Math.max(r, g, b), low = Math.min(r, g, b);
      if (high - low < 18) {
        const amount = (r + g + b) / (3 * 255);
        for (let channel = 0; channel < 3; channel++) data[p + channel] = Math.round(background[channel] * amount);
      }
    }
    return true;
  }
  const original = new Uint8ClampedArray(data);
  const distance = Math.max(8, Math.round(width / 200));
  const colorBlock = findLargeColorBlock(original, width, height);
  const lightMarginRows = findLightMarginRows(original, width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (lightMarginRows[y]) { for (let channel = 0; channel < 3; channel++) data[p + channel] = background[channel]; continue; }
      if (colorBlock && x >= colorBlock.left && x <= colorBlock.right && y >= colorBlock.top && y <= colorBlock.bottom) continue;
      const r = original[p], g = original[p+1], b = original[p+2];
      const high = Math.max(r,g,b), low = Math.min(r,g,b);
      if (high - low < Math.max(12, high * .14)) {
        if (high > 150) {
          const brightNeighbors = Number(isBrightNeutral(original,width,height,x-distance,y)) + Number(isBrightNeutral(original,width,height,x+distance,y)) + Number(isBrightNeutral(original,width,height,x,y-distance)) + Number(isBrightNeutral(original,width,height,x,y+distance));
          if (brightNeighbors >= 3) { for (let channel = 0; channel < 3; channel++) data[p + channel] = background[channel]; continue; }
        }
        const v = 255 - Math.round((r+g+b)/3);
        for (let channel = 0; channel < 3; channel++) data[p + channel] = Math.round(background[channel] * v / 255);
      } else {
        // Estimate stroke opacity from nearby pixels, so naturally dark colors
        // remain solid rather than turning pale on the new white background.
        const opacity = high / localColorPeak(original, width, height, x, y, high);
        const hueR = r / high, hueG = g / high, hueB = b / high;
        const hueLuminance = .2126*hueR + .7152*hueG + .0722*hueB;
        const peakInk = Math.min(220, 105 / Math.max(.1, hueLuminance));
        data[p] = Math.round(background[0]*(1-opacity) + peakInk*hueR*opacity);
        data[p+1] = Math.round(background[1]*(1-opacity) + peakInk*hueG*opacity);
        data[p+2] = Math.round(background[2]*(1-opacity) + peakInk*hueB*opacity);
      }
    }
  }
  return true;
}

function updateProgress(value, label) {
  const percentage = Math.round(value * 100);
  progressPanel.hidden = false;
  progressText.textContent = label;
  progressPercent.textContent = `${percentage}%`;
  progressBar.style.width = `${percentage}%`;
}

async function canvasJpeg(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? blob.arrayBuffer().then(resolve, reject) : reject(new Error('Could not export page image')), 'image/jpeg', .95));
}

async function convertFile(file, fileIndex, totalFiles, background) {
  const input = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: input, useSystemFonts: true });
  const source = await loadingTask.promise;
  const output = await PDFLib.PDFDocument.create();
  const scale = Number(quality.value);
  try {
    for (let n = 1; n <= source.numPages; n++) {
      updateProgress((fileIndex + (n-1)/source.numPages) / totalFiles, `${file.name} · page ${n} of ${source.numPages}`);
      const page = await source.getPage(n);
      const native = page.getViewport({ scale: 1 });
      const cappedScale = Math.min(scale, Math.sqrt(16000000 / (native.width * native.height)));
      const viewport = page.getViewport({ scale: cappedScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      await page.render({ canvasContext: ctx, viewport, background: '#ffffff' }).promise;
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      if (recolor(pixels, background)) ctx.putImageData(pixels, 0, 0);
      const image = await output.embedJpg(await canvasJpeg(canvas));
      const outPage = output.addPage([native.width, native.height]);
      outPage.drawImage(image, { x: 0, y: 0, width: native.width, height: native.height });
      canvas.width = canvas.height = 0;
      page.cleanup();
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    return await output.save();
  } finally {
    await loadingTask.destroy();
  }
}

function safeFilename(name) {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\.pdf$/i, '') || 'document';
}

function downloadPdf(result) {
  const url = URL.createObjectURL(new Blob([result.bytes], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = result.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

convertBtn.addEventListener('click', async () => {
  if (busy || !files.length) return;
  if (!window.PDFLib) { setNotice('PDF tools could not load. Check your connection and refresh the page.', 'error'); return; }
  busy = true;
  for (const item of files) { item.result = null; item.status = 'Ready'; }
  renderQueue();
  setNotice('Converting PDFs. Keep this tab open until conversion finishes.');
  let succeeded = 0;
  let failed = 0;
  const names = new Set();
  const background = selectedBackground();
  const suffix = background.every(channel => channel === 255) ? 'white' : 'colored';
  try {
    for (let i = 0; i < files.length; i++) {
      const item = files[i];
      item.status = 'Converting';
      renderQueue();
      try {
        const pdf = await convertFile(item.file, i, files.length, background);
        let name = `${safeFilename(item.file.name)}_${suffix}.pdf`;
        let duplicate = 2;
        while (names.has(name.toLowerCase())) name = `${safeFilename(item.file.name)}_${suffix}_${duplicate++}.pdf`;
        names.add(name.toLowerCase());
        item.result = { bytes: pdf, name };
        item.status = 'Done';
        succeeded++;
      } catch (error) {
        console.error(error);
        item.status = 'Error';
        failed++;
      }
      renderQueue();
    }
    if (!succeeded) throw new Error('No PDFs could be converted. Check that the files open normally.');
    updateProgress(1, 'PDF conversion complete');
    if (files.length === 1) downloadPdf(files[0].result);
    setNotice(
      files.length === 1
        ? `Converted PDF downloaded${failed ? `; ${failed} could not be converted` : ''}.`
        : `${succeeded} converted PDF${succeeded === 1 ? '' : 's'} ready. Select Download PDF beside each file${failed ? `; ${failed} could not be converted` : ''}.`,
      failed ? 'error' : 'success'
    );
  } catch (error) {
    console.error(error);
    setNotice(error.message || 'Conversion failed. Please try again.', 'error');
  } finally {
    busy = false;
    renderQueue();
  }
});
