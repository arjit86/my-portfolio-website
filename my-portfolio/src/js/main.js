/* ===== CUSTOM CURSOR ===== */
(function() {
    if (window.matchMedia('(pointer: coarse)').matches) return;

    const dot  = document.createElement('div');
    const ring = document.createElement('div');
    dot.className  = 'cursor-dot';
    ring.className = 'cursor-ring';
    document.body.append(dot, ring);

    let mx = -200, my = -200;
    let rx = -200, ry = -200;
    let started = false;

    document.addEventListener('mousemove', e => {
        mx = e.clientX;
        my = e.clientY;
        /* snap ring to cursor on first move so it doesn't slide in from corner */
        if (!started) { rx = mx; ry = my; started = true; }
        dot.style.left = mx + 'px';
        dot.style.top  = my + 'px';
    });

    document.addEventListener('mouseleave', () => {
        dot.style.opacity  = '0';
        ring.style.opacity = '0';
    });
    document.addEventListener('mouseenter', () => {
        dot.style.opacity  = '1';
        ring.style.opacity = '1';
    });

    /* smooth lag on ring via lerp */
    (function lerp() {
        rx += (mx - rx) * 0.13;
        ry += (my - ry) * 0.13;
        ring.style.left = rx + 'px';
        ring.style.top  = ry + 'px';
        requestAnimationFrame(lerp);
    })();

    /* hover targets */
    const SEL = 'a, button, .card, .gallery-item, .chip, .award, input, textarea, [role="button"]';
    document.addEventListener('mouseover', e => {
        if (e.target.closest(SEL)) {
            dot.classList.add('cur-hov');
            ring.classList.add('cur-hov');
        }
    });
    document.addEventListener('mouseout', e => {
        if (e.target.closest(SEL)) {
            dot.classList.remove('cur-hov');
            ring.classList.remove('cur-hov');
        }
    });

    /* click burst */
    document.addEventListener('mousedown', () => {
        dot.classList.add('cur-clk');
        ring.classList.add('cur-clk');
    });
    document.addEventListener('mouseup', () => {
        dot.classList.remove('cur-clk');
        ring.classList.remove('cur-clk');
    });
})();

/* ===== CIRCUIT CANVAS ===== */
(function() {
    const cv = document.getElementById('hero-canvas');
    const cx = cv.getContext('2d');
    let W, H, lines;

    const COLORS = ['26,107,255', '26,107,255', '232,0,28', '200,168,0', '180,195,220', '26,107,255', '232,0,28'];

    function mkLine() {
        return {
            x: -Math.random() * 600,
            y: Math.random() * H,
            len: Math.random() * 260 + 60,
            speed: Math.random() * 14 + 5,
            opacity: Math.random() * 0.55 + 0.08,
            width: Math.random() * 1.6 + 0.3,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
            tail: Math.random() * 0.6 + 0.4,
        };
    }

    function init() {
        W = cv.width = window.innerWidth;
        H = cv.height = window.innerHeight;
        lines = Array.from({length: 90}, () => {
            const l = mkLine();
            l.x = Math.random() * W;
            return l;
        });
    }
    init();
    window.addEventListener('resize', init);

    function draw() {
        cx.clearRect(0, 0, W, H);
        lines.forEach(l => {
            l.x += l.speed;
            if (l.x > W + 50) { Object.assign(l, mkLine()); l.x = -l.len; }

            const grad = cx.createLinearGradient(l.x - l.len, 0, l.x, 0);
            grad.addColorStop(0, `rgba(${l.color},0)`);
            grad.addColorStop(l.tail, `rgba(${l.color},${l.opacity})`);
            grad.addColorStop(1, `rgba(${l.color},${l.opacity * 0.4})`);

            cx.beginPath();
            cx.moveTo(l.x - l.len, l.y);
            cx.lineTo(l.x, l.y);
            cx.strokeStyle = grad;
            cx.lineWidth = l.width;
            cx.stroke();

            cx.beginPath();
            cx.arc(l.x, l.y, l.width * 1.2, 0, Math.PI * 2);
            cx.fillStyle = `rgba(${l.color},${l.opacity})`;
            cx.fill();
        });
        requestAnimationFrame(draw);
    }
    draw();
})();

