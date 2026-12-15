// La pantalla de carga sigue funcionando con la imagen original si falta este archivo.
(() => {
    'use strict';

    const overlay = document.getElementById('loading');
    const portrait = overlay && overlay.querySelector('img[data-hommy-frames]');
    if (!portrait) return;

    const clips = portrait.dataset.hommyFrames.split(' ').map(name => 'hommy-frames/' + name + '.webp');
    const still = 'Hommycompleto.png';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const origin = portrait.parentNode;
    const anchor = portrait.nextSibling;
    const box = document.querySelector('#success-modal .success-box');
    const caption = box && box.querySelector('.hommy-remate');
    let paint;
    let requested = 0;
    let timer = 0;
    let finished = false;

    portrait.onerror = () => {
        const failed = portrait.getAttribute('src');
        if (failed !== 'hommy.png') portrait.src = failed === still ? 'hommy.png' : still;
    };

    // La misma imagen sigue reproduciéndose al pasar de la carga a la confirmación.
    // No tocamos los botones, que WhatsApp puede agregar antes o después del éxito.
    function movePortrait(toResult) {
        if (!caption) return;
        const target = toResult ? box : origin;
        if (portrait.parentNode === target) return;
        if (toResult) caption.textContent = document.getElementById('step-4').textContent.trim();
        const before = toResult ? caption : anchor;
        if (target.moveBefore) target.moveBefore(portrait, before);
        else target.insertBefore(portrait, before);
        box.classList.toggle('hommy-complete', toResult);
    }

    function play(step) {
        clearTimeout(timer);
        timer = 0;
        if (overlay.style.display === 'none') return;
        for (let i = 1; i <= 4; i++) {
            paint(i, i < step ? 'check' : i === step ? 'active' : 'reset');
        }
        portrait.src = reduced.matches ? still : clips[step - 1];

        // El PDF se arma en una sola tarea. Si pasa del segundo al tercer paso sin
        // repintar, aprovechamos la espera de red sin bloquear el envío ni el éxito.
        if (!reduced.matches && step < 3) {
            timer = setTimeout(() => {
                timer = 0;
                if (requested > step) play(step + 1);
            }, step === 1 ? 2400 : 1520);
        }
    }

    // Solo se coordina la presentación. Cada operación continúa a su ritmo real.
    window.HomeEasyHommyStep = (step, status, renderStep) => {
        paint = renderStep;
        if (status === 'reset') {
            paint(step, status);
        } else if (status === 'active') {
            if (step === 1) {
                finished = false;
                movePortrait(false);
            }
            requested = step;
            if (step === 1 || step === 4 || !timer) play(step);
        } else if (step === 4 && status === 'check') {
            paint(step, status);
            finished = true;
            movePortrait(!reduced.matches);
        }
    };

    function onMotionChange() {
        if (finished) {
            movePortrait(!reduced.matches);
            portrait.src = reduced.matches ? still : clips[3];
        } else if (requested) play(requested);
    }
    if (reduced.addEventListener) reduced.addEventListener('change', onMotionChange);
    else if (reduced.addListener) reduced.addListener(onMotionChange);

    // Anticipar solo los cuatro clips de este formulario mientras se completa.
    window.addEventListener('load', () => {
        if (reduced.matches || navigator.connection?.saveData) return;
        for (const src of clips) {
            const preload = new Image();
            preload.fetchPriority = 'low';
            preload.src = src;
        }
    }, {once: true});
})();

