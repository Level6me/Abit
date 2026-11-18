/**
 * @file app.js
 * @description Application polling loops, lifecycle bootstrap and event bindings
 */

// --- Data Synchronization ---
    let cachedServerState = {};
    let authRetryTimer = null;

    function applyServerStateUI(info) {
        if (!info) return;
        $('#qbt-dot').removeClass('offline');
        $('#qbt-status-text').text(window.t('已在线'));

        const dlSpeed = formatBytes(info.dl_info_speed);
        const upSpeed = formatBytes(info.up_info_speed);
        $('#v-dl-speed').text(dlSpeed + '/s');
        $('#v-up-speed').text(upSpeed + '/s');

        if (typeof updatePipMonitor === 'function') {
            updatePipMonitor(dlSpeed + '/s', upSpeed + '/s', allTorrents.length);
        }

        if (info.connection_status !== undefined) {
            const statusMap = {
                "connected": window.t('🟢 连接就绪'),
                "firewalled": window.t('🟡 处于防火墙后'),
                "disconnected": window.t('🔴 未连接')
            };
            $('#v-conn-status').text(statusMap[info.connection_status] || info.connection_status);
        }
        if (info.dht_nodes !== undefined) {
            $('#v-dht-nodes').text(`${window.t('DHT 节点: ')}${info.dht_nodes}`);
        }

        if (info.free_space_on_disk !== undefined && info.free_space_on_disk !== null && info.free_space_on_disk >= 0) {
            lastFreeSpaceOnDisk = info.free_space_on_disk;
            $('#v-disk-free').text(formatBytes(lastFreeSpaceOnDisk));
            if (typeof checkLowDiskSpaceNotification === 'function') {
                checkLowDiskSpaceNotification(lastFreeSpaceOnDisk);
            }
        } else if (lastFreeSpaceOnDisk !== null && lastFreeSpaceOnDisk >= 0) {
            $('#v-disk-free').text(formatBytes(lastFreeSpaceOnDisk));
        } else {
            $('#v-disk-free').text('--');
        }

        const totalDL = formatBytes(info.dl_info_data);
        const totalUP = formatBytes(info.up_info_data);
        $('#v-total-transferred').text(`${window.t('累计传输: ↓ ')}${totalDL} | ↑ ${totalUP}`);

        if (info.use_alt_speed_limits !== undefined) {
            isAltSpeedEnabled = !!info.use_alt_speed_limits;
            if (typeof updateAltSpeedUI === 'function') updateAltSpeedUI();
        }

        // Chart update
        const dlKB = (info.dl_info_speed || 0) / 1024;
        const upKB = (info.up_info_speed || 0) / 1024;
        netHistory.push({ down: parseFloat(dlKB.toFixed(1)), up: parseFloat(upKB.toFixed(1)) });
        if (netHistory.length > 20) netHistory.shift();

        if (netChart) {
            netChart.data.datasets[0].data = netHistory.map(i => i.down);
            netChart.data.datasets[1].data = netHistory.map(i => i.up);
            netChart.update('none');
        }
    }

    function pollLegacyFastData() {
        $.getJSON('/api/v2/transfer/info', function(info) {
            if (!info) return;
            Object.assign(cachedServerState, info);
            applyServerStateUI(cachedServerState);
        }).fail(function() {
            $('#qbt-dot').addClass('offline');
            $('#qbt-status-text').text(window.t('离线/未登入'));
        });

        $.getJSON('/api/v2/torrents/info', function(torrents) {
            allTorrents = torrents || [];
            torrentsMap = Object.create(null);
            allTorrents.forEach(t => { if (t && t.hash) torrentsMap[t.hash] = t; });
            updateSummaryCounters();
            renderTorrents();
        });
    }

    function pollFastData() {
        if (isFastPolling) return;
        isFastPolling = true;
        const reqRid = syncMainDataRid;

        $.getJSON(`/api/v2/sync/maindata?rid=${reqRid}`, function(data) {
            if (!data || (reqRid === 0 && data.server_state === undefined && data.torrents === undefined)) {
                pollLegacyFastData();
                return;
            }

            if (data.rid !== undefined) syncMainDataRid = data.rid;

            if (data.server_state) {
                Object.assign(cachedServerState, data.server_state);
            }
            applyServerStateUI(cachedServerState);

            let torrentsChanged = false;
            if (data.full_update) {
                torrentsMap = Object.create(null);
                if (data.torrents) {
                    Object.keys(data.torrents).forEach(h => {
                        const t = Object.assign({ hash: h }, data.torrents[h]);
                        torrentsMap[h] = t;
                    });
                }
                torrentsChanged = true;
            } else {
                if (data.torrents) {
                    Object.keys(data.torrents).forEach(h => {
                        if (torrentsMap[h]) {
                            Object.assign(torrentsMap[h], data.torrents[h]);
                        } else {
                            torrentsMap[h] = Object.assign({ hash: h }, data.torrents[h]);
                        }
                    });
                    torrentsChanged = true;
                }
                if (Array.isArray(data.torrents_removed) && data.torrents_removed.length > 0) {
                    data.torrents_removed.forEach(h => { delete torrentsMap[h]; });
                    torrentsChanged = true;
                }
            }

            if (torrentsChanged) {
                allTorrents = Object.keys(torrentsMap).map(h => torrentsMap[h]);
                updateSummaryCounters();
                renderTorrents();
            }

            let catsChanged = false;
            if (data.full_update && data.categories) {
                allCategories = data.categories;
                catsChanged = true;
            } else {
                if (data.categories) {
                    Object.assign(allCategories, data.categories);
                    catsChanged = true;
                }
                if (Array.isArray(data.categories_removed) && data.categories_removed.length > 0) {
                    data.categories_removed.forEach(c => { delete allCategories[c]; });
                    catsChanged = true;
                }
            }
            if (catsChanged) {
                updateCategoryDropdowns();
                renderCategories();
            }
        }).fail(function(xhr) {
            syncMainDataRid = 0;
            if (xhr && (xhr.status === 401 || xhr.status === 403)) return;
            $('#qbt-dot').addClass('offline');
            $('#qbt-status-text').text(window.t('离线/未登入'));
        }).always(function() {
            isFastPolling = false;
        });
    }

    function pollSlowData() {
        // Categories (fallback sync) & Alt Speed Mode
        $.getJSON('/api/v2/torrents/categories', function(cats) {
            allCategories = cats || {};
            updateCategoryDropdowns();
            renderCategories();
        });

        checkAltSpeedMode();
    }