/* ===== TYPED TEXT ===== */
(function() {
    const phrases = [
        'Electrical Engineer',
        'HPC & Parallel Computing',
        'Embedded Systems Dev',
        'Undergraduate Researcher',
        'Formula SAE Engineer',
        'IEEE Community/STEM Outreach Officer'
    ];
    let pi = 0, ci = 0, del = false;
    const el = document.getElementById('typed');

    function tick() {
        const cur = phrases[pi];
        if (!del) {
            el.textContent = cur.slice(0, ++ci);
            if (ci === cur.length) { del = true; return setTimeout(tick, 2200); }
        } else {
            el.textContent = cur.slice(0, --ci);
            if (ci === 0) { del = false; pi = (pi + 1) % phrases.length; }
        }
        setTimeout(tick, del ? 55 : 85);
    }
    tick();
})();

/* ===== SCROLL REVEAL + SKILL BARS ===== */
(function() {
    const io = new IntersectionObserver(entries => {
        entries.forEach(e => {
            if (e.isIntersecting) {
                e.target.classList.add('in');
                e.target.querySelectorAll('.bar-fill').forEach(b => {
                    b.style.width = b.dataset.w + '%';
                });
            }
        });
    }, { threshold: 0.1 });
    document.querySelectorAll('.reveal').forEach(el => io.observe(el));
})();

