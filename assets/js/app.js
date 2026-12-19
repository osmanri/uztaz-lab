/**
 * Ұстаз Лаб (uztaz-lab.vercel.app) - Modern Vanilla JS
 * Pure JavaScript without jQuery or external libraries
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Sticky Header Shadow on Scroll
    const header = document.querySelector('.site-header');
    if (header) {
        const handleScroll = () => {
            if (window.scrollY > 20) {
                header.classList.add('is-scrolled');
            } else {
                header.classList.remove('is-scrolled');
            }
        };
        window.addEventListener('scroll', handleScroll, { passive: true });
        handleScroll();
    }

    // 2. Mobile Drawer Navigation
    const mobileToggle = document.querySelector('.mobile-toggle');
    const drawer = document.querySelector('.mobile-drawer');
    const backdrop = document.querySelector('.drawer-backdrop');
    const drawerClose = document.querySelector('.drawer-close');

    function openDrawer() {
        if (drawer && backdrop) {
            drawer.classList.add('active');
            backdrop.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }

    function closeDrawer() {
        if (drawer && backdrop) {
            drawer.classList.remove('active');
            backdrop.classList.remove('active');
            document.body.style.overflow = '';
        }
    }

    if (mobileToggle) {
        mobileToggle.addEventListener('click', (e) => {
            e.preventDefault();
            openDrawer();
        });
    }

    if (drawerClose) {
        drawerClose.addEventListener('click', (e) => {
            e.preventDefault();
            closeDrawer();
        });
    }

    if (backdrop) {
        backdrop.addEventListener('click', closeDrawer);
    }

    // Close drawer when clicking nav links
    const drawerLinks = document.querySelectorAll('.drawer-nav a');
    drawerLinks.forEach(link => {
        link.addEventListener('click', () => {
            closeDrawer();
        });
    });

    // 3. Scroll Reveal Animations with IntersectionObserver
    const revealElements = document.querySelectorAll('.reveal-init');
    if ('IntersectionObserver' in window && revealElements.length > 0) {
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('revealed');
                    observer.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.12,
            rootMargin: '0px 0px -40px 0px'
        });

        revealElements.forEach(el => revealObserver.observe(el));
    } else {
        // Fallback for older browsers
        revealElements.forEach(el => el.classList.add('revealed'));
    }

    // 4. Animated Counters
    const counterElements = document.querySelectorAll('[data-counter]');
    if ('IntersectionObserver' in window && counterElements.length > 0) {
        const counterObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const el = entry.target;
                    const target = parseInt(el.getAttribute('data-counter'), 10);
                    const suffix = el.getAttribute('data-suffix') || '';
                    const duration = 1500;
                    const start = 0;
                    const startTime = performance.now();

                    function updateCount(currentTime) {
                        const elapsed = currentTime - startTime;
                        const progress = Math.min(elapsed / duration, 1);
                        // Ease out cubic
                        const easeOut = 1 - Math.pow(1 - progress, 3);
                        const current = Math.floor(start + (target - start) * easeOut);
                        el.textContent = current + suffix;

                        if (progress < 1) {
                            requestAnimationFrame(updateCount);
                        } else {
                            el.textContent = target + suffix;
                        }
                    }

                    requestAnimationFrame(updateCount);
                    observer.unobserve(el);
                }
            });
        }, { threshold: 0.5 });

        counterElements.forEach(el => counterObserver.observe(el));
    }

    // 5. Toast Notification System
    function showLeadToast(title, message, isError = false) {
        let toast = document.querySelector('.lead-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.className = 'lead-toast';
            document.body.appendChild(toast);
        }

        toast.innerHTML = `
            <div class="lead-toast-icon ${isError ? 'error' : ''}">
                <i class="fas ${isError ? 'fa-exclamation-triangle' : 'fa-check'}"></i>
            </div>
            <div style="flex: 1;">
                <div class="lead-toast-title"></div>
                <div class="lead-toast-text"></div>
            </div>
            <button class="lead-toast-close" aria-label="Закрыть">&times;</button>
        `;

        toast.querySelector('.lead-toast-title').textContent = title;
        toast.querySelector('.lead-toast-text').textContent = message;
        toast.setAttribute('role', isError ? 'alert' : 'status');
        toast.querySelector('.lead-toast-close').addEventListener('click', () => {
            toast.classList.remove('active');
        });

        // Trigger reflow
        void toast.offsetWidth;
        toast.classList.add('active');

        if (window.leadToastTimer) clearTimeout(window.leadToastTimer);
        window.leadToastTimer = setTimeout(() => {
            toast.classList.remove('active');
        }, 6000);
    }

    // 6. Phone Mask (+7 (7XX) XXX-XX-XX)
    function initPhoneMask() {
        const phoneInputs = document.querySelectorAll('input[type="tel"], .phone-mask');

        function formatPhoneNumber(val) {
            let digits = val.replace(/\D/g, '');
            if (!digits) return '';

            // A formatted +7 already contains the country code, even after deletion.
            if (!val.trim().startsWith('+') && digits.length === 10) {
                digits = '7' + digits;
            } else if (digits.startsWith('8')) {
                digits = '7' + digits.slice(1);
            } else if (!digits.startsWith('7')) {
                digits = '7' + digits;
            }
            if (digits.length > 11) return val;

            let res = '+7';
            if (digits.length > 1) {
                res += ' (' + digits.substring(1, 4);
            }
            if (digits.length >= 5) {
                res += ') ' + digits.substring(4, 7);
            }
            if (digits.length >= 8) {
                res += '-' + digits.substring(7, 9);
            }
            if (digits.length >= 10) {
                res += '-' + digits.substring(9, 11);
            }
            return res;
        }

        function onPhoneInput(e) {
            const input = e.target;
            const raw = input.value;
            const caret = input.selectionStart;
            const digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
            if (e.inputType?.startsWith('delete') && !raw.startsWith('+7')) return;
            const formatted = formatPhoneNumber(raw);
            if (raw === formatted) return;
            input.value = formatted;
            if (caret !== null && caret < raw.length) {
                // Keep the caret next to the edited digit when spacing changes.
                let pos = 0, remaining = digitsBefore;
                while (pos < formatted.length && remaining) {
                    if (/\d/.test(formatted[pos++])) remaining--;
                }
                input.setSelectionRange(pos, pos);
            }
        }

        phoneInputs.forEach(input => {
            input.removeEventListener('input', onPhoneInput);
            input.addEventListener('input', onPhoneInput);
        });
    }

    initPhoneMask();

    // 7. Universal AJAX Lead Forms Submission (/api/send-lead.php)
    function initLeadForms() {
        const forms = document.querySelectorAll('.ajax-lead-form, #mainLeadForm');

        const allowed = ['name', 'phone', 'email', 'type', 'subject', 'comment', 'source'];
        forms.forEach(form => {
            const submitBtn = form.querySelector('button[type="submit"]');
            const alertBox = form.querySelector('#formSuccessAlert, .form-alert');
            let pending = false, revision = 0;
            function clearSuccess() {
                if (alertBox) { alertBox.classList.remove('success'); alertBox.style.display = 'none'; }
                const toast = document.querySelector('.lead-toast');
                if (toast?.querySelector('.lead-toast-icon:not(.error)')) toast.classList.remove('active');
            }
            const draftChanged = () => { revision++; clearSuccess(); };
            form.addEventListener('input', draftChanged);
            form.addEventListener('change', draftChanged);
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                if (pending || submitBtn?.disabled) return;
                clearSuccess();

                const phoneInput = form.querySelector('input[type="tel"], input[name="phone"]');
                if (phoneInput) {
                    const digits = phoneInput.value.replace(/\D/g, '');
                    if (digits.length !== 11) {
                        phoneInput.style.borderColor = '#ef4444';
                        phoneInput.focus();
                        showLeadToast('Неполный номер телефона', 'Пожалуйста, укажите все 11 цифр номера телефона (например: +7 778 390-74-86)', true);
                        return;
                    } else {
                        phoneInput.style.borderColor = '';
                    }
                }

                pending = true;
                const sentRevision = revision;
                const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';

                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Отправка заявки...';
                }

                const raw = new FormData(form), formData = new FormData();
                for (const field of allowed) {
                    const value = raw.get(field);
                    if (typeof value === 'string') formData.set(field, value);
                }
                const honeypot = raw.get('website_hp') || raw.get('hp_field');
                formData.set('website_hp', typeof honeypot === 'string' ? honeypot : '');
                formData.set('page_url', window.location.pathname);

                try {
                    const res = await fetch('/api/send-lead.php', {
                        method: 'POST',
                        body: formData
                    });

                    let data = null;
                    try { data = await res.json(); } catch (_) { data = null; }

                    if (!data) {
                        const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
                        showLeadToast('Заявка не отправлена', local
                            ? 'На локальной копии сайта отправка форм не работает. Проверьте форму на uztaz-lab.vercel.app.'
                            : 'Сервер не ответил (код ' + res.status + '). Напишите нам в WhatsApp: +7 (778) 390-74-86', true);
                        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origBtnHtml; }
                        return;
                    }

                    if (res.ok && data.status === 'success') {
                        if (typeof gtag === 'function') {
                            gtag('event', 'generate_lead', { event_category: 'form', event_label: window.location.pathname });
                        }
                        const sameDraft = revision === sentRevision;
                        if (sameDraft) form.reset();
                        const kk = document.documentElement.lang === 'kk';
                        const headline = sameDraft ? 'Заявка принята! 🔥' :
                            kk ? 'Алдыңғы өтінім қабылданды' : 'Предыдущая заявка принята';
                        showLeadToast(headline, data.message || (kk ? 'Рақмет! Сізбен байланысамыз.' : 'Спасибо! Мы свяжемся с вами.'));

                        if (sameDraft && alertBox) {
                            alertBox.style.display = 'block';
                            alertBox.classList.add('success');
                        }

                        if (submitBtn) {
                            submitBtn.innerHTML = '<i class="fas fa-check"></i> Заявка отправлена!';
                            setTimeout(() => {
                                submitBtn.disabled = false;
                                submitBtn.innerHTML = origBtnHtml;
                            }, 4000);
                        }
                    } else {
                        showLeadToast('Ошибка отправки', data.message || 'Не удалось отправить заявку. Попробуйте еще раз или позвоните нам.', true);
                        if (submitBtn) {
                            submitBtn.disabled = false;
                            submitBtn.innerHTML = origBtnHtml;
                        }
                    }
                } catch {
                    showLeadToast('Нет связи', 'Похоже, пропал интернет. Попробуйте ещё раз или напишите нам в WhatsApp: +7 (778) 390-74-86', true);
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = origBtnHtml;
                    }
                } finally {
                    pending = false;
                }
            });
        });
    }

    initLeadForms();

    // 6. Smooth Scroll for internal anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const href = this.getAttribute('href');
            if (href === '#' || href === '') return;
            const target = document.querySelector(href);
            if (target) {
                e.preventDefault();
                const headerOffset = 90;
                const elementPosition = target.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });

    // 7. In-flow back-to-top action, with a valid keyboard destination.
    const up = document.getElementById('scrollToTopBtn');
    if (up) {
        const region = document.createElement('div');
        region.className = 'ul-site-utilities';
        const footer = document.querySelector('footer');
        if (footer) footer.before(region); else document.body.append(region);
        region.append(up);
        const kk = document.documentElement.lang === 'kk';
        up.type = 'button'; up.classList.add('ul-inline-action','an-skip');
        up.setAttribute('data-noi18n',''); up.textContent = kk ? 'Жоғары ↑' : 'Наверх ↑';
        up.setAttribute('aria-label', kk ? 'Беттің басына өту' : 'К началу страницы');
        up.addEventListener('click', () => {
            const headerTarget = document.querySelector('.site-header a[href],header a[href]');
            if (headerTarget) headerTarget.focus({preventScroll:true});
            window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        });
    }
});
