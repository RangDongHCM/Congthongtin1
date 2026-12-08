// ==========================================
// CẤU HÌNH TRUNG TÂM TOÀN TRƯỜNG (KHUÔN MẪU NHÂN BẢN)
// Khi triển khai cho trường mới, CHỈ CẦN SỬA KHỐI SCHOOL_CONFIG NÀY!
// ==========================================
const SCHOOL_CONFIG = {
    schoolCode: "thcs-rang-dong",
    defaultSchoolName: "THCS RẠNG ĐÔNG - TP. HỒ CHÍ MINH",
    defaultSchoolYear: "Niên khóa 2026 – 2027",
    authDomainSuffix: "rangdong.edu.vn",
    bghEmail: "bgh@rangdong.edu.vn",
    firebaseConfig: {
        apiKey: "AIzaSyCpVd_q4b5lHMIVF2uQM63V3Prk6-2oxK0",
    authDomain: "webloprangdong.firebaseapp.com",
    projectId: "webloprangdong",
    storageBucket: "webloprangdong.firebasestorage.app",
    messagingSenderId: "126424286189",
    appId: "1:126424286189:web:4e219ac690007295afdde4",
    measurementId: "G-8HCFH1C35B"
    }
};

// ==========================================
// BẢO VỆ GIAO DIỆN & KHỞI TẠO FIREBASE + AUTH
// ==========================================
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('keydown', e => {
    if (e.keyCode === 123 || e.key === 'F12') e.preventDefault();
    if (e.ctrlKey && e.shiftKey && ['I','i','J','j','C','c'].includes(e.key)) e.preventDefault();
    if (e.ctrlKey && ['u','U','s','S'].includes(e.key)) e.preventDefault();
});

firebase.initializeApp(SCHOOL_CONFIG.firebaseConfig);
firebase.firestore().settings({ cacheSizeBytes: firebase.firestore.CACHE_SIZE_UNLIMITED });
const db = firebase.firestore();
const auth = firebase.auth();

// Kết nối phụ để BGH tạo tài khoản GVCN & GVCN tạo tài khoản Cán bộ lớp mà không làm văng phiên hiện tại
let secondaryApp = null;
let secondaryAuth = null;
try {
    secondaryApp = firebase.initializeApp(SCHOOL_CONFIG.firebaseConfig, "SecondaryProvisioningApp");
    secondaryAuth = secondaryApp.auth();
} catch (e) {
    secondaryApp = firebase.app("SecondaryProvisioningApp");
    secondaryAuth = secondaryApp.auth();
}

// ==========================================
// XÁC ĐỊNH CHẾ ĐỘ TOÀN TRƯỜNG HAY TỪNG LỚP (?lop=...)
// ==========================================
function normalizeClassId(raw) {
    if (!raw) return "";
    return String(raw).trim()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d").replace(/Đ/g, "D")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .toUpperCase();
}

const _urlParams = new URLSearchParams(window.location.search);
const CURRENT_CLASS_ID = normalizeClassId(_urlParams.get('lop') || window.__INITIAL_CLASS_ID__ || "");
const IS_SCHOOL_HUB = !CURRENT_CLASS_ID;
const STORAGE_PREFIX = `school_${SCHOOL_CONFIG.schoolCode}_`;

// Helpers truy xuất cách ly vật lý theo Sub-collection của từng lớp
function getClassDocRef(classId = CURRENT_CLASS_ID) {
    if (!classId) throw new Error("Thiếu mã lớp (classId)!");
    return db.collection("classes").doc(classId);
}
function getClassColRef(subCollectionName, classId = CURRENT_CLASS_ID) {
    return getClassDocRef(classId).collection(subCollectionName);
}

// ==========================================
// BIẾN TRẠNG THÁI TOÀN CỤC
// ==========================================
let schoolSettings = {
    schoolName: SCHOOL_CONFIG.defaultSchoolName,
    schoolYear: SCHOOL_CONFIG.defaultSchoolYear
};
let schoolClasses = [];
let currentClassMeta = {
    classId: CURRENT_CLASS_ID,
    className: CURRENT_CLASS_ID,
    gvcnName: "Đang cập nhật...",
    authEmail: CURRENT_CLASS_ID ? `gvcn.${CURRENT_CLASS_ID.toLowerCase()}@${SCHOOL_CONFIG.authDomainSuffix}` : "",
    isLocked: false
};

