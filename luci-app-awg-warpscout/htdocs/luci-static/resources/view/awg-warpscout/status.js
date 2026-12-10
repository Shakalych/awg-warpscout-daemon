'use strict';
'require view';
'require poll';
'require fs';
'require rpc';
'require ui';

var callServiceList = rpc.declare({
	object: 'service',
	method: 'list',
	params: ['name'],
	expect: { '': {} }
});

function parseStatusOutput(stdout) {
	var data = {};
	if (!stdout)
		return data;

	stdout.split('\n').forEach(function(line) {
		var idx = line.indexOf(':');
		if (idx > 0) {
			var key = line.slice(0, idx).trim();
			var val = line.slice(idx + 1).trim();
			data[key] = val;
		}
	});
	return data;
}

function makeBadge(text, type) {
	var colors = {
		ok: 'background:#46a546;color:#fff;',
		fail: 'background:#d9534f;color:#fff;',
		warn: 'background:#f0ad4e;color:#fff;',
		neutral: 'background:#777;color:#fff;'
	};
	return E('span', {
		'class': 'label',
		'style': 'display:inline-block;padding:2px 8px;border-radius:3px;font-weight:bold;' + (colors[type] || colors.neutral)
	}, text);
}

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	load: function() {
		return Promise.all([
			callServiceList('awg-warpscout'),
			fs.exec('/usr/bin/awg-warpscout-daemon', ['status'])
		]);
	},

	isServiceRunning: function(serviceData) {
		var svc = serviceData && serviceData['awg-warpscout'];
		if (!svc || !svc.instances)
			return false;

		return Object.keys(svc.instances).some(function(k) {
			return svc.instances[k] && svc.instances[k].running === true;
		});
	},

	updateView: function(serviceData, statusRes) {
		var running = this.isServiceRunning(serviceData);
		var info = parseStatusOutput(statusRes && statusRes.stdout);

		var svcEl = document.getElementById('awg-svc-state');
		if (svcEl) {
			svcEl.innerHTML = '';
			svcEl.appendChild(makeBadge(running ? _('Running') : _('Stopped'), running ? 'ok' : 'fail'));
		}

		var map = {
			'awg-iface': info['Interface'] || '-',
			'awg-endpoint': info['Endpoint'] || '-',
			'awg-handshake': info['Handshake Age'] || '-',
			'awg-speed': info['Download Speed'] || '-',
			'awg-ping': info['Current Ping'] || '-',
			'awg-wan': info['WAN Device'] || '-',
			'awg-uci-sec': info['UCI Peer Sec'] || '-'
		};

		if (!this._updatesChecked) {
			map['awg-daemon-ver'] = info['Daemon Version'] || '-';
			map['awg-ws-ver'] = info['warpscout Ver'] || '-';
			map['awg-awg-ver'] = info['AmneziaWG Ver'] || '-';
		}

		Object.keys(map).forEach(function(id) {
			var el = document.getElementById(id);
			if (el)
				el.textContent = map[id];
		});

		var httpEl = document.getElementById('awg-http');
		if (httpEl) {
			var httpVal = info['HTTP Check'] || 'FAIL';
			var isOk = httpVal.indexOf('OK') === 0;
			httpEl.innerHTML = '';
			httpEl.appendChild(makeBadge(httpVal, isOk ? 'ok' : 'fail'));
		}

		var ytEl = document.getElementById('awg-youtube');
		if (ytEl) {
			var ytVal = info['YouTube Check'] || 'FAIL';
			var ytOk = ytVal.indexOf('OK') === 0;
			ytEl.innerHTML = '';
			ytEl.appendChild(makeBadge(ytVal, ytOk ? 'ok' : 'fail'));
		}
	},

	runServiceAction: function(action, btn) {
		var self = this;
		btn.disabled = true;
		return fs.exec('/etc/init.d/awg-warpscout', [action]).then(function(res) {
			if (res.code !== 0) {
				ui.addNotification(null, E('p', _('Service %s failed: %s').format(action, res.stderr || res.stdout || res.code)), 'danger');
			} else {
				ui.addNotification(null, E('p', _('Service %s completed.').format(action)), 'info');
			}
			return self.refreshNow();
		}).catch(function(err) {
			ui.addNotification(null, E('p', _('Error: %s').format(err.message)), 'danger');
		}).finally(function() {
			btn.disabled = false;
		});
	},

	runDaemonAction: function(cmd, label, btn) {
		var self = this;
		var outEl = document.getElementById('awg-action-output');
		btn.disabled = true;
		if (outEl)
			outEl.textContent = _('Starting "%s"... Please wait (warpscout scan takes ~30-45s).').format(label);

		return fs.exec('/usr/bin/awg-warpscout-daemon', [cmd + '-bg']).then(function(res) {
			if (res.code !== 0) {
				var errMsg = (res.stderr || res.stdout || '').trim() || _('Failed (exit %d).').format(res.code);
				if (errMsg.indexOf('in progress') !== -1) {
					ui.addNotification(null, E('p', _('%s: another scan is already running, monitoring progress...').format(label)), 'info');
				} else {
					if (outEl)
						outEl.textContent = errMsg;
					ui.addNotification(null, E('p', _('%s: %s').format(label, errMsg)), 'danger');
					btn.disabled = false;
					return;
				}
			}

			var attempts = 0;
			var maxAttempts = 60; // up to 120s
			var waitForFinish = function() {
				attempts++;
				Promise.all([
					fs.exec('/usr/bin/awg-warpscout-daemon', ['is-busy']),
					fs.read('/tmp/awg-warpscout.log').catch(function() { return ''; })
				]).then(function(results) {
					var busy = results[0] && results[0].code === 0;
					var logText = results[1] || '';
					var lines = logText.trim().split('\n');
					var tail = lines.slice(-12).join('\n');

					if (outEl && tail)
						outEl.textContent = tail;

					if (busy && attempts < maxAttempts) {
						setTimeout(waitForFinish, 2000);
					} else {
						btn.disabled = false;
						ui.addNotification(null, E('p', _('%s completed.').format(label)), 'info');
						self.refreshNow();
					}
				}).catch(function() {
					if (attempts < maxAttempts) {
						setTimeout(waitForFinish, 2000);
					} else {
						btn.disabled = false;
					}
				});
			};

			setTimeout(waitForFinish, 1500);
		}).catch(function(err) {
			if (outEl)
				outEl.textContent = err.message;
			ui.addNotification(null, E('p', _('Error: %s').format(err.message)), 'danger');
			btn.disabled = false;
		});
	},

	refreshNow: function() {
		var self = this;
		if (self._refreshing)
			return Promise.resolve();

		self._refreshing = true;
		return Promise.all([
			callServiceList('awg-warpscout'),
			fs.exec('/usr/bin/awg-warpscout-daemon', ['status'])
		]).then(function(results) {
			self.updateView(results[0], results[1]);
		}).finally(function() {
			self._refreshing = false;
		});
	},

	runCheckUpdates: function(btn) {
		var self = this;
		btn.disabled = true;
		var origText = btn.textContent;
		btn.textContent = _('Checking...');

		return fs.exec('/usr/bin/awg-warpscout-daemon', ['check-updates']).then(function(res) {
			var info = parseStatusOutput(res && res.stdout);
			self._updatesChecked = true;
			var dEl = document.getElementById('awg-daemon-ver');
			var wEl = document.getElementById('awg-ws-ver');
			var aEl = document.getElementById('awg-awg-ver');
			if (dEl && info['Daemon Version']) dEl.textContent = info['Daemon Version'];
			if (wEl && info['warpscout Version']) wEl.textContent = info['warpscout Version'];
			if (aEl && info['AmneziaWG Version']) aEl.textContent = info['AmneziaWG Version'];
			ui.addNotification(null, E('p', _('Version check completed.')), 'info');
		}).catch(function(err) {
			ui.addNotification(null, E('p', _('Update check failed: %s').format(err.message)), 'danger');
		}).finally(function() {
			btn.disabled = false;
			btn.textContent = origText;
		});
	},

	render: function(data) {
		var self = this;

		var btnCheckUpdates = E('button', {
			'class': 'cbi-button cbi-button-action',
			'style': 'margin-left:12px;',
			'click': function(ev) { self.runCheckUpdates(ev.target); }
		}, _('Check Updates'));

		var rows = [
			[_('Daemon Status'), E('span', { 'id': 'awg-svc-state' })],
			[_('Daemon Version'), E('span', {}, [
				E('span', { 'id': 'awg-daemon-ver', 'style': 'font-family:monospace' }),
				btnCheckUpdates
			])],
			[_('warpscout Version'), E('span', { 'id': 'awg-ws-ver', 'style': 'font-family:monospace' })],
			[_('AmneziaWG Version'), E('span', { 'id': 'awg-awg-ver', 'style': 'font-family:monospace' })],
			[_('AWG Interface'), E('span', { 'id': 'awg-iface', 'style': 'font-family:monospace' })],
			[_('Current Endpoint'), E('span', { 'id': 'awg-endpoint', 'style': 'font-family:monospace;font-weight:bold' })],
			[_('Handshake Age'), E('span', { 'id': 'awg-handshake' })],
			[_('HTTP Health Check'), E('span', { 'id': 'awg-http' })],
			[_('YouTube Check'), E('span', { 'id': 'awg-youtube' })],
			[_('Download Speed'), E('span', { 'id': 'awg-speed', 'style': 'font-weight:bold' })],
			[_('Tunnel Ping (RTT)'), E('span', { 'id': 'awg-ping', 'style': 'font-weight:bold' })],
			[_('WAN Binding'), E('span', { 'id': 'awg-wan', 'style': 'font-family:monospace' })],
			[_('UCI Peer Section'), E('span', { 'id': 'awg-uci-sec', 'style': 'font-family:monospace' })]
		];

		var table = E('table', { 'class': 'table' }, rows.map(function(r) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'style': 'width:32%;font-weight:bold' }, r[0]),
				E('td', { 'class': 'td left' }, r[1])
			]);
		}));

		var btnStart = E('button', {
			'class': 'cbi-button cbi-button-apply',
			'click': function(ev) { self.runServiceAction('start', ev.target); }
		}, _('Start'));

		var btnStop = E('button', {
			'class': 'cbi-button cbi-button-reset',
			'click': function(ev) { self.runServiceAction('stop', ev.target); }
		}, _('Stop'));

		var btnRestart = E('button', {
			'class': 'cbi-button cbi-button-action',
			'click': function(ev) { self.runServiceAction('restart', ev.target); }
		}, _('Restart'));

		var btnCheck = E('button', {
			'class': 'cbi-button cbi-button-action important',
			'click': function(ev) { self.runDaemonAction('check', _('Check Now'), ev.target); }
		}, _('Check Now'));

		var btnForce = E('button', {
			'class': 'cbi-button cbi-button-negative',
			'click': function(ev) { self.runDaemonAction('force-switch', _('Force Switch Endpoint'), ev.target); }
		}, _('Force Switch Endpoint'));

		var btnSpeed = E('button', {
			'class': 'cbi-button cbi-button-apply',
			'click': function(ev) { self.runDaemonAction('speedtest', _('Speed & YouTube Test'), ev.target); }
		}, _('Speed & YouTube Test'));

		var viewNode = E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, _('AWG WARP Scout — Status & Control')),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('Live Tunnel & Daemon Status')),
				table
			]),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('Service & Manual Actions')),
				E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;' }, [
					btnStart, btnStop, btnRestart,
					E('span', { 'style': 'border-left:1px solid #ccc;margin:0 4px;' }),
					btnCheck, btnForce, btnSpeed
				]),
				E('pre', {
					'id': 'awg-action-output',
					'style': 'background:#1e1e1e;color:#d4d4d4;padding:10px;border-radius:4px;min-height:60px;max-height:240px;overflow:auto;white-space:pre-wrap;font-size:12px;'
				}, _('Ready. Auto-refreshing every 5 seconds.'))
			])
		]);

		setTimeout(function() {
			self.updateView(data[0], data[1]);
		}, 0);

		poll.add(function() {
			return self.refreshNow();
		}, 10);

		return viewNode;
	}
});