/* ===== LIFE EVENTS GALLERY ===== */
(function() {
    let events = [];
    let current = 0;
    let apiAvailable = true;

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str == null ? '' : String(str);
        return div.innerHTML;
    }

    const GHOSTS = ['📸', '🏎️', '🔬', '🎓'];
    const GALLERY_DIR = 'src/assets/images/gallery/';

    function parseEventDate(dateStr) {
        if (!dateStr) return 0;
        const s = dateStr.toLowerCase();
        const yearMatch = s.match(/\b(\d{4})\b/);
        if (!yearMatch) return 0;
        const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
        const month = months.findIndex(m => s.includes(m)) + 1;
        return Number(yearMatch[1]) * 100 + month;
    }

    // Falls back to the static events.json when there's no Flask API to hit
    // (e.g. hosted on GitHub Pages) — read-only, no add/edit/delete there.
    async function loadStaticEvents() {
        const res = await fetch(GALLERY_DIR + 'events.json');
        if (!res.ok) throw new Error('no static events file');
        const raw = await res.json();
        return raw
            .map(e => ({
                file: e.file,
                url: GALLERY_DIR + e.file,
                title: e.title || e.file,
                date: e.date || '',
                location: e.location || '',
                tag: e.tag || '',
                description: e.description || '',
                photos: (e.photos || []).map(p => GALLERY_DIR + p),
            }))
            .sort((a, b) => parseEventDate(b.date) - parseEventDate(a.date));
    }

    async function loadGallery() {
        try {
            const res = await fetch('/api/events');
            if (!res.ok) throw new Error('no api');
            events = await res.json();
            apiAvailable = true;
        } catch (e) {
            try {
                events = await loadStaticEvents();
            } catch (e2) {
                events = [];
            }
            apiAvailable = false;
        }

        const addBtn = document.getElementById('add-memory-btn');
        if (addBtn) addBtn.hidden = !apiAvailable;

        const container = document.getElementById('gallery-content');

        if (!events.length) {
            container.innerHTML = `
                <div class="events-empty">
                    <div class="events-placeholder">
                        ${GHOSTS.map(icon => `
                            <div class="event-ghost">
                                <div class="event-ghost-photo">${icon}</div>
                                <div class="ghost-line"></div>
                                <div class="ghost-line short"></div>
                            </div>`).join('')}
                    </div>
                    <p class="gallery-wip">📷 &nbsp;Moments loading — check back soon.</p>
                </div>`;
            return;
        }

        const grid = document.createElement('div');
        grid.className = 'events-grid reveal';
        events.forEach((evt, i) => {
            const card = document.createElement('div');
            card.className = 'event-card';
            card.innerHTML = `
                <div class="event-photo">
                    <img src="${escapeHtml(evt.url)}" alt="${escapeHtml(evt.title)}" loading="lazy">
                    ${evt.photos && evt.photos.length ? `<span class="event-photo-count">+${evt.photos.length}</span>` : ''}
                    ${apiAvailable ? `
                    <div class="event-actions">
                        <button class="event-action-btn event-edit-btn" title="Edit" aria-label="Edit">✎</button>
                        <button class="event-action-btn event-delete-btn" title="Delete" aria-label="Delete">🗑</button>
                    </div>` : ''}
                </div>
                <div class="event-info">
                    <div class="event-title">${escapeHtml(evt.title)}</div>
                    ${evt.description ? `<p class="event-desc">${escapeHtml(evt.description)}</p>` : ''}
                    ${evt.date     ? `<div class="event-meta">📅 ${escapeHtml(evt.date)}</div>`     : ''}
                    ${evt.location ? `<div class="event-meta">📍 ${escapeHtml(evt.location)}</div>` : ''}
                    ${evt.tag      ? `<span class="event-tag">${escapeHtml(evt.tag)}</span>`         : ''}
                </div>`;
            card.addEventListener('click', () => openLightbox(i));
            if (apiAvailable) {
                card.querySelectorAll('.event-edit-btn, .event-delete-btn').forEach(btn => {
                    btn.addEventListener('click', e => {
                        e.stopPropagation();
                        openMemoryModal('edit', evt);
                    });
                });
            }
            grid.appendChild(card);
        });
        container.innerHTML = '';
        container.appendChild(grid);
        requestAnimationFrame(() => grid.classList.add('in'));
    }

    // Every photo of every event, in order, so the lightbox arrows step
    // through an event's extra photos before moving to the next event.
    function slides() {
        return events.flatMap((evt, i) =>
            [evt.url, ...(evt.photos || [])].map((url, n, all) => ({ evt, i, url, n, total: all.length })));
    }

    function renderCaption() {
        const slide = slides()[current];
        const evt = slide.evt;
        const caption = document.getElementById('lb-caption');
        caption.innerHTML = `
            <div class="lb-cap-title">${escapeHtml(evt.title)}${slide.total > 1 ? ` <span class="lb-cap-count">${slide.n + 1} / ${slide.total}</span>` : ''}</div>
            ${evt.description ? `<div class="lb-cap-desc">${escapeHtml(evt.description)}</div>` : ''}`;
    }

    function openLightbox(i) {
        current = slides().findIndex(s => s.i === i);
        document.getElementById('lb-img').src = slides()[current].url;
        renderCaption();
        document.getElementById('lightbox').classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeLightbox() {
        document.getElementById('lightbox').classList.remove('open');
        document.body.style.overflow = '';
    }

    function navigate(dir) {
        const all = slides();
        current = (current + dir + all.length) % all.length;
        const img = document.getElementById('lb-img');
        img.style.opacity = '0';
        setTimeout(() => { img.src = all[current].url; img.style.opacity = '1'; renderCaption(); }, 150);
    }

    document.getElementById('lb-img').style.transition = 'opacity 0.15s';
    document.getElementById('lb-close').addEventListener('click', closeLightbox);
    document.getElementById('lb-prev').addEventListener('click', () => navigate(-1));
    document.getElementById('lb-next').addEventListener('click', () => navigate(1));
    document.getElementById('lightbox').addEventListener('click', e => {
        if (e.target === document.getElementById('lightbox')) closeLightbox();
    });
    document.addEventListener('keydown', e => {
        if (!document.getElementById('lightbox').classList.contains('open')) return;
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') navigate(-1);
        if (e.key === 'ArrowRight') navigate(1);
    });

    /* ---- Add / Edit Memory modal ---- */
    const addBtn = document.getElementById('add-memory-btn');
    const modal = document.getElementById('memory-modal');
    const modalClose = document.getElementById('memory-modal-close');
    const modalTitle = document.getElementById('memory-modal-title');
    const modalSub = document.getElementById('memory-modal-sub');
    const fileLabel = document.getElementById('mf-file-label');
    const form = document.getElementById('memory-form');
    const submitBtn = document.getElementById('memory-submit');
    const deleteBtn = document.getElementById('memory-delete');
    const errorEl = document.getElementById('memory-modal-error');
    const editFileInput = document.getElementById('mf-edit-file');

    function openMemoryModal(mode, evt) {
        errorEl.textContent = '';
        form.reset();
        editFileInput.value = '';

        if (mode === 'edit' && evt) {
            editFileInput.value = evt.file;
            modalTitle.textContent = 'Edit Memory';
            modalSub.textContent = 'Protected — enter the PIN to update or delete this photo.';
            fileLabel.textContent = 'Replace Photo (optional)';
            submitBtn.textContent = 'Save Changes';
            deleteBtn.hidden = false;
            document.getElementById('mf-title').value = evt.title || '';
            document.getElementById('mf-description').value = evt.description || '';
            document.getElementById('mf-date').value = evt.date || '';
            document.getElementById('mf-location').value = evt.location || '';
            document.getElementById('mf-tag').value = evt.tag || '';
        } else {
            modalTitle.textContent = 'Add a Memory';
            modalSub.textContent = 'Protected — enter the PIN to add a photo.';
            fileLabel.textContent = 'Photo';
            submitBtn.textContent = 'Add to Gallery';
            deleteBtn.hidden = true;
        }

        modal.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeMemoryModal() {
        modal.classList.remove('open');
        document.body.style.overflow = '';
        form.reset();
        errorEl.textContent = '';
    }

    if (addBtn) addBtn.addEventListener('click', () => openMemoryModal('add'));
    if (modalClose) modalClose.addEventListener('click', closeMemoryModal);
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeMemoryModal(); });
    document.addEventListener('keydown', e => {
        if (modal && modal.classList.contains('open') && e.key === 'Escape') closeMemoryModal();
    });

    if (deleteBtn) {
        deleteBtn.addEventListener('click', async () => {
            const filename = editFileInput.value;
            const pin = document.getElementById('mf-pin').value;
            if (!pin) {
                errorEl.textContent = 'Enter the PIN to delete.';
                return;
            }
            if (!confirm('Delete this memory? This can\'t be undone.')) return;

            deleteBtn.disabled = true;
            try {
                const res = await fetch(`/api/images/${encodeURIComponent(filename)}`, {
                    method: 'DELETE',
                    headers: { 'X-Gallery-Pin': pin },
                });
                const data = await res.json();
                if (!res.ok) {
                    errorEl.textContent = data.error || 'Something went wrong.';
                    return;
                }
                closeMemoryModal();
                await loadGallery();
            } catch (err) {
                errorEl.textContent = 'Network error — please try again.';
            } finally {
                deleteBtn.disabled = false;
            }
        });
    }

    if (form) {
        form.addEventListener('submit', async e => {
            e.preventDefault();
            errorEl.textContent = '';

            const editing = !!editFileInput.value;
            const fileInput = document.getElementById('mf-file');
            const file = fileInput.files[0];
            if (!editing && !file) {
                errorEl.textContent = 'Please choose a photo.';
                return;
            }

            const fd = new FormData();
            fd.append('pin', document.getElementById('mf-pin').value);
            if (file) fd.append('files', file);
            fd.append('title', document.getElementById('mf-title').value);
            fd.append('description', document.getElementById('mf-description').value);
            fd.append('date', document.getElementById('mf-date').value);
            fd.append('location', document.getElementById('mf-location').value);
            fd.append('tag', document.getElementById('mf-tag').value);

            submitBtn.disabled = true;
            submitBtn.textContent = editing ? 'Saving…' : 'Uploading…';

            try {
                const url = editing ? `/api/events/${encodeURIComponent(editFileInput.value)}` : '/api/upload';
                const res = await fetch(url, { method: editing ? 'PUT' : 'POST', body: fd });
                const data = await res.json();
                if (!res.ok) {
                    errorEl.textContent = data.error || 'Something went wrong.';
                    return;
                }
                closeMemoryModal();
                await loadGallery();
            } catch (err) {
                errorEl.textContent = 'Network error — please try again.';
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = editing ? 'Save Changes' : 'Add to Gallery';
            }
        });
    }

    loadGallery();
})();

