/**
 * forSponsors.js
 * Lógica para la página "Para Patrocinadores" / "For Sponsors"
 * Incluye: contadores animados accesibles, preselección de rango,
 * validación inline estilo Apple HIG y envío seguro a Formspree.
 */
(function () {
    'use strict';

    const ALLOWED_TIERS = new Set(['bronce', 'plata', 'oro', 'platino', 'otro']);
    const TIER_ALIASES = {
        bronze: 'bronce',
        silver: 'plata',
        gold: 'oro',
        platinum: 'platino'
    };
    const APPROVED_FORMSPREE_ENDPOINT = 'https://formspree.io/f/mnpvoaqj';
    const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
    const PHONE_REGEX = /^[+\d\s().-]{6,30}$/;
    const SUBMIT_COOLDOWN_MS = 10000;

    let lastSubmitAt = 0;

    const getLang = () => (document.documentElement.lang === 'en' ? 'en' : 'es');
    const getLocale = () => (getLang() === 'en' ? 'en-US' : 'es-ES');
    const prefersReducedMotion = () =>
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const MESSAGES = {
        es: {
            empresaRequired: 'Indica el nombre de tu empresa.',
            empresaMax: 'El nombre de empresa no puede superar los 120 caracteres.',
            nombreRequired: 'Indica tu nombre y apellidos.',
            nombreMax: 'El nombre no puede superar los 120 caracteres.',
            emailRequired: 'Indica una dirección de correo electrónico.',
            emailInvalid: 'Introduce un email válido (por ejemplo: nombre@empresa.com).',
            telefonoInvalid: 'Introduce un número de teléfono válido.',
            rangoRequired: 'Selecciona un rango o modalidad de colaboración.',
            rangoInvalid: 'La opción seleccionada no es válida.',
            mensajeMax: 'El mensaje no puede superar los 2.000 caracteres.',
            captchaRequired: 'Por favor, marca la casilla «No soy un robot» antes de enviar.',
            captchaExpired: 'La verificación ha caducado. Vuelve a marcar la casilla «No soy un robot».',
            captchaUnavailable: 'No se pudo cargar la verificación anti-spam. Recarga la página o revisa tu bloqueador de anuncios.',
            sending: 'Enviando…',
            send: 'Enviar mensaje',
            cooldown: 'Espera unos segundos antes de volver a enviar el formulario.',
            formActionError: 'No se pudo validar el destino del formulario. Escríbenos a motomaqlabuc3m@uc3m.es.',
            networkError: 'No se pudo enviar el mensaje. Comprueba tu conexión o escríbenos a motomaqlabuc3m@uc3m.es.'
        },
        en: {
            empresaRequired: 'Please enter your company name.',
            empresaMax: 'Company name must be 120 characters or fewer.',
            nombreRequired: 'Please enter your full name.',
            nombreMax: 'Name must be 120 characters or fewer.',
            emailRequired: 'Please enter an email address.',
            emailInvalid: 'Please enter a valid email address (e.g. name@company.com).',
            telefonoInvalid: 'Please enter a valid phone number.',
            rangoRequired: 'Please select a sponsorship tier or collaboration option.',
            rangoInvalid: 'The selected option is not valid.',
            mensajeMax: 'Message must be 2,000 characters or fewer.',
            captchaRequired: 'Please check the "I\'m not a robot" box before sending.',
            captchaExpired: 'Verification expired. Please check the "I\'m not a robot" box again.',
            captchaUnavailable: 'Could not load anti-spam verification. Please reload the page or check your ad blocker.',
            sending: 'Sending…',
            send: 'Send Message',
            cooldown: 'Please wait a few seconds before submitting again.',
            formActionError: 'Unable to verify the form endpoint. Please email motomaqlabuc3m@uc3m.es.',
            networkError: 'Could not send your message. Please check your connection or email motomaqlabuc3m@uc3m.es.'
        }
    };

    const t = (key) => (MESSAGES[getLang()] && MESSAGES[getLang()][key]) || MESSAGES.es[key] || '';

    function stripHeaderBreaks(value) {
        return String(value || '').replace(/[\r\n]+/g, ' ').trim();
    }

    document.addEventListener('DOMContentLoaded', () => {
        initStatsCounters();
        initTierSelection();
        initFormHandling();
    });

    /**
     * Anima los números de las estadísticas cuando entran en la pantalla,
     * respetando prefers-reduced-motion y el formato de miles del idioma.
     */
    function initStatsCounters() {
        const statsRow = document.getElementById('fs-stats-row');
        if (!statsRow) return;

        const stats = statsRow.querySelectorAll('.fs-stat');
        const locale = getLocale();
        const formatVal = (n, suffix) => n.toLocaleString(locale) + suffix;

        // Asegurar siempre formato coherente al idioma inicial
        stats.forEach((stat) => {
            const target = parseInt(stat.getAttribute('data-target') || '', 10);
            const suffix = stat.getAttribute('data-suffix') || '';
            const numberEl = stat.querySelector('.fs-stat__number');
            if (numberEl && !Number.isNaN(target)) {
                numberEl.textContent = formatVal(target, suffix);
            }
        });

        if (prefersReducedMotion()) return;

        let hasAnimated = false;

        const animateCounters = () => {
            if (hasAnimated) return;
            hasAnimated = true;

            stats.forEach((stat) => {
                const target = parseInt(stat.getAttribute('data-target') || '', 10);
                const suffix = stat.getAttribute('data-suffix') || '';
                const numberEl = stat.querySelector('.fs-stat__number');
                if (!numberEl || Number.isNaN(target)) return;

                const duration = 900;
                const startTime = performance.now();

                const step = (now) => {
                    const elapsed = now - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);
                    const current = Math.round(target * eased);
                    numberEl.textContent = formatVal(current, suffix);

                    if (progress < 1) {
                        requestAnimationFrame(step);
                    } else {
                        numberEl.textContent = formatVal(target, suffix);
                    }
                };

                requestAnimationFrame(step);
            });
        };

        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver(
                (entries) => {
                    if (entries.some((entry) => entry.isIntersecting)) {
                        animateCounters();
                        observer.disconnect();
                    }
                },
                { threshold: 0.35 }
            );
            observer.observe(statsRow);
        }
    }

    /**
     * Al hacer clic en "Contactar →" en una tarjeta de rango,
     * preselecciona ese nivel en el formulario y enfoca el primer campo útil.
     */
    function initTierSelection() {
        const tierCards = document.querySelectorAll('.fs-tier-col, .fs-tier-card');
        const formSelect = document.getElementById('rango');
        const formSection = document.getElementById('contacto') || document.getElementById('contact');
        const firstEmptyCandidate = ['empresa', 'nombre', 'email'];

        if (!formSelect) return;

        tierCards.forEach((card) => {
            const btn = card.querySelector('.fs-tier-col__cta, .fs-tier-card__cta');
            if (!btn) return;

            btn.addEventListener('click', (e) => {
                const rawTier = (card.getAttribute('data-tier') || '').trim().toLowerCase();
                const normalized = TIER_ALIASES[rawTier] || rawTier;

                if (normalized && ALLOWED_TIERS.has(normalized)) {
                    const option = Array.from(formSelect.options).find(
                        (opt) => opt.value.toLowerCase() === normalized
                    );
                    if (option) {
                        formSelect.value = option.value;
                        clearFieldError(formSelect);
                        formSelect.classList.add('is-highlighted');
                        window.setTimeout(() => formSelect.classList.remove('is-highlighted'), 1400);
                    }
                }

                if (formSection) {
                    e.preventDefault();
                    formSection.scrollIntoView({
                        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                        block: 'start'
                    });

                    const focusTarget = firstEmptyCandidate
                        .map((id) => document.getElementById(id))
                        .find((el) => el && !el.value.trim()) || formSelect;

                    window.setTimeout(
                        () => focusTarget.focus({ preventScroll: true }),
                        prefersReducedMotion() ? 0 : 420
                    );
                }
            });
        });
    }

    function setFieldError(field, message) {
        if (!field) return false;
        const errEl = document.getElementById('err-' + field.id);
        field.setAttribute('aria-invalid', 'true');
        if (errEl) {
            errEl.textContent = message;
            errEl.classList.add('is-visible');
        }
        return false;
    }

    function clearFieldError(field) {
        if (!field) return true;
        const errEl = document.getElementById('err-' + field.id);
        field.removeAttribute('aria-invalid');
        if (errEl) {
            errEl.textContent = '';
            errEl.classList.remove('is-visible');
        }
        return true;
    }

    function validateField(field) {
        if (!field) return true;
        const val = field.value.trim();

        switch (field.id) {
            case 'empresa':
                if (!val) return setFieldError(field, t('empresaRequired'));
                if (val.length > 120) return setFieldError(field, t('empresaMax'));
                return clearFieldError(field);
            case 'nombre':
                if (!val) return setFieldError(field, t('nombreRequired'));
                if (val.length > 120) return setFieldError(field, t('nombreMax'));
                return clearFieldError(field);
            case 'email':
                if (!val) return setFieldError(field, t('emailRequired'));
                if (val.length > 160 || !EMAIL_REGEX.test(val)) return setFieldError(field, t('emailInvalid'));
                return clearFieldError(field);
            case 'telefono':
                if (val && !PHONE_REGEX.test(val)) return setFieldError(field, t('telefonoInvalid'));
                return clearFieldError(field);
            case 'rango':
                if (!val) return setFieldError(field, t('rangoRequired'));
                if (!ALLOWED_TIERS.has(val)) return setFieldError(field, t('rangoInvalid'));
                return clearFieldError(field);
            case 'mensaje':
                if (val.length > 2000) return setFieldError(field, t('mensajeMax'));
                return clearFieldError(field);
            default:
                return true;
        }
    }

    function showFormError(banner, textEl, message) {
        if (!banner || !textEl) return;
        textEl.textContent = message;
        banner.removeAttribute('hidden');
    }

    function hideFormError(banner, textEl) {
        if (!banner || !textEl) return;
        textEl.textContent = '';
        banner.setAttribute('hidden', '');
    }

    function setCaptchaError(message) {
        const errEl = document.getElementById('err-captcha');
        if (errEl) {
            errEl.textContent = message;
            errEl.classList.add('is-visible');
        }
    }

    function clearCaptchaError() {
        const errEl = document.getElementById('err-captcha');
        if (errEl) {
            errEl.textContent = '';
            errEl.classList.remove('is-visible');
        }
    }

    // Callbacks globales invocados por el widget Google reCAPTCHA v2
    window.onSponsorCaptchaSuccess = function () {
        clearCaptchaError();
    };

    window.onSponsorCaptchaExpired = function () {
        setCaptchaError(t('captchaExpired'));
    };

    /**
     * Valida y envía el formulario de contacto vía Fetch API a Formspree
     * sin innerHTML ni window.alert().
     */
    function initFormHandling() {
        const form = document.getElementById('sponsor-contact-form');
        const successMsg = document.getElementById('form-success');
        const submitBtn = document.getElementById('form-submit-btn');
        const submitText = submitBtn ? submitBtn.querySelector('.fs-form__submit-text') : null;
        const formErrorBanner = document.getElementById('form-error');
        const formErrorText = document.getElementById('form-error-text');

        if (!form || !successMsg || !submitBtn) return;

        // Desactivar validación nativa solo cuando JS está activo para mantener fallback HTML5
        form.noValidate = true;

        const fieldIds = ['empresa', 'nombre', 'email', 'telefono', 'rango', 'mensaje'];
        const fields = fieldIds.map((id) => document.getElementById(id)).filter(Boolean);

        // Validación dinámica inline (entering-data.md › Best practices)
        fields.forEach((field) => {
            field.addEventListener('blur', () => {
                validateField(field);
            });
            field.addEventListener('input', () => {
                if (field.getAttribute('aria-invalid') === 'true') {
                    validateField(field);
                }
            });
            if (field.tagName === 'SELECT') {
                field.addEventListener('change', () => validateField(field));
            }
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideFormError(formErrorBanner, formErrorText);

            // Comprobar honeypot anti-spam
            const gotcha = form.querySelector('input[name="_gotcha"]');
            if (gotcha && gotcha.value.trim() !== '') {
                form.style.display = 'none';
                successMsg.removeAttribute('hidden');
                return;
            }

            // Validar todos los campos
            let firstInvalid = null;
            fields.forEach((field) => {
                const ok = validateField(field);
                if (!ok && !firstInvalid) firstInvalid = field;
            });

            if (firstInvalid) {
                firstInvalid.focus();
                return;
            }

            // Validar Google reCAPTCHA v2 de forma obligatoria (aunque falte el contenedor en el DOM)
            const captchaContainer = form.querySelector('.g-recaptcha');
            if (
                !captchaContainer ||
                typeof window.grecaptcha === 'undefined' ||
                typeof window.grecaptcha.getResponse !== 'function'
            ) {
                setCaptchaError(t('captchaUnavailable'));
                showFormError(formErrorBanner, formErrorText, t('captchaUnavailable'));
                return;
            }
            const captchaToken = String(window.grecaptcha.getResponse() || '').trim();
            if (!captchaToken) {
                setCaptchaError(t('captchaRequired'));
                captchaContainer.scrollIntoView({
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                    block: 'center'
                });
                return;
            }
            clearCaptchaError();

            // Evitar envíos repetidos rápidos
            const now = Date.now();
            if (now - lastSubmitAt < SUBMIT_COOLDOWN_MS) {
                showFormError(formErrorBanner, formErrorText, t('cooldown'));
                return;
            }

            // Verificar coincidencia exacta con el destino aprobado de Formspree
            const actionUrl = String(form.getAttribute('action') || '').trim();
            if (actionUrl !== APPROVED_FORMSPREE_ENDPOINT) {
                showFormError(formErrorBanner, formErrorText, t('formActionError'));
                return;
            }

            // Construir FormData saneado (sin CR/LF en cabeceras/campos de una línea)
            const payload = new FormData();
            payload.append('empresa', stripHeaderBreaks(document.getElementById('empresa').value));
            payload.append('nombre', stripHeaderBreaks(document.getElementById('nombre').value));
            payload.append('email', stripHeaderBreaks(document.getElementById('email').value));
            payload.append('telefono', stripHeaderBreaks(document.getElementById('telefono').value));
            payload.append('rango', stripHeaderBreaks(document.getElementById('rango').value));
            payload.append('mensaje', String(document.getElementById('mensaje').value || '').trim().slice(0, 2000));

            const subjectInput = form.querySelector('input[name="_subject"]');
            if (subjectInput) {
                payload.append('_subject', stripHeaderBreaks(subjectInput.value));
            }
            payload.append('_gotcha', '');
            payload.append('g-recaptcha-response', captchaToken);

            if (submitText) submitText.textContent = t('sending');
            submitBtn.disabled = true;

            try {
                const response = await fetch(APPROVED_FORMSPREE_ENDPOINT, {
                    method: 'POST',
                    body: payload,
                    headers: { Accept: 'application/json' },
                    redirect: 'error',
                    credentials: 'omit'
                });

                if (response.ok && !response.redirected) {
                    lastSubmitAt = Date.now();
                    form.style.display = 'none';
                    successMsg.removeAttribute('hidden');
                } else {
                    throw new Error('Formspree returned HTTP ' + response.status);
                }
            } catch (error) {
                console.error('Error submitting sponsorship form:', error);
                if (typeof window.grecaptcha !== 'undefined' && typeof window.grecaptcha.reset === 'function') {
                    window.grecaptcha.reset();
                }
                showFormError(formErrorBanner, formErrorText, t('networkError'));
                if (submitText) submitText.textContent = t('send');
                submitBtn.disabled = false;
            }
        });
    }
})();
