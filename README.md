# LightPage PDF Converter

Convert black-background PDF slides to light pages in your browser. Choose white, a light preset, or a custom background color. Converted files download directly as PDFs.

## Use

Open the GitHub Pages site, add your PDFs, choose an output quality and page background, then select **Convert to PDF**. One converted file downloads automatically. For a batch, select **Download PDF** beside each completed file. Files are processed on your device and are not uploaded to the site.

Converted pages are stored as images inside the output PDFs, so selectable text may not carry over.

## Resize a photo

Use the **Resize a photo** section to choose one JPG, PNG, or WebP image. Enter a width or height in pixels; **Keep original proportions** is on by default. Choose an output format and select **Resize and download**. The photo is processed locally in the browser and downloaded as a new file.

## Source

This is a static site. `index.html`, `styles.css`, `app.js`, and `photo.js` are published directly with GitHub Pages. PDF.js and pdf-lib are included in `vendor/` so PDF conversion does not depend on an external CDN. Their license notices are in the same folder.

