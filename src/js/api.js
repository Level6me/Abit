/**
 * @file api.js
 * @description API helper configuration and global AJAX interceptors
 */

// Global AJAX Interceptor for 403/401 Unauthorized
    $.ajaxSetup({
        error: function(xhr) {
            if (xhr.status === 403 || xhr.status === 401) {
                if (typeof fastPollTimer !== 'undefined' && fastPollTimer) { clearInterval(fastPollTimer); fastPollTimer = null; }
                if (typeof slowPollTimer !== 'undefined' && slowPollTimer) { clearInterval(slowPollTimer); slowPollTimer = null; }
                if (typeof detailRefreshTimer !== 'undefined' && detailRefreshTimer) { clearInterval(detailRefreshTimer); detailRefreshTimer = null; }
                if (typeof searchRefreshTimer !== 'undefined' && searchRefreshTimer) { clearInterval(searchRefreshTimer); searchRefreshTimer = null; }
                if (typeof openLoginModal === 'function') openLoginModal(true);
            }
        }
    });

    /**
     * Execute torrent action with automatic qBittorrent v4 (pause/resume) vs v5 (stop/start) compatibility.
     */
    function apiTorrentAction(action, hashes) {
        const v5Map = { pause: 'stop', resume: 'start' };
        let endpoint = action;
        if (typeof qbtUseV5Actions !== 'undefined' && qbtUseV5Actions && v5Map[action]) {
            endpoint = v5Map[action];
        }

        const dfd = $.Deferred();
        $.post(`/api/v2/torrents/${endpoint}`, { hashes: hashes })
            .done(function(res) { dfd.resolve(res); })
            .fail(function(xhr) {
                if ((xhr.status === 404 || xhr.status === 400) && v5Map[action] && endpoint === action) {
                    if (typeof qbtUseV5Actions !== 'undefined') qbtUseV5Actions = true;
                    $.post(`/api/v2/torrents/${v5Map[action]}`, { hashes: hashes })
                        .done(function(res2) { dfd.resolve(res2); })
                        .fail(function(xhr2) { dfd.reject(xhr2); });
                } else {
                    dfd.reject(xhr);
                }
            });
        return dfd.promise();
    }
