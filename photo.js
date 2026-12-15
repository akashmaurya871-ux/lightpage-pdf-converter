const photoInput = document.querySelector('#photoInput');
const photoDetails = document.querySelector('#photoDetails');
const photoPreview = document.querySelector('#photoPreview');
const photoPreviewImage = document.querySelector('#photoPreviewImage');
const photoForm = document.querySelector('#photoForm');
const photoWidth = document.querySelector('#photoWidth');
const photoHeight = document.querySelector('#photoHeight');
const photoRatio = document.querySelector('#photoRatio');
const photoFormat = document.querySelector('#photoFormat');
const photoResizeBtn = document.querySelector('#photoResizeBtn');
const photoNotice = document.querySelector('#photoNotice');

let selectedPhoto = null;
let originalWidth = 0;
let originalHeight = 0;
let previewUrl = null;
let selectionVersion = 0;

function photoMessage(message, tone = '') {
  photoNotice.textContent = message;
  photoNotice.className = `notice ${tone}`;
}

function clearPhoto() {
  selectedPhoto = null;
  originalWidth = originalHeight = 0;
  photoWidth.value = photoHeight.value = '';
  photoWidth.disabled = photoHeight.disabled = photoResizeBtn.disabled = true;
  photoDetails.textContent = 'No photo selected';
  photoPreview.hidden = true;
  photoPreviewImage.removeAttribute('src');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
}

photoInput.addEventListener('change', async () => {
  const version = ++selectionVersion;
  clearPhoto();
  const file = photoInput.files[0];
  photoInput.value = '';
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    photoMessage('Choose a JPG, PNG, or WebP photo.', 'error');
    return;
  }
  try {
    const bitmap = await createImageBitmap(file);
    if (version !== selectionVersion) { bitmap.close(); return; }
    originalWidth = bitmap.width;
    originalHeight = bitmap.height;
    bitmap.close();
    selectedPhoto = file;
    photoWidth.value = String(originalWidth);
    photoHeight.value = String(originalHeight);
    photoWidth.disabled = photoHeight.disabled = photoResizeBtn.disabled = false;
    photoFormat.value = file.type;
    photoDetails.textContent = `${file.name} · Original: ${originalWidth} × ${originalHeight} pixels`;
    previewUrl = URL.createObjectURL(file);
    photoPreviewImage.src = previewUrl;
    photoPreview.hidden = false;
    photoMessage('Set the new dimensions, then resize and download.');
  } catch (error) {
    console.error(error);
    clearPhoto();
    photoMessage('This photo could not be opened. Try another image.', 'error');
  }
});

photoWidth.addEventListener('input', () => {
  if (photoRatio.checked && originalWidth && photoWidth.value) {
    photoHeight.value = String(Math.max(1, Math.round(Number(photoWidth.value) * originalHeight / originalWidth)));
  }
});

photoHeight.addEventListener('input', () => {
  if (photoRatio.checked && originalHeight && photoHeight.value) {
    photoWidth.value = String(Math.max(1, Math.round(Number(photoHeight.value) * originalWidth / originalHeight)));
  }
});

photoRatio.addEventListener('change', () => {
  if (photoRatio.checked && originalWidth && photoWidth.value) {
    photoHeight.value = String(Math.max(1, Math.round(Number(photoWidth.value) * originalHeight / originalWidth)));
  }
});

photoForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!selectedPhoto) return;
  const sourceFile = selectedPhoto;
  const format = photoFormat.value;
  const width = Number(photoWidth.value);
  const height = Number(photoHeight.value);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 12000 || height > 12000 || width * height > 50000000) {
    photoMessage('Use dimensions up to 12,000 pixels per side and 50 million pixels total.', 'error');
    return;
  }
  photoResizeBtn.disabled = true;
  photoInput.disabled = true;
  photoMessage('Resizing your photo…');
  let bitmap;
  const canvas = document.createElement('canvas');
  try {
    bitmap = await createImageBitmap(sourceFile);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create an image canvas.');
    if (format === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Could not save the resized photo.')), format, .92));
    if (blob.type !== format) throw new Error('This browser cannot save that image format.');
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[format];
    const basename = sourceFile.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_') || 'photo';
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${basename}_${width}x${height}.${extension}`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    photoMessage(`Resized photo downloaded: ${width} × ${height} pixels.`, 'success');
  } catch (error) {
    console.error(error);
    photoMessage(error.message || 'Could not resize this photo.', 'error');
  } finally {
    bitmap?.close();
    canvas.width = canvas.height = 0;
    photoInput.disabled = false;
    photoResizeBtn.disabled = !selectedPhoto;
  }
});

