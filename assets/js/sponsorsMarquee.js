/**
 * sponsorsMarquee.js
 * Carga los patrocinadores desde el JSON y genera una cinta transportadora
 * (marquee infinito) con sus logos.
 * En para-patrocinadores.html / for-sponsors.html incluye todos los patrocinadores.
 * En index.html / index-en.html incluye solo los patrocinadores Platino.
 */
(function () {
    const TRACK_SELECTOR = '.sponsors-track';
    const currentFile = window.location.pathname.split('/').pop() || 'index.html';
    const isEnglish = [
        'index-en.html',
        'sponsors.html',
        'about-us.html',
        'team.html',
        'events.html',
        'blog-en.html',
        'for-sponsors.html'
    ].includes(currentFile);
    const JSON_PATH = isEnglish ? 'assets/data/patrocinadores-en.json' : 'assets/data/patrocinadores.json';

    function safeUrl(url) {
        if (!url || typeof url !== 'string') return '';
        const trimmed = url.trim();
        if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        if (/^[a-zA-Z0-9._/\- ]+$/.test(trimmed) && !trimmed.includes('..')) {
            return encodeURI(trimmed);
        }
        return '';
    }

    async function init() {
        const track = document.querySelector(TRACK_SELECTOR);
        if (!track) return;

        try {
            const res = await fetch(JSON_PATH);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();

            let sponsors = [];
            const isForSponsorsPage = ['for-sponsors.html', 'para-patrocinadores.html'].includes(currentFile);

            if (isForSponsorsPage) {
                // Cargar todos los patrocinadores de todos los niveles
                (data.tiers || []).forEach((t) => {
                    if (t.sponsors && t.sponsors.length) {
                        sponsors = sponsors.concat(t.sponsors);
                    }
                });
                track.style.animationDirection = 'reverse';
            } else {
                // Solo Platino para la página de inicio
                const platinumTier = (data.tiers || []).find((t) => t.id === 'platinum');
                if (platinumTier && platinumTier.sponsors) {
                    sponsors = platinumTier.sponsors;
                }
            }

            if (!sponsors || !sponsors.length) return;

            function appendSet(isClone) {
                const frag = document.createDocumentFragment();
                sponsors.forEach((s) => frag.appendChild(createLogoItem(s, isClone)));
                track.appendChild(frag);
            }

            // 1 set accesible + 5 clones para loop continuo sin huecos en pantallas anchas
            for (let i = 0; i < 6; i++) {
                appendSet(i > 0);
            }

            // Velocidad dinámica basada en el ancho total
            const singleSetWidth = sponsors.length * (180 + 64);
            const halfTrack = singleSetWidth * 3;
            const speed = 55; // px/s
            const duration = halfTrack / speed;
            track.style.animationDuration = duration + 's';
        } catch (err) {
            console.error('Error cargando patrocinadores para marquee:', err);
        }
    }

    function createLogoItem(sponsor, isClone) {
        const item = document.createElement('div');
        item.className = isClone ? 'marquee-item marquee-item--clone' : 'marquee-item';
        if (isClone) {
            item.setAttribute('aria-hidden', 'true');
        }

        const safeLogo = safeUrl(sponsor.logo);
        if (!safeLogo) return item;

        const img = document.createElement('img');
        img.src = safeLogo;
        img.alt = isClone ? '' : String(sponsor.name || '');
        img.loading = 'lazy';
        img.decoding = 'async';

        const dedicated = safeUrl(sponsor.dedicatedPage);
        const website = safeUrl(sponsor.website);
        const linkTarget = dedicated || website;

        if (linkTarget) {
            const link = document.createElement('a');
            link.href = linkTarget;
            if (isClone) {
                link.setAttribute('tabindex', '-1');
            }
            if (!dedicated && website) {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
            }
            link.appendChild(img);
            item.appendChild(link);
        } else {
            item.appendChild(img);
        }

        return item;
    }

    document.addEventListener('DOMContentLoaded', init);
})();
