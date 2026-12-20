    function sanitize(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function safeHref(url) {
        if (!url || typeof url !== 'string') return '';
        const trimmed = url.trim();
        if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
        if (/^https?:\/\//i.test(trimmed)) return sanitize(trimmed);
        if (/^[a-zA-Z0-9._/\-?#=&%]+$/.test(trimmed) && !trimmed.includes('..')) {
            return sanitize(trimmed);
        }
        return '';
    }


/**
 * patrocinadores.js - Renders sponsor sections from JSON data
 * Links sponsors with dedicatedPage to their detail pages.
 */

document.addEventListener('DOMContentLoaded', async () => {
    const container = document.getElementById('sponsors-container');
    if (!container) return;

    const path = window.location.pathname;
    const currentFile = path.substring(path.lastIndexOf('/') + 1) || 'index.html';
    const isEnglish = currentFile === 'sponsors.html' || currentFile === 'index-en.html';
    const JSON_PATH = isEnglish ? 'assets/data/patrocinadores-en.json' : 'assets/data/patrocinadores.json';

    try {
        const isEnglish = window.location.pathname.endsWith('-en.html') || window.location.pathname.endsWith('sponsors.html');
        const JSON_PATH = isEnglish ? 'assets/data/patrocinadores-en.json' : 'assets/data/patrocinadores.json';
        const response = await fetch(JSON_PATH);
        const data = await response.json();
        renderSponsorTiers(container, data.tiers, isEnglish);
    } catch (error) {
        console.error('Error loading sponsors data:', error);
        container.innerHTML = '<p>Error al cargar los datos de patrocinadores.</p>';
    }
});

/**
 * Renders all sponsor tiers into the container
 */
function renderSponsorTiers(container, tiers, isEnglish) {
    const html = tiers.map(tier => createTierHTML(tier, isEnglish)).join('');
    container.innerHTML = `<div class="sponsors-stack">${html}</div>`;
    if (window.lucide) {
        window.lucide.createIcons();
    }
    // Init swipe carousels on mobile after DOM is ready
    requestAnimationFrame(initTierCarousels);
}

/**
 * Previously used for tier carousel - now a no-op since
 * silver/bronze use a CSS logo wall grid instead.
 */
function initTierCarousels() {
    // No-op: logo wall approach is handled entirely in CSS.
}



/**
 * Creates HTML for a single tier section
 */
function createTierHTML(tier, isEnglish) {
    const sponsorsHTML = tier.sponsors.map(sponsor => createSponsorCardHTML(sponsor, tier, isEnglish)).join('');

    return `
        <div class="sponsor-tier ${sanitize(tier.cssClass)}">
            <h3 class="tier-title">${sanitize(tier.name)}</h3>
            <div class="tier-list">
                ${sponsorsHTML}
            </div>
        </div>
    `;
}

/**
 * Creates HTML for a single sponsor card.
 * If the sponsor has a dedicatedPage, the card is wrapped in a link.
 */
function createSponsorCardHTML(sponsor, tier, isEnglish) {
    const isPlatinum = tier.id === 'platinum';
    const isGold = tier.id === 'gold';
    const isSilverOrBronze = tier.id === 'silver' || tier.id === 'bronze';

    const cardClass = isSilverOrBronze ? 'card mini-card' : 'card';

    let headingTag = 'h2';
    if (isGold) headingTag = 'h3';
    if (tier.id === 'silver') headingTag = 'h4';
    if (tier.id === 'bronze') headingTag = 'h5';

    // Add clickable class if has dedicated page or external website
    const hasLink = sponsor.dedicatedPage || sponsor.website;
    const clickableClass = hasLink ? ' card--clickable' : '';

    let cardContent = '';
    let hintHtml = '';

    if (sponsor.dedicatedPage) {
        const hintText = isEnglish ? 'Learn more' : 'Saber más';
        hintHtml = `<span class="card-link-hint">${hintText} <i data-lucide="arrow-right" style="width: 16px; height: 16px;"></i></span>`;
    }

    if (isPlatinum) {
        cardContent = `
            <div class="${cardClass}${clickableClass}">
                <div class="sponsor-logo-wrapper ${sanitize(tier.logoSize)}">
                    <img src="${sanitize(sponsor.logo)}" alt="Logo de ${sanitize(sponsor.name)}" />
                </div>
                <div class="card-content">
                    <${headingTag}>${sanitize(sponsor.name)}</${headingTag}>
                    <p>${sanitize(sponsor.description)}</p>
                    ${hintHtml}
                </div>
            </div>
        `;
    } else if (isGold) {
        cardContent = `
            <div class="${cardClass}${clickableClass}">
                <div class="sponsor-logo-wrapper ${sanitize(tier.logoSize)}">
                    <img src="${sanitize(sponsor.logo)}" alt="Logo de ${sanitize(sponsor.name)}" />
                </div>
                <${headingTag}>${sanitize(sponsor.name)}</${headingTag}>
                <p>${sanitize(sponsor.description)}</p>
                ${hintHtml}
            </div>
        `;
    } else {
        cardContent = `
            <div class="${cardClass}${clickableClass}">
                <div class="sponsor-logo-wrapper ${sanitize(tier.logoSize)}">
                    <img src="${sanitize(sponsor.logo)}" alt="Logo de ${sanitize(sponsor.name)}" />
                </div>
                <${headingTag}>${sanitize(sponsor.name)}</${headingTag}>
                <p>${sanitize(sponsor.description)}</p>
                ${hintHtml}
            </div>
        `;
    }

    // Wrap in link if has dedicated page or external website
    const safeDedicated = safeHref(sponsor.dedicatedPage);
    const safeWebsite = safeHref(sponsor.website);
    if (safeDedicated) {
        return `<a href="${safeDedicated}" class="sponsor-card-link" aria-label="Ver página de ${sanitize(sponsor.name)}">${cardContent}</a>`;
    } else if (safeWebsite) {
        return `<a href="${safeWebsite}" target="_blank" rel="noopener noreferrer" class="sponsor-card-link" aria-label="Visitar web de ${sanitize(sponsor.name)}">${cardContent}</a>`;
    }

    return cardContent;
}
