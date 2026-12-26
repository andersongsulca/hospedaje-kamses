/* =========================================================================
   APP.JS · HOSPEDAJE HATUN D KAMSES (SAN RAMÓN, JUNÍN · SELVA CENTRAL)
   Supabase Edge Functions (DNI + IA) · Sin BD · Bilingüe ES/EN · WhatsApp
   ========================================================================= */

const DF_CFG = window.DF_CONFIG || {
    SUPABASE_URL: window.DF_SUPABASE_URL || 'https://ykzpygwqiffivqywtepi.supabase.co',
    SUPABASE_KEY: window.DF_SUPABASE_ANON_KEY || 'sb_publishable_Ok9aFtT8EN4jiRPW9Hl95A_xGH7Uaqj',
    CLINICA_WHATSAPP: '51998401685',
    TELEFONO_SECUNDARIO: '51950888853',
    CLINICA_NOMBRE: 'Hospedaje Hatun D Kamses · San Ramón',
    CLINICA_CORREO: 'reservas@hatundkamses.com',
    ADELANTO_PORCENTAJE: 0.20
};

let supabaseClient = window.dfSb || null;
if (!supabaseClient && window.supabase && DF_CFG.SUPABASE_URL && DF_CFG.SUPABASE_KEY) {
    try {
        supabaseClient = window.supabase.createClient(DF_CFG.SUPABASE_URL, DF_CFG.SUPABASE_KEY);
    } catch (e) {
        console.error('No se pudo inicializar Supabase, usando respaldo local.', e);
    }
}

let serviciosList = [];
let doctoresList = [];
let currentFilter = 'all';
let dfReservaActual = null;

const getLang = () => (localStorage.getItem('hdk_lang') || 'es') === 'en' ? 'en' : 'es';

// =========================================================================
// ESTILOS DE ANIMACIONES PREMIUM (INYECTADOS AUTOMÁTICAMENTE)
// =========================================================================
(function injectPremiumStyles() {
    if (document.getElementById('hdk-premium-fx')) return;
    const style = document.createElement('style');
    style.id = 'hdk-premium-fx';
    style.textContent = `
        .reveal {
            opacity: 0;
            transform: translateY(28px);
            transition: opacity 0.85s cubic-bezier(0.22, 1, 0.36, 1),
                        transform 0.85s cubic-bezier(0.22, 1, 0.36, 1);
            will-change: opacity, transform;
        }
        .reveal.visible {
            opacity: 1;
            transform: translateY(0);
        }

        @keyframes hdkCardRise {
            from { opacity: 0; transform: translateY(22px) scale(0.985); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .hdk-card-enter {
            opacity: 0;
            animation: hdkCardRise 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            will-change: transform, opacity;
        }

        .hdk-tilt-card {
            transform-style: preserve-3d;
            transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
                        box-shadow 0.35s ease,
                        border-color 0.3s ease;
        }

        .btn-shine {
            position: relative;
            overflow: hidden;
        }
        .btn-shine::after {
            content: '';
            position: absolute;
            top: -50%;
            left: -75%;
            width: 50%;
            height: 200%;
            background: linear-gradient(
                115deg,
                rgba(255, 255, 255, 0) 0%,
                rgba(255, 255, 255, 0.24) 50%,
                rgba(255, 255, 255, 0) 100%
            );
            transform: skewX(-18deg);
            transition: left 0.65s cubic-bezier(0.22, 1, 0.36, 1);
            pointer-events: none;
        }
        .btn-shine:hover::after {
            left: 135%;
        }

        @keyframes hdkRipple {
            to { transform: scale(4); opacity: 0; }
        }
        .hdk-ripple {
            position: absolute;
            border-radius: 9999px;
            background: rgba(212, 175, 55, 0.35);
            transform: scale(0);
            animation: hdkRipple 0.6s linear;
            pointer-events: none;
        }

        @keyframes hdkFloat {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-6px); }
        }
        .hdk-float-badge {
            animation: hdkFloat 5.5s ease-in-out infinite;
        }
        .hdk-float-badge:hover {
            animation-play-state: paused;
        }

        @media (prefers-reduced-motion: reduce) {
            .reveal, .hdk-card-enter, .hdk-float-badge {
                animation: none !important;
                transition: none !important;
                opacity: 1 !important;
                transform: none !important;
            }
        }
    `;
    document.head.appendChild(style);
})();

