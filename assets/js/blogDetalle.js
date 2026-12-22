/**
 * blogDetalle.js
 * Renderiza página de detalle de noticia del blog.
 * Soporta imágenes inline con sintaxis: [img:ruta|alt text]
 * Soporta visor PDF con sintaxis: [pdf:ruta]
 */
(function () {
    const lang = document.documentElement.lang || 'es';
    const isEnglish = lang === 'en';
    const JSON_PATH = isEnglish ? 'assets/data/blog-en.json' : 'assets/data/blog.json';
    const EQUIPO_PATH = isEnglish ? 'assets/data/equipo-en.json' : 'assets/data/equipo.json';

    function sanitize(str) {
        if (typeof str === 'number') return str.toString();
        if (!str || typeof str !== 'string') return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function safeAssetUrl(raw) {
        if (!raw || typeof raw !== 'string') return '';
        var trimmed = raw.trim();
        if (!trimmed || trimmed.includes('..') || /[\x00-\x1f"'<>\\()]/.test(trimmed.replace(/\(\d+\)/g, ''))) {
            return '';
        }
        if (/^assets\/[A-Za-z0-9._/\- %()]+$/.test(trimmed)) {
            return encodeURI(trimmed);
        }
        try {
            var parsed = new URL(trimmed);
            if (parsed.protocol === 'https:') {
                return parsed.href;
            }
        } catch (e) {
            return '';
        }
        return '';
    }

    function safeEditorialHref(raw) {
        if (!raw || typeof raw !== 'string') return '';
        var trimmed = raw.trim();
        if (!trimmed || trimmed.includes('..') || /[\x00-\x1f\s"'<>\\]/.test(trimmed)) return '';
        if (/^(\/(?!\/)|assets\/|[A-Za-z0-9._-]+\.html(?:[#?][A-Za-z0-9._/\-?#=&%]*)?$)/.test(trimmed)) {
            return trimmed;
        }
        try {
            var parsed = new URL(trimmed);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
                return parsed.href;
            }
        } catch (e) {
            return '';
        }
        return '';
    }

    async function init() {
        const container = document.getElementById('noticia-detalle');
        if (!container) return;

        const id = window.motoMaqLabDetailIdFromUrl
            ? window.motoMaqLabDetailIdFromUrl('noticia')
            : new URLSearchParams(window.location.search).get('id');

        if (!id) { renderError(container); return; }

        try {
            const res = await fetch(JSON_PATH);
            const data = await res.json();
            const post = data.posts.find(function (p) { return p.id === id; });

            if (!post) { renderError(container); return; }

            // Newsletters with embedded PDFs don't have a dedicated detail page;
            // the blog listing opens the PDF directly in a new tab.
            // If someone lands here (e.g. via search engine), redirect to the PDF.
            var pdfMatch = post.contenido ? post.contenido.match(/\[pdf:([^\]]+)\]/) : null;
            if (post.categoria && post.categoria.toLowerCase() === 'newsletter' && pdfMatch) {
                var safePdfUrl = safeAssetUrl(pdfMatch[1]);
                if (safePdfUrl) {
                    window.location.replace(safePdfUrl);
                } else {
                    console.warn('URL de PDF sospechosa o no válida:', pdfMatch[1]);
                }
                return;
            }

            // Cargar datos del equipo
            let equipoData = [];
            try {
                const resEq = await fetch(EQUIPO_PATH);
                const eqJson = await resEq.json();
                equipoData = eqJson.sections.flatMap(sec => sec.members);
            } catch (err) {
                console.warn('Error cargando equipo.json', err);
            }

            if (typeof motoMaqLabApplySeo === 'function') {
                motoMaqLabApplySeo({
                    title: post.titulo + ' | MOTO-MAQLAB-UC3M',
                    description: post.extracto || '',
                    canonicalPath: '/noticia-' + post.id + '.html',
                    imagePath: post.imagen || 'assets/img/hero/blog.webp',
                    ogType: 'article',
                    author: post.autor || ''
                });
            } else {
                document.title = post.titulo + ' | MOTO-MAQLAB-UC3M';
            }
            injectStructuredData(post);
            render(container, post, equipoData);
        } catch (err) {
            console.error('Error cargando noticia:', err);
            renderError(container);
        }
    }

    function heroBgStyle(imagen) {
        var safeUrl = safeAssetUrl(imagen);
        if (!safeUrl || /[()"'\\<>]/.test(safeUrl)) return '';
        if (!safeUrl.startsWith('/') && !/^https:\/\//i.test(safeUrl)) {
            safeUrl = '/' + safeUrl;
        }
        return ' style="--ev-hero-bg:url(\'' + safeUrl.replace(/'/g, '%27') + '\')"';
    }

    function render(container, post, equipoData) {
        // Formatear fecha
        var fecha = new Date(post.fecha);
        var opciones = { day: 'numeric', month: 'long', year: 'numeric' };
        var fechaStr = fecha.toLocaleDateString('es-ES', opciones);

        // Hero con imagen de fondo (gradiente en CSS; solo la URL va en variable)
        var heroCls = post.imagen ? 'ev-hero ev-hero--photo' : 'ev-hero ev-hero--no-photo';
        var heroStyleAttr = heroBgStyle(post.imagen);

        // Parsear contenido
        var contentHTML = parseContenido(post.contenido);

        // Autor panel
        var authorHTML = '';
        if (post.autor && equipoData && equipoData.length > 0) {
            var authorMatches = equipoData.filter(m => m.name.toLowerCase().includes(post.autor.toLowerCase()));
            var matchingAuthor = authorMatches.length > 0 ? authorMatches[0] : null;

            if (matchingAuthor) {
                var imgSrc = safeAssetUrl(matchingAuthor.image) || "assets/img/logos_uc3m/uc3m_logo_sin_fondo.png";
                authorHTML = `
                    <div class="blog-author-box">
                        <img src="${sanitize(imgSrc)}" alt="${sanitize(matchingAuthor.name)}" class="author-avatar" loading="lazy">
                        <div class="author-details">
                            <span class="author-written-by">${isEnglish ? 'Written by' : 'Escrito por'}</span>
                            <h4>${sanitize(matchingAuthor.name)}</h4>
                            <span class="author-role">${sanitize(matchingAuthor.role)}</span>
                        </div>
                    </div>
                `;
            }
        }

        container.innerHTML =
            '<!-- HERO -->' +
            '<section class="' + heroCls + '"' + heroStyleAttr + '>' +
                '<div class="ev-hero-content">' +
                    '<a href="' + (isEnglish ? 'blog-en.html' : 'blog.html') + '" class="sp-back">← Blog</a>' +
                    '<span class="badge">' + sanitize(post.categoria) + '</span>' +
                    '<h1>' + sanitize(post.titulo) + '</h1>' +
                    '<p class="ev-hero-desc">' + sanitize(post.extracto) + '</p>' +
                '</div>' +
            '</section>' +

            '<!-- META -->' +
            '<section class="blog-meta-bar" aria-label="Metadatos del artículo">' +
                '<div class="blog-meta-bar__inner">' +
                    '<div class="blog-meta-item">' +
                        '<i data-lucide="pen-tool" class="blog-meta-icon"></i>' +
                        '<div><span class="blog-meta-label">' + (isEnglish ? 'Author' : 'Autor') + '</span><span class="blog-meta-value">' + sanitize(post.autor) + '</span></div>' +
                    '</div>' +
                    '<span class="blog-meta-sep" aria-hidden="true"></span>' +
                    '<div class="blog-meta-item">' +
                        '<i data-lucide="calendar" class="blog-meta-icon"></i>' +
                        '<div><span class="blog-meta-label">' + (isEnglish ? 'Date' : 'Fecha') + '</span><span class="blog-meta-value">' + fechaStr + '</span></div>' +
                    '</div>' +
                    '<span class="blog-meta-sep" aria-hidden="true"></span>' +
                    '<div class="blog-meta-item">' +
                        '<i data-lucide="folder" class="blog-meta-icon"></i>' +
                        '<div><span class="blog-meta-label">' + (isEnglish ? 'Category' : 'Categoría') + '</span><span class="blog-meta-value">' + sanitize(post.categoria) + '</span></div>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            '<!-- CONTENT -->' +
            '<article class="blog-article">' +
                contentHTML +
                authorHTML +
            '</article>' +

            '<!-- CTA -->' +
            '<section class="sp-cta-section">' +
                '<a href="' + (isEnglish ? 'blog-en.html' : 'blog.html') + '" class="btn btn--primary">← ' + (isEnglish ? 'View all news' : 'Ver todas las noticias') + '</a>' +
            '</section>';

        if (window.lucide) { lucide.createIcons(); }
    }

    /**
     * Parsea enlaces en formato markdown [texto](url) sanitizando el texto
     * y verificando que la URL sea segura (sin javascript: ni caracteres extraños).
     */
    function formatInlineMarkdown(raw) {
        if (!raw) return '';
        var parts = [];
        var lastIndex = 0;
        var regex = /\[([^\]]+)\]\(([^)]+)\)/g;
        var match;

        while ((match = regex.exec(raw)) !== null) {
            if (match.index > lastIndex) {
                parts.push(sanitize(raw.substring(lastIndex, match.index)));
            }
            var linkText = sanitize(match[1]);
            var safeHref = safeEditorialHref(match[2]);
            if (!safeHref) {
                parts.push(linkText);
            } else {
                parts.push('<a href="' + sanitize(safeHref) + '" target="_blank" rel="noopener noreferrer" class="blog-inline-a">' + linkText + '</a>');
            }
            lastIndex = regex.lastIndex;
        }

        if (lastIndex < raw.length) {
            parts.push(sanitize(raw.substring(lastIndex)));
        }

        return parts.join('');
    }

    /**
     * Parsea contenido del blog.
     * - ## Titulo = h2 con label decorativo
     * - [img:ruta|alt] = imagen inline
     * - [pdf:ruta] = iframe de PDF inline
     * - [texto](url) = link markdown
     * - Texto normal = párrafos
     */
    function parseContenido(text) {
        if (!text) return '';

        var lines = text.split('\n');
        var html = '';
        var inSection = false;

        lines.forEach(function (line) {
            line = line.trim();
            if (!line) return;

            if (line.startsWith('## ')) {
                // Cerrar sección anterior si existe
                if (inSection) {
                    html += '</section>';
                }
                html += '<section class="sp-text-block">';
                html += '<div class="sp-section-label"><div class="sp-label-line"></div><h2>' + sanitize(line.slice(3).trim()) + '</h2></div>';
                inSection = true;
            } else if (line.startsWith('[img:')) {
                // Imagen inline: [img:ruta|alt text]
                var matchImg = line.match(/^\[img:([^|]+)\|?([^\]]*)\]$/);
                if (matchImg) {
                    var safeImgSrc = safeAssetUrl(matchImg[1]);
                    if (safeImgSrc) {
                        var alt = (matchImg[2] || '').trim();
                        if (!alt) {
                            alt = 'Ilustración del artículo — MOTO-MAQLAB-UC3M';
                        }
                        var safeAlt = sanitize(alt);
                        html += '<figure class="blog-inline-img">';
                        html += '<img src="' + sanitize(safeImgSrc) + '" alt="' + safeAlt + '" loading="lazy" />';
                        if (alt) {
                            html += '<figcaption>' + safeAlt + '</figcaption>';
                        }
                        html += '</figure>';
                    }
                }
            } else if (line.startsWith('[pdf:')) {
                // PDF render: [pdf:ruta]
                var matchPdf = line.match(/^\[pdf:([^\]]+)\]$/);
                if (matchPdf) {
                    var safePdfUrl = safeAssetUrl(matchPdf[1]);
                    if (safePdfUrl) {
                        if (!inSection) {
                            html += '<section class="sp-text-block">';
                            inSection = true;
                        }
                        html += '<div class="pdf-viewer-block">';
                        html += '<iframe src="' + sanitize(safePdfUrl) + '" class="pdf-viewer-frame" title="Documento PDF embebido"></iframe>';
                        html += '<div class="pdf-viewer-actions"><a href="' + sanitize(safePdfUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn--primary pdf-viewer-open-tab">' + (isEnglish ? 'Open PDF in new tab' : 'Abrir PDF en otra pestaña') + '</a></div>';
                        html += '</div>';
                    }
                }
            } else {
                // Párrafo normal con soporte seguro de markdown links
                var parsedLine = formatInlineMarkdown(line);
                if (!inSection) {
                    html += '<section class="sp-text-block">';
                    inSection = true;
                }
                html += '<div class="sp-text-content"><p>' + parsedLine + '</p></div>';
            }
        });

        if (inSection) {
            html += '</section>';
        }

        return html;
    }

    function renderError(container) {
        container.innerHTML =
            '<div class="sp-error">' +
                '<span class="sp-error-icon"><i data-lucide="search-x"></i></span>' +
                '<h2>' + (isEnglish ? 'News not found' : 'Noticia no encontrada') + '</h2>' +
                '<p>' + (isEnglish ? 'The article you are looking for does not exist or has been removed.' : 'El artículo que buscas no existe o ha sido eliminado.') + '</p>' +
                '<a href="' + (isEnglish ? 'blog-en.html' : 'blog.html') + '" class="btn btn--primary">' + (isEnglish ? 'View blog' : 'Ver blog') + '</a>' +
            '</div>';
        if (window.lucide) { lucide.createIcons(); }
    }

    function injectStructuredData(post) {
        var script = document.createElement('script');
        script.type = 'application/ld+json';
        var data = {
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": post.titulo,
            "description": post.extracto || "",
            "image": post.imagen ? "https://motomaqlabuc3m.es/" + post.imagen : "https://motomaqlabuc3m.es/assets/img/hero/blog.webp",
            "datePublished": post.fecha,
            "author": {
                "@type": "Person",
                "name": post.autor || "MOTO-MAQLAB-UC3M"
            },
            "publisher": {
                "@type": "Organization",
                "name": "MOTO-MAQLAB-UC3M",
                "logo": {
                    "@type": "ImageObject",
                    "url": "https://motomaqlabuc3m.es/assets/img/logos_uc3m/uc3m_logo_sin_fondo.webp"
                }
            }
        };
        script.text = JSON.stringify(data);
        document.head.appendChild(script);
    }

    document.addEventListener('DOMContentLoaded', init);
})();