let notifications = [], homeworks = [], albums = [], banners = [], formsList = [], subAccounts = [], trashBin = [], scheduleUrl = "";
let examSchedules = [], tempExamList = [], adminExamSubTab = '', editingExamDocId = null, tempExamFileUrl = '', isEditingModalActive = false, isEditingTempModalActive = false;
let tempHkSubjectList = [], editingHkSubIndex = null, editingTempExamIndex = null;
let currentUser = null, currentView = 'home', notiPageOffset = 0, homeworkPageOffset = 0, albumIndex = 0, editingNotiId = null, editingAlbumId = null;
let currentMultiLinks = [], currentHwMultiLinks = [], currentAlbumLinks = [], currentBannerLinks = [];
let tempPostTitle = "", tempPostContent = "", tempPostPdf = "", tempHwContent = "", tempHwPdf = "", tempAlbumTitle = "";
let menuState = { adminAccSub: false, adminNotiSub: false, adminMediaSub: false };
let isMobileSidebarOpen = false;
let lastCreatedAccountInfo = "Chưa có thông tin tài khoản được tạo...";
let bghImportPreviewList = [];

// ==========================================
// CẬP NHẬT HEADER & TIÊU ĐỀ TRANG ĐỘNG
// ==========================================
function syncHeaderDisplay() {
    let line1 = document.getElementById('headerTitleLine1');
    let line2 = document.getElementById('headerTitleLine2');
    let line3 = document.getElementById('headerTitleLine3');
    let backBtn = document.getElementById('btnBackToSchool');
    let alertTitle = document.getElementById('smartAlertModalTitle');

    if (IS_SCHOOL_HUB) {
        document.title = `${schoolSettings.schoolName} - Cổng Thông Tin Các Lớp`;
        if (line1) line1.innerText = schoolSettings.schoolName.toUpperCase();
        if (line2) line2.innerText = `CỔNG THÔNG TIN CÁC LỚP (${schoolSettings.schoolYear})`;
        if (line3) line3.style.display = 'none';
        if (backBtn) backBtn.style.display = 'none';
        if (alertTitle) alertTitle.innerText = `🔔 Nhắc Nhở & Cảnh Báo`;
    } else {
        let cName = currentClassMeta.className || CURRENT_CLASS_ID;
        document.title = `Cổng Thông Tin Lớp ${cName} - ${schoolSettings.schoolName}`;
        if (line1) line1.innerText = `CỔNG THÔNG TIN LỚP ${cName.toUpperCase()}`;
        if (line2) line2.innerText = `${schoolSettings.schoolName} • ${schoolSettings.schoolYear}`;
        if (line3) {
            line3.style.display = 'inline-block';
            line3.innerText = `GVCN: ${currentClassMeta.gvcnName || 'Chưa phân công'}`;
        }
        if (backBtn) backBtn.style.display = 'inline-flex';
        if (alertTitle) alertTitle.innerText = `🔔 Nhắc Nhở & Cảnh Báo Lớp ${cName}`;
    }
}

function handleHeaderTitleClick() {
    if (IS_SCHOOL_HUB && currentUser && currentUser.role === 'bgh') {
        switchView('bgh_dashboard');
    } else {
        switchView('home');
    }
}

// ==========================================
// QUẢN LÝ BỘ 5 THEME GIAO DIỆN
// ==========================================
const THEME_LABELS = {
    nordic: 'Nordic',
    lavender: 'Lavender',
    sage: 'Sage',
    warm: 'Warm',
    midnight: 'Midnight'
};
let currentThemeKey = 'nordic';
let isMobileThemeOpen = false;
let isMobileAccountOpen = false;

function initSavedTheme() {
    let saved = 'nordic';
    try { saved = localStorage.getItem(STORAGE_PREFIX + 'theme') || localStorage.getItem('school_portal_theme') || 'nordic'; } catch (e) {}
    if (!THEME_LABELS[saved]) saved = 'nordic';
    applyAppTheme(saved, THEME_LABELS[saved], false);
}

function closeAllThemeDropdowns() {
    isMobileThemeOpen = false;
    document.querySelectorAll('.theme-dropdown-menu').forEach(m => m.classList.remove('open'));
    let mBtn = document.getElementById('btnMobileThemeSelect');
    if (mBtn) mBtn.classList.remove('is-open');
}