// --- App Init ---
    $(document).ready(function() {
        initTheme();
        updateViewModeIcon();
        initChart();
        initDragAndDrop();

        // Backdrop click to close modals (except forced login)
        $(document).on('click', '.modal-overlay', function(e) {
            if (e.target === this) {
                if (this.id === 'login-modal' && $(this).hasClass('forced-login')) {
                    return;
                }
                closeModal(this.id);
            }
        });

        // Global Keyboard Shortcuts
        $(document).on('keydown', function(e) {
            if (e.key === 'Escape') {
                const activeModal = $('.modal-overlay.active').last();
                if (activeModal.length > 0) {
                    if (activeModal.attr('id') === 'login-modal' && activeModal.hasClass('forced-login')) {
                        return;
                    }
                    closeModal(activeModal.attr('id'));
                }
            } else if (!$(e.target).is('input, textarea, select')) {
                if (e.key === '1') switchTab('p-dash', '总览', $('.dock-btn:nth-child(1)'));
                else if (e.key === '2') switchTab('p-torrents', '任务', $('.dock-btn:nth-child(2)'));
                else if (e.key === '3') switchTab('p-search', '搜索', $('.dock-btn:nth-child(3)'));
                else if (e.key === '4') switchTab('p-rss', 'RSS', $('.dock-btn:nth-child(4)'));
                else if (e.key === '5') switchTab('p-system', '系统', $('.dock-btn:nth-child(5)'));
                else if (e.key === '/' || e.key === 'f' || e.key === 'F') {
                    e.preventDefault();
                    switchTab('p-torrents', '任务', $('.dock-btn:nth-child(2)'));
                    setTimeout(() => $('#torrent-search-input').focus().select(), 100);
                } else if (e.key === 'n' || e.key === 'N') {
                    e.preventDefault();
                    openAddModal();
                }
            }
        });

        // Set Date
        const now = new Date();
        const days = [window.t('星期日'), window.t('星期一'), window.t('星期二'), window.t('星期三'), window.t('星期四'), window.t('星期五'), window.t('星期六')];
        $('#date-now').text(`${now.getMonth() + 1}月${now.getDate()}日 ${days[now.getDay()]}`);

        // Initialize PWA Service Worker & Install Event Handlers
        initPwaSupport();

        // Initialize App Metadata & Versions
        if (typeof APP_VERSION !== 'undefined') {
            $('#sys-abit-version-text').text(APP_VERSION);
        }
        if (typeof APP_REPO_URL !== 'undefined') {
            $('#sys-abit-repo-url').attr('href', APP_REPO_URL).text(APP_REPO_URL);
        }

        // Bootstrap authentication check & Parallel fast boot
        checkAuthStatus();
    });

    function startPollingTimers() {
        if (fastPollTimer) clearInterval(fastPollTimer);
        if (slowPollTimer) clearInterval(slowPollTimer);
        fastPollTimer = setInterval(function() {
            if (document.visibilityState !== 'hidden') {
                pollFastData();
            }
        }, 1800);
        slowPollTimer = setInterval(function() {
            if (document.visibilityState !== 'hidden') {
                pollSlowData();
            }
        }, 15000);
    }

    function checkAuthStatus() {
        if (authRetryTimer) {
            clearTimeout(authRetryTimer);
            authRetryTimer = null;
        }
        syncMainDataRid = 0;

        $.get('/api/v2/app/version', function(ver, _textStatus, xhr) {
            hasDevResolver = !!(xhr && xhr.getResponseHeader && xhr.getResponseHeader('X-Abit-Resolver') === '1');
            qbtVersion = ver;
            $('#sys-qbt-version-text').text(`qBittorrent ${ver}`);
            $('#login-modal').removeClass('forced-login');
            closeModal('login-modal');

            $.get('/api/v2/app/webapiVersion', function(wver) {
                webapiVersion = wver;
                qbtUseV5Actions = compareSemver(wver, '2.11.0') >= 0;
                $('#sys-webapi-version-text').text(`v${wver}`);
            });

            pollFastData();
            pollSlowData();
            startPollingTimers();
        }).fail(function(err) {
            if (err && (err.status === 403 || err.status === 401)) {
                if (fastPollTimer) { clearInterval(fastPollTimer); fastPollTimer = null; }
                if (slowPollTimer) { clearInterval(slowPollTimer); slowPollTimer = null; }
                $('#qbt-dot').addClass('offline');
                $('#qbt-status-text').text(window.t('未登录 / 需鉴权'));
                openLoginModal(true);
            } else {
                // Transient startup/network error: keep retrying every 5s until backend recovers
                $('#qbt-dot').addClass('offline');
                $('#qbt-status-text').text(window.t('离线/未登入'));
                authRetryTimer = setTimeout(checkAuthStatus, 5000);
            }
        });
    }

