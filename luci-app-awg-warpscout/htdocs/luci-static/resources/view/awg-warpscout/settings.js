'use strict';
'require view';
'require form';
'require network';
'require tools.widgets as widgets';

return view.extend({
	load: function() {
		return network.getNetworks();
	},

	render: function(networks) {
		var m, s, o;

		m = new form.Map('awg-warpscout', _('AWG WARP Scout — Settings'),
			_('Configure automatic AmneziaWG endpoint health monitoring and warpscout optimization.'));

		s = m.section(form.NamedSection, 'main', 'awg_warpscout', _('General Settings'));
		s.anonymous = false;
		s.addremove = false;

		o = s.option(form.Flag, 'enabled', _('Enabled'),
			_('Enable automatic background monitoring and endpoint switching.'));
		o.rmempty = false;
		o.default = '1';

		o = s.option(widgets.NetworkSelect, 'interface', _('AmneziaWG Interface'),
			_('Active AmneziaWG network interface to monitor (e.g. awg0).'));
		o.nocreate = true;
		o.rmempty = false;
		o.default = 'awg0';

		o = s.option(form.ListValue, 'wan_interface', _('WAN Interface for warpscout'),
			_('Bind warpscout sockets to a specific WAN interface. Select "none" when using PBR/Podkop to avoid breaking test sockets.'));
		o.value('none', _('none (disabled, recommended)'));
		if (Array.isArray(networks)) {
			networks.forEach(function(net) {
				var name = net.getName();
				if (name && name !== 'loopback')
					o.value(name, name);
			});
		}
		o.default = 'none';
		o.rmempty = false;

		o = s.option(form.Value, 'peer_section', _('UCI Peer Section'),
			_('Optional UCI section name in /etc/config/network. Leave empty to auto-detect by peer public key.'));
		o.optional = true;
		o.placeholder = _('auto-detect');

		o = s.option(form.Value, 'check_interval', _('Check Interval (seconds)'),
			_('How often to run health and latency checks (in seconds). Legacy values 2, 5, 10 are treated as minutes.'));
		o.value('60', _('60s (1 minute)'));
		o.value('180', _('180s (3 minutes)'));
		o.value('300', _('300s (5 minutes)'));
		o.value('600', _('600s (10 minutes)'));
		o.datatype = 'uinteger';
		o.default = '300';
		o.rmempty = false;

		o = s.option(form.Value, 'handshake_timeout', _('Handshake Timeout (seconds)'),
			_('Maximum allowed WireGuard/AmneziaWG handshake age before considering the tunnel dead.'));
		o.datatype = 'uinteger';
		o.default = '150';
		o.rmempty = false;

		o = s.option(form.Value, 'ping_threshold_ms', _('Ping Degradation Threshold (ms)'),
			_('Switch to a better endpoint if its RTT is lower than the current tunnel RTT by more than this value.'));
		o.datatype = 'uinteger';
		o.default = '25';
		o.rmempty = false;

		o = s.option(form.Value, 'warpscout_args', _('warpscout Arguments'),
			_('Additional flags passed to "warpscout scan -p awg -no-report". Recommended: include -exclude-node DME,SVO,VKO -exclude-country RU.'));
		o.default = '-P -plain -a /root/warpscout-account.json -exclude-node DME,SVO,VKO -exclude-country RU';
		o.rmempty = false;

		o = s.option(form.Value, 'exclude_colos', _('Excluded Colos / Locations'),
			_('Space-separated case-insensitive tokens strictly filtered out from warpscout output.'));
		o.default = 'DME SVO VKO MOW RU MOSCOW';
		o.rmempty = false;

		o = s.option(form.Value, 'health_url', _('HTTP Health Check URL'),
			_('Direct IP URL checked via curl through the AWG interface (avoids DNS dependency).'));
		o.default = 'http://1.1.1.1';
		o.rmempty = false;

		o = s.option(form.Value, 'ping_target', _('Tunnel Ping Target'),
			_('IP address pinged from the tunnel IPv4 address to measure current RTT.'));
		o.datatype = 'ip4addr';
		o.default = '1.1.1.1';
		o.rmempty = false;

		o = s.option(form.Flag, 'youtube_health_check', _('Switch Endpoint if YouTube Fails'),
			_('Automatically switch to a new endpoint via warpscout when YouTube is unreachable through the tunnel.'));
		o.rmempty = false;
		o.default = '1';

		o = s.option(form.Value, 'youtube_url', _('YouTube Check URL'),
			_('URL checked through the AWG interface to verify YouTube reachability.'));
		o.default = 'https://www.youtube.com/generate_204';
		o.rmempty = false;

		o = s.option(form.Value, 'min_speed_mbps', _('Minimum Download Speed (Mbps)'),
			_('Automatically switch endpoint if tunnel download speed drops below this threshold (0 to disable).'));
		o.datatype = 'uinteger';
		o.default = '10';
		o.rmempty = false;

		o = s.option(form.Value, 'speedtest_url', _('Speed Test Download URL'),
			_('URL used by "Speed & YouTube Test" to measure tunnel download speed (Mbps).'));
		o.default = 'https://speed.cloudflare.com/__down?bytes=2000000';
		o.rmempty = false;

		return m.render();
	}
});