function closeMobileAccountDropdown() {
    isMobileAccountOpen = false;
    let accMenu = document.getElementById('accountDropdownMobile');
    if (accMenu) accMenu.classList.remove('open');
    let accBtn = document.getElementById('btnMobileAccountSelect');
    if (accBtn) accBtn.classList.remove('is-open');
}

function closeAllMobileOverlays() {
    if (typeof toggleMobileSidebarMenu === 'function' && isMobileSidebarOpen) {
        toggleMobileSidebarMenu(false);
    }
    closeAllThemeDropdowns();
    closeMobileAccountDropdown();
}

function toggleThemeDropdown(e, target = 'desktop') {
    if (e) e.stopPropagation();
    if (typeof isMobileSidebarOpen !== 'undefined' && isMobileSidebarOpen) {
        toggleMobileSidebarMenu(false);
    }
    closeMobileAccountDropdown();

    let targetId = target === 'mobile' ? 'themeDropdownMobile' : 'themeDropdownDesktop';
    let menu = document.getElementById(targetId);
    let wasOpen = menu && menu.classList.contains('open');
    closeAllThemeDropdowns();
    if (menu && !wasOpen) {
        menu.classList.add('open');
        if (target === 'mobile') {
            isMobileThemeOpen = true;
            let mBtn = document.getElementById('btnMobileThemeSelect');
            if (mBtn) mBtn.classList.add('is-open');
            let bd = document.getElementById('mobileMenuBackdrop');
            if (bd) bd.classList.add('open');
        }
    } else {
        let bd = document.getElementById('mobileMenuBackdrop');
        if (bd && !isMobileSidebarOpen && !isMobileAccountOpen) bd.classList.remove('open');
    }
}

function toggleMobileAccountDropdown(e) {
    if (e) e.stopPropagation();
    if (typeof isMobileSidebarOpen !== 'undefined' && isMobileSidebarOpen) {
        toggleMobileSidebarMenu(false);
    }
    closeAllThemeDropdowns();

    let menu = document.getElementById('accountDropdownMobile');
    let btn = document.getElementById('btnMobileAccountSelect');
    let bd = document.getElementById('mobileMenuBackdrop');
    let wasOpen = menu && menu.classList.contains('open');

    closeMobileAccountDropdown();
    if (menu && !wasOpen) {
        menu.classList.add('open');
        isMobileAccountOpen = true;
        if (btn) btn.classList.add('is-open');
        if (bd) bd.classList.add('open');
    } else if (bd && !isMobileSidebarOpen && !isMobileThemeOpen) {
        bd.classList.remove('open');
    }
}

function applyAppTheme(themeKey, labelText, closeMenu = true) {
    currentThemeKey = themeKey;
    document.documentElement.setAttribute('data-theme', themeKey);
    try {
        localStorage.setItem(STORAGE_PREFIX + 'theme', themeKey);
        localStorage.setItem('school_portal_theme', themeKey);
    } catch (e) {}
    let displayLabel = labelText || THEME_LABELS[themeKey] || 'Nordic';
    document.querySelectorAll('.theme-label-text').forEach(el => {
        el.innerText = displayLabel;
    });
    document.querySelectorAll('.theme-option-item').forEach(btn => {
        btn.classList.toggle('active-theme', btn.dataset.themeKey === themeKey);
    });
    if (closeMenu) {
        closeAllThemeDropdowns();
        let bd = document.getElementById('mobileMenuBackdrop');
        if (bd && !isMobileSidebarOpen && !isMobileAccountOpen) bd.classList.remove('open');
    }
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('.theme-switcher-wrap') && !e.target.closest('.mobile-theme-wrap')) {
        closeAllThemeDropdowns();
    }
    if (!e.target.closest('.mobile-account-wrap')) {
        closeMobileAccountDropdown();
    }
    if (!isMobileSidebarOpen && !isMobileThemeOpen && !isMobileAccountOpen) {
        let bd = document.getElementById('mobileMenuBackdrop');
        if (bd) bd.classList.remove('open');
    }
});
initSavedTheme();

