/**
 * YST Premium Planner | Ultimate Logic v3.1 (With Alarm & Install)
 */

const DB = {
    key: 'yst_ultra_db',
    state: {
        tasks: [],
        settings: { name: 'Yosef', theme: 'light', zenDuration: 25 },
        stats: { streak: 0, lastActive: null }
    }
};

// --- INIT ---
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    renderCalendar();
    renderTasks();
    updateStatsUI();

    // Permission Check
    if ('Notification' in window && Notification.permission !== 'granted') {
        Notification.requestPermission();
    }

    // Clock & Alarm Checker Engine
    setInterval(() => {
        const now = new Date();
        const headerDate = document.getElementById('headerDate');
        if (headerDate) headerDate.innerText = now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });

        // Critical: Check for alarms
        const currentTime = `${now.getHours()}:${now.getMinutes().toString().padStart(2, '0')}`;

        DB.state.tasks.forEach(t => {
            // Check if time matches AND not done AND not notified yet
            if (t.time === currentTime && !t.done && !t.notified) {
                triggerSound('alarm');

                // Show visual alert
                if ('Notification' in window && Notification.permission === 'granted') {
                    new Notification(`حان وقت: ${t.title} ⏰`);
                } else {
                    // Fallback if permission denied
                    alert(`⏰ تذكير: حان وقت ${t.title}`);
                }

                t.notified = true; // Mark as notified to prevent looping audio
                saveData();
            }
        });
    }, 1000); // Check every second

    // PWA Install Logic
    window.deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        window.deferredPrompt = e;
        const banner = document.getElementById('installBanner');
        if (banner) banner.style.display = 'flex';
    });
});

window.installApp = async () => {
    if (window.deferredPrompt) {
        window.deferredPrompt.prompt();
        const choice = await window.deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
            document.getElementById('installBanner').style.display = 'none';
        }
        window.deferredPrompt = null;
    }
};

// --- CORE: TASK MANAGEMENT ---
window.openAddTask = () => {
    document.getElementById('addTaskSheet').classList.add('active');
    document.getElementById('inpTitle').focus();
}
window.closeSheet = () => {
    document.getElementById('addTaskSheet').classList.remove('active');
}

window.saveTask = () => {
    const title = document.getElementById('inpTitle').value.trim();
    if (!title) return;

    const timeVal = document.getElementById('inpTime').value;
    const durVal = document.getElementById('inpDur').value || 30;

    // Determinisic Time: If user didn't pick, default to "Next Hour"
    let finalTime = timeVal;
    if (!finalTime) {
        const now = new Date();
        const nextH = (now.getHours() + 1) % 24;
        finalTime = `${nextH}:00`;
    }

    const newTask = {
        id: Date.now(),
        title: title,
        time: finalTime,
        duration: parseInt(durVal),
        done: false,
        notified: false, // Flag for alarm
        date: new Date().toDateString(),
        priority: 'medium'
    };

    DB.state.tasks.push(newTask);
    DB.state.tasks.sort((a, b) => a.time.localeCompare(b.time)); // Auto sort

    saveData();
    renderTasks();
    closeSheet();

    // Reset Inputs
    document.getElementById('inpTitle').value = '';
    document.getElementById('inpTime').value = '';

    triggerHaptic();
}

window.toggleCheck = (id) => {
    const t = DB.state.tasks.find(x => x.id === id);
    if (t) {
        t.done = !t.done;
        saveData();
        renderTasks();
        updateStatsUI();
        if (t.done) triggerSound('success');
    }
}

