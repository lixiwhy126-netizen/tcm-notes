(function () {
  'use strict';
  var SETTINGS_KEY = 'tcm_integration_settings_v1';
  var DAV_PASSWORD = 'tcm_webdav_password_session';
  var DEVICE_KEY = 'tcm_device_id_v1';
  var SYNC_KEY = 'tcm_cloud_last_sync_v1';
  var ENABLED_KEY = 'tcm_cloud_enabled_v1';
  var STATUS_KEY = 'tcm_cloud_status_v1';
  var MIRROR_KEY = 'tcm_local_mirror_path';
  var syncRunning = false;

  function esc(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(message) { if (window.TCMApp) window.TCMApp.toast(String(message).slice(0, 300)); }
  function settings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (_) { return {}; }
  }
  function enabled() { return localStorage.getItem(ENABLED_KEY) === '1'; }
  function statusText() { return localStorage.getItem(STATUS_KEY) || ''; }
  function setStatus(message) {
    localStorage.setItem(STATUS_KEY, message);
    var el = document.getElementById('integrationStatus');
    if (el) el.textContent = message;
    var latest = document.getElementById('latestCloudStatus');
    if (latest) latest.textContent = message;
    var location = document.querySelector('.cloud-location');
    if (location) location.textContent = locationText();
  }
  function toBase64Utf8(text) { return btoa(unescape(encodeURIComponent(text))); }
  function deviceId() {
    var id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  }
  function modal(title, html) {
    var overlay = document.createElement('div');
    overlay.className = 'feature-overlay';
    overlay.innerHTML = '<div class="feature-modal"><div class="feature-modal-head"><h2>' + esc(title) + '</h2>' +
      '<button class="secondary small" data-feature-close>关闭</button></div><div class="feature-modal-body">' + html + '</div></div>';
    document.body.appendChild(overlay);
    function close() { overlay.remove(); }
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    overlay.querySelector('[data-feature-close]').onclick = close;
    return { overlay: overlay, body: overlay.querySelector('.feature-modal-body'), close: close };
  }
  function field(id, label, value, type, placeholder) {
    return '<div class="field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value) + '" placeholder="' + esc(placeholder || '') + '"></div>';
  }
  function locationText() {
    var s = settings(), cloud = s.davUrl || '尚未设置';
    try { cloud = decodeURIComponent(cloud); } catch (_) {}
    var local = localStorage.getItem(MIRROR_KEY) || '首次同步后显示';
    return '云端文件：' + cloud + '\n本机镜像：' + local;
  }
  function openSettings() {
    var s = settings();
    var m = modal('自动云同步',
      '<p class="hint">推荐使用坚果云 WebDAV。保存后立即同步，之后每 60 秒自动同步；网页关闭期间的数据会在下次打开时补齐。</p>' +
      field('davUrl', '云端备份文件地址', s.davUrl || 'https://dav.jianguoyun.com/dav/%e6%88%91%e7%9a%84%e5%9d%9a%e6%9e%9c%e4%ba%91/tcm-clinic-backup.json', 'text', 'https://dav.jianguoyun.com/dav/%e6%88%91%e7%9a%84%e5%9d%9a%e6%9e%9c%e4%ba%91/tcm-clinic-backup.json') +
      field('davUsername', '账号', s.davUsername || '', 'text', '坚果云账号') +
      field('davPassword', '应用密码（仅本次会话）', sessionStorage.getItem(DAV_PASSWORD) || '', 'password', '不是网盘登录密码') +
      '<details class="sync-advanced"><summary>高级：同步代理地址</summary>' +
      field('syncProxy', '同步代理地址', s.syncProxy || '/api/webdav', 'text', 'Cloudflare Worker 地址或本地 /api/webdav') + '</details>' +
      '<div class="data-row"><button id="saveIntegration">保存并开启自动同步</button><button class="secondary" id="syncNow">立即同步</button></div>' +
      '<div class="data-row mt8"><button class="secondary" id="stopIntegration">停止自动同步</button></div>' +
      '<p class="hint" id="integrationStatus">' + esc(statusText()) + '</p>' +
      '<p class="hint cloud-location">' + esc(locationText()) + '</p>');
    m.body.querySelector('#saveIntegration').onclick = function () {
      saveConfig();
      localStorage.setItem(ENABLED_KEY, '1');
      setStatus('自动同步已开启，正在首次同步…');
      syncCloud(true);
    };
    m.body.querySelector('#syncNow').onclick = function () { saveConfig(); syncCloud(true); };
    m.body.querySelector('#stopIntegration').onclick = function () {
      localStorage.setItem(ENABLED_KEY, '0');
      setStatus('自动同步已停止；已有本地和云端文件不会删除。');
    };
  }
  function saveConfig() {
    var next = {
      davUrl: document.getElementById('davUrl').value.trim(),
      davUsername: document.getElementById('davUsername').value.trim(),
      syncProxy: document.getElementById('syncProxy').value.trim() || '/api/webdav'
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    sessionStorage.setItem(DAV_PASSWORD, document.getElementById('davPassword').value);
  }
  function davRequest(action, payload) {
    var s = settings();
    if (!s.davUrl) return Promise.reject(new Error('请先填写云端备份地址'));
    var request = { action: action, url: s.davUrl, username: s.davUsername || '', password: sessionStorage.getItem(DAV_PASSWORD) || '' };
    if (payload !== undefined) request.payloadBase64 = toBase64Utf8(payload);
    return fetch(s.syncProxy || '/api/webdav', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request)
    }).then(function (res) { return res.json(); }).then(function (result) {
      if (result.error) throw new Error(result.error);
      return result;
    });
  }
  function mirrorLocal(payload) {
    if (['127.0.0.1', 'localhost'].indexOf(location.hostname) < 0) {
      localStorage.setItem(MIRROR_KEY, '仅在这台电脑的本地预览中生成');
      return Promise.resolve();
    }
    return fetch('/api/local-backup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payloadBase64: toBase64Utf8(payload) })
    }).then(function (res) { return res.json(); }).then(function (result) {
      if (result.error) throw new Error(result.error);
      if (result.path) localStorage.setItem(MIRROR_KEY, result.path);
    });
  }
  function syncCloud(manual) {
    if (syncRunning || (!enabled() && !manual)) return Promise.resolve();
    var s = settings();
    if (!s.davUrl) {
      if (manual) toast('请先填写云端备份地址');
      return Promise.resolve();
    }
    syncRunning = true;
    setStatus('正在同步…');
    return davRequest('download').then(function (result) {
      if (result.status !== 200 && result.status !== 404) throw new Error('云端返回状态 ' + result.status);
      if (result.status === 200) {
        var remote = {};
        try { remote = JSON.parse(result.body || '{}'); } catch (_) {}
        var remoteTime = remote.cloudUpdatedAt || remote.exportedAt || '';
        var lastSync = localStorage.getItem(SYNC_KEY) || '';
        if (remoteTime && remoteTime !== lastSync && Array.isArray(remote.patients)) {
          window.TCMApp.mergeBackupData(remote);
        }
      }
      var data = window.TCMApp.makeBackupData();
      data.cloudUpdatedAt = new Date().toISOString();
      data.deviceId = deviceId();
      var payload = JSON.stringify(data);
      return davRequest('upload', payload).then(function (put) {
        if (put.status >= 400) throw new Error('上传失败，状态 ' + put.status + (put.body ? '；' + put.body.slice(0, 300) : ''));
        localStorage.setItem(SYNC_KEY, data.cloudUpdatedAt);
        return mirrorLocal(payload).then(function () {
          var time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          setStatus('已同步 ' + time + '\n' + locationText());
          if (manual) toast('同步完成');
        });
      });
    }).catch(function (err) {
      setStatus('同步失败：' + err.message + '\n将在下次自动同步时重试。');
      if (manual) toast('同步失败：' + err.message);
    }).then(function () { syncRunning = false; });
  }

  setInterval(function () { if (enabled()) syncCloud(false); }, 60000);
  window.addEventListener('focus', function () { if (enabled()) syncCloud(false); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && enabled()) syncCloud(false);
  });
  setTimeout(function () { if (enabled()) syncCloud(false); }, 1200);
  window.TCMFeatures = { openSettings: openSettings };
})();