// =========================================================================
// UTILIDADES GENERALES
// =========================================================================
function escHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoToDisplay(iso) {
    if (!iso || !iso.includes('-')) return iso;
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

function formatEstadoCita(estado) {
    const e = String(estado || '').toUpperCase();
    const isEn = getLang() === 'en';
    if (e === 'PENDIENTE_VALIDACION') return isEn ? 'Pending confirmation' : 'Por confirmar en WhatsApp';
    if (e === 'CONFIRMADA') return isEn ? 'Confirmed' : 'Confirmada';
    if (e === 'RECHAZADA') return isEn ? 'Rejected' : 'Rechazada';
    if (e === 'CANCELADA') return isEn ? 'Cancelled' : 'Cancelada';
    return estado || (isEn ? 'In review' : 'En revisión');
}

// =========================================================================
// CAPACIDAD DE HUÉSPEDES
// =========================================================================
const DEFAULT_DOCTORES = [
    { id: 1, cantidad: 1, nombreCompleto: '1 huésped', especialidad: 'Solo titular de la reserva', especialidadEn: 'Primary guest only', cop: 'H-01', fotoUrl: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=400&q=80' },
    { id: 2, cantidad: 2, nombreCompleto: '2 huéspedes', especialidad: 'Titular + 1 acompañante', especialidadEn: 'Primary guest + 1 companion', cop: 'H-02', fotoUrl: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=400&q=80' },
    { id: 3, cantidad: 3, nombreCompleto: '3 huéspedes', especialidad: 'Titular + 2 acompañantes', especialidadEn: 'Primary guest + 2 companions', cop: 'H-03', fotoUrl: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=400&q=80' },
    { id: 4, cantidad: 4, nombreCompleto: '4 huéspedes', especialidad: 'Titular + 3 acompañantes', especialidadEn: 'Primary guest + 3 companions', cop: 'H-04', fotoUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80' },
    { id: 5, cantidad: 5, nombreCompleto: '5 huéspedes', especialidad: 'Grupo familiar (titular + 4)', especialidadEn: 'Family group (primary + 4)', cop: 'H-05', fotoUrl: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=400&q=80' },
    { id: 6, cantidad: 6, nombreCompleto: '6 huéspedes', especialidad: 'Grupo grande (titular + 5)', especialidadEn: 'Large group (primary + 5)', cop: 'H-06', fotoUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80' }
];

// =========================================================================
// CATÁLOGO DE HABITACIONES Y EXPERIENCIAS (ES / EN)
// =========================================================================
const DEFAULT_SERVICIOS = [
    {
        id: 1, nombre: 'Habitación Simple', nombreEn: 'Single Room', categoria: 'simple',
        etiquetaCategoria: 'Personal', etiquetaCategoriaEn: 'Solo', precio: 60.00, textoPrecio: 'S/ 60',
        duracion: '1 persona', duracionEn: '1 guest', sesiones: '1 huésped · Cama 1.5 plazas', sesionesEn: '1 guest · Single bed',
        descripcion: 'Habitación cómoda, fresca y tranquila pensada para viajeros solos o por trabajo. Incluye WiFi, TV Cable, baño privado y limpieza diaria.',
        descripcionEn: 'Comfortable, cool, and quiet room for solo or business travelers. Includes WiFi, Cable TV, private bathroom, and daily cleaning.',
        idealPara: 'Viajeros independientes, trabajo o estadías cortas en San Ramón.', idealParaEn: 'Solo travelers, work trips, or short stays in San Ramón.',
        cuidados: 'Check-in desde 2:00 PM · Check-out 12:00 PM.', cuidadosEn: 'Check-in from 2:00 PM · Check-out 12:00 PM.',
        doctorSugerido: DEFAULT_DOCTORES[0],
        fotos: [
            'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=950&q=85'
        ],
        activo: true
    },
    {
        id: 2, nombre: 'Habitación Matrimonial', nombreEn: 'Double / Queen Room', categoria: 'matrimonial',
        etiquetaCategoria: 'Parejas', etiquetaCategoriaEn: 'Couples', precio: 85.00, textoPrecio: 'S/ 85',
        duracion: '2 personas', duracionEn: '2 guests', sesiones: '2 huéspedes · Cama 2 plazas', sesionesEn: '2 guests · Queen bed',
        descripcion: 'Espacio acogedor con ventilación natural ideal para parejas que visitan la Selva Central. Equipada con WiFi, TV Cable y baño privado.',
        descripcionEn: 'Cozy space with natural ventilation ideal for couples visiting the Central Jungle. Equipped with WiFi, Cable TV, and private bathroom.',
        idealPara: 'Escapadas románticas y fines de semana cerca de cataratas.', idealParaEn: 'Romantic getaways and weekend trips near waterfalls.',
        cuidados: 'Ropa de cama fresca y opción a habitación con vista exterior.', cuidadosEn: 'Fresh linens and option for an exterior-view room.',
        doctorSugerido: DEFAULT_DOCTORES[1],
        fotos: [
            'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=950&q=85'
        ],
        activo: true
    },
    {
        id: 3, nombre: 'Habitación Doble (2 Camas)', nombreEn: 'Twin Room (2 Beds)', categoria: 'matrimonial',
        etiquetaCategoria: 'Amigos / Parejas', etiquetaCategoriaEn: 'Friends / Couples', precio: 95.00, textoPrecio: 'S/ 95',
        duracion: '2 personas', duracionEn: '2 guests', sesiones: '2 huéspedes · 2 camas individuales', sesionesEn: '2 guests · 2 single beds',
        descripcion: 'Dos camas cómodas en un ambiente amplio y luminoso con WiFi, TV Cable y fácil acceso hacia la terraza ventilada.',
        descripcionEn: 'Two comfortable beds in a spacious, bright room with WiFi, Cable TV, and easy access to the breezy terrace.',
        idealPara: 'Amigos viajeros, compañeros de trabajo o familiares.', idealParaEn: 'Friends traveling together, coworkers, or relatives.',
        cuidados: 'Incluye toallas limpias y orientación de rutas locales.', cuidadosEn: 'Includes fresh towels and local tour guidance.',
        doctorSugerido: DEFAULT_DOCTORES[1],
        fotos: [
            'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85'
        ],
        activo: true
    },
    {
        id: 4, nombre: 'Habitación Triple / Familiar', nombreEn: 'Triple / Family Room', categoria: 'familiar',
        etiquetaCategoria: 'Familiar / Grupo', etiquetaCategoriaEn: 'Family / Group', precio: 120.00, textoPrecio: 'S/ 120',
        duracion: '3 personas', duracionEn: '3 guests', sesiones: '3 huéspedes · 1 matrimonial + 1 personal', sesionesEn: '3 guests · 1 queen + 1 single bed',
        descripcion: 'Amplia habitación familiar equipada para descansar todos juntos después de recorrer la Selva Central. Con WiFi y TV Cable.',
        descripcionEn: 'Spacious family room designed for everyone to rest comfortably after exploring the Central Jungle. Includes WiFi and Cable TV.',
        idealPara: 'Familias con hijos o grupos pequeños en vacaciones.', idealParaEn: 'Families with children or small vacation groups.',
        cuidados: 'Ambiente seguro en zona tranquila de San Ramón.', cuidadosEn: 'Safe atmosphere in a quiet area of San Ramón.',
        doctorSugerido: DEFAULT_DOCTORES[2],
        fotos: [
            'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=950&q=85'
        ],
        activo: true
    },
    {
        id: 5, nombre: 'Habitación Familiar Cuádruple', nombreEn: 'Quad Family Room', categoria: 'familiar',
        etiquetaCategoria: 'Familiar / Grupo', etiquetaCategoriaEn: 'Family / Group', precio: 145.00, textoPrecio: 'S/ 145',
        duracion: '4 personas', duracionEn: '4 guests', sesiones: '4 huéspedes · Camas amplias', sesionesEn: '4 guests · Spacious beds',
        descripcion: 'Nuestra opción más amplia para familias o grupos de hasta 4 personas. Baño privado, WiFi, TV Cable y excelente ventilación.',
        descripcionEn: 'Our largest option for families or groups up to 4 guests. Private bathroom, WiFi, Cable TV, and great ventilation.',
        idealPara: 'Familias numerosas o grupos de amigos que viajan a Junín.', idealParaEn: 'Large families or groups of friends visiting Junín.',
        cuidados: 'Te ayudamos a coordinar movilidad hacia cataratas.', cuidadosEn: 'We help coordinate local transport to waterfalls.',
        doctorSugerido: DEFAULT_DOCTORES[3],
        fotos: [
            'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=950&q=85'
        ],
        activo: true
    },
    {
        id: 6, nombre: 'Pack Escapada Selva (2 Noches)', nombreEn: 'Jungle Getaway Pack (2 Nights)', categoria: 'tours',
        etiquetaCategoria: 'Estadías & Tours', etiquetaCategoriaEn: 'Stays & Tours', precio: 160.00, textoPrecio: 'S/ 160',
        duracion: '2 noches · 2 personas', duracionEn: '2 nights · 2 guests', sesiones: 'Habitación Matrimonial + Guía local', sesionesEn: 'Double room + Local route tips',
        descripcion: 'Dos noches en habitación matrimonial con WiFi, TV Cable y asesoría completa de rutas hacia Catarata El Tirol, Chanchamayo y Velo de la Novia.',
        descripcionEn: 'Two nights in a double room with WiFi, Cable TV, and full guidance for routes to El Tirol Waterfall, Chanchamayo, and Velo de la Novia.',
        idealPara: 'Fines de semana largos y parejas que quieren conocer todo sin complicarse.', idealParaEn: 'Long weekends and couples wanting an easy, well-planned trip.',
        cuidados: 'Precio referencial para 2 huéspedes; ajustable para grupos.', cuidadosEn: 'Reference rate for 2 guests; adjustable for groups.',
        doctorSugerido: DEFAULT_DOCTORES[1],
        fotos: [
            'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85',
            'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=950&q=85'
        ],
        activo: true
    }
];

function getBulletsForService(lang) {
    return lang === 'en'
        ? [
            '✓ Free WiFi & Cable TV included in your stay',
            '✓ Clean linens, private bathroom, and fresh tropical air',
            '✓ Local guidance for waterfalls and transport in San Ramón'
        ]
        : [
            '✓ WiFi gratuito y TV Cable incluidos en tu estadía',
            '✓ Ropa de cama limpia, baño privado y ventilación natural',
            '✓ Orientación turística hacia cataratas y rutas de San Ramón'
        ];
}

// =========================================================================
// 5 PASOS DE LA EXPERIENCIA
// =========================================================================
const FIRST_VISIT_DATA = [
    { img: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=950&q=85', es: '— PASO 01 · RESERVA DIRECTA EN SAN RAMÓN', en: '— STEP 01 · DIRECT BOOKING IN SAN RAMÓN' },
    { img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=950&q=85', es: '— PASO 02 · LLEGADA FÁCIL A 58 22B, CAMPAMENTO', en: '— STEP 02 · EASY ARRIVAL AT 58 22B, CAMPAMENTO' },
    { img: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=950&q=85', es: '— PASO 03 · DESCANSO CON WIFI Y TV CABLE', en: '— STEP 03 · REST WITH WIFI & CABLE TV' },
    { img: 'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?auto=format&fit=crop&w=950&q=85', es: '— PASO 04 · AVENTURA EN CATARATAS DE CHANCHAMAYO', en: '— STEP 04 · ADVENTURE AT CHANCHAMAYO WATERFALLS' },
    { img: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=950&q=85', es: '— PASO 05 · ATARDECER TRANQUILO EN LA TERRAZA', en: '— STEP 05 · PEACEFUL SUNSET ON THE TERRACE' }
];

let currentFirstVisitStep = -1;
function selectFirstVisitStep(idx) {
    if (idx === currentFirstVisitStep) return;
    currentFirstVisitStep = idx;
    document.querySelectorAll('.fv-step').forEach((step, i) => {
        const circle = step.querySelector('.fv-circle');
        const title = step.querySelector('.fv-title');
        if (circle && title) {
            if (i <= idx) {
                circle.className = 'fv-circle w-9 h-9 rounded-full bg-goldBronze text-white font-display font-bold text-xs flex items-center justify-center shrink-0 shadow-sm transition-all duration-300 scale-110';
                title.className = 'fv-title font-display text-base font-bold text-ink transition-colors';
            } else {
                circle.className = 'fv-circle w-9 h-9 rounded-full bg-white border border-line text-muted font-display font-bold text-xs flex items-center justify-center shrink-0 transition-all duration-300';
                title.className = 'fv-title font-display text-base font-semibold text-muted transition-colors';
            }
        }
        step.classList.toggle('bg-white/90', i === idx);
        step.classList.toggle('shadow-sm', i === idx);
    });
    const imgEl = document.getElementById('fv-showcase-img');
    const capEl = document.getElementById('fv-caption');
    const lang = getLang();
    if (imgEl && FIRST_VISIT_DATA[idx]) {
        imgEl.style.opacity = '0.35';
        imgEl.style.transform = 'scale(1.03)';
        setTimeout(() => {
            imgEl.src = FIRST_VISIT_DATA[idx].img;
            imgEl.style.opacity = '1';
            imgEl.style.transform = 'scale(1)';
        }, 160);
    }
    if (capEl && FIRST_VISIT_DATA[idx]) capEl.textContent = FIRST_VISIT_DATA[idx][lang];
}

function updateFirstVisitOnScroll() {
    const steps = document.querySelectorAll('.fv-step');
    if (!steps.length) return;
    const targetY = window.innerHeight * 0.48;
    let closestIdx = 0;
    let minDistance = Infinity;
    steps.forEach((step, idx) => {
        const rect = step.getBoundingClientRect();
        const dist = Math.abs(rect.top + rect.height / 2 - targetY);
        if (dist < minDistance) {
            minDistance = dist;
            closestIdx = idx;
        }
    });
    selectFirstVisitStep(closestIdx);
}

// =========================================================================
// EFECTOS PREMIUM
// =========================================================================
function attachTiltEffect(selector) {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    document.querySelectorAll(selector).forEach(card => {
        if (card.dataset.tiltBound === '1') return;
        card.dataset.tiltBound = '1';
        card.classList.add('hdk-tilt-card');

        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = (e.clientX - rect.left) / rect.width;
            const y = (e.clientY - rect.top) / rect.height;
            card.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 5}deg) rotateY(${(x - 0.5) * 6}deg) translateY(-5px)`;
        });
        card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });
}

function initButtonRipples() {
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-shine');
        if (!btn) return;
        const rect = btn.getBoundingClientRect();
        const ripple = document.createElement('span');
        const size = Math.max(rect.width, rect.height);
        ripple.className = 'hdk-ripple';
        ripple.style.width = ripple.style.height = `${size}px`;
        ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
        ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
        btn.appendChild(ripple);
        setTimeout(() => ripple.remove(), 650);
    });
}

function initHeroParallaxAndFloat() {
    const hero = document.getElementById('inicio');
    if (!hero) return;
    const bgImg = hero.querySelector('img');
    const reviewCard = hero.querySelector('a[href="#resenas"]');
    if (reviewCard) reviewCard.classList.add('hdk-float-badge');

    let ticking = false;
    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            const y = window.scrollY;
            if (y < window.innerHeight * 1.2 && bgImg) {
                bgImg.style.transform = `translate3d(0, ${y * 0.14}px, 0) scale(1.04)`;
            }
            ticking = false;
        });
    }, { passive: true });
}

function initRatingCounter() {
    const resenas = document.getElementById('resenas');
    if (!resenas) return;
    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const numEl = Array.from(resenas.querySelectorAll('span')).find(s => s.textContent.trim() === '5.0');
            if (numEl) {
                const start = performance.now();
                const duration = 950;
                const tick = (now) => {
                    const p = Math.min(1, (now - start) / duration);
                    numEl.textContent = ((1 - Math.pow(1 - p, 3)) * 5).toFixed(1);
                    if (p < 1) requestAnimationFrame(tick);
                    else numEl.textContent = '5.0';
                };
                requestAnimationFrame(tick);
            }
            obs.disconnect();
        });
    }, { threshold: 0.35 });
    observer.observe(resenas);
}

function initBeforeAfterSliders() {
    document.querySelectorAll('[data-ba]').forEach(container => {
        const afterWrapper = container.querySelector('.ba-after-wrapper');
        const divider = container.querySelector('.ba-divider');
        if (!afterWrapper || !divider) return;
        let dragging = false;

        function setPosition(clientX) {
            const rect = container.getBoundingClientRect();
            const pct = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
            afterWrapper.style.clipPath = `inset(0 0 0 ${pct}%)`;
            divider.style.left = `${pct}%`;
        }

        container.addEventListener('mousedown', (e) => { dragging = true; setPosition(e.clientX); });
        window.addEventListener('mousemove', (e) => { if (dragging) setPosition(e.clientX); });
        window.addEventListener('mouseup', () => { dragging = false; });
        container.addEventListener('touchstart', (e) => { dragging = true; if (e.touches[0]) setPosition(e.touches[0].clientX); }, { passive: true });
        container.addEventListener('touchmove', (e) => { if (dragging && e.touches[0]) setPosition(e.touches[0].clientX); }, { passive: true });
        container.addEventListener('touchend', () => { dragging = false; });
    });
}

// =========================================================================
// SCROLLSPY, PROGRESO Y MENÚ MÓVIL
// =========================================================================
const sections = ['diferenciales', 'primera-visita', 'antes-despues', 'servicios', 'turismo-selva', 'agenda-section', 'doctores', 'resenas', 'preguntas-frecuentes', 'ubicacion'];
function updateScrollNavigation() {
    const scrollY = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? (scrollY / docHeight) * 100 : 0;
    const bar = document.getElementById('scroll-progress-bar');
    if (bar) bar.style.width = `${Math.min(100, Math.max(0, progress))}%`;

    const topBtn = document.getElementById('back-to-top-btn');
    if (topBtn) {
        topBtn.classList.toggle('hidden', scrollY <= 380);
        topBtn.classList.toggle('flex', scrollY > 380);
    }

    let currentId = '';
    for (const id of sections) {
        const el = document.getElementById(id);
        if (el && scrollY >= el.offsetTop - 180 && scrollY < el.offsetTop - 180 + el.offsetHeight) currentId = id;
    }
    document.querySelectorAll('.nav-spy-link').forEach(link => {
        link.classList.toggle('active-section', link.dataset.spy === currentId);
    });
    updateFirstVisitOnScroll();
}

function initUIListeners() {
    initBeforeAfterSliders();
    initButtonRipples();
    initHeroParallaxAndFloat();
    initRatingCounter();
    attachTiltEffect('#turismo-selva article');

    window.addEventListener('scroll', updateScrollNavigation, { passive: true });
    window.addEventListener('load', updateScrollNavigation);

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

    const mobileBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    if (mobileBtn && mobileMenu) {
        mobileBtn.addEventListener('click', () => {
            mobileMenu.classList.toggle('hidden');
            document.getElementById('menu-icon-open')?.classList.toggle('hidden');
            document.getElementById('menu-icon-close')?.classList.toggle('hidden');
        });
        document.querySelectorAll('.mobile-nav-link').forEach(link => {
            link.addEventListener('click', () => {
                mobileMenu.classList.add('hidden');
                document.getElementById('menu-icon-open')?.classList.remove('hidden');
                document.getElementById('menu-icon-close')?.classList.add('hidden');
            });
        });
    }

    document.querySelectorAll('.faq-cat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const cat = btn.dataset.faqCat;
            document.querySelectorAll('.faq-cat-btn').forEach(b => {
                b.className = 'faq-cat-btn px-3.5 py-2 rounded-full text-xs font-display font-semibold bg-white hover:bg-sandCard text-muted hover:text-ink border border-line transition-all';
            });
            btn.className = 'faq-cat-btn px-3.5 py-2 rounded-full text-xs font-display font-bold bg-obsidian text-white transition-all shadow-sm';
            document.querySelectorAll('[data-faq-item]').forEach(item => {
                item.classList.toggle('hidden', cat !== 'all' && item.dataset.cat !== cat);
            });
        });
    });

    document.querySelectorAll('.filter-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            currentFilter = chip.dataset.filter;
            document.querySelectorAll('.filter-chip').forEach(c => {
                c.className = 'filter-chip px-4 py-2.5 rounded-full text-xs font-semibold bg-surface text-muted hover:text-ink border border-line transition-all';
            });
            chip.className = 'filter-chip px-4 py-2.5 rounded-full text-xs font-bold bg-obsidian text-white transition-all shadow-sm scale-105';
            renderServicios(currentFilter);
        });
    });
}

window.onHdkLangChange = function () {
    renderServicios(currentFilter);
    renderDoctores();
    setupBookingSelectors();
    if (currentFirstVisitStep >= 0 && FIRST_VISIT_DATA[currentFirstVisitStep]) {
        const capEl = document.getElementById('fv-caption');
        if (capEl) capEl.textContent = FIRST_VISIT_DATA[currentFirstVisitStep][getLang()];
    }
};

// =========================================================================
// INICIALIZACIÓN DE DATOS
// =========================================================================
async function initApp() {
    doctoresList = [...DEFAULT_DOCTORES];
    serviciosList = [...DEFAULT_SERVICIOS];
    renderServicios('all');
    renderDoctores();
    setupBookingSelectors();
}

// =========================================================================
// RENDERIZADO DE HABITACIONES Y MODAL DETALLE
// =========================================================================
function renderServicios(filter) {
    const grid = document.getElementById('services-grid');
    if (!grid) return;
    const isEn = getLang() === 'en';
    const activos = serviciosList.filter(s => s.activo !== false);
    const filtered = filter === 'all' ? activos : activos.filter(s => s.categoria === filter);

    if (!filtered.length) {
        grid.innerHTML = `<div class="col-span-full text-center py-12 text-sm text-muted bg-surface rounded-2xl border border-line">${isEn ? 'No rooms available in this category right now.' : 'No hay habitaciones disponibles en esta categoría por el momento.'}</div>`;
        return;
    }

    grid.innerHTML = filtered.map((s, idx) => {
        const title = isEn ? s.nombreEn : s.nombre;
        const cat = isEn ? s.etiquetaCategoriaEn : s.etiquetaCategoria;
        const desc = isEn ? s.descripcionEn : s.descripcion;
        const dur = isEn ? s.duracionEn : s.duracion;
        return `
        <article style="animation-delay:${idx * 75}ms" class="hdk-card-enter group border border-line rounded-3xl overflow-hidden bg-white hover:border-goldBronze hover:shadow-xl transition-all duration-300 flex flex-col justify-between">
            <div>
                <div class="relative h-52 overflow-hidden bg-sandBg cursor-pointer" onclick="openServiceDetailModal(${Number(s.id)})">
                    <img src="${escHtml(s.fotos[0])}" alt="${escHtml(title)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700">
                    <div class="absolute inset-0 bg-gradient-to-t from-obsidian/75 via-obsidian/10 to-transparent"></div>
                    <span class="absolute top-3.5 left-3.5 text-[11px] font-bold uppercase tracking-wide px-3 py-1 rounded-full bg-obsidian/90 backdrop-blur-sm text-goldPrimary border border-goldPrimary/40">${escHtml(cat)}</span>
                    <span class="absolute bottom-3.5 right-3.5 font-display font-extrabold text-sm px-3.5 py-1.5 rounded-xl bg-white/95 text-ink shadow-md">${escHtml(s.textoPrecio)}</span>
                    <span class="absolute bottom-3.5 left-3.5 text-[11px] font-semibold text-white/90">${s.fotos.length} ${isEn ? 'photos' : 'fotos'}</span>
                </div>
                <div class="p-5 sm:p-6 pb-3">
                    <h3 class="font-display text-lg font-bold text-ink group-hover:text-goldBronze transition-colors leading-snug">${escHtml(title)}</h3>
                    <p class="text-xs sm:text-[13px] text-muted mt-2 leading-relaxed line-clamp-3">${escHtml(desc)}</p>
                </div>
            </div>
            <div class="px-5 sm:px-6 pb-5 pt-3">
                <div class="pt-3.5 border-t border-line flex items-center justify-between gap-2 text-xs">
                    <span class="text-muted"><strong class="text-ink">${escHtml(dur)}</strong></span>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="openServiceDetailModal(${Number(s.id)})" class="font-semibold text-ink hover:text-goldBronze bg-surface hover:bg-sandBg border border-line px-3.5 py-2 rounded-xl transition-colors">${isEn ? 'More info' : 'Más info'}</button>
                        <a href="#agenda-section" onclick="preselectService(${Number(s.id)})" class="btn-shine font-bold text-white bg-obsidian hover:bg-charcoal px-3.5 py-2 rounded-xl transition-colors inline-flex items-center gap-1 shadow-sm"><span>${isEn ? 'Book' : 'Reservar'}</span> <span class="text-goldPrimary">→</span></a>
                    </div>
                </div>
            </div>
        </article>`;
    }).join('');

    attachTiltEffect('#services-grid article');
}

function openServiceDetailModal(serviceId) {
    const s = serviciosList.find(item => String(item.id) === String(serviceId));
    if (!s) return;
    const isEn = getLang() === 'en';
    const bullets = getBulletsForService(getLang());

    document.getElementById('sdm-category').textContent = isEn ? s.etiquetaCategoriaEn : s.etiquetaCategoria;
    document.getElementById('sdm-title').textContent = isEn ? s.nombreEn : s.nombre;
    document.getElementById('sdm-price').textContent = s.textoPrecio;
    document.getElementById('sdm-desc').textContent = isEn ? s.descripcionEn : s.descripcion;
    document.getElementById('sdm-duration').textContent = '2:00 PM / 12:00 PM';
    if (document.getElementById('sdm-sessions')) document.getElementById('sdm-sessions').textContent = isEn ? s.sesionesEn : s.sesiones;
    document.getElementById('sdm-doctor').textContent = s.doctorSugerido ? s.doctorSugerido.nombreCompleto : 'Recepción Hatun D Kamses';
    if (document.getElementById('sdm-ideal')) document.getElementById('sdm-ideal').textContent = isEn ? s.idealParaEn : s.idealPara;
    if (document.getElementById('sdm-care')) document.getElementById('sdm-care').textContent = isEn ? s.cuidadosEn : s.cuidados;

    document.getElementById('sdm-main-img').src = s.fotos[0];
    document.getElementById('sdm-bullets').innerHTML = bullets.map(b => `<li class="font-medium text-ink">${b}</li>`).join('');
    document.getElementById('sdm-thumbs').innerHTML = s.fotos.map((url, idx) => `
        <button type="button" onclick="changeDetailPhoto('${escHtml(url)}', this)" class="sdm-thumb relative h-24 sm:h-28 rounded-xl overflow-hidden bg-obsidian/95 p-1 flex items-center justify-center border-2 ${idx === 0 ? 'border-goldPrimary ring-2 ring-goldPrimary/30' : 'border-line opacity-80 hover:opacity-100'} transition-all">
            <img src="${escHtml(url)}" alt="Vista ${idx + 1}" class="max-w-full max-h-full w-auto h-auto object-contain rounded-lg">
        </button>
    `).join('');

    document.getElementById('sdm-book-btn').onclick = () => {
        closeServiceDetailModal();
        preselectService(s.id);
        document.getElementById('agenda-section')?.scrollIntoView({ behavior: 'smooth' });
    };
    document.getElementById('service-detail-modal')?.classList.remove('hidden');
}

function changeDetailPhoto(url, btn) {
    document.getElementById('sdm-main-img').src = url;
    document.querySelectorAll('.sdm-thumb').forEach(t => {
        t.className = 'sdm-thumb relative h-24 sm:h-28 rounded-xl overflow-hidden bg-obsidian/95 p-1 flex items-center justify-center border-2 border-line opacity-80 hover:opacity-100 transition-all';
    });
    btn.className = 'sdm-thumb relative h-24 sm:h-28 rounded-xl overflow-hidden bg-obsidian/95 p-1 flex items-center justify-center border-2 border-goldPrimary ring-2 ring-goldPrimary/30 transition-all';
}

function closeServiceDetailModal() {
    document.getElementById('service-detail-modal')?.classList.add('hidden');
}

// =========================================================================
// VIDEOS DE YOUTUBE · TURISMO CERCA DE SAN RAMÓN
// =========================================================================
const DEFAULT_TURISMO_VIDEOS = [
    { id: 'tirol', titulo: 'Catarata El Tirol', tituloEn: 'El Tirol Waterfall', etiqueta: 'A 15 min · Imperdible', etiquetaEn: '15 min away · Must-see', descripcion: 'Caminata corta entre vegetación tropical hasta una caída de agua perfecta para refrescarte.', descripcionEn: 'Short tropical hike to a refreshing waterfall near San Ramón.', duracion: 'Video HD', youtubeUrl: 'https://youtu.be/gHRfpGgtDks', posterFallback: 'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?auto=format&fit=crop&w=900&q=85' },
    { id: 'velo', titulo: 'Velo de la Novia', tituloEn: 'Velo de la Novia Waterfall', etiqueta: 'Ruta Chanchamayo', etiquetaEn: 'Chanchamayo Route', descripcion: 'Una de las cataratas más impresionantes de la Selva Central, ideal para visitar en pareja o familia.', descripcionEn: 'One of the most stunning waterfalls in the Central Jungle.', duracion: 'Video HD', youtubeUrl: 'https://youtu.be/MTFfeo9txfk', posterFallback: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=900&q=85' },
    { id: 'chanchamayo', titulo: 'Café y Miradores de Chanchamayo', tituloEn: 'Chanchamayo Coffee & Viewpoints', etiqueta: 'Tour de día completo', etiquetaEn: 'Full-day tour', descripcion: 'Descubre fincas cafetaleras, frutas exóticas y los mejores paisajes de La Merced y San Ramón.', descripcionEn: 'Explore coffee farms, exotic fruits, and scenic viewpoints around La Merced.', duracion: 'Video HD', youtubeUrl: 'https://youtu.be/zMwhwaNkQf8', posterFallback: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=900&q=85' }
];

function extractYouTubeId(input) {
    if (!input) return null;
    const str = String(input).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
    const match = str.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : null;
}

function playTurismoVideo(idx) {
    const item = DEFAULT_TURISMO_VIDEOS[idx];
    const slot = document.getElementById(`hdk-video-slot-${idx}`);
    if (!item || !slot) return;
    const ytId = extractYouTubeId(item.youtubeUrl);
    if (!ytId) return;
    slot.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1" title="${escHtml(item.titulo)}" class="w-full h-full border-0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
}

function renderDoctores() {
    const grid = document.getElementById('doctors-grid');
    if (!grid) return;
    const isEn = getLang() === 'en';

    grid.innerHTML = DEFAULT_TURISMO_VIDEOS.map((v, idx) => {
        const ytId = extractYouTubeId(v.youtubeUrl);
        const thumb = ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : v.posterFallback;
        const titulo = isEn ? v.tituloEn : v.titulo;
        const etiqueta = isEn ? v.etiquetaEn : v.etiqueta;
        const desc = isEn ? v.descripcionEn : v.descripcion;

        return `
        <article style="animation-delay:${idx * 90}ms" class="hdk-card-enter group bg-white rounded-3xl overflow-hidden border border-line shadow-sm hover:border-goldBronze transition-all flex flex-col justify-between">
            <div id="hdk-video-slot-${idx}" class="relative aspect-video bg-obsidian overflow-hidden">
                <img src="${escHtml(thumb)}" alt="${escHtml(titulo)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-95">
                <div class="absolute inset-0 bg-gradient-to-t from-obsidian/80 via-obsidian/20 to-transparent"></div>
                <span class="absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-obsidian/85 backdrop-blur-sm text-goldPrimary border border-goldPrimary/40">${escHtml(etiqueta)}</span>
                <button type="button" onclick="playTurismoVideo(${idx})" aria-label="${isEn ? 'Play video' : 'Reproducir video'}: ${escHtml(titulo)}" class="absolute inset-0 flex items-center justify-center focus:outline-none">
                    <span class="w-14 h-14 rounded-full bg-goldPrimary/95 text-obsidian flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform duration-300 ring-4 ring-goldPrimary/25">
                        <svg class="w-6 h-6 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                    </span>
                </button>
                <span class="absolute bottom-3 right-3 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-black/60 text-white backdrop-blur-sm">${escHtml(v.duracion)}</span>
            </div>
            <div class="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-3">
                <div>
                    <h3 class="font-display text-lg font-bold text-ink group-hover:text-goldBronze transition-colors leading-snug">${escHtml(titulo)}</h3>
                    <p class="text-xs sm:text-[13px] text-muted mt-1.5 leading-relaxed">${escHtml(desc)}</p>
                </div>
                <div class="pt-3 border-t border-line flex items-center justify-between text-xs">
                    <span class="text-muted font-medium">San Ramón, Junín</span>
                    <button type="button" onclick="playTurismoVideo(${idx})" class="font-bold text-goldBronze hover:text-ink transition-colors inline-flex items-center gap-1"><span>${isEn ? 'Watch video' : 'Ver video'}</span> →</button>
                </div>
            </div>
        </article>`;
    }).join('');
}

// =========================================================================
// AGENDA DIGITAL Y HORARIOS DE LLEGADA
// =========================================================================
const DEFAULT_HOURS = ['10:00 AM', '12:00 PM', '02:00 PM', '04:00 PM', '06:00 PM', '08:00 PM'];

function toggleCustomDropdown(type) {
    const srvMenu = document.getElementById('custom-service-menu');
    const docMenu = document.getElementById('custom-doctor-menu');
    const srvArrow = document.getElementById('cs-arrow');
    const docArrow = document.getElementById('cd-arrow');

    if (type === 'service') {
        const opening = srvMenu?.classList.contains('hidden');
        docMenu?.classList.add('hidden');
        docArrow?.classList.remove('rotate-180');
        srvMenu?.classList.toggle('hidden', !opening);
        srvArrow?.classList.toggle('rotate-180', opening);
    } else {
        const opening = docMenu?.classList.contains('hidden');
        srvMenu?.classList.add('hidden');
        srvArrow?.classList.remove('rotate-180');
        docMenu?.classList.toggle('hidden', !opening);
        docArrow?.classList.toggle('rotate-180', opening);
    }
}

document.addEventListener('click', (e) => {
    const srvWrap = document.getElementById('custom-service-wrapper');
    const docWrap = document.getElementById('custom-doctor-wrapper');
    if (srvWrap && !srvWrap.contains(e.target)) {
        document.getElementById('custom-service-menu')?.classList.add('hidden');
        document.getElementById('cs-arrow')?.classList.remove('rotate-180');
    }
    if (docWrap && !docWrap.contains(e.target)) {
        document.getElementById('custom-doctor-menu')?.classList.add('hidden');
        document.getElementById('cd-arrow')?.classList.remove('rotate-180');
    }
});

function selectCustomService(serviceId, autoAssignDoctor = false) {
    const s = serviciosList.find(item => String(item.id) === String(serviceId));
    if (!s) return;
    const isEn = getLang() === 'en';

    document.getElementById('bk-service').value = s.id;
    document.getElementById('cs-badge').textContent = isEn ? s.etiquetaCategoriaEn : s.etiquetaCategoria;
    document.getElementById('cs-title').textContent = isEn ? s.nombreEn : s.nombre;
    document.getElementById('cs-price').textContent = s.textoPrecio;
    document.getElementById('sum-service').textContent = isEn ? s.nombreEn : s.nombre;
    document.getElementById('sum-price').textContent = s.textoPrecio;

    document.getElementById('custom-service-menu')?.classList.add('hidden');
    document.getElementById('cs-arrow')?.classList.remove('rotate-180');

    if (autoAssignDoctor && s.doctorSugerido) window.selectCustomDoctor(s.doctorSugerido.id);
}

window.selectCustomDoctor = function (doctorId) {
    const d = doctoresList.find(item => String(item.id) === String(doctorId));
    if (!d) return;
    const isEn = getLang() === 'en';

    document.getElementById('bk-doctor').value = d.id;
    document.getElementById('cd-avatar').src = d.fotoUrl;
    document.getElementById('cd-name').textContent = d.nombreCompleto;
    document.getElementById('cd-spec').textContent = isEn ? d.especialidadEn : d.especialidad;
    document.getElementById('sum-doc-img').src = d.fotoUrl;
    document.getElementById('sum-doctor').textContent = d.nombreCompleto;
    document.getElementById('sum-doc-spec').textContent = isEn ? d.especialidadEn : d.especialidad;

    document.getElementById('custom-doctor-menu')?.classList.add('hidden');
    document.getElementById('cd-arrow')?.classList.remove('rotate-180');
    loadAvailableHours();
    if (typeof renderCompanionFields === 'function') renderCompanionFields();
};

function updateSummaryDate() {
    const val = document.getElementById('bk-date')?.value;
    const sumDate = document.getElementById('sum-date');
    if (!val || !sumDate) return;
    sumDate.textContent = isoToDisplay(val);
}

function setupBookingSelectors() {
    const srvMenu = document.getElementById('custom-service-menu');
    const docMenu = document.getElementById('custom-doctor-menu');
    const inpDate = document.getElementById('bk-date');
    const isEn = getLang() === 'en';
    const activos = serviciosList.filter(s => s.activo !== false);

    if (srvMenu) {
        srvMenu.innerHTML = activos.map(s => `
            <button type="button" onclick="selectCustomService(${Number(s.id)}, true)" class="w-full px-4 py-3 text-left hover:bg-sandCard transition-colors flex items-center justify-between gap-3">
                <div class="min-w-0 flex-1">
                    <span class="block text-[10px] font-bold uppercase tracking-wider text-goldBronze">${escHtml(isEn ? s.etiquetaCategoriaEn : s.etiquetaCategoria)} · ${escHtml(isEn ? s.duracionEn : s.duracion)}</span>
                    <p class="font-display text-xs sm:text-[13px] font-bold text-ink leading-snug">${escHtml(isEn ? s.nombreEn : s.nombre)}</p>
                </div>
                <span class="font-display text-xs font-extrabold px-2.5 py-1 rounded-lg bg-surface border border-line text-ink shrink-0">${escHtml(s.textoPrecio)}</span>
            </button>
        `).join('');
    }

    if (docMenu) {
        docMenu.innerHTML = doctoresList.map(d => `
            <button type="button" onclick="selectCustomDoctor(${Number(d.id)})" class="w-full px-4 py-3 text-left hover:bg-sandCard transition-colors flex items-center gap-3">
                <img src="${escHtml(d.fotoUrl)}" alt="${escHtml(d.nombreCompleto)}" class="w-10 h-10 rounded-full object-cover border border-line shrink-0">
                <div class="min-w-0 flex-1">
                    <p class="font-display text-xs sm:text-[13px] font-bold text-ink leading-snug">${escHtml(d.nombreCompleto)}</p>
                    <span class="block text-[11px] text-muted">${escHtml(isEn ? d.especialidadEn : d.especialidad)}</span>
                </div>
            </button>
        `).join('');
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isoDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

    if (inpDate) {
        if (!inpDate.value) inpDate.value = isoDate;
        inpDate.min = getTodayIso();
        inpDate.onchange = () => {
            updateSummaryDate();
            loadAvailableHours();
        };
    }

    const curSrv = document.getElementById('bk-service')?.value;
    const curDoc = document.getElementById('bk-doctor')?.value;
    if (activos.length) selectCustomService(curSrv || activos[0].id, false);
    if (doctoresList.length) window.selectCustomDoctor(curDoc || doctoresList[0].id);
    updateSummaryDate();
}

function preselectService(id) {
    selectCustomService(id, true);
}

function quickJumpService(keyword) {
    const found = serviciosList.find(s => s.nombre.toLowerCase().includes(keyword.toLowerCase()));
    if (found) preselectService(found.id);
    document.getElementById('agenda-section')?.scrollIntoView({ behavior: 'smooth' });
}

async function loadAvailableHours() {
    const grid = document.getElementById('bk-hours-grid');
    const hiddenHour = document.getElementById('bk-hour');
    const sumHour = document.getElementById('sum-hour');
    if (!grid) return;

    const currentHour = hiddenHour?.value || '02:00 PM';
    grid.innerHTML = DEFAULT_HOURS.map(h => {
        const active = h === currentHour;
        if (active) {
            if (hiddenHour) hiddenHour.value = h;
            if (sumHour) sumHour.textContent = h;
        }
        return active
            ? `<button type="button" onclick="selectHourSlot(this, '${escHtml(h)}')" class="hour-slot py-2.5 px-2 rounded-xl text-xs font-display font-bold bg-obsidian text-white border border-obsidian shadow-sm transition-all scale-[1.03]">${escHtml(h)}</button>`
            : `<button type="button" onclick="selectHourSlot(this, '${escHtml(h)}')" class="hour-slot py-2.5 px-2 rounded-xl text-xs font-display font-semibold bg-surface hover:border-goldBronze text-ink border border-line transition-all">${escHtml(h)}</button>`;
    }).join('');
}

function selectHourSlot(btn, hora) {
    const hiddenHour = document.getElementById('bk-hour');
    if (hiddenHour) hiddenHour.value = hora;
    const sumHour = document.getElementById('sum-hour');
    if (sumHour) sumHour.textContent = hora;
    document.querySelectorAll('.hour-slot').forEach(b => {
        b.className = 'hour-slot py-2.5 px-2 rounded-xl text-xs font-display font-semibold bg-surface hover:border-goldBronze text-ink border border-line transition-all';
    });
    btn.className = 'hour-slot py-2.5 px-2 rounded-xl text-xs font-display font-bold bg-obsidian text-white border border-obsidian shadow-sm transition-all scale-[1.03]';
}

function switchAgendaTab(tab) {
    const form = document.getElementById('booking-form');
    const checkPanel = document.getElementById('check-booking-panel');
    const btnNew = document.getElementById('tab-btn-new');
    const btnCheck = document.getElementById('tab-btn-check');

    const isNew = tab === 'new';
    form?.classList.toggle('hidden', !isNew);
    checkPanel?.classList.toggle('hidden', isNew);
    if (btnNew) btnNew.className = `px-5 py-2.5 rounded-xl text-xs font-display font-bold transition-all ${isNew ? 'bg-obsidian text-white shadow-sm' : 'text-muted hover:text-ink'}`;
    if (btnCheck) btnCheck.className = `px-5 py-2.5 rounded-xl text-xs font-display font-bold transition-all ${!isNew ? 'bg-obsidian text-white shadow-sm' : 'text-muted hover:text-ink'}`;
}

// =========================================================================
// RESERVA SIN BASE DE DATOS -> LOCALSTORAGE + MODAL DE PAGO + WHATSAPP
// =========================================================================
document.getElementById('booking-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fb = document.getElementById('booking-feedback');
    const hora = document.getElementById('bk-hour')?.value || '02:00 PM';
    const dni = (document.getElementById('bk-dni')?.value || '').trim();
    const nombre = (document.getElementById('bk-name')?.value || '').trim();
    const celular = (document.getElementById('bk-phone')?.value || '').trim();
    const motivo = (document.getElementById('bk-reason')?.value || '').trim();
    const fechaIso = document.getElementById('bk-date')?.value || '';

    const showErr = (msg) => {
        if (!fb) return;
        fb.className = 'p-4 rounded-2xl text-sm font-semibold bg-red-50 border border-red-200 text-red-700';
        fb.textContent = msg;
        fb.classList.remove('hidden');
    };

    if (!fechaIso) return showErr('Selecciona una fecha de Check-in.');
    if (!nombre || !dni || !celular) return showErr('Completa tu nombre, DNI/Pasaporte y celular.');

    const servicioId = document.getElementById('bk-service')?.value;
    const doctorId = document.getElementById('bk-doctor')?.value;
    const servObj = serviciosList.find(s => String(s.id) === String(servicioId)) || serviciosList[0];
    const docObj = doctoresList.find(d => String(d.id) === String(doctorId)) || doctoresList[0];
    const codigo = `HDK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const precioTotal = Number(servObj.precio || 60);

    fb?.classList.add('hidden');

    dfReservaActual = {
        codigo,
        origen: 'WEB',
        tratamiento: servObj.nombre,
        precioTotal,
        doctor: docObj.nombreCompleto,
        fecha: isoToDisplay(fechaIso),
        fechaIso,
        hora,
        dni,
        nombre,
        celular,
        motivo,
        estado: 'PENDIENTE_VALIDACION',
        actualizadoEn: new Date().toISOString()
    };

    const lista = JSON.parse(localStorage.getItem('hdk_reservas') || '[]');
    lista.unshift(dfReservaActual);
    localStorage.setItem('hdk_reservas', JSON.stringify(lista));

    dfAbrirModalPago();
});

function dfAbrirModalPago() {
    if (!dfReservaActual) return;
    document.getElementById('pay-booking-code').textContent = dfReservaActual.codigo;
    document.getElementById('pay-sum-nombre').textContent = dfReservaActual.nombre;
    document.getElementById('pay-sum-dni').textContent = `Doc: ${dfReservaActual.dni}`;
    document.getElementById('pay-sum-tratamiento').textContent = dfReservaActual.tratamiento;
    document.getElementById('pay-sum-doctor').textContent = dfReservaActual.doctor;
    document.getElementById('pay-sum-fecha').textContent = dfReservaActual.fecha;
    document.getElementById('pay-sum-hora').textContent = dfReservaActual.hora;
    document.getElementById('pay-sum-total-header').textContent = `S/ ${Number(dfReservaActual.precioTotal).toFixed(2)}`;

    if (typeof window.hdkSelectPayMethod === 'function') {
        window.hdkSelectPayMethod('yape');
    }

    document.getElementById('df-payment-modal')?.classList.remove('hidden');
}

function dfCancelarReservaModal() {
    document.getElementById('df-payment-modal')?.classList.add('hidden');
    dfReservaActual = null;
}

function dfOmitirYCoordinarWhatsApp() {
    const r = dfReservaActual;
    const msg = r
        ? `Hola Hospedaje Hatun D Kamses (San Ramón), deseo consultar disponibilidad y confirmar mi reserva.\nCódigo: ${r.codigo}\nHuésped: ${r.nombre} (Doc: ${r.dni})\nHabitación: ${r.tratamiento}\nCapacidad: ${r.doctor}\nCheck-in: ${r.fecha} · ${r.hora}\nTarifa ref.: S/ ${Number(r.precioTotal).toFixed(2)}${r.motivo ? `\nNotas: ${r.motivo}` : ''}`
        : 'Hola Hospedaje Hatun D Kamses (San Ramón), deseo consultar disponibilidad de habitaciones.';

    const url = `https://wa.me/${DF_CFG.CLINICA_WHATSAPP}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
}

function consultarCitaPorCodigo() {
    const code = (document.getElementById('search-code-input')?.value || '').trim().toUpperCase();
    const box = document.getElementById('search-code-result');
    if (!code || !box) return;
    box.classList.remove('hidden');

    const citas = JSON.parse(localStorage.getItem('hdk_reservas') || '[]');
    const found = citas.find(c => String(c.codigo).toUpperCase() === code) || null;

    if (found) {
        box.innerHTML = `
            <div class="space-y-1.5">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-ink font-mono">${escHtml(found.codigo)}</span>
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-goldLight text-goldBronze">${escHtml(formatEstadoCita(found.estado))}</span>
                </div>
                <p><strong>Huésped:</strong> ${escHtml(found.nombre)}</p>
                <p><strong>Habitación:</strong> ${escHtml(found.tratamiento)}</p>
                <p><strong>Capacidad:</strong> ${escHtml(found.doctor)}</p>
                <p><strong>Check-in:</strong> ${escHtml(found.fecha)} · ${escHtml(found.hora)}</p>
            </div>`;
    } else {
        box.innerHTML = `<span class="text-red-600 font-semibold">No se encontró la reserva <strong>${escHtml(code)}</strong> en este dispositivo. Confírmala al WhatsApp 998 401 685.</span>`;
    }
}

// =========================================================================
// FAQ, MODALES LEGALES Y LIBRO DE RECLAMACIONES
// =========================================================================
function toggleFaqItem(btn) {
    const card = btn.closest('.faq-card');
    const body = card.querySelector('.faq-body');
    const icon = card.querySelector('.faq-icon');
    const num = card.querySelector('.faq-num');
    const isOpen = !body.classList.contains('hidden');

    body.classList.toggle('hidden', isOpen);
    btn.setAttribute('aria-expanded', String(!isOpen));
    icon.classList.toggle('rotate-45', !isOpen);
    card.classList.toggle('border-goldBronze', !isOpen);
    card.classList.toggle('border-line', isOpen);
    num.className = !isOpen
        ? 'faq-num w-8 h-8 rounded-xl bg-obsidian text-goldPrimary font-display text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 transition-colors'
        : 'faq-num w-8 h-8 rounded-xl bg-surface border border-line text-muted font-display text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 transition-colors';
}

const LEGAL_DOCS = {
    terminos: { tag: 'Marco Normativo · Perú', title: 'Términos y Condiciones de Hospedaje', body: '<p>Las tarifas referenciales publicadas en Hospedaje Hatun D Kamses (San Ramón, Junín) están expresadas en Soles (S/) y corresponden a la modalidad de habitación seleccionada.</p><p>Todo huésped mayor de edad debe presentar DNI, Carné de Extranjería o Pasaporte vigente al momento del check-in.</p>' },
    privacidad: { tag: 'Ley N° 29733 · Protección de Datos Personales', title: 'Política de Privacidad y Confidencialidad', body: '<p>Los datos personales ingresados (documento, nombre y celular) se utilizan exclusivamente para gestionar tu reserva y registro de huésped conforme a ley.</p><p>No compartimos ni vendemos tu información a terceros.</p>' },
    citas: { tag: 'Política de Reservas', title: 'Reservas, Check-in y Reprogramación', body: '<p>El horario referencial es Check-in desde 2:00 PM y Check-out hasta 12:00 PM. Si necesitas ingresar antes o después, coordínalo por WhatsApp al 998 401 685.</p><p>Aceptamos Yape, Plin, transferencia, tarjetas y efectivo.</p>' },
    consentimiento: { tag: 'Normas de la Casa', title: 'Normas de Convivencia y Descanso', body: '<p>Para garantizar el descanso de todos los huéspedes, se solicita mantener un volumen moderado durante la noche y cuidar las instalaciones, WiFi y equipos de TV Cable.</p>' },
    bioseguridad: { tag: 'Limpieza e Higiene', title: 'Protocolo de Limpieza de Habitaciones', body: '<p>Cada habitación es ventilada, higienizada y preparada con ropa de cama limpia y baños desinfectados antes de la llegada de cada huésped.</p>' }
};

function openLegalModal(key) {
    const doc = LEGAL_DOCS[key] || LEGAL_DOCS.terminos;
    document.getElementById('legal-modal-tag').textContent = doc.tag;
    document.getElementById('legal-modal-title').textContent = doc.title;
    document.getElementById('legal-modal-content').innerHTML = doc.body;
    document.querySelectorAll('.legal-tab-btn').forEach(btn => {
        const active = btn.dataset.lbtn === key;
        btn.className = active
            ? 'legal-tab-btn px-3 py-1.5 rounded-full text-[11px] font-display font-bold bg-obsidian text-white'
            : 'legal-tab-btn px-3 py-1.5 rounded-full text-[11px] font-display font-semibold bg-white border border-line text-muted';
    });
    document.getElementById('legal-doc-modal')?.classList.remove('hidden');
}

function closeLegalModal() {
    document.getElementById('legal-doc-modal')?.classList.add('hidden');
}

function openReclamacionesModal() {
    document.getElementById('lr-fecha-hoy').textContent = isoToDisplay(getTodayIso());
    document.getElementById('lr-resultado')?.classList.add('hidden');
    document.getElementById('reclamaciones-modal')?.classList.remove('hidden');
}

function closeReclamacionesModal() {
    document.getElementById('reclamaciones-modal')?.classList.add('hidden');
}

document.getElementById('reclamaciones-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = `LR-HDK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const box = document.getElementById('lr-resultado');
    if (!box) return;
    box.innerHTML = `<strong>Hoja registrada con éxito.</strong><p>Tu código de seguimiento es <span class="font-mono font-bold">${code}</span>. Responderemos a tu correo en un plazo máximo de 15 días hábiles.</p>`;
    box.classList.remove('hidden');
});

// =========================================================================
// MOTOR LOCAL HATUN D KAMSES AI (RESPALDO BILINGÜE ES/EN)
// =========================================================================
function toggleAIChat(forceOpen) {
    const box = document.getElementById('ai-chat-box');
    if (!box) return;
    if (forceOpen === true) box.classList.remove('hidden');
    else if (forceOpen === false) box.classList.add('hidden');
    else box.classList.toggle('hidden');
}

window.getHdkLocalReply = function (msg, lang = 'es') {
    const t = String(msg || '').toLowerCase();
    const isEn = lang === 'en';
    if (/(ubic|donde|direcc|llegar|mapa|where|address|location)/.test(t)) {
        return isEn
            ? 'We are located at **58 22B, Campamento area, San Ramón, Junín, Peru**. You can open the map at the bottom of this page.'
            : 'Estamos ubicados en **58 22B, zona Campamento, San Ramón, Junín, Perú**. Puedes abrir la ruta exacta en el mapa al final de la página.';
    }
    if (/(wifi|cable|tv|internet|servici)/.test(t)) {
        return isEn
            ? 'Yes! We include **free WiFi and Cable TV**, private bathroom, and fresh tropical ventilation.'
            : 'Sí, incluimos **WiFi gratuito y TV Cable**, baño privado y ambientes ventilados ideales para el clima de San Ramón.';
    }
    if (/(precio|tarifa|costo|cuanto|price|rate|cost|simple|matrimonial|familiar|doble|triple)/.test(t)) {
        return isEn
            ? 'Reference nightly rates:\n• Single Room: **S/ 60**\n• Double Room: **S/ 85**\n• Twin (2 Beds): **S/ 95**\n• Triple / Family: **S/ 120**\n• Quad Family: **S/ 145**\n• 2-Night Jungle Pack: **S/ 160**'
            : 'Tarifas referenciales por noche:\n• Habitación Simple: **S/ 60**\n• Matrimonial: **S/ 85**\n• Doble (2 camas): **S/ 95**\n• Triple / Familiar: **S/ 120**\n• Cuádruple Familiar: **S/ 145**\n• Pack Escapada 2 Noches: **S/ 160**';
    }
    if (/(tour|catarata|tirol|chanchamayo|merced|visitar|turism|waterfall|visit)/.test(t)) {
        return isEn
            ? 'Near San Ramón you can visit **El Tirol Waterfall**, **Chanchamayo coffee farms**, **La Merced**, and **Velo de la Novia**. We share route tips at reception!'
            : 'Cerca de San Ramón puedes visitar **Catarata El Tirol**, **rutas cafetaleras de Chanchamayo**, **La Merced** y **Velo de la Novia**. ¡En recepción te orientamos cómo llegar!';
    }
    if (/(whatsapp|telefono|celular|numero|reservar|book|phone)/.test(t)) {
        return isEn
            ? 'Book directly on this page or message us on WhatsApp at **+51 998 401 685**.'
            : 'Puedes reservar aquí mismo o escribirnos al WhatsApp **+51 998 401 685**.';
    }
    return isEn
        ? 'I can help you with **rooms and rates**, **WiFi & Cable TV**, **location in San Ramón**, **nearby waterfalls**, and **WhatsApp reservations (+51 998 401 685)**.'
        : 'Puedo ayudarte con **habitaciones y tarifas**, **WiFi y TV Cable**, **ubicación en San Ramón**, **cataratas cercanas** y **reservas al WhatsApp (+51 998 401 685)**.';
};

// Arrancar aplicación
initUIListeners();
initApp();

// =========================================================================
// AUTOCOMPLETADO DE NOMBRE POR DNI (SUPABASE EDGE FUNCTION)
// =========================================================================
(function initDniAutocomplete() {
    const dniInput = document.getElementById('bk-dni');
    const nameInput = document.getElementById('bk-name');
    if (!dniInput || !nameInput) return;

    let ultimoDniConsultado = '';
    let nombreBloqueado = false;

    const bloquearNombre = (valor) => {
        nameInput.value = valor;
        nameInput.readOnly = true;
        nameInput.classList.add('bg-slate-100', 'cursor-not-allowed', 'text-slate-700');
        nombreBloqueado = true;
    };

    const desbloquearNombre = (limpiar = false) => {
        nameInput.readOnly = false;
        nameInput.classList.remove('bg-slate-100', 'cursor-not-allowed', 'text-slate-700');
        if (limpiar) nameInput.value = '';
        nombreBloqueado = false;
    };

    dniInput.addEventListener('input', async () => {
        const valor = dniInput.value.trim();
        if (valor !== ultimoDniConsultado && nombreBloqueado) desbloquearNombre(true);
        if (!/^\d{8}$/.test(valor)) {
            if (valor.length > 8) desbloquearNombre(false);
            return;
        }
        if (valor === ultimoDniConsultado || !supabaseClient) return;
        ultimoDniConsultado = valor;

        const placeholderOriginal = nameInput.placeholder;
        nameInput.placeholder = 'Buscando nombre...';
        nameInput.readOnly = true;

        try {
            const { data, error } = await supabaseClient.functions.invoke('buscar-dni', {
                body: { dni: valor }
            });
            if (!error && data && data.ok && data.nombreCompleto) bloquearNombre(data.nombreCompleto);
            else desbloquearNombre(false);
        } catch (e) {
            console.warn('No se pudo autocompletar DNI:', e);
            desbloquearNombre(false);
        } finally {
            nameInput.placeholder = placeholderOriginal;
        }
    });
})();

// =========================================================================
// ANIMACIÓN PROGRESIVA + CONTADOR DE CALIFICACIÓN
// =========================================================================
(function initTrustStripAnimation() {
    const strip = document.getElementById('hdk-trust-strip');
    const counter = document.getElementById('hdk-rating-counter');
    if (!strip) return;

    let started = false;
    const animateRating = () => {
        if (!counter || started) return;
        started = true;
        const target = parseFloat(counter.dataset.target || '5.0');
        const duration = 1100;
        const startTime = performance.now();

        const step = (now) => {
            const progress = Math.min(1, (now - startTime) / duration);
            counter.textContent = ((1 - Math.pow(1 - progress, 3)) * target).toFixed(1);
            if (progress < 1) requestAnimationFrame(step);
            else counter.textContent = target.toFixed(1);
        };
        requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            strip.classList.add('is-visible');
            setTimeout(animateRating, 280);
            obs.disconnect();
        });
    }, { threshold: 0.25 });

    observer.observe(strip);
})();

// =========================================================================
// ACOMPAÑANTES DINÁMICOS (SOLO DNI + NOMBRE) Y OPCIÓN DE MASCOTA
// =========================================================================
function renderCompanionFields() {
    const guestsId = Number(document.getElementById('bk-doctor')?.value || 1);
    const guestObj = doctoresList.find(d => Number(d.id) === guestsId);
    const totalGuests = guestObj?.cantidad || guestsId || 1;
    const companionCount = Math.max(0, totalGuests - 1);

    const wrapper = document.getElementById('hdk-companions-wrapper');
    const toggle = document.getElementById('bk-register-companions');
    const list = document.getElementById('bk-companions-list');
    if (!wrapper || !toggle || !list) return;

    if (companionCount === 0) {
        wrapper.classList.add('hidden');
        toggle.checked = false;
        list.classList.add('hidden');
        list.innerHTML = '';
        return;
    }

    wrapper.classList.remove('hidden');

    if (!toggle.checked) {
        list.classList.add('hidden');
        list.innerHTML = '';
        return;
    }

    list.classList.remove('hidden');
    list.innerHTML = Array.from({ length: companionCount }, (_, idx) => `
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-xl bg-white border border-line">
            <div class="sm:col-span-4">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted mb-1">Acompañante ${idx + 1} · DNI</label>
                <input type="text" inputmode="numeric" maxlength="12" data-comp-dni="${idx}" placeholder="Ej. 76543210" class="w-full px-3 py-2 rounded-lg border border-line bg-surface text-xs text-ink focus:outline-none focus:border-goldBronze">
            </div>
            <div class="sm:col-span-8">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted mb-1">Nombre completo</label>
                <input type="text" data-comp-name="${idx}" placeholder="Se completa con DNI o escríbelo" class="w-full px-3 py-2 rounded-lg border border-line bg-surface text-xs text-ink focus:outline-none focus:border-goldBronze">
            </div>
        </div>
    `).join('');

    list.querySelectorAll('[data-comp-dni]').forEach(dniEl => {
        const idx = dniEl.dataset.compDni;
        const nameEl = list.querySelector(`[data-comp-name="${idx}"]`);
        let lastDni = '';

        dniEl.addEventListener('input', async () => {
            const val = dniEl.value.trim();
            if (!/^\d{8}$/.test(val)) {
                nameEl.readOnly = false;
                return;
            }
            if (val === lastDni || !supabaseClient) return;
            lastDni = val;

            const oldPh = nameEl.placeholder;
            nameEl.placeholder = 'Buscando nombre...';
            try {
                const { data, error } = await supabaseClient.functions.invoke('buscar-dni', {
                    body: { dni: val }
                });
                if (!error && data && data.ok && data.nombreCompleto) {
                    nameEl.value = data.nombreCompleto;
                    nameEl.readOnly = true;
                } else {
                    nameEl.readOnly = false;
                }
            } catch {
                nameEl.readOnly = false;
            } finally {
                nameEl.placeholder = oldPh;
            }
        });
    });
}

document.getElementById('bk-register-companions')?.addEventListener('change', renderCompanionFields);

document.getElementById('bk-has-pet')?.addEventListener('change', (e) => {
    const wrap = document.getElementById('bk-pet-details-wrap');
    if (!wrap) return;
    wrap.classList.toggle('hidden', !e.target.checked);
    if (!e.target.checked) {
        const inp = document.getElementById('bk-pet-details');
        if (inp) inp.value = '';
    }
});

document.getElementById('booking-form')?.addEventListener('submit', () => {
    const reasonEl = document.getElementById('bk-reason');
    if (!reasonEl) return;

    const extras = [];
    const compToggle = document.getElementById('bk-register-companions');
    if (compToggle?.checked) {
        const rows = [];
        document.querySelectorAll('#bk-companions-list [data-comp-dni]').forEach(dniEl => {
            const idx = dniEl.dataset.compDni;
            const nameEl = document.querySelector(`[data-comp-name="${idx}"]`);
            const dniVal = dniEl.value.trim();
            const nameVal = (nameEl?.value || '').trim();
            if (dniVal || nameVal) rows.push(`${nameVal || 'Sin nombre'} (DNI: ${dniVal || '-'})`);
        });
        if (rows.length) extras.push(`Acompañantes: ${rows.join(', ')}`);
    }

    const petToggle = document.getElementById('bk-has-pet');
    if (petToggle?.checked) {
        const petText = (document.getElementById('bk-pet-details')?.value || '').trim();
        extras.push(`Mascota: ${petText || 'Sí (sin detalle)'}`);
    }

    if (extras.length) {
        const base = reasonEl.value.split(' | ')[0].trim();
        reasonEl.value = [base, ...extras].filter(Boolean).join(' | ');
    }
}, true);