// ==========================================
// TỰ ĐỘNG KIỂM TRA CẬP NHẬT QUA HEADER INDEX.HTML
// ==========================================
let lastSigCheckTime = 0;
async function checkIndexSignatureUpdate(force = false) {
    if (window.location.protocol === 'file:') return;
    let now = Date.now();
    if (!force && (now - lastSigCheckTime < 15000)) return;
    lastSigCheckTime = now;
    try {
        let resp = await fetch('index.html?nocache=' + now, { method: 'HEAD', cache: 'no-store' });
        if (!resp.ok) return;
        let serverSig = resp.headers.get('etag') || resp.headers.get('last-modified') || '';
        if (!serverSig) return;
        let localSig = '';
        try { localSig = localStorage.getItem('school_portal_index_sig') || ''; } catch (e) {}
        if (!localSig) {
            try { localStorage.setItem('school_portal_index_sig', serverSig); } catch (e) {}
            return;
        }
        if (localSig !== serverSig) {
            try { localStorage.setItem('school_portal_index_sig', serverSig); } catch (e) {}
            let url = new URL(window.location.href);
            url.searchParams.set('v', Date.now());
            window.location.replace(url.toString());
        }
    } catch (e) {}
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkIndexSignatureUpdate(true);
});
window.addEventListener('pageshow', (e) => {
    if (e.persisted) checkIndexSignatureUpdate(true);
});
setInterval(() => {
    if (document.visibilityState === 'visible') checkIndexSignatureUpdate(false);
}, 60000);

// ==========================================
// HIỆU ỨNG CANVAS NỀN
// ==========================================
const canvas = document.getElementById('bgCanvas');
const ctx = canvas.getContext('2d');
let particles = [];
function resizeCanvas() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.onresize = resizeCanvas;
resizeCanvas();
for (let i = 0; i < 30; i++) {
    particles.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, radius: Math.random() * 2 + 1, speedX: (Math.random() - 0.5) * 0.3, speedY: (Math.random() - 0.5) * 0.3 });
}
function animateCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let isDark = document.documentElement.getAttribute('data-theme') === 'midnight';
    ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(2, 132, 199, 0.14)';
    particles.forEach(p => {
        p.x += p.speedX; p.y += p.speedY;
        if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
    });
    requestAnimationFrame(animateCanvas);
}
animateCanvas();

// ==========================================
// TIỆN ÍCH XỬ LÝ LINK DRIVE, NGÀY THÁNG & TÁC GIẢ
// ==========================================
function parseGoogleDriveLink(url) {
    if (!url) return ""; url = url.trim(); if (url.startsWith('data:')) return url;
    let match = url.match(/(?:\/d\/|id=)([a-zA-Z0-9_-]+)/);
    return (match && match[1]) ? `https://lh3.googleusercontent.com/d/${match[1]}` : url;
}

function parseGoogleDrivePdfEmbed(url) {
    if (!url) return ""; url = url.trim();
    let match = url.match(/(?:\/d\/|id=)([a-zA-Z0-9_-]+)/);
    return (match && match[1]) ? `https://drive.google.com/file/d/${match[1]}/preview` : url;
}

function parseGoogleDrivePdfDownload(url) {
    if (!url) return ""; url = url.trim();
    let match = url.match(/(?:\/d\/|id=)([a-zA-Z0-9_-]+)/);
    return (match && match[1]) ? `https://drive.google.com/uc?export=download&id=${match[1]}` : url;
}

function getDayDiffFromToday(targetDateStr) {
    if (!targetDateStr) return 999;
    let today = new Date(); today.setHours(0, 0, 0, 0);
    let parts = targetDateStr.split('-');
    if (parts.length !== 3) return 999;
    let target = new Date(parts[0], parts[1] - 1, parts[2]); target.setHours(0, 0, 0, 0);
    return Math.round((target.getTime() - today.getTime()) / (1000 * 3600 * 24));
}

function formatDateToDDMMYY(dateStr) {
    if (!dateStr) return "";
    let p = dateStr.split('-');
    return (p.length !== 3) ? dateStr : `${p[2]}/${p[1]}/${p[0].substring(2)}`;
}

function formatAuthorDisplay(authorName) {
    if (!authorName) return "GVCN";
    let lower = String(authorName).trim().toLowerCase();
    if (lower === "admin" || lower.includes("admin") || lower.includes("gvcn")) {
        return "GVCN";
    }
    return authorName;
}

function capitalizeSubject(val) {
    if (!val) return "";
    val = val.trim();
    return val.charAt(0).toUpperCase() + val.slice(1);
}

