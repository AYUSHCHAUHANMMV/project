(() => {
  const STORAGE_KEY = 'eventpass_pro_tickets_v1';

  // Application State
  const state = {
    cardImage: null,
    avatarImage: null,
    mode: 'single', // 'single' | 'bulk'
    selectedElement: 'name', // 'name' | 'photo' | 'qr'
    draggingElement: null,
    dragOffset: { x: 0, y: 0 },
    previewTicketId: generateTicketId(),
    elements: {
      name: { visible: true, x: 50, y: 63, size: 34, color: '#ffffff', shape: 'rounded' },
      photo: { visible: true, x: 50, y: 42, size: 120, color: '#6366f1', shape: 'circle' },
      qr: { visible: true, x: 50, y: 83, size: 125, color: '#0f172a', shape: 'rounded' }
    },
    tickets: loadTickets(),
    scanLogs: [],
    cameraStream: null,
    scanAnimFrame: null
  };

  // DOM References
  const canvas = document.getElementById('pass-canvas');
  const ctx = canvas.getContext('2d');

  function generateTicketId() {
    const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
    const ts = Date.now().toString(36).slice(-4).toUpperCase();
    return `EVT-${ts}-${rand}`;
  }

  function computeSignature(ticketId, name, eventName) {
    const raw = `${ticketId}|${name.trim().toLowerCase()}|${eventName.trim().toLowerCase()}|EVENTPASS_SECRET_2026`;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function buildQrPayload(ticket) {
    return JSON.stringify({
      v: 1,
      id: ticket.id,
      n: ticket.name,
      e: ticket.eventName,
      t: ticket.tier,
      s: ticket.sig
    });
  }

  function loadTickets() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }

  function saveTickets() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tickets));
    updateRegistryBadge();
    renderRegistryTable();
  }

  function updateRegistryBadge() {
    document.getElementById('registry-badge').textContent = state.tickets.length;
  }

  // Generate Built-in Preset Card Backgrounds
  function createPresetCard(type) {
    const off = document.createElement('canvas');
    off.width = 640;
    off.height = 960;
    const c = off.getContext('2d');

    if (type === 'tech') {
      const grad = c.createLinearGradient(0, 0, 640, 960);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e1b4b');
      grad.addColorStop(1, '#083344');
      c.fillStyle = grad;
      c.fillRect(0, 0, 640, 960);

      // Decorative grid
      c.strokeStyle = 'rgba(99, 102, 241, 0.14)';
      c.lineWidth = 1;
      for (let x = 0; x < 640; x += 40) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 960); c.stroke();
      }
      for (let y = 0; y < 960; y += 40) {
        c.beginPath(); c.moveTo(0, y); c.lineTo(640, y); c.stroke();
      }

      // Accent border
      c.strokeStyle = '#6366f1';
      c.lineWidth = 4;
      c.strokeRect(24, 24, 592, 912);

      // Header text
      c.fillStyle = '#38bdf8';
      c.font = 'bold 16px sans-serif';
      c.textAlign = 'center';
      c.fillText('OFFICIAL DELEGATE PASS', 320, 88);
    } else if (type === 'wedding') {
      const grad = c.createLinearGradient(0, 0, 640, 960);
      grad.addColorStop(0, '#1c1917');
      grad.addColorStop(0.5, '#291d1e');
      grad.addColorStop(1, '#1c1917');
      c.fillStyle = grad;
      c.fillRect(0, 0, 640, 960);

      c.strokeStyle = '#d97706';
      c.lineWidth = 3;
      c.strokeRect(28, 28, 584, 904);
      c.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      c.lineWidth = 1;
      c.strokeRect(38, 38, 564, 884);

      c.fillStyle = '#fbbf24';
      c.font = 'italic 20px Georgia, serif';
      c.textAlign = 'center';
      c.fillText('YOU ARE CORDIALLY INVITED', 320, 92);
    } else {
      const grad = c.createLinearGradient(0, 0, 640, 960);
      grad.addColorStop(0, '#2e1065');
      grad.addColorStop(0.5, '#4a044e');
      grad.addColorStop(1, '#09090b');
      c.fillStyle = grad;
      c.fillRect(0, 0, 640, 960);

      c.strokeStyle = '#e879f9';
      c.lineWidth = 5;
      c.strokeRect(22, 22, 596, 916);

      c.fillStyle = '#f0abfc';
      c.font = 'bold 18px sans-serif';
      c.textAlign = 'center';
      c.fillText('VIP ACCESS · LIVE EXPERIENCE', 320, 88);
    }

    const img = new Image();
    img.onload = () => {
      state.cardImage = img;
      renderPass();
    };
    img.src = off.toDataURL('image/png');
  }

  // Generate QR Code as Canvas/Image
  function createQrCanvas(text, size, darkColor) {
    return new Promise((resolve) => {
      const container = document.getElementById('qr-scratchpad');
      container.innerHTML = '';
      new QRCode(container, {
        text,
        width: size,
        height: size,
        colorDark: darkColor || '#0f172a',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
      setTimeout(() => {
        const qrCanvas = container.querySelector('canvas');
        if (qrCanvas) {
          resolve(qrCanvas);
        } else {
          const img = container.querySelector('img');
          const c = document.createElement('canvas');
          c.width = size;
          c.height = size;
          if (img) c.getContext('2d').drawImage(img, 0, 0, size, size);
          resolve(c);
        }
      }, 20);
    });
  }

  function drawRoundedRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.lineTo(x + width - radius, y);
    context.quadraticCurveTo(x + width, y, x + width, y + radius);
    context.lineTo(x + width, y + height - radius);
    context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    context.lineTo(x + radius, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - radius);
    context.lineTo(x, y + radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.closePath();
  }

  // Render Pass onto Canvas
  async function renderPass(options = {}) {
    const isExport = Boolean(options.isExport);
    const guestName = options.guestName ?? (document.getElementById('guest-name').value || 'Guest Name');
    const guestRole = options.guestRole ?? document.getElementById('guest-role').value;
    const eventName = options.eventName ?? (document.getElementById('event-name').value || 'Event');
    const tier = options.tier ?? document.getElementById('pass-tier').value;
    const ticketId = options.ticketId ?? state.previewTicketId;

    const w = state.cardImage ? state.cardImage.naturalWidth || state.cardImage.width : 640;
    const h = state.cardImage ? state.cardImage.naturalHeight || state.cardImage.height : 960;

    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);

    // 1. Draw Background Card
    if (state.cardImage) {
      ctx.drawImage(state.cardImage, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
    }

    // Event Header Overlay (if using built-in preset)
    if (state.cardImage && state.cardImage.src.startsWith('data:image/png')) {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(w * 0.052)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(eventName, w / 2, h * 0.145);

      // Tier pill
      const pillW = Math.min(w * 0.55, 280);
      const pillH = 32;
      ctx.fillStyle = 'rgba(99, 102, 241, 0.25)';
      drawRoundedRect(ctx, (w - pillW) / 2, h * 0.175, pillW, pillH, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#e0e7ff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(tier, w / 2, h * 0.175 + 21);
      ctx.restore();
    }

    // 2. Draw Attendee Photo
    const photoCfg = state.elements.photo;
    if (photoCfg.visible) {
      const px = (photoCfg.x / 100) * w;
      const py = (photoCfg.y / 100) * h;
      const sz = photoCfg.size;

      ctx.save();
      ctx.beginPath();
      if (photoCfg.shape === 'circle') {
        ctx.arc(px, py, sz / 2, 0, Math.PI * 2);
      } else if (photoCfg.shape === 'rounded') {
        drawRoundedRect(ctx, px - sz / 2, py - sz / 2, sz, sz, 18);
      } else {
        ctx.rect(px - sz / 2, py - sz / 2, sz, sz);
      }
      ctx.clip();

      if (state.avatarImage) {
        const iw = state.avatarImage.naturalWidth || state.avatarImage.width;
        const ih = state.avatarImage.naturalHeight || state.avatarImage.height;
        const scale = Math.max(sz / iw, sz / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        ctx.drawImage(state.avatarImage, px - dw / 2, py - dh / 2, dw, dh);
      } else {
        // Initials Placeholder
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        const initials = guestName
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((s) => s[0].toUpperCase())
          .join('') || 'GP';
        ctx.fillStyle = '#e2e8f0';
        ctx.font = `bold ${Math.round(sz * 0.36)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, px, py);
      }
      ctx.restore();

      // Border Ring
      ctx.save();
      ctx.strokeStyle = photoCfg.color;
      ctx.lineWidth = 4;
      if (photoCfg.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(px, py, sz / 2, 0, Math.PI * 2);
        ctx.stroke();
      } else if (photoCfg.shape === 'rounded') {
        drawRoundedRect(ctx, px - sz / 2, py - sz / 2, sz, sz, 18);
        ctx.stroke();
      } else {
        ctx.strokeRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      ctx.restore();
    }

    // 3. Draw Attendee Name & Subtitle
    const nameCfg = state.elements.name;
    if (nameCfg.visible) {
      const nx = (nameCfg.x / 100) * w;
      const ny = (nameCfg.y / 100) * h;

      ctx.save();
      ctx.fillStyle = nameCfg.color;
      ctx.font = `bold ${nameCfg.size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 8;
      ctx.fillText(guestName, nx, ny);

      if (guestRole && guestRole.trim()) {
        ctx.font = `500 ${Math.max(13, Math.round(nameCfg.size * 0.48))}px sans-serif`;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
        ctx.fillText(guestRole.trim(), nx, ny + nameCfg.size * 0.78);
      }
      ctx.restore();
    }

    // 4. Draw QR Code
    const qrCfg = state.elements.qr;
    if (qrCfg.visible) {
      const qx = (qrCfg.x / 100) * w;
      const qy = (qrCfg.y / 100) * h;
      const qsz = qrCfg.size;
      const sig = computeSignature(ticketId, guestName, eventName);
      const payload = buildQrPayload({ id: ticketId, name: guestName, eventName, tier, sig });
      const qrCanvas = await createQrCanvas(payload, Math.max(160, qsz * 2), qrCfg.color);

      ctx.save();
      const pad = 10;
      ctx.fillStyle = '#ffffff';
      if (qrCfg.shape === 'rounded' || qrCfg.shape === 'circle') {
        drawRoundedRect(ctx, qx - qsz / 2 - pad, qy - qsz / 2 - pad, qsz + pad * 2, qsz + pad * 2, 14);
        ctx.fill();
      } else {
        ctx.fillRect(qx - qsz / 2 - pad, qy - qsz / 2 - pad, qsz + pad * 2, qsz + pad * 2);
      }

      ctx.drawImage(qrCanvas, qx - qsz / 2, qy - qsz / 2, qsz, qsz);

      // Ticket ID label below QR
      ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ticketId, qx, qy + qsz / 2 + pad + 16);
      ctx.restore();
    }

    // 5. Selection Bounding Box (Interactive Editor Only)
    if (!isExport) {
      drawSelectionGuide(w, h);
    }
  }

  function getElementBounds(elKey, w, h) {
    const cfg = state.elements[elKey];
    if (!cfg || !cfg.visible) return null;
    const cx = (cfg.x / 100) * w;
    const cy = (cfg.y / 100) * h;
    if (elKey === 'name') {
      const boxW = Math.max(180, cfg.size * 7);
      const boxH = cfg.size * 1.9;
      return { x: cx - boxW / 2, y: cy - boxH / 2, w: boxW, h: boxH };
    }
    const pad = elKey === 'qr' ? 12 : 4;
    const box = cfg.size + pad * 2;
    return { x: cx - box / 2, y: cy - box / 2, w: box, h: box };
  }

  function drawSelectionGuide(w, h) {
    const bounds = getElementBounds(state.selectedElement, w, h);
    if (!bounds) return;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(bounds.x, bounds.y, bounds.w, bounds.h);
    ctx.restore();
  }

  // Sync Inspector UI with State
  function syncInspector() {
    const elKey = state.selectedElement;
    const cfg = state.elements[elKey];
    const titles = { name: 'Name Label', photo: 'Guest Photo', qr: 'QR Code' };

    document.querySelectorAll('.el-select-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.el === elKey);
    });

    document.getElementById('selected-el-title').textContent = titles[elKey];
    document.getElementById('el-visible').checked = cfg.visible;
    document.getElementById('ctrl-x').value = Math.round(cfg.x);
    document.getElementById('ctrl-y').value = Math.round(cfg.y);
    document.getElementById('val-x').textContent = `${Math.round(cfg.x)}%`;
    document.getElementById('val-y').textContent = `${Math.round(cfg.y)}%`;

    const sizeInput = document.getElementById('ctrl-size');
    if (elKey === 'name') {
      sizeInput.min = 16;
      sizeInput.max = 84;
      document.getElementById('size-label').textContent = 'Font Size (px)';
    } else {
      sizeInput.min = 60;
      sizeInput.max = 280;
      document.getElementById('size-label').textContent = 'Box Size (px)';
    }
    sizeInput.value = cfg.size;
    document.getElementById('val-size').textContent = cfg.size;
    document.getElementById('ctrl-color').value = cfg.color;

    const shapeSelect = document.getElementById('ctrl-shape');
    shapeSelect.style.display = elKey === 'name' ? 'none' : 'block';
    shapeSelect.value = cfg.shape;
  }

  // Canvas Drag & Drop Interaction
  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function handlePointerDown(evt) {
    const pt = getCanvasCoords(evt);
    const order = ['qr', 'photo', 'name'];
    for (const key of order) {
      const b = getElementBounds(key, canvas.width, canvas.height);
      if (b && pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        state.selectedElement = key;
        state.draggingElement = key;
        const cfg = state.elements[key];
        state.dragOffset = {
          x: pt.x - (cfg.x / 100) * canvas.width,
          y: pt.y - (cfg.y / 100) * canvas.height
        };
        syncInspector();
        renderPass();
        break;
      }
    }
  }

  function handlePointerMove(evt) {
    if (!state.draggingElement) return;
    evt.preventDefault();
    const pt = getCanvasCoords(evt);
    const cfg = state.elements[state.draggingElement];
    const nx = ((pt.x - state.dragOffset.x) / canvas.width) * 100;
    const ny = ((pt.y - state.dragOffset.y) / canvas.height) * 100;
    cfg.x = Math.max(0, Math.min(100, nx));
    cfg.y = Math.max(0, Math.min(100, ny));
    syncInspector();
    renderPass();
  }

  function handlePointerUp() {
    state.draggingElement = null;
  }

  canvas.addEventListener('mousedown', handlePointerDown);
  window.addEventListener('mousemove', handlePointerMove);
  window.addEventListener('mouseup', handlePointerUp);
  canvas.addEventListener('touchstart', handlePointerDown, { passive: false });
  window.addEventListener('touchmove', handlePointerMove, { passive: false });
  window.addEventListener('touchend', handlePointerUp);

  // Inspector Listeners
  document.querySelectorAll('.el-select-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedElement = btn.dataset.el;
      syncInspector();
      renderPass();
    });
  });

  document.getElementById('el-visible').addEventListener('change', (e) => {
    state.elements[state.selectedElement].visible = e.target.checked;
    renderPass();
  });

  document.getElementById('ctrl-x').addEventListener('input', (e) => {
    state.elements[state.selectedElement].x = Number(e.target.value);
    syncInspector();
    renderPass();
  });

  document.getElementById('ctrl-y').addEventListener('input', (e) => {
    state.elements[state.selectedElement].y = Number(e.target.value);
    syncInspector();
    renderPass();
  });

  document.getElementById('ctrl-size').addEventListener('input', (e) => {
    state.elements[state.selectedElement].size = Number(e.target.value);
    syncInspector();
    renderPass();
  });

  document.getElementById('ctrl-color').addEventListener('input', (e) => {
    state.elements[state.selectedElement].color = e.target.value;
    renderPass();
  });

  document.getElementById('ctrl-shape').addEventListener('change', (e) => {
    state.elements[state.selectedElement].shape = e.target.value;
    renderPass();
  });

  document.getElementById('center-el-btn').addEventListener('click', () => {
    state.elements[state.selectedElement].x = 50;
    syncInspector();
    renderPass();
  });

  // Live Text Inputs
  ['event-name', 'pass-tier', 'guest-name', 'guest-role'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => renderPass());
  });

  // Preset Cards
  document.querySelectorAll('.preset-card-btn').forEach((btn) => {
    btn.addEventListener('click', () => createPresetCard(btn.dataset.preset));
  });

  // Upload Custom Card
  document.getElementById('card-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        state.cardImage = img;
        renderPass();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  // Upload Avatar
  document.getElementById('avatar-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        state.avatarImage = img;
        renderPass();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('clear-avatar-btn').addEventListener('click', () => {
    state.avatarImage = null;
    renderPass();
  });

  // Mode Toggle (Single vs Bulk)
  document.getElementById('mode-single-btn').addEventListener('click', () => {
    state.mode = 'single';
    document.getElementById('mode-single-btn').className = 'px-2.5 py-1 rounded-md bg-indigo-600 text-white font-medium';
    document.getElementById('mode-bulk-btn').className = 'px-2.5 py-1 rounded-md text-slate-300 hover:text-white';
    document.getElementById('single-attendee-fields').classList.remove('hidden');
    document.getElementById('bulk-attendee-fields').classList.add('hidden');
    document.getElementById('issue-single-btn').classList.remove('hidden');
    document.getElementById('issue-bulk-btn').classList.add('hidden');
  });

  document.getElementById('mode-bulk-btn').addEventListener('click', () => {
    state.mode = 'bulk';
    document.getElementById('mode-bulk-btn').className = 'px-2.5 py-1 rounded-md bg-indigo-600 text-white font-medium';
    document.getElementById('mode-single-btn').className = 'px-2.5 py-1 rounded-md text-slate-300 hover:text-white';
    document.getElementById('bulk-attendee-fields').classList.remove('hidden');
    document.getElementById('single-attendee-fields').classList.add('hidden');
    document.getElementById('issue-bulk-btn').classList.remove('hidden');
    document.getElementById('issue-single-btn').classList.add('hidden');
  });

  // Issue Single Pass
  document.getElementById('issue-single-btn').addEventListener('click', async () => {
    const guestName = document.getElementById('guest-name').value.trim() || 'Guest Attendee';
    const guestRole = document.getElementById('guest-role').value.trim();
    const eventName = document.getElementById('event-name').value.trim() || 'Event';
    const tier = document.getElementById('pass-tier').value;
    const ticketId = state.previewTicketId;

    await renderPass({ isExport: true, guestName, guestRole, eventName, tier, ticketId });
    const dataUrl = canvas.toDataURL('image/png');

    // Download PNG
    const link = document.createElement('a');
    link.download = `${ticketId}_${guestName.replace(/[^a-z0-9]/gi, '_')}.png`;
    link.href = dataUrl;
    link.click();

    // Register Ticket
    state.tickets.unshift({
      id: ticketId,
      name: guestName,
      role: guestRole,
      eventName,
      tier,
      sig: computeSignature(ticketId, guestName, eventName),
      issuedAt: new Date().toISOString(),
      checkedIn: false,
      checkedInAt: null
    });
    saveTickets();

    // Rotate ID for next ticket
    state.previewTicketId = generateTicketId();
    document.getElementById('ticket-id-preview').textContent = `ID: ${state.previewTicketId}`;
    await renderPass();
  });

  // Issue Bulk Passes (ZIP)
  document.getElementById('issue-bulk-btn').addEventListener('click', async () => {
    const lines = document.getElementById('bulk-names').value
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (!lines.length) return;

    const eventName = document.getElementById('event-name').value.trim() || 'Event';
    const tier = document.getElementById('pass-tier').value;
    const zip = new JSZip();

    for (const line of lines) {
      const [rawName, rawRole] = line.split(',');
      const guestName = (rawName || 'Guest').trim();
      const guestRole = (rawRole || '').trim();
      const ticketId = generateTicketId();

      await renderPass({ isExport: true, guestName, guestRole, eventName, tier, ticketId });
      const base64 = canvas.toDataURL('image/png').split(',')[1];
      zip.file(`${ticketId}_${guestName.replace(/[^a-z0-9]/gi, '_')}.png`, base64, { base64: true });

      state.tickets.unshift({
        id: ticketId,
        name: guestName,
        role: guestRole,
        eventName,
        tier,
        sig: computeSignature(ticketId, guestName, eventName),
        issuedAt: new Date().toISOString(),
        checkedIn: false,
        checkedInAt: null
      });
    }

    saveTickets();
    const blob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `EventPasses_${eventName.replace(/[^a-z0-9]/gi, '_')}.zip`;
    link.click();

    await renderPass();
  });

  // Tab Navigation
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-view').forEach((v) => v.classList.add('hidden'));
      document.getElementById(`view-${target}`).classList.remove('hidden');
      if (target !== 'scanner') stopCamera();
    });
  });

  // ==========================================
  // QR SCANNER & TICKET VERIFICATION ENGINE
  // ==========================================
  function verifyPayloadOrId(rawInput) {
    let parsed = null;
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      parsed = { id: rawInput.trim().toUpperCase() };
    }

    const ticketId = (parsed.id || '').toUpperCase();
    const record = state.tickets.find((t) => t.id === ticketId);

    // Check signature if full JSON payload was scanned
    if (parsed.v === 1 && parsed.n && parsed.e && parsed.s) {
      const expectedSig = computeSignature(ticketId, parsed.n, parsed.e);
      if (expectedSig !== parsed.s) {
        renderVerificationResult('invalid', 'Tampered / Forged QR Code', 'Cryptographic signature mismatch.', null);
        return;
      }
    }

    if (!record) {
      if (parsed.v === 1 && parsed.n && parsed.e) {
        // Valid signature from another browser session
        renderVerificationResult(
          'valid',
          'Authentic Pass (External Session)',
          `Verified signature for ${parsed.n} — ${parsed.e} (${parsed.t || 'PASS'})`,
          { id: ticketId, name: parsed.n, eventName: parsed.e, tier: parsed.t || 'PASS' }
        );
      } else {
        renderVerificationResult('invalid', 'Ticket Not Found', `No pass matching ID "${ticketId}" exists in registry.`, null);
      }
      return;
    }

    if (record.checkedIn) {
      renderVerificationResult(
        'duplicate',
        'Already Checked In',
        `Pass for ${record.name} was already scanned at ${new Date(record.checkedInAt).toLocaleTimeString()}.`,
        record
      );
      return;
    }

    // Mark Checked In
    record.checkedIn = true;
    record.checkedInAt = new Date().toISOString();
    saveTickets();

    renderVerificationResult(
      'valid',
      'Access Granted · Valid Ticket',
      `Welcome ${record.name}! Checked in for ${record.eventName}.`,
      record
    );
  }

  function renderVerificationResult(status, heading, message, ticket) {
    const box = document.getElementById('verify-result-box');
    const styles = {
      valid: {
        border: 'border-emerald-500/60 bg-emerald-950/30',
        badge: 'bg-emerald-500 text-slate-950',
        icon: '✓',
        title: 'text-emerald-300'
      },
      duplicate: {
        border: 'border-amber-500/60 bg-amber-950/30',
        badge: 'bg-amber-500 text-slate-950',
        icon: '!',
        title: 'text-amber-300'
      },
      invalid: {
        border: 'border-rose-500/60 bg-rose-950/30',
        badge: 'bg-rose-500 text-white',
        icon: '✕',
        title: 'text-rose-300'
      }
    }[status];

    box.className = `rounded-2xl border p-6 text-center space-y-3 transition ${styles.border}`;
    box.innerHTML = `
      <div class="w-14 h-14 rounded-full ${styles.badge} mx-auto flex items-center justify-center text-2xl font-black shadow-lg">
        ${styles.icon}
      </div>
      <h3 class="text-lg font-bold ${styles.title}">${heading}</h3>
      <p class="text-xs text-slate-200 max-w-md mx-auto">${message}</p>
      ${
        ticket
          ? `<div class="mt-3 pt-3 border-t border-slate-700/60 text-left max-w-xs mx-auto text-xs space-y-1 text-slate-300">
              <div class="flex justify-between"><span class="text-slate-400">Ticket ID:</span><span class="font-mono text-indigo-300">${ticket.id}</span></div>
              <div class="flex justify-between"><span class="text-slate-400">Attendee:</span><span class="font-semibold">${ticket.name}</span></div>
              <div class="flex justify-between"><span class="text-slate-400">Category:</span><span>${ticket.tier}</span></div>
            </div>`
          : ''
      }
    `;

    state.scanLogs.unshift({
      time: new Date().toLocaleTimeString(),
      status,
      heading,
      id: ticket ? ticket.id : 'UNKNOWN'
    });
    renderScanLogs();
  }

  function renderScanLogs() {
    const list = document.getElementById('recent-scans-list');
    if (!state.scanLogs.length) {
      list.innerHTML = '<li class="text-slate-500 italic">No scans recorded in this session yet.</li>';
      return;
    }
    list.innerHTML = state.scanLogs
      .slice(0, 12)
      .map((item) => {
        const dot =
          item.status === 'valid'
            ? 'bg-emerald-400'
            : item.status === 'duplicate'
            ? 'bg-amber-400'
            : 'bg-rose-400';
        return `<li class="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
          <span class="flex items-center gap-2"><span class="w-2 h-2 rounded-full ${dot}"></span><strong class="text-slate-200">${item.heading}</strong></span>
          <span class="font-mono text-slate-400">${item.id} · ${item.time}</span>
        </li>`;
      })
      .join('');
  }

  document.getElementById('clear-scan-log-btn').addEventListener('click', () => {
    state.scanLogs = [];
    renderScanLogs();
  });

  // Webcam Scanning
  const video = document.getElementById('scanner-video');
  const scanCanvas = document.getElementById('scanner-hidden-canvas');
  const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
  let lastScannedCode = '';
  let lastScannedTime = 0;

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      state.cameraStream = stream;
      video.srcObject = stream;
      await video.play();
      video.classList.remove('hidden');
      document.getElementById('scanner-placeholder').classList.add('hidden');
      document.getElementById('scan-reticle').classList.remove('hidden');
      document.getElementById('start-cam-btn').classList.add('hidden');
      document.getElementById('stop-cam-btn').classList.remove('hidden');
      tickCameraScan();
    } catch (err) {
      alert('Camera access denied or unavailable. You can still upload a pass PNG image or enter a Ticket ID.');
    }
  }

  function stopCamera() {
    if (state.scanAnimFrame) cancelAnimationFrame(state.scanAnimFrame);
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((t) => t.stop());
      state.cameraStream = null;
    }
    video.classList.add('hidden');
    document.getElementById('scanner-placeholder').classList.remove('hidden');
    document.getElementById('scan-reticle').classList.add('hidden');
    document.getElementById('start-cam-btn').classList.remove('hidden');
    document.getElementById('stop-cam-btn').classList.add('hidden');
  }

  function tickCameraScan() {
    if (!state.cameraStream) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      scanCanvas.width = video.videoWidth;
      scanCanvas.height = video.videoHeight;
      scanCtx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
      const imageData = scanCtx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
      if (code && code.data) {
        const now = Date.now();
        if (code.data !== lastScannedCode || now - lastScannedTime > 3000) {
          lastScannedCode = code.data;
          lastScannedTime = now;
          verifyPayloadOrId(code.data);
        }
      }
    }
    state.scanAnimFrame = requestAnimationFrame(tickCameraScan);
  }

  document.getElementById('start-cam-btn').addEventListener('click', startCamera);
  document.getElementById('stop-cam-btn').addEventListener('click', stopCamera);

  // Scan QR from Uploaded Image
  document.getElementById('qr-image-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        scanCanvas.width = img.width;
        scanCanvas.height = img.height;
        scanCtx.drawImage(img, 0, 0);
        const imageData = scanCtx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          verifyPayloadOrId(code.data);
        } else {
          renderVerificationResult('invalid', 'No QR Code Detected', 'Could not locate a readable QR code in the uploaded image.', null);
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  // Manual ID Verification
  document.getElementById('manual-verify-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('manual-ticket-input').value.trim();
    if (val) verifyPayloadOrId(val);
  });

  // ==========================================
  // REGISTRY TABLE MANAGEMENT
  // ==========================================
  function renderRegistryTable() {
    const tbody = document.getElementById('registry-table-body');
    const query = (document.getElementById('registry-search').value || '').toLowerCase();
    const filtered = state.tickets.filter(
      (t) =>
        t.id.toLowerCase().includes(query) ||
        t.name.toLowerCase().includes(query) ||
        t.eventName.toLowerCase().includes(query)
    );

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-500">No matching tickets found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (t) => `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="py-3 px-4 font-mono text-indigo-300 font-medium">${t.id}</td>
        <td class="py-3 px-4">
          <div class="font-semibold text-slate-100">${t.name}</div>
          <div class="text-[11px] text-slate-400">${t.role || 'Attendee'}</div>
        </td>
        <td class="py-3 px-4">
          <div class="text-slate-200">${t.eventName}</div>
          <span class="inline-block mt-0.5 px-2 py-0.5 text-[10px] rounded bg-slate-800 text-slate-300">${t.tier}</span>
        </td>
        <td class="py-3 px-4">
          ${
            t.checkedIn
              ? `<span class="px-2 py-1 rounded-full text-[11px] font-medium bg-emerald-950 text-emerald-300 border border-emerald-700/50">Checked In</span>`
              : `<span class="px-2 py-1 rounded-full text-[11px] font-medium bg-slate-800 text-slate-300">Not Scanned</span>`
          }
        </td>
        <td class="py-3 px-4 text-right space-x-2">
          <button type="button" class="text-indigo-400 hover:text-indigo-300 font-medium" onclick="window.__toggleCheckIn('${t.id}')">
            ${t.checkedIn ? 'Reset' : 'Check In'}
          </button>
          <button type="button" class="text-rose-400 hover:text-rose-300" onclick="window.__deleteTicket('${t.id}')">
            Delete
          </button>
        </td>
      </tr>
    `
      )
      .join('');
  }

  window.__toggleCheckIn = (id) => {
    const t = state.tickets.find((item) => item.id === id);
    if (!t) return;
    t.checkedIn = !t.checkedIn;
    t.checkedInAt = t.checkedIn ? new Date().toISOString() : null;
    saveTickets();
  };

  window.__deleteTicket = (id) => {
    state.tickets = state.tickets.filter((item) => item.id !== id);
    saveTickets();
  };

  document.getElementById('registry-search').addEventListener('input', renderRegistryTable);

  document.getElementById('export-db-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.tickets, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `eventpass_registry_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
  });

  document.getElementById('import-db-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const imported = JSON.parse(ev.target.result);
        if (Array.isArray(imported)) {
          state.tickets = imported;
          saveTickets();
        }
      } catch {
        alert('Invalid JSON registry file.');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('reset-db-btn').addEventListener('click', () => {
    state.tickets = [];
    saveTickets();
  });

  // Initialize App
  document.getElementById('ticket-id-preview').textContent = `ID: ${state.previewTicketId}`;
  updateRegistryBadge();
  renderRegistryTable();
  syncInspector();
  createPresetCard('tech');
})();
