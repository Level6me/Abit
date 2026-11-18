/**
 * @file ui.js
 * @description Theme toggle, navigation tabs, modal popups, keyboard shortcuts & drag/drop
 */

// --- Theme System ---
    function initTheme() {
        setTheme(themeMode);
    }

    function setTheme(mode) {
        themeMode = mode;
        localStorage.setItem('omni_theme', mode);
        document.documentElement.setAttribute('data-theme', mode);

        const icons = { auto: '🌓', light: '☀️', dark: '🌙' };
        const labels = { auto: window.t('自动'), light: window.t('浅色'), dark: window.t('深色') };
        $('#theme-icon').text(icons[mode] || '🌓');
        $('#theme-label').text(labels[mode] || window.t('自动'));
    }

    function cycleTheme() {
        const modes = ['auto', 'light', 'dark'];
        const nextIdx = (modes.indexOf(themeMode) + 1) % modes.length;
        setTheme(modes[nextIdx]);
    }

    // --- Alt Speed Limits (Turtle Mode) ---
    function checkAltSpeedMode() {
        $.get('/api/v2/transfer/speedLimitsMode', function(mode) {
            isAltSpeedEnabled = (parseInt(mode) === 1);
            updateAltSpeedUI();
        });
    }

    function updateAltSpeedUI() {
        if (isAltSpeedEnabled) {
            $('#btn-alt-speed').addClass('alt-speed-active');
            $('#alt-speed-icon').text('🐢');
            $('#alt-speed-label').text(window.t('备用速率'));
        } else {
            $('#btn-alt-speed').removeClass('alt-speed-active');
            $('#alt-speed-icon').text('⚡');
            $('#alt-speed-label').text(window.t('常规速率'));
        }
    }

    function toggleAltSpeedMode() {
        $.post('/api/v2/transfer/toggleSpeedLimitsMode', function() {
            isAltSpeedEnabled = !isAltSpeedEnabled;
            updateAltSpeedUI();
            showToast(isAltSpeedEnabled ? window.t('已激活备用限速模式') : window.t('已恢复常规全局全速模式'));
        });
    }

// --- Tab Navigation ---
    function switchTab(pageId, title, btn) {
        $('.page').removeClass('active');
        $(`#${pageId}`).addClass('active');
        $('.dock-btn').removeClass('active');
        $(btn).addClass('active');
        $('#page-title').text(window.t(title, title));

        window.scrollTo(0, 0);

        if (pageId === 'p-search') fetchSearchPlugins();
        if (pageId === 'p-rss') fetchRssData();
        if (pageId === 'p-system') {
            loadAllSystemPreferences();
            fetchSystemLogs();
        }
    }

    // Re-apply dynamic labels when language changes
    window.onLanguageChanged = function () {
        if (typeof updateAltSpeedUI === 'function') updateAltSpeedUI();
        if (typeof setTheme === 'function') setTheme(themeMode);
        const activeBtn = document.querySelector('.dock-btn.active');
        if (activeBtn) {
            const span = activeBtn.querySelector('span[data-i18n]');
            $('#page-title').text(window.t(span ? span.getAttribute('data-i18n') : activeBtn.textContent.trim()));
        }
    };

    function switchSearchSubTab(tabId, btn) {
        $('.search-sub-content').hide();
        $(`#${tabId}`).show();
        $('#p-search .tab-item').removeClass('active');
        $(btn).addClass('active');
        if (tabId === 'search-sub-plugins') fetchSearchPlugins();
    }

    function switchRssSubTab(tabId, btn) {
        $('.rss-sub-content').hide();
        $(`#${tabId}`).show();
        $('#p-rss .tab-item').removeClass('active');
        $(btn).addClass('active');
        fetchRssData();
    }

    function switchSysSubTab(tabId, btn) {
        $('.sys-sub-content').hide();
        $(`#${tabId}`).show();
        $('#p-system .tab-item').removeClass('active');
        if (btn) {
            $(btn).addClass('active');
            if (btn.scrollIntoView) {
                btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }
        } else {
            const targetBtn = $(`#p-system .tab-item[onclick*="${tabId}"]`);
            targetBtn.addClass('active');
            if (targetBtn[0] && targetBtn[0].scrollIntoView) {
                targetBtn[0].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }
        }
        if (tabId === 'sys-sub-logs') {
            fetchSystemLogs();
        } else if (tabId === 'sys-sub-pwa') {
            if (typeof initPwaSettingsUI === 'function') initPwaSettingsUI();
        } else if (tabId !== 'sys-sub-trackers' && tabId !== 'sys-sub-about') {
            loadAllSystemPreferences();
        }
    }

