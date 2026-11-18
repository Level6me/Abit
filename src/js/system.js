/**
 * @file system.js
 * @description qBittorrent preferences, speed limits, network, categories, trackers & live logs
 */

// --- Comprehensive System Preferences Loading & Saving ---
    function parseFiniteInt(val, fallback) {
        if (val === '' || val === null || val === undefined) return fallback;
        const n = parseInt(val, 10);
        return Number.isFinite(n) ? n : fallback;
    }

    function parseFiniteFloat(val, fallback) {
        if (val === '' || val === null || val === undefined) return fallback;
        const n = parseFloat(val);
        return Number.isFinite(n) ? n : fallback;
    }

    function loadAllSystemPreferences() {
        $.getJSON('/api/v2/app/preferences', function(prefs) {
            if (!prefs) return;

            // Speed (qBittorrent WebAPI v2 uses dl_limit / up_limit)
            const rawDl = prefs.dl_limit !== undefined ? prefs.dl_limit : (prefs.dl_limit_global !== undefined ? prefs.dl_limit_global : prefs.global_dl_limit);
            const rawUp = prefs.up_limit !== undefined ? prefs.up_limit : (prefs.up_limit_global !== undefined ? prefs.up_limit_global : prefs.global_up_limit);
            const dlLimit = (rawDl !== undefined && rawDl !== null && rawDl >= 0) ? Math.round(rawDl / 1024) : '';
            const upLimit = (rawUp !== undefined && rawUp !== null && rawUp >= 0) ? Math.round(rawUp / 1024) : '';
            const altDl = (prefs.alt_dl_limit !== undefined && prefs.alt_dl_limit !== null && prefs.alt_dl_limit >= 0) ? Math.round(prefs.alt_dl_limit / 1024) : '';
            const altUp = (prefs.alt_up_limit !== undefined && prefs.alt_up_limit !== null && prefs.alt_up_limit >= 0) ? Math.round(prefs.alt_up_limit / 1024) : '';

            if (!$('#limit-dl').is(':focus')) $('#limit-dl').val(dlLimit);
            if (!$('#limit-up').is(':focus')) $('#limit-up').val(upLimit);
            if (!$('#limit-alt-dl').is(':focus')) $('#limit-alt-dl').val(altDl);
            if (!$('#limit-alt-up').is(':focus')) $('#limit-alt-up').val(altUp);

            $('#pref-scheduler-enabled').prop('checked', !!prefs.scheduler_enabled);
            if (prefs.schedule_from_hour !== undefined && prefs.schedule_from_min !== undefined) {
                const fromStr = `${String(prefs.schedule_from_hour).padStart(2,'0')}:${String(prefs.schedule_from_min).padStart(2,'0')}`;
                $('#pref-schedule-from').val(fromStr);
            }
            if (prefs.schedule_to_hour !== undefined && prefs.schedule_to_min !== undefined) {
                const toStr = `${String(prefs.schedule_to_hour).padStart(2,'0')}:${String(prefs.schedule_to_min).padStart(2,'0')}`;
                $('#pref-schedule-to').val(toStr);
            }
            if (prefs.scheduler_days !== undefined) {
                $('#pref-scheduler-days').val(prefs.scheduler_days);
            }

            $('#pref-limit-overhead').prop('checked', !!prefs.limit_tcp_overhead);
            $('#pref-limit-utp').prop('checked', !!prefs.limit_utp_rate);

            // Downloads & Storage
            if (!$('#pref-save-path').is(':focus')) $('#pref-save-path').val(prefs.save_path || '');
            $('#pref-temp-path-enabled').prop('checked', !!prefs.temp_path_enabled);
            if (!$('#pref-temp-path').is(':focus')) $('#pref-temp-path').val(prefs.temp_path || '');
            $('#pref-preallocate').prop('checked', !!prefs.preallocate_all);
            $('#pref-incomplete-ext').prop('checked', !!prefs.incomplete_files_ext);
            $('#pref-create-subfolder').prop('checked', !!prefs.create_subfolder_enabled);

            // Connection & Ports (qBittorrent WebAPI v2 uses max_connec / max_connec_per_torrent)
            const maxConnec = prefs.max_connec !== undefined ? prefs.max_connec : prefs.max_conns;
            const maxConnecPerTorrent = prefs.max_connec_per_torrent !== undefined ? prefs.max_connec_per_torrent : prefs.max_conns_per_torrent;
            if (!$('#pref-listen-port').is(':focus')) $('#pref-listen-port').val(prefs.listen_port !== undefined ? prefs.listen_port : '');
            $('#pref-upnp').prop('checked', !!prefs.upnp);
            if (!$('#pref-max-conns').is(':focus')) $('#pref-max-conns').val(maxConnec !== undefined ? maxConnec : 500);
            if (!$('#pref-max-conns-per-torrent').is(':focus')) $('#pref-max-conns-per-torrent').val(maxConnecPerTorrent !== undefined ? maxConnecPerTorrent : 100);
            if (!$('#pref-max-uploads').is(':focus')) $('#pref-max-uploads').val(prefs.max_uploads !== undefined ? prefs.max_uploads : 8);
            if (!$('#pref-max-uploads-per-torrent').is(':focus')) $('#pref-max-uploads-per-torrent').val(prefs.max_uploads_per_torrent !== undefined ? prefs.max_uploads_per_torrent : 4);

            // BitTorrent & Queueing
            $('#pref-dht').prop('checked', !!prefs.dht);
            $('#pref-pex').prop('checked', !!prefs.pex);
            $('#pref-lsd').prop('checked', !!prefs.lsd);
            if (prefs.encryption !== undefined) $('#pref-encryption').val(prefs.encryption);

            $('#pref-queueing').prop('checked', !!prefs.queueing_enabled);
            if (!$('#pref-max-active-dl').is(':focus')) $('#pref-max-active-dl').val(prefs.max_active_downloads !== undefined ? prefs.max_active_downloads : 3);
            if (!$('#pref-max-active-up').is(':focus')) $('#pref-max-active-up').val(prefs.max_active_uploads !== undefined ? prefs.max_active_uploads : 5);
            if (!$('#pref-max-active-torrents').is(':focus')) $('#pref-max-active-torrents').val(prefs.max_active_torrents !== undefined ? prefs.max_active_torrents : 8);

            $('#pref-max-ratio-enabled').prop('checked', !!prefs.max_ratio_enabled);
            if (!$('#pref-max-ratio').is(':focus')) $('#pref-max-ratio').val(prefs.max_ratio !== undefined ? prefs.max_ratio : 2.0);
            if (prefs.max_ratio_act !== undefined) $('#pref-max-ratio-act').val(prefs.max_ratio_act);

            // WebUI
            if (!$('#pref-webui-username').is(':focus')) $('#pref-webui-username').val(prefs.web_ui_username || '');
            if (!$('#pref-webui-port').is(':focus')) $('#pref-webui-port').val(prefs.web_ui_port !== undefined ? prefs.web_ui_port : 8080);
            if (!$('#pref-session-timeout').is(':focus')) $('#pref-session-timeout').val(prefs.web_ui_session_timeout !== undefined ? Math.round(prefs.web_ui_session_timeout / 60) : 60);
            $('#pref-bypass-local-auth').prop('checked', !!prefs.bypass_local_auth);
            if (!$('#pref-ban-count').is(':focus')) $('#pref-ban-count').val(prefs.web_ui_max_auth_fail_count !== undefined ? prefs.web_ui_max_auth_fail_count : 5);
            if (!$('#pref-ban-duration').is(':focus')) $('#pref-ban-duration').val(prefs.web_ui_ban_duration !== undefined ? prefs.web_ui_ban_duration : 3600);
        });
    }

    function saveAllSystemPreferences() {
        const dl = Math.max(0, parseFiniteInt($('#limit-dl').val(), 0)) * 1024;
        const up = Math.max(0, parseFiniteInt($('#limit-up').val(), 0)) * 1024;
        const altDl = Math.max(0, parseFiniteInt($('#limit-alt-dl').val(), 0)) * 1024;
        const altUp = Math.max(0, parseFiniteInt($('#limit-alt-up').val(), 0)) * 1024;

        const fromTime = ($('#pref-schedule-from').val() || '08:00').split(':');
        const toTime = ($('#pref-schedule-to').val() || '20:00').split(':');

        const newUsername = $('#pref-webui-username').val().trim();
        const newPassword = $('#pref-webui-password').val();
        const confirmPassword = $('#pref-webui-password-confirm').val();

        if (newPassword && newPassword !== confirmPassword) {
            return showToast(window.t('❌ 两次输入的新密码不一致，请重新核对！'), false);
        }

        const prefs = {
            // Speed & limits
            dl_limit: dl,
            up_limit: up,
            alt_dl_limit: altDl,
            alt_up_limit: altUp,
            scheduler_enabled: $('#pref-scheduler-enabled').is(':checked'),
            schedule_from_hour: parseFiniteInt(fromTime[0], 8),
            schedule_from_min: parseFiniteInt(fromTime[1], 0),
            schedule_to_hour: parseFiniteInt(toTime[0], 20),
            schedule_to_min: parseFiniteInt(toTime[1], 0),
            scheduler_days: parseFiniteInt($('#pref-scheduler-days').val(), 0),
            limit_tcp_overhead: $('#pref-limit-overhead').is(':checked'),
            limit_utp_rate: $('#pref-limit-utp').is(':checked'),

            // Storage
            save_path: $('#pref-save-path').val().trim(),
            temp_path_enabled: $('#pref-temp-path-enabled').is(':checked'),
            temp_path: $('#pref-temp-path').val().trim(),
            preallocate_all: $('#pref-preallocate').is(':checked'),
            incomplete_files_ext: $('#pref-incomplete-ext').is(':checked'),
            create_subfolder_enabled: $('#pref-create-subfolder').is(':checked'),

            // Network & Ports
            listen_port: parseFiniteInt($('#pref-listen-port').val(), 6881),
            upnp: $('#pref-upnp').is(':checked'),
            max_connec: parseFiniteInt($('#pref-max-conns').val(), 500),
            max_connec_per_torrent: parseFiniteInt($('#pref-max-conns-per-torrent').val(), 100),
            max_uploads: parseFiniteInt($('#pref-max-uploads').val(), 8),
            max_uploads_per_torrent: parseFiniteInt($('#pref-max-uploads-per-torrent').val(), 4),

            // BitTorrent & Queueing
            dht: $('#pref-dht').is(':checked'),
            pex: $('#pref-pex').is(':checked'),
            lsd: $('#pref-lsd').is(':checked'),
            encryption: parseFiniteInt($('#pref-encryption').val(), 0),
            queueing_enabled: $('#pref-queueing').is(':checked'),
            max_active_downloads: parseFiniteInt($('#pref-max-active-dl').val(), 3),
            max_active_uploads: parseFiniteInt($('#pref-max-active-up').val(), 5),
            max_active_torrents: parseFiniteInt($('#pref-max-active-torrents').val(), 8),
            max_ratio_enabled: $('#pref-max-ratio-enabled').is(':checked'),
            max_ratio: parseFiniteFloat($('#pref-max-ratio').val(), 2.0),
            max_ratio_act: parseFiniteInt($('#pref-max-ratio-act').val(), 0),

            // WebUI
            web_ui_port: parseFiniteInt($('#pref-webui-port').val(), 8080),
            web_ui_session_timeout: parseFiniteInt($('#pref-session-timeout').val(), 60) * 60,
            bypass_local_auth: $('#pref-bypass-local-auth').is(':checked'),
            web_ui_max_auth_fail_count: parseFiniteInt($('#pref-ban-count').val(), 5),
            web_ui_ban_duration: parseFiniteInt($('#pref-ban-duration').val(), 3600)
        };

        if (newUsername) prefs.web_ui_username = newUsername;
        if (newPassword) prefs.web_ui_password = newPassword;

        $.when(
            $.post('/api/v2/transfer/setDownloadLimit', { limit: dl }),
            $.post('/api/v2/transfer/setUploadLimit', { limit: up }),
            $.post('/api/v2/app/setPreferences', { json: JSON.stringify(prefs) })
        ).done(function() {
            $('#pref-webui-password').val('');
            $('#pref-webui-password-confirm').val('');
            showToast(window.t('✅ 系统配置与安全凭据已全量保存！'));
            loadAllSystemPreferences();
        }).fail(function() {
            showToast(window.t('保存配置失败，请检查网络或权限'), false);
        });
    }

    // --- Logs ---
    function fetchSystemLogs() {
        $.getJSON('/api/v2/log/main?normal=true&info=true&warning=true&critical=true&last_known_id=-1', function(logs) {
            rawLogs = logs || [];
            filterLogEntries();
        });
    }

    function filterLogEntries() {
        const type = $('#log-filter-type').val();
        const kw = ($('#log-search-input').val() || '').trim().toLowerCase();
        let filtered = [...rawLogs];
        if (type && type !== 'all') {
            filtered = filtered.filter(l => l.type === parseInt(type));
        }
        if (kw) {
            filtered = filtered.filter(l => (l.message || '').toLowerCase().includes(kw));
        }
        renderSystemLogs(filtered);
    }

    function copySystemLogs() {
        if (!rawLogs || rawLogs.length === 0) return showToast(window.t('暂无日志记录可复制'), false);
        const textLines = rawLogs.map(l => `[${formatTimestamp(l.timestamp)}] [${l.type}] ${l.message}`).join('\n');
        navigator.clipboard.writeText(textLines).then(() => {
            showToast(window.t('✅ 已复制全部日志到剪贴板！'));
        }).catch(() => {
            showToast(window.t('复制失败，请手动选择复制'), false);
        });
    }

    function renderSystemLogs(logs) {
        const container = $('#sys-logs-container');
        if (!logs || logs.length === 0) {
            container.html(`<div style="color:var(--text-sec); text-align:center; padding:20px;">${window.t('暂无日志记录')}</div>`);
            return;
        }

        const typeMap = {
            1: { class: 'normal', text: 'NORMAL' },
            2: { class: 'info', text: 'INFO' },
            4: { class: 'warning', text: 'WARN' },
            8: { class: 'critical', text: 'CRIT' }
        };

        let html = '';
        logs.slice().reverse().forEach(l => {
            const badgeInfo = typeMap[l.type] || { class: 'normal', text: 'LOG' };
            html += `
            <div style="padding:6px 0; border-bottom:1px solid var(--border-subtle); display:flex; gap:8px; align-items:flex-start;">
                <span style="color:var(--text-sec);">${formatTimestamp(l.timestamp)}</span>
                <span class="log-badge ${badgeInfo.class}">${badgeInfo.text}</span>
                <span style="flex:1; word-break:break-all;">${escapeHtml(l.message)}</span>
            </div>`;
        });
        container.html(html);
    }

    // --- Restore Official WebUI Theme ---
    function confirmRestoreOfficialTheme() {
        openModal('restore-theme-modal');
    }

    function executeRestoreOfficialTheme() {
        closeModal('restore-theme-modal');
        showToast(window.t('正在向内核提交恢复官方主题请求...'));

        $.post('/api/v2/app/setPreferences', {
            json: JSON.stringify({
                alternative_webui_enabled: false
            })
        }, function() {
            showToast(window.t('✅ 已恢复官方默认主题，正在刷新界面...'));
            setTimeout(function() {
                window.location.reload();
            }, 1000);
        }).fail(function() {
            showToast(window.t('恢复官方主题失败，请检查网络或权限'), false);
        });
    }

    // --- PWA Preferences UI Handlers ---
    function initPwaSettingsUI() {
        if (typeof isNotificationEnabled === 'function') {
            $('#pwa-pref-notify').prop('checked', isNotificationEnabled());
        }
        if (typeof isWakeLockEnabled === 'function') {
            $('#pwa-pref-wakelock').prop('checked', isWakeLockEnabled());
        }
        if (typeof isHapticEnabled === 'function') {
            $('#pwa-pref-haptic').prop('checked', isHapticEnabled());
        }
        if (typeof isClipboardDetectEnabled === 'function') {
            $('#pwa-pref-clipboard').prop('checked', isClipboardDetectEnabled());
        }
        if (typeof isDiskAlertEnabled === 'function') {
            $('#pwa-pref-diskalert').prop('checked', isDiskAlertEnabled());
        }
        renderPwaDiagnostics();
    }

    function renderPwaDiagnostics() {
        if (typeof getPwaDiagnostics !== 'function') return;
        const d = getPwaDiagnostics();
        const container = $('#pwa-diag-container');
        if (!container.length) return;

        const badgeOk = `<span style="display:inline-flex; align-items:center; gap:4px; font-weight:700; color:var(--success); font-size:11px;"><span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--success);"></span>${window.t('正常 / 支持')}</span>`;
        const badgeWarn = `<span style="display:inline-flex; align-items:center; gap:4px; font-weight:700; color:var(--warning); font-size:11px;"><span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--warning);"></span>${window.t('受限 / 需放行')}</span>`;
        const badgeErr = `<span style="display:inline-flex; align-items:center; gap:4px; font-weight:700; color:var(--danger); font-size:11px;"><span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--danger);"></span>${window.t('不支持 / 需HTTPS')}</span>`;

        let html = `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:8px; margin-top:8px;">
                <div style="background:var(--card); border-radius:10px; padding:8px 12px; border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; color:var(--text-sec);">${window.t('安全上下文 (HTTPS/Local)')}</span>
                    ${d.isSecure ? badgeOk : badgeErr}
                </div>
                <div style="background:var(--card); border-radius:10px; padding:8px 12px; border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; color:var(--text-sec);">${window.t('Service Worker 引擎')}</span>
                    ${d.hasSw ? badgeOk : badgeErr}
                </div>
                <div style="background:var(--card); border-radius:10px; padding:8px 12px; border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; color:var(--text-sec);">${window.t('桌面与系统通知权限')}</span>
                    ${d.notifPermission === 'granted' ? badgeOk : (d.notifPermission === 'default' ? badgeWarn : badgeErr)}
                </div>
                <div style="background:var(--card); border-radius:10px; padding:8px 12px; border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; color:var(--text-sec);">${window.t('屏幕常亮锁 (Wake Lock)')}</span>
                    ${d.hasWakeLock ? badgeOk : badgeErr}
                </div>
                <div style="background:var(--card); border-radius:10px; padding:8px 12px; border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; color:var(--text-sec);">${window.t('剪贴板感知 (Clipboard)')}</span>
                    ${d.hasClipboard ? badgeOk : badgeWarn}
                </div>
                <div style="background:var(--card); border-radius:10px; padding:8px 12px; border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; color:var(--text-sec);">${window.t('图标动态角标 (Badging)')}</span>
                    ${d.hasBadging ? badgeOk : badgeWarn}
                </div>
            </div>
        `;

        if (!d.isSecure) {
            html += `
                <div style="margin-top:12px; padding:10px 14px; border-radius:10px; background:rgba(255,149,0,0.1); border:1px solid var(--warning); font-size:12px; line-height:1.6; color:var(--text);">
                    <strong style="color:var(--warning);">⚠️ ${window.t('环境提示')}：</strong>
                    ${window.t('当前页面运行于普通 HTTP 协议（非 HTTPS / 非 Localhost）。现代浏览器依据 W3C 安全规范，会严格限制 Service Worker 离线安装、系统桌面通知及部分原生 API。')}
                    <br>
                    <strong>💡 ${window.t('如何获得 100% 完整体验')}：</strong>
                    ${window.t('建议通过 HTTPS 域名或反向代理访问 Abit；或在 Chrome/Edge 中访问')} <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> ${window.t('将当前地址添加至安全白名单。')}
                </div>
            `;
        }

        container.html(html);
    }

    function onTogglePwaNotify(checked) {
        if (checked) {
            setNotificationEnabled(true, function(granted) {
                $('#pwa-pref-notify').prop('checked', granted);
                if (granted) {
                    showToast(window.t('已成功开启系统级下载完成通知！'));
                } else {
                    showToast(window.t('通知权限被浏览器拦截，请在地址栏设置中允许通知权限'), false);
                }
                renderPwaDiagnostics();
            });
        } else {
            setNotificationEnabled(false);
            showToast(window.t('已关闭下载完成系统通知'));
            renderPwaDiagnostics();
        }
    }

    function onTogglePwaWakeLock(checked) {
        setWakeLockEnabled(checked).then(function(active) {
            $('#pwa-pref-wakelock').prop('checked', active);
            if (active) {
                showToast(window.t('☕ 屏幕常亮防休眠已激活'));
            } else {
                showToast(window.t('屏幕防休眠已关闭'));
            }
            renderPwaDiagnostics();
        });
    }

    function onTogglePwaHaptic(checked) {
        setHapticEnabled(checked);
        if (checked) hapticFeedback([20, 40]);
    }

    function onTogglePwaClipboard(checked) {
        setClipboardDetectEnabled(checked);
        if (checked) {
            showToast(window.t('📋 剪贴板磁力链接智能感知已开启'));
        } else {
            showToast(window.t('剪贴板感知已关闭'));
        }
    }

    function onTogglePwaDiskAlert(checked) {
        setDiskAlertEnabled(checked);
        if (checked) {
            showToast(window.t('⚠️ 低磁盘空间系统预警已开启'));
        } else {
            showToast(window.t('低磁盘空间预警已关闭'));
        }
    }

    function forceClearPwaCache() {
        if ('caches' in window) {
            caches.keys().then(function(names) {
                return Promise.all(names.map(function(name) { return caches.delete(name); }));
            }).then(function() {
                if ('serviceWorker' in navigator) {
                    navigator.serviceWorker.getRegistrations().then(function(regs) {
                        for (let reg of regs) reg.unregister();
                    });
                }
                showToast(window.t('正在强制清除旧缓存并同步最新版本...'));
                setTimeout(function() {
                    window.location.reload(true);
                }, 500);
            }).catch(function() {
                window.location.reload(true);
            });
        } else {
            window.location.reload(true);
        }
    }

    window.purgePwaCachesAndReload = forceClearPwaCache;