function getHkPeriodEndDate(hkItem) {
    if (!hkItem) return null;
    let dates = [];
    if (Array.isArray(hkItem.hkDatedSubjects)) {
        hkItem.hkDatedSubjects.forEach(s => { if (s && s.examDate) dates.push(s.examDate); });
    }
    examSchedules.forEach(c => {
        if (c && c.parentHkDocId === hkItem.docId && c.examDate) dates.push(c.examDate);
    });
    if (dates.length === 0) return null;
    dates.sort();
    return dates[dates.length - 1];
}

function getValidExams() {
    return examSchedules
        .filter(item => {
            if (item.examDate === 'Theo lịch thi') {
                let endDate = getHkPeriodEndDate(item);
                if (!endDate) return true;
                return getDayDiffFromToday(endDate) >= -2;
            }
            return getDayDiffFromToday(item.examDate) >= 0;
        })
        .sort((a, b) => {
            let aIsHk = (a.examDate === 'Theo lịch thi');
            let bIsHk = (b.examDate === 'Theo lịch thi');
            if (aIsHk && !bIsHk) return -1;
            if (!aIsHk && bIsHk) return 1;
            if (aIsHk && bIsHk) return 0;
            return new Date(a.examDate) - new Date(b.examDate);
        });
}

function getAdaptiveGreetingBanner(isMainHome = false) {
    let currentHour = new Date().getHours();
    let visitorGreeting = (currentHour < 12) ? "Chào buổi sáng! Chúc bạn và gia đình một ngày mới ngập tràn niềm vui, năng lượng tích cực và thật nhiều may mắn! ✨" : (currentHour < 18 ? "Chúc bạn một buổi chiều ấm áp, công việc thuận lợi và luôn giữ trọn nụ cười rạng rỡ trên môi! 🌟" : "Chúc bạn một buổi tối an lành, thảnh thơi bên người thân và có một giấc ngủ thật ngon! 🌙");
    let visitorBg = (currentHour < 12) ? "linear-gradient(135deg, #fff9db 0%, #ffe8cc 100%)" : (currentHour < 18 ? "linear-gradient(135deg, #e3fafc 0%, #c5f6fa 100%)" : "linear-gradient(135deg, #f3f0ff 0%, #e5dbff 100%)");
    let visitorColor = (currentHour < 12) ? "#d9480f" : (currentHour < 18 ? "#0c8599" : "#5f3dc4");
    if (isMainHome) return `<div class="landscape-greeting" style="background:${visitorBg}; color:${visitorColor}; padding:22px 24px; border-radius:12px; margin:0 auto 12px auto; font-family:'Dancing Script', cursive; font-size:clamp(1.6rem, 3.2vw, 2.3rem); font-weight:700; text-align:center; box-shadow:0 3px 12px rgba(0,0,0,0.05); width:100%; max-width:900px; box-sizing:border-box; line-height:1.45; text-wrap:balance;">${visitorGreeting}</div>`;
    return `<div class="landscape-greeting" style="background:${visitorBg}; color:${visitorColor}; padding:6px 12px; border-radius:8px; margin:0 auto 6px auto; font-family:'Dancing Script', cursive; font-size:clamp(0.95rem, 1.8vw, 1.05rem); font-weight:700; text-align:center; box-shadow:0 2px 6px rgba(0,0,0,0.03); flex-shrink:0; line-height:1.3; text-wrap:balance; width:100%; box-sizing:border-box;">${visitorGreeting}</div>`;
}

function openSmartAlertModal(htmlContent) {
    let m = document.getElementById('smartAlertModal');
    let b = document.getElementById('smartAlertModalBody');
    if (m && b) {
        b.innerHTML = htmlContent;
        m.style.display = 'flex';
    }
}

function closeSmartAlertModal() {
    let m = document.getElementById('smartAlertModal');
    if (m) m.style.display = 'none';
}

