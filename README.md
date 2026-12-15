# LightPage PDF Converter

Convert black-background PDF slides to white pages in your browser. Converted files download directly as PDFs.

## Use

Open the GitHub Pages site, add your PDFs, choose an output quality, then select **Convert to PDF**. One converted file downloads automatically. For a batch, select **Download PDF** beside each completed file. Files are processed on your device and are not uploaded to the site.

Converted pages are stored as images inside the output PDFs, so selectable text may not carry over.

## Source

This is a static site. `index.html`, `styles.css`, and `app.js` are published directly with GitHub Pages. PDF.js and pdf-lib are included in `vendor/` so conversion does not depend on an external CDN. Their license notices are in the same folder.
