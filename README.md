# EventPass Pro — Event Invitation & Pass Generation + QR Ticket Verification

A client-side web application for designing custom event passes, positioning attendee names, portraits, and signed QR codes on invitation cards, batch-exporting passes, and verifying tickets at entry gates via webcam or image upload.

## Features
- **Custom Card Upload & Built-in Templates**: Upload any PNG/JPG/WebP invitation card or start with built-in themed layouts.
- **Interactive Drag-and-Drop Placement**: Drag the **Attendee Name**, **Guest Photo**, and **QR Code** directly on the canvas or fine-tune coordinates, sizes, colors, and frame shapes (`circle`, `rounded`, `square`).
- **Single & Bulk Pass Export**: Issue individual high-resolution PNG passes or generate an entire batch as a downloadable `.zip` archive.
- **Built-in QR Ticket Scanner**:
  - Live webcam QR scanning (`jsQR`)
  - Upload a pass PNG screenshot to scan and verify
  - Manual Ticket ID lookup
  - FNV-1a signature validation and duplicate check-in prevention
- **Local Ticket Registry**: Searchable check-in table with JSON export/import backup.

## Quick Start
Open `index.html` directly in any modern browser, or serve locally with Python:

```bash
python -m http.server 8080
```
Then visit `http://localhost:8080`.
