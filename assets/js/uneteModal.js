(function () {
    'use strict';

    function initQrModal() {
        const qrTrigger = document.querySelector('.join-cta__qr');
        const modal = document.getElementById('qr-modal');
        const closeBtn = document.getElementById('qr-modal-close');
        const backdrop = modal ? modal.querySelector('.qr-modal__backdrop') : null;

        if (!qrTrigger || !modal) return;

        function openModal() {
            modal.classList.add('is-active');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        }

        function closeModal() {
            modal.classList.remove('is-active');
            modal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        }

        qrTrigger.addEventListener('click', openModal);
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (backdrop) backdrop.addEventListener('click', closeModal);
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && modal.classList.contains('is-active')) {
                closeModal();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initQrModal);
    } else {
        initQrModal();
    }
})();