function getCrossNotificationBanners(currentTab) {
    if (IS_SCHOOL_HUB) return '';
    let bannersHtml = '';
    
    let urgentExamsCount = getValidExams().filter(item => { let diff = getDayDiffFromToday(item.examDate); return diff === 1 || diff === 2; }).length;
    if (currentTab !== 'exam_schedule_view' && urgentExamsCount > 0) {
        let pulseClass = (currentTab === 'forms_user_list' || currentTab === 'noti_list' || currentTab === 'homework_list') ? ' pulse-banner' : '';
        bannersHtml += `<div class="alert-banner-home landscape-alert${pulseClass}" onclick="closeSmartAlertModal(); switchView('exam_schedule_view')">⚠️ BẠN CÓ ${urgentExamsCount} BÀI KIỂM TRA TRONG VÀI NGÀY TỚI, HÃY CLICK VÀO ĐÂY ĐỂ XEM CHI TIẾT! 🔔</div>`;
    }

    let now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    let newNotiCount = notifications.filter(n => {
        if (!n.date) return false;
        let dateParts = n.date.split(' ')[0].split('-');
        return dateParts.length === 3 && new Date(dateParts[0], dateParts[1] - 1, dateParts[2]) >= yesterday;
    }).length;

    let recentHw = null, sortedHw = [...homeworks].sort((a,b) => b.id - a.id);
    if (sortedHw.length > 0) {
        let latestHw = sortedHw[0];
        if (latestHw.title) {
            let matchDate = latestHw.title.match(/ngày\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
            if (matchDate) {
                let deadline = new Date(parseInt(matchDate[3], 10), parseInt(matchDate[2], 10) - 1, parseInt(matchDate[1], 10), 17, 0, 0, 0);
                if (now <= deadline) recentHw = latestHw;
            } else if (latestHw.date) {
                let dParts = latestHw.date.split(' ')[0].split('-');
                if (dParts.length === 3) {
                    let deadline = new Date(parseInt(dParts[0],10), parseInt(dParts[1],10)-1, parseInt(dParts[2],10), 17, 0, 0, 0);
                    deadline.setDate(deadline.getDate() + 1);
                    if (now <= deadline) recentHw = latestHw;
                }
            }
        }
    }

    let hwDatePhrase = "";
    if (recentHw && recentHw.title) {
        let match = recentHw.title.match(/thứ\s+[^\s,]+\s+ngày\s+\d{1,2}\/\d{1,2}\/\d{4}/i);
        hwDatePhrase = match ? match[0] : recentHw.title.replace(/^BÁO BÀI\s*/i, '');
    }

    let showNoti = (newNotiCount > 0) && (currentTab !== 'noti_list') && (currentTab !== 'full_detail');
    let showHw = Boolean(hwDatePhrase) && (currentTab !== 'homework_list') && (currentTab !== 'homework_detail');
    let pulseClass = (currentTab === 'forms_user_list' || currentTab === 'noti_list' || currentTab === 'homework_list') ? ' pulse-banner' : '';

    if (showNoti && showHw) {
        bannersHtml += `<div class="smart-notice-banner landscape-alert${pulseClass}" onclick="closeSmartAlertModal(); switchView('homework_list')">📢 Bạn có ${newNotiCount} thông báo mới và báo bài cho ngày ${hwDatePhrase}, bạn vào xem nhé! 📚</div>`;
    } else if (showNoti) {
        bannersHtml += `<div class="smart-notice-banner landscape-alert${pulseClass}" onclick="closeSmartAlertModal(); switchView('noti_list')">📢 Bạn có ${newNotiCount} thông báo mới, bạn vào xem nhé!</div>`;
    } else if (showHw) {
        bannersHtml += `<div class="smart-notice-banner landscape-alert${pulseClass}" onclick="closeSmartAlertModal(); switchView('homework_list')">📚 Bạn có báo bài cho ngày ${hwDatePhrase}, bạn vào xem nhé!</div>`;
    }

    return bannersHtml;
}

function togglePasswordVisibility() {
    let passInput = document.getElementById('loginPass');
    let toggleBtn = document.querySelector('.toggle-password');
    if (passInput.type === 'password') { passInput.type = 'text'; toggleBtn.innerText = '🙈'; }
    else { passInput.type = 'password'; toggleBtn.innerText = '👁️'; }
}

// ==========================================
// ĐỒNG BỘ FIREBASE AUTH & KHÓA CHẶT PHIÊN THEO LỚP
// ==========================================
function evaluateAuthSession(user) {
    if (!user || !user.email) {
        currentUser = null;
        renderApp();
        return;
    }
    let email = user.email.toLowerCase();
    let suffix = `@${SCHOOL_CONFIG.authDomainSuffix.toLowerCase()}`;

    if (IS_SCHOOL_HUB) {
        if (email === SCHOOL_CONFIG.bghEmail.toLowerCase()) {
            currentUser = { name: "Ban Giám Hiệu", role: "bgh", email: email };
            if (currentView === 'home' || currentView === 'login') currentView = 'bgh_dashboard';
        } else {
            // Đang ở trang toàn trường nhưng token thuộc lớp lẻ -> giữ chế độ khách tại trang trường
            currentUser = null;
        }
    } else {
        // Đang ở trang lớp CURRENT_CLASS_ID
        let cLower = CURRENT_CLASS_ID.toLowerCase();
        let activeClassEmail = (currentClassMeta.authEmail || `gvcn.${cLower}${suffix}`).toLowerCase();
        let gvcnPrefix = `gvcn.${cLower}`;
        let cbPrefix = `cb.${cLower}.`;

        if (!currentClassMeta.isLocked && (email === activeClassEmail || (email.startsWith(gvcnPrefix) && email.endsWith(suffix)))) {
            currentUser = { name: "GVCN", role: "admin", classId: CURRENT_CLASS_ID, email: email };
            autoCleanupExpiredExams();
        } else if (!currentClassMeta.isLocked && email.startsWith(cbPrefix) && email.endsWith(suffix)) {
            let accShort = email.slice(cbPrefix.length, -suffix.length);
            let subRec = subAccounts.find(a => (a.name || '').toLowerCase() === accShort && !a.disabled);
            if (subRec) {
                currentUser = { name: subRec.studentName || subRec.name, role: "sub", classId: CURRENT_CLASS_ID, email: email };
                autoCleanupExpiredExams();
            } else {
                // Tài khoản cán bộ lớp đã bị GVCN xóa/thu hồi
                currentUser = null;
            }
        } else {
            // Token của BGH hoặc lớp khác -> tự động hạ quyền về Khách trên trang lớp này
            currentUser = null;
        }
    }
    renderApp();
}

auth.onAuthStateChanged(user => {
    evaluateAuthSession(user);
});

// ==========================================
// KHỞI TẠO DỮ LIỆU REALTIME (TOÀN TRƯỜNG HOẶC SUB-COLLECTION LỚP)
// ==========================================
function initRealtimeDatabase() {
    // 1. Luôn lắng nghe cấu hình chung của trường
    db.collection("settings").doc("bgh_config").onSnapshot(doc => {
        if (doc.exists) {
            let d = doc.data();
            if (d.schoolName) schoolSettings.schoolName = d.schoolName;
            if (d.schoolYear) schoolSettings.schoolYear = d.schoolYear;
            syncHeaderDisplay();
            renderApp();
        }
    });

    if (IS_SCHOOL_HUB) {
        // Chế độ Toàn trường: lắng nghe danh sách các lớp
        db.collection("classes").onSnapshot(snap => {
            schoolClasses = [];
            snap.forEach(d => {
                schoolClasses.push({ ...d.data(), classId: d.id });
            });
            schoolClasses.sort((a, b) => String(a.className || a.classId).localeCompare(String(b.className || b.classId), 'vi', { numeric: true }));
            renderApp();
        });
        syncHeaderDisplay();
        return;
    }

    // Chế độ Từng lớp: cách ly vật lý vào classes/{CURRENT_CLASS_ID}
    let classDoc = getClassDocRef(CURRENT_CLASS_ID);

    classDoc.onSnapshot(doc => {
        if (doc.exists) {
            let d = doc.data();
            currentClassMeta = {
                classId: CURRENT_CLASS_ID,
                className: d.className || CURRENT_CLASS_ID,
                gvcnName: d.gvcnName || "Chưa phân công",
                authEmail: d.authEmail || `gvcn.${CURRENT_CLASS_ID.toLowerCase()}@${SCHOOL_CONFIG.authDomainSuffix}`,
                isLocked: Boolean(d.isLocked)
            };
            if (d.scheduleUrl !== undefined) scheduleUrl = d.scheduleUrl;
            if (Array.isArray(d.banners)) banners = d.banners;
            if (Array.isArray(d.formsList)) formsList = d.formsList;
        }
        syncHeaderDisplay();
        if (auth.currentUser) evaluateAuthSession(auth.currentUser);
        else renderApp();
    });

    getClassColRef("notifications").onSnapshot(s => {
        notifications = []; s.forEach(d => notifications.push({ ...d.data(), docId: d.id })); renderApp();
    });
    getClassColRef("homeworks").onSnapshot(s => {
        homeworks = []; s.forEach(d => homeworks.push({ ...d.data(), docId: d.id })); renderApp();
    });
    getClassColRef("albums").onSnapshot(s => {
        albums = []; s.forEach(d => { if (d.data().title !== "Album banner") albums.push({ ...d.data(), docId: d.id }); }); renderApp();
    });
    getClassColRef("trashBin").onSnapshot(s => {
        trashBin = []; s.forEach(d => trashBin.push({ ...d.data(), docId: d.id })); renderApp();
    });
    getClassColRef("subAccounts").onSnapshot(s => {
        subAccounts = []; s.forEach(d => subAccounts.push({ ...d.data(), docId: d.id }));
        if (auth.currentUser) evaluateAuthSession(auth.currentUser);
        else renderApp();
    });
    getClassColRef("exam_schedules").onSnapshot(s => {
        examSchedules = []; s.forEach(d => examSchedules.push({ ...d.data(), docId: d.id })); renderApp();
    });
    syncHeaderDisplay();
}

async function autoCleanupExpiredExams() {
    if (!currentUser || IS_SCHOOL_HUB) return;
    try {
        let batch = db.batch(), hasExpired = false;
        let expiredHkIds = new Set();

        examSchedules.forEach(item => {
            if (item.examDate === 'Theo lịch thi') {
                let endDate = getHkPeriodEndDate(item);
                if (endDate && getDayDiffFromToday(endDate) < -2 && item.docId) {
                    expiredHkIds.add(item.docId);
                    batch.delete(getClassColRef("exam_schedules").doc(item.docId));
                    hasExpired = true;
                }
            } else if (getDayDiffFromToday(item.examDate) < 0 && item.docId) {
                if (!item.parentHkDocId) {
                    batch.delete(getClassColRef("exam_schedules").doc(item.docId));
                    hasExpired = true;
                }
            }
        });

        if (expiredHkIds.size > 0) {
            examSchedules.forEach(child => {
                if (child.parentHkDocId && expiredHkIds.has(child.parentHkDocId) && child.docId) {
                    batch.delete(getClassColRef("exam_schedules").doc(child.docId));
                    hasExpired = true;
                }
            });
        }

        if (hasExpired) await batch.commit();
    } catch (e) { console.log("Lỗi tự dọn dẹp:", e); }
}

async function saveSettingsToFirebase() {
    if (IS_SCHOOL_HUB) return;
    return getClassDocRef(CURRENT_CLASS_ID).set({
        className: currentClassMeta.className || CURRENT_CLASS_ID,
        banners: banners || [],
        formsList: formsList || [],
        scheduleUrl: scheduleUrl || ""
    }, { merge: true });
}

function checkDirectFileSizeLimit(input) {
    if (input.files && input.files.length > 0) {
        let totalBytes = 0; for (let i = 0; i < input.files.length; i++) totalBytes += input.files[i].size;
        if (totalBytes > 750 * 1024) { alert("⚠️ Dung lượng ảnh tải lên quá lớn (tối đa 1MB)! Vui lòng dùng link Google Drive để ảnh nét và nhẹ hơn."); input.value = ""; }
    }
}

// ==========================================
// ĐỔI MẬT KHẨU FIREBASE AUTH (BGH & GVCN)
// ==========================================
function openChangeAuthPassModal() {
    let p1 = document.getElementById('inpNewAuthPass'), p2 = document.getElementById('inpConfirmAuthPass');
    if (p1) p1.value = ''; if (p2) p2.value = '';
    let m = document.getElementById('changeAuthPassModal');
    if (m) m.style.display = 'flex';
}
function closeChangeAuthPassModal() {
    let m = document.getElementById('changeAuthPassModal');
    if (m) m.style.display = 'none';
}
async function submitChangeAuthPassword() {
    let p1 = document.getElementById('inpNewAuthPass').value.trim();
    let p2 = document.getElementById('inpConfirmAuthPass').value.trim();
    if (p1.length < 6) { alert("Mật khẩu mới phải có ít nhất 6 ký tự!"); return; }
    if (p1 !== p2) { alert("Mật khẩu xác nhận không khớp!"); return; }
    if (!auth.currentUser) { alert("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại!"); return; }
    try {
        await auth.currentUser.updatePassword(p1);
        alert("✅ Đổi mật khẩu thành công!");
        closeChangeAuthPassModal();
    } catch (err) {
        if (err.code === 'auth/requires-recent-login') {
            alert("⚠️ Vì lý do bảo mật, vui lòng Đăng xuất và Đăng nhập lại trước khi đổi mật khẩu!");
        } else {
            alert("Lỗi khi đổi mật khẩu: " + err.message);
        }
    }
}