/* ===== AUTO PROJECT COUNT ===== */
(function() {
    const count = document.querySelectorAll('.proj-grid .card').length;
    const el = document.getElementById('project-count');
    if (el) el.textContent = count;
})();

/* ===== HAMBURGER MENU ===== */
(function() {
    const btn  = document.getElementById('menu-btn');
    const menu = document.getElementById('mobile-menu');
    if (!btn || !menu) return;

    btn.addEventListener('click', () => {
        btn.classList.toggle('open');
        menu.classList.toggle('open');
        document.body.style.overflow = menu.classList.contains('open') ? 'hidden' : '';
    });

    menu.querySelectorAll('a').forEach(a => {
        a.addEventListener('click', () => {
            btn.classList.remove('open');
            menu.classList.remove('open');
            document.body.style.overflow = '';
        });
    });
})();

/* ===== NAV SCROLL STYLE ===== */
function updateNavBg() {
    const theme = document.documentElement.dataset.theme;
    const scrolled = scrollY > 60;
    const scrolledBg = { dark: 'rgba(2,6,16,0.98)', light: 'rgba(240,244,255,0.98)', office: 'rgba(255,255,255,0.99)', linux: '#000000' };
    document.getElementById('nav').style.background = scrolled ? (scrolledBg[theme] || scrolledBg.dark) : 'var(--nav-bg)';
}
window.addEventListener('scroll', updateNavBg);

