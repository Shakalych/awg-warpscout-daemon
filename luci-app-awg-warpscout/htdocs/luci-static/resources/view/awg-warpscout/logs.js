'use strict';
'require view';
'require poll';
'require fs';
'require ui';

var LOG_PATH = '/tmp/awg-warpscout.log';

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	load: function() {
		return fs.read(LOG_PATH).catch(function() {
			return '';
		});
	},

	updateLogView: function(content) {
		var pre = document.getElementById('awg-log-content');
		if (!pre)
			return;

		var wasAtBottom = (pre.scrollHeight - pre.scrollTop - pre.clientHeight) < 30;
		pre.textContent = content && content.length > 0 ? content : _('(Log file is empty)');
		if (wasAtBottom)
			pre.scrollTop = pre.scrollHeight;
	},

	handleClearLog: function(btn) {
		var self = this;
		btn.disabled = true;
		return fs.write(LOG_PATH, '').then(function() {
			self.updateLogView('');
			ui.addNotification(null, E('p', _('Log cleared.')), 'info');
		}).catch(function(err) {
			ui.addNotification(null, E('p', _('Failed to clear log: %s').format(err.message)), 'danger');
		}).finally(function() {
			btn.disabled = false;
		});
	},

	render: function(initialContent) {
		var self = this;

		var btnClear = E('button', {
			'class': 'cbi-button cbi-button-reset',
			'click': function(ev) { self.handleClearLog(ev.target); }
		}, _('Clear Log'));

		var btnRefresh = E('button', {
			'class': 'cbi-button cbi-button-action',
			'click': function() {
				self.load().then(function(content) {
					self.updateLogView(content);
				});
			}
		}, _('Refresh'));

		var pre = E('pre', {
			'id': 'awg-log-content',
			'style': 'background:#1e1e1e;color:#d4d4d4;padding:12px;border-radius:4px;height:480px;overflow:auto;white-space:pre-wrap;font-size:12px;line-height:1.4;'
		}, initialContent && initialContent.length > 0 ? initialContent : _('(Log file is empty)'));

		setTimeout(function() {
			pre.scrollTop = pre.scrollHeight;
		}, 0);

		poll.add(function() {
			return self.load().then(function(content) {
				self.updateLogView(content);
			});
		}, 5);

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, _('AWG WARP Scout — Logs')),
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;' }, [
					E('span', {}, _('Showing %s (ring buffer, max 200 lines). Auto-refreshing every 5 seconds.').format(LOG_PATH)),
					E('div', { 'style': 'display:flex;gap:8px;' }, [ btnRefresh, btnClear ])
				]),
				pre
			])
		]);
	}
});
