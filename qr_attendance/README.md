# AttendQR Pro — QR-Based Smart Attendance Management System

A web-based classroom attendance system built with **HTML, CSS, JavaScript, Python Flask, and SQLite**, designed with a dark slate and indigo interface.

## Features
1. **Admin Dashboard (`/`)**: Teachers enter a subject name and generate a unique session QR code.
2. **QR Code Generation (`qrcode.js`)**: Encodes the session check-in URL (`http://<host>:5000/attend/<session_id>`) into a scannable QR code.
3. **QR Scanning (`jsQR` + Smartphone Camera)**: Students can scan directly with their phone's native camera app or use the built-in browser webcam scanner at `/attend`.
4. **Student Registration**: Students enter their full name and roll number; duplicate roll numbers for the same session are automatically blocked.
5. **SQLite Attendance Records (`attendance.db`)**: Automatically logs attendance with date and time, displays live check-ins on the dashboard, and supports CSV export (`/api/export-csv`).

## Project Structure
```text
qr_attendance/
├── app.py
├── README.md
├── static/
│   └── styles.css
└── templates/
    ├── admin.html
    └── student.html
```

## Quick Start
1. Install Flask:
   ```bash
   pip install flask
   ```
2. Run the application:
   ```bash
   python app.py
   ```
3. Open `http://<your-local-ip>:5000` in your browser (use `ipconfig` on Windows to find your IPv4 address so smartphones on the same Wi-Fi can scan and connect).