window.renderTasks = () => {
    const container = document.getElementById('taskListArea');
    container.innerHTML = '';

    const list = DB.state.tasks;

    if (list.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:40px; color:var(--text-sub);">لا توجد مهام.. أضف واحدة! 📝</div>`;
        return;
    }

    list.forEach(t => {
        const div = document.createElement('div');
        div.className = `task-card ${t.done ? 'completed' : ''}`;
        div.innerHTML = `
            <div class="check-circle" onclick="toggleCheck(${t.id})">
                ${t.done ? '✔' : ''}
            </div>
            <div class="task-info" onclick="enterZenMode('${t.id}')">
                <span class="task-title">${t.title}</span>
                <div class="task-meta">
                    <span style="background:rgba(128,128,128,0.1); padding:2px 8px; border-radius:6px;">${t.time}</span>
                    <span>⏱ ${t.duration} د</span>
                </div>
            </div>
            <div style="font-size:1.2rem; opacity:0.3; cursor:pointer;" onclick="deleteTask(${t.id})">🗑</div>
        `;
        container.appendChild(div);
    });
}

window.deleteTask = (id) => {
    if (confirm('حذف المهمة؟')) {
        DB.state.tasks = DB.state.tasks.filter(t => t.id !== id);
        saveData();
        renderTasks();
        updateStatsUI();
    }
}

// --- CALENDAR LOGIC ---
function renderCalendar() {
    const strip = document.getElementById('calStrip');
    const days = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
    const now = new Date();
    let html = '';

    for (let i = -2; i <= 4; i++) {
        const d = new Date();
        d.setDate(now.getDate() + i);
        const isToday = i === 0;

        html += `
            <div class="cal-day ${isToday ? 'active' : ''}">
                <span>${days[d.getDay()]}</span>
                <span>${d.getDate()}</span>
            </div>
        `;
    }
    strip.innerHTML = html;
}

// --- STATS & DASHBOARD ---
function updateStatsUI() {
    const total = DB.state.tasks.length;
    const done = DB.state.tasks.filter(t => t.done).length;
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);

    document.getElementById('progText').innerText = percent + '%';
    document.getElementById('statTotal').innerText = `${done} / ${total} مهام`;
    document.documentElement.style.setProperty('--progress', percent + '%');
}

// --- ZEN MODE 🧘 ---
let zenInterval;
window.enterZenMode = (id) => {
    const task = DB.state.tasks.find(t => String(t.id) === String(id));
    if (!task || task.done) return;

    document.getElementById('zenOverlay').classList.add('active');
    document.getElementById('zenTitle').innerText = task.title;

    let seconds = task.duration * 60;
    updateZenTimer(seconds);

    clearInterval(zenInterval);
    zenInterval = setInterval(() => {
        seconds--;
        updateZenTimer(seconds);
        if (seconds <= 0) {
            clearInterval(zenInterval);
            triggerSound('alarm');
            alert('انتهى الوقت!');
        }
    }, 1000);
}

window.exitZen = () => {
    document.getElementById('zenOverlay').classList.remove('active');
    clearInterval(zenInterval);
}

function updateZenTimer(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    document.getElementById('zenTimer').innerText = `${m}:${s}`;
}

// --- UTILS ---
function saveData() { localStorage.setItem(DB.key, JSON.stringify(DB.state)); }
function loadData() {
    const s = localStorage.getItem(DB.key);
    if (s) DB.state = JSON.parse(s);
}
function triggerHaptic() { if (navigator.vibrate) navigator.vibrate(50); }
function triggerSound(type) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    if (type === 'success') {
        o.frequency.setValueCurveAtTime(new Float32Array([400, 800]), ctx.currentTime, 0.2);
        o.start(); o.stop(ctx.currentTime + 0.2);
    } else {
        // Alarm style
        o.type = 'square';
        o.frequency.setValueCurveAtTime(new Float32Array([400, 600, 400]), ctx.currentTime, 0.5);
        g.gain.setValueAtTime(0.5, ctx.currentTime);
        o.start(); o.stop(ctx.currentTime + 2); // 2 seconds alarm
    }
}
window.toggleTheme = () => {
    const body = document.body;
    body.dataset.theme = body.dataset.theme === 'dark' ? 'light' : 'dark';
    DB.state.settings.theme = body.dataset.theme;
    saveData();
}

// Service Worker
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