// --- Modal Helpers ---
    function openModal(id) {
        $(`#${id}`).addClass('active');
        $('body').addClass('modal-open');
    }

    function closeModal(id) {
        $(`#${id}`).removeClass('active');
        if ($('.modal-overlay.active').length === 0) {
            $('body').removeClass('modal-open');
        }
    }

    // --- Authentication & Login Dialog ---
    function openLoginModal(isForced) {
        if (isForced) {
            $('#login-modal').addClass('forced-login');
        } else {
            $('#login-modal').removeClass('forced-login');
        }
        try {
            const savedUser = localStorage.getItem('abit_saved_user');
            if (savedUser && !$('#login-user').val()) {
                $('#login-user').val(savedUser);
                $('#login-remember').prop('checked', true);
            }
        } catch (e) {}
        openModal('login-modal');
        setTimeout(() => {
            if (!$('#login-user').val()) $('#login-user').focus();
            else $('#login-pass').focus();
        }, 150);
    }

    function submitLogin() {
        const username = $('#login-user').val().trim();
        const password = $('#login-pass').val();
        const rememberUser = $('#login-remember').is(':checked');

        if (!username || !password) {
            showToast(window.t('⚠️ 请输入完整的 WebUI 用户名与密码'), false);
            if (!username) $('#login-user').focus();
            else $('#login-pass').focus();
            return;
        }

        const loginBtn = $('#login-modal button.btn.w-full');
        const origText = loginBtn.text();
        loginBtn.prop('disabled', true).text(window.t('正在核验中...'));

        $.ajax({
            url: '/api/v2/auth/login',
            type: 'POST',
            data: { username: username, password: password },
            success: function(res) {
                loginBtn.prop('disabled', false).text(origText);
                const respStr = String(res || '').trim();
                if (respStr === 'Ok.' || respStr === 'Ok') {
                    try {
                        if (rememberUser) localStorage.setItem('abit_saved_user', username);
                        else localStorage.removeItem('abit_saved_user');
                    } catch (e) {}
                    $('#login-modal').removeClass('forced-login');
                    closeModal('login-modal');
                    $('#login-pass').val('');
                    showToast(window.t('✅ 身份验证通过，已成功登录！'));
                    if (typeof checkAuthStatus === 'function') {
                        checkAuthStatus();
                    }
                } else {
                    showToast(window.t('❌ 用户名或密码错误，请核对后重试！'), false);
                    $('#login-pass').val('').focus();
                }
            },
            error: function(xhr) {
                loginBtn.prop('disabled', false).text(origText);
                if (xhr.status === 403) {
                    const resp = String(xhr.responseText || '');
                    if (resp.toLowerCase().includes('banned') || resp.toLowerCase().includes('locked')) {
                        showToast(window.t('❌ 当前 IP 尝试过多已被临时锁定，请稍后重试'), false);
                    } else {
                        showToast(window.t('❌ 用户名或密码错误，请核对后重试'), false);
                    }
                } else if (xhr.status === 401) {
                    showToast(window.t('❌ 用户名或密码错误，请核对后重试'), false);
                } else {
                    showToast(window.t('❌ 连接 qBittorrent 登录接口失败 (') + xhr.status + ')', false);
                }
                $('#login-pass').val('').focus();
            }
        });
    }

    function logout() {
        if (typeof fastPollTimer !== 'undefined' && fastPollTimer) clearInterval(fastPollTimer);
        if (typeof slowPollTimer !== 'undefined' && slowPollTimer) clearInterval(slowPollTimer);
        $.post('/api/v2/auth/logout', function() {
            showToast(window.t('已退出登录'));
            $('#qbt-dot').addClass('offline');
            $('#qbt-status-text').text(window.t('未登录 / 需鉴权'));
            openLoginModal(true);
        }).fail(function() {
            openLoginModal(true);
        });
    }

// --- Global Drag & Drop + Clipboard Listener ---
    function initDragAndDrop() {
        let dragCounter = 0;
        window.addEventListener('dragenter', function(e) {
            e.preventDefault();
            dragCounter++;
            $('#drag-overlay').css('display', 'flex');
        });

        window.addEventListener('dragleave', function(e) {
            e.preventDefault();
            dragCounter--;
            if (dragCounter <= 0) {
                dragCounter = 0;
                $('#drag-overlay').hide();
            }
        });

        window.addEventListener('dragover', function(e) {
            e.preventDefault();
        });

        window.addEventListener('drop', function(e) {
            e.preventDefault();
            dragCounter = 0;
            $('#drag-overlay').hide();

            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                const torrentFiles = Array.from(e.dataTransfer.files).filter(f => f.name.toLowerCase().endsWith('.torrent'));
                if (torrentFiles.length > 0) {
                    handleSelectedTorrentFiles(torrentFiles);
                }
            }
        });

        // Clipboard listener (do not hijack paste inside text inputs/textareas)
        window.addEventListener('paste', function(e) {
            const target = e.target;
            if (target && ($(target).is('input, textarea, select') || target.isContentEditable)) {
                return;
            }
            const clip = e.clipboardData || window.clipboardData;
            const pasteData = clip ? clip.getData('text') : '';
            if (pasteData && (pasteData.startsWith('magnet:?') || pasteData.startsWith('http://') || pasteData.startsWith('https://'))) {
                $('#torrent-urls').val(pasteData);
                openAddModal();
                hapticFeedback(15);
            }
        });
    }

    function handleSelectedTorrentFiles(files) {
        if (!files || files.length === 0) return;
        try {
            const dataTransfer = new DataTransfer();
            Array.from(files).forEach(f => dataTransfer.items.add(f));
            document.getElementById('torrent-file').files = dataTransfer.files;
            openAddModal();
            hapticFeedback(20);
        } catch (e) {
            console.debug('[Abit] Failed to set files on input:', e);
            openAddModal();
        }
    }

    function handleSelectedTorrentFile(file) {
        if (file) handleSelectedTorrentFiles([file]);
    }