// --- PWA Service Worker & Installation Handlers ---
    let deferredPwaInstallPrompt = null;

    function initPwaSupport() {
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', function() {
                navigator.serviceWorker.register('./sw.js')
                    .then(function(reg) {
                        console.log('[Abit PWA] Service Worker registered with scope:', reg.scope);
                    })
                    .catch(function(err) {
                        console.debug('[Abit PWA] Service Worker registration skipped/failed:', err);
                    });
            });
        }

        window.addEventListener('beforeinstallprompt', function(e) {
            e.preventDefault();
            deferredPwaInstallPrompt = e;
            console.log('[Abit PWA] beforeinstallprompt event captured');
            $('#btn-pwa-install').fadeIn(200).css('display', 'inline-flex');
        });

        window.addEventListener('appinstalled', function() {
            console.log('[Abit PWA] App installed successfully');
            deferredPwaInstallPrompt = null;
            $('#btn-pwa-install').fadeOut(200);
            if (typeof showToast === 'function') {
                showToast(window.t('Abit 已成功安装到主屏幕 / 本地应用列表'));
            }
        });

        // 1. StorageManager Persistence Request (Prevent browser auto-eviction)
        if (navigator.storage && navigator.storage.persist) {
            navigator.storage.persist().then(function(persistent) {
                if (persistent) console.log('[Abit PWA] Persistent Storage granted');
            }).catch(function() {});
        }

        // 2. Screen Wake Lock Bootstrap
        if (typeof isWakeLockEnabled === 'function' && isWakeLockEnabled()) {
            requestScreenWakeLock();
        }

        // 3. File Handling API & LaunchParams TargetURL (Shortcuts & Double-clicking .torrent files)
        if ('launchQueue' in window) {
            try {
                window.launchQueue.setConsumer(async function(launchParams) {
                    if (launchParams.targetURL) {
                        handlePwaLaunchParams(launchParams.targetURL);
                    }
                    if (launchParams.files && launchParams.files.length) {
                        for (const fileHandle of launchParams.files) {
                            const file = await fileHandle.getFile();
                            if (file && (file.name.endsWith('.torrent') || file.type === 'application/x-bittorrent' || file.type === 'application/x-torrent')) {
                                if (typeof handleSelectedTorrentFile === 'function') {
                                    handleSelectedTorrentFile(file);
                                    break;
                                }
                            }
                        }
                    }
                });
            } catch (e) {
                console.debug('[Abit PWA] LaunchQueue consumer init error:', e);
            }
        }

        // 4. Handle PWA Launch Query Parameters (Shortcuts, Magnet protocol & Share Target)
        handlePwaLaunchParams(window.location.href);

        window.addEventListener('popstate', function() {
            handlePwaLaunchParams(window.location.href);
        });
    }

    function handlePwaLaunchParams(targetUrlStr) {
        try {
            const urlObj = targetUrlStr ? new URL(targetUrlStr, window.location.href) : new URL(window.location.href);
            const urlParams = urlObj.searchParams;
            const hashStr = urlObj.hash ? urlObj.hash.substring(1) : '';
            const hashParams = new URLSearchParams(hashStr);

            const magnetParam = urlParams.get('magnet') || urlParams.get('url') || urlParams.get('text') || hashParams.get('magnet');
            const actionParam = urlParams.get('action') || hashParams.get('action');

            if (magnetParam) {
                let cleanUrl = decodeURIComponent(magnetParam).trim();
                // If protocol handler encoded extra prefix, strip it if needed
                if (cleanUrl.startsWith('magnet:?') || cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) {
                    setTimeout(function() {
                        if (typeof openAddModal === 'function') {
                            openAddModal(cleanUrl);
                        }
                    }, 300);
                }
            } else if (actionParam === 'add') {
                setTimeout(function() {
                    if (typeof openAddModal === 'function') openAddModal();
                }, 300);
            } else if (actionParam === 'search') {
                setTimeout(function() {
                    if (typeof switchTab === 'function') {
                        switchTab('p-search', '搜索', $('.dock-btn:nth-child(3)'));
                    }
                }, 300);
            } else if (actionParam === 'pause_all') {
                setTimeout(function() {
                    apiTorrentAction('pause', 'all').done(function() {
                        if (typeof showToast === 'function') showToast(window.t('已暂停全部活动任务'));
                        if (typeof pollFastData === 'function') pollFastData();
                    });
                }, 300);
            } else if (actionParam === 'resume_all') {
                setTimeout(function() {
                    apiTorrentAction('resume', 'all').done(function() {
                        if (typeof showToast === 'function') showToast(window.t('已恢复全部任务'));
                        if (typeof pollFastData === 'function') pollFastData();
                    });
                }, 300);
            } else if (actionParam === 'about' || urlParams.get('tab') === 'about' || hashStr === 'about') {
                setTimeout(function() {
                    if (typeof switchTab === 'function') {
                        switchTab('p-system', '系统', $('.dock-btn:nth-child(5)'));
                    }
                    if (typeof switchSysSubTab === 'function') {
                        switchSysSubTab('sys-sub-about');
                    }
                }, 300);
            } else if (actionParam === 'system' || urlParams.get('tab') === 'system' || hashStr === 'system') {
                setTimeout(function() {
                    if (typeof switchTab === 'function') {
                        switchTab('p-system', '系统', $('.dock-btn:nth-child(5)'));
                    }
                }, 300);
            }

            // Clean up query string from address bar without reloading
            if (magnetParam || actionParam) {
                const cleanLocation = window.location.pathname;
                window.history.replaceState({}, document.title, cleanLocation);
            }
        } catch (e) {
            console.debug('[Abit PWA] Failed to parse launch query params:', e);
        }
    }

    function promptPwaInstall() {
        if (deferredPwaInstallPrompt) {
            deferredPwaInstallPrompt.prompt();
            deferredPwaInstallPrompt.userChoice.then(function(choiceResult) {
                if (choiceResult.outcome === 'accepted') {
                    console.log('[Abit PWA] User accepted installation prompt');
                } else {
                    console.log('[Abit PWA] User dismissed installation prompt');
                }
                deferredPwaInstallPrompt = null;
            });
        } else {
            if (typeof showToast === 'function') {
                showToast(window.t('当前浏览器可点击地址栏安装图标或菜单中的“添加到主屏幕”'));
            }
        }
    }

    // --- Smart Clipboard Magnet Detection ---
    let lastDetectedClipboardMagnet = '';
    let clipboardBannerTimer = null;

    function checkClipboardForMagnet() {
        if (typeof isClipboardDetectEnabled === 'function' && !isClipboardDetectEnabled()) return;
        if (!navigator.clipboard || !navigator.clipboard.readText) return;
        if ($('.modal-overlay.active').length > 0) return;

        navigator.clipboard.readText().then(function(text) {
            if (!text) return;
            const trimmed = text.trim();
            if (trimmed.startsWith('magnet:?xt=') && trimmed !== lastDetectedClipboardMagnet) {
                lastDetectedClipboardMagnet = trimmed;
                showClipboardBanner(trimmed);
            }
        }).catch(function() {});
    }

    function showClipboardBanner(magnetUrl) {
        $('#clipboard-detected-url').text(magnetUrl);
        $('#clipboard-smart-banner').fadeIn(200);
        if (typeof hapticFeedback === 'function') hapticFeedback(15);

        if (clipboardBannerTimer) clearTimeout(clipboardBannerTimer);
        clipboardBannerTimer = setTimeout(function() {
            $('#clipboard-smart-banner').fadeOut(200);
        }, 8000);
    }

    function acceptClipboardMagnet() {
        const url = $('#clipboard-detected-url').text();
        $('#clipboard-smart-banner').hide();
        if (url) {
            if (typeof openAddModal === 'function') {
                openAddModal(url);
            }
        }
    }

    function dismissClipboardBanner() {
        $('#clipboard-smart-banner').fadeOut(150);
        if (clipboardBannerTimer) clearTimeout(clipboardBannerTimer);
    }

    // Window Focus & Visibility Listener for Clipboard Check
    window.addEventListener('focus', function() {
        setTimeout(checkClipboardForMagnet, 300);
    });

    document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'visible') {
            setTimeout(checkClipboardForMagnet, 300);
            if (fastPollTimer) pollFastData();
        }
    });

    // Network Online / Offline Listeners
    window.addEventListener('online', function() {
        $('#qbt-dot').removeClass('offline');
        $('#qbt-status-text').text(window.t('已在线'));
        if (typeof showToast === 'function') showToast(window.t('网络连接已恢复'), true);
        pollFastData();
        pollSlowData();
    });

    window.addEventListener('offline', function() {
        $('#qbt-dot').addClass('offline');
        $('#qbt-status-text').text(window.t('离线模式 (只读快照)'));
        if (typeof showToast === 'function') showToast(window.t('网络已断开，进入离线快照模式'), false);
    });