/* ===== THEME TOGGLE ===== */
(function() {
    const btn  = document.getElementById('theme-btn');
    const root = document.documentElement;
    const cycle = ['dark', 'light', 'office', 'linux'];
    const icons  = { dark: '🌑', light: '🌙', office: '💼', linux: '🐧' };

    function applyTheme(theme) {
        root.dataset.theme = theme;
        btn.textContent = icons[theme] || '🌑';
        localStorage.setItem('theme-v2', theme);
        updateNavBg();
    }

    const saved = localStorage.getItem('theme-v2');
    applyTheme(cycle.includes(saved) ? saved : 'linux');

    btn.addEventListener('click', () => {
        const cur  = root.dataset.theme;
        const idx  = cycle.indexOf(cur);
        const next = cycle[(idx + 1) % cycle.length];
        applyTheme(next);
    });
})();

/* ===== TOP BAR CLOCK (linux theme) ===== */
(function() {
    const el = document.getElementById('tray-clock');
    if (!el) return;
    function tick() {
        el.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    tick();
    setInterval(tick, 15000);
})();

/* ===== HERO TERMINAL (linux theme) ===== */
(function() {
    const el = document.getElementById('term-cmd');
    if (!el) return;
    const cmds = [
        'cat ~/about.txt',
        'ls ~/projects',
        'cd ~/projects/drivers-display && pio run -t upload',
        'candump can0 | grep FSAE',
        './jitbot --drive mecanum --mode sumo',
        'python3 tlm_extract.py --devices 1000 --plot boxplot',
        'matlab -batch "spectrum_sizzler"',
        'cd ~/projects/disaid && npm run dev',
        'java -jar space-invaders.jar',
        'python3 bevo_search.py "hackathon emails"',
        'export OMP_NUM_THREADS=8 && ./happy_primes',
        'sbatch --job-name=bobcats sc26_cluster.slurm',
        'squeue -u arjit',
        'ls ~/events',
        './contact.sh --say-hi',
    ];
    let ci = 0, pos = 0, deleting = false;
    function step() {
        // Only animate while the linux theme is showing it
        if (document.documentElement.dataset.theme !== 'linux') {
            return setTimeout(step, 1000);
        }
        const cmd = cmds[ci];
        if (!deleting) {
            el.textContent = cmd.slice(0, ++pos);
            if (pos === cmd.length) { deleting = true; return setTimeout(step, 1600); }
            return setTimeout(step, 55 + Math.random() * 60);
        }
        el.textContent = cmd.slice(0, --pos);
        if (pos === 0) { deleting = false; ci = (ci + 1) % cmds.length; return setTimeout(step, 350); }
        setTimeout(step, 25);
    }
    step();
})();
